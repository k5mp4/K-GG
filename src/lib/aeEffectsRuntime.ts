/**
 * Runs the After Effects effects of a document on finished frames.
 *
 * The Preview never waits for a plugin: it shows the last finished result and
 * starts the newest frame as soon as the previous one is done. Exports wait for
 * every frame and fail when an effect could not run.
 */
import type { AeEffectsService, AeEffectStatus, AeRenderRequest } from '../adapters/aeEffects';
import { browserAeEffectsService } from '../adapters/browser/aeEffectsService';
import type { AnimationConfig } from '../types/animation';
import { getActiveAeEffects, type AeEffect, type AeEffectsConfig } from '../types/aeEffects';
import { drawAeResult, readCanvasPixels, releaseAeEffectsPass, uploadAeResult } from './aeEffectsPass';
import { publishProcessedCanvasFrame } from './processedCanvasClock';
import { renderBridge } from './renderBridge';
import type { WebGLContext } from './webgl';

/** Asks the Preview to draw its current frame again. */
export const AE_EFFECTS_REDRAW_EVENT = 'kgg:ae-effects-redraw';

export type AeFrameTiming = { frame: number; fps: number };

export type AeEffectsReport = {
  statuses: readonly AeEffectStatus[];
  /** Set when the frame could not be processed at all. */
  error: string | null;
};

type Size = { width: number; height: number };

const EMPTY_REPORT: AeEffectsReport = { statuses: [], error: null };

const clampFps = (fps: number) => Math.max(1, Math.min(240, Math.round(fps) || 1));

export function getAePreviewTiming(animation: AnimationConfig, normalizedTime: number): AeFrameTiming {
  const fps = clampFps(animation.fps);
  return { fps, frame: animation.enabled ? Math.max(0, Math.round(normalizedTime * animation.duration * fps)) : 0 };
}

export function getAeExportTiming(frameIndex: number, totalFrames: number, duration: number): AeFrameTiming {
  return { fps: clampFps(totalFrames / duration), frame: frameIndex };
}

export function flipRows(pixels: Uint8Array | Uint8ClampedArray, rowBytes: number): void {
  const row = new Uint8Array(rowBytes);
  for (let top = 0, bottom = pixels.length - rowBytes; top < bottom; top += rowBytes, bottom -= rowBytes) {
    row.set(pixels.subarray(top, top + rowBytes));
    pixels.copyWithin(top, bottom, bottom + rowBytes);
    pixels.set(row, bottom);
  }
}

function assertApplied(effects: readonly AeEffect[], statuses: readonly AeEffectStatus[]): void {
  const failed = statuses.find(status => status.state !== 'ok');
  if (!failed) return;
  const name = effects.find(effect => effect.id === failed.id)?.name ?? failed.id;
  const reason = failed.state === 'missing' ? 'it is not installed' : failed.message || failed.state;
  throw new Error(`The After Effects effect "${name}" could not be applied: ${reason}`);
}

export function createAeEffectsRuntime(service: AeEffectsService, requestRedraw: () => void) {
  /** Frames share one buffer and one worker, so they run one after another. */
  let queue: Promise<unknown> = Promise.resolve();
  let previewEffects: AeEffect[] = [];
  let previewRun: Promise<void> | null = null;
  let previewOutdated = false;
  let staging = new Uint8Array(0);
  let report = EMPTY_REPORT;
  const listeners = new Set<() => void>();

  function setReport(next: AeEffectsReport): void {
    if (JSON.stringify(next) === JSON.stringify(report)) return;
    report = next;
    listeners.forEach(listener => listener());
  }

  function assertSupported(): void {
    if (!service.supported) {
      throw new Error('This document uses After Effects effects, which need the K-GG desktop app for Windows. Turn AE Effects off to export without them.');
    }
  }

  /** `use` must take what it needs from the pixels before it returns. */
  function runFrame(
    effects: readonly AeEffect[],
    size: Size,
    timing: AeFrameTiming,
    source: Uint8Array,
    use: (pixels: Uint8Array, statuses: AeEffectStatus[]) => void,
  ): Promise<void> {
    const run = queue.then(async () => {
      const request: AeRenderRequest = {
        ...size,
        ...timing,
        effects: effects.map(({ id, plugin, params }) => ({ id, plugin, params })),
      };
      const frame = await service.prepareFrame(size.width, size.height);
      frame.set(source);
      const { pixels, statuses } = await service.render(request, frame);
      use(pixels, statuses);
    });
    queue = run.catch(() => undefined);
    return run;
  }

  async function runPreview(ctx: WebGLContext, effects: AeEffect[], timing: AeFrameTiming, normalizedTime: number): Promise<void> {
    const size = { width: ctx.gl.drawingBufferWidth, height: ctx.gl.drawingBufferHeight };
    try {
      const length = size.width * size.height * 4;
      if (staging.length !== length) staging = new Uint8Array(length);
      readCanvasPixels(ctx, staging);
      await runFrame(effects, size, timing, staging, (pixels, statuses) => {
        if (previewEffects.length === 0 || ctx.disposed || ctx.gl.isContextLost()) return;
        setReport({ statuses, error: null });
        uploadAeResult(ctx, pixels, size.width, size.height);
        // An export owns the canvas until it restores the Preview itself.
        if (!renderBridge.isExportSessionActive() && drawAeResult(ctx)) publishProcessedCanvasFrame(normalizedTime);
      });
    } catch (error) {
      if (previewEffects.length > 0) {
        setReport({ statuses: [], error: error instanceof Error ? error.message : String(error) });
      }
      releaseAeEffectsPass(ctx);
    }
  }

  function finishPreview(): void {
    previewRun = null;
    if (!previewOutdated) return;
    previewOutdated = false;
    if (previewEffects.length > 0) requestRedraw();
  }

  return {
    service,
    getReport: () => report,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },

    /** Call right after the scene was drawn to the canvas. */
    preview(ctx: WebGLContext, config: AeEffectsConfig | undefined, timing: AeFrameTiming, normalizedTime: number): void {
      const wasActive = previewEffects.length > 0;
      previewEffects = getActiveAeEffects(config);
      if (previewEffects.length === 0) {
        if (!wasActive) return;
        setReport(EMPTY_REPORT);
        releaseAeEffectsPass(ctx);
        queue = queue
          .then(() => (previewEffects.length === 0 ? service.releaseFrame() : undefined))
          .catch(() => undefined);
        return;
      }
      if (!service.supported) return;
      if (previewRun) previewOutdated = true;
      else previewRun = runPreview(ctx, previewEffects, timing, normalizedTime).then(finishPreview);
      drawAeResult(ctx);
    },

    /**
     * Waits until the canvas shows the effects of the current settings. While
     * the timeline plays there is always a newer frame, so the second finished
     * one counts: it started after this call. True when it had to wait.
     */
    async settlePreview(): Promise<boolean> {
      if (previewEffects.length === 0) return false;
      assertSupported();
      let waited = false;
      for (let frame = 0; frame < 2 && previewRun; frame += 1) {
        waited = true;
        await previewRun;
      }
      if (report.error) throw new Error(report.error);
      assertApplied(previewEffects, report.statuses);
      return waited;
    },

    /** Applies the effects to the frame just drawn to the canvas. */
    async applyToCanvas(ctx: WebGLContext, config: AeEffectsConfig | undefined, timing: AeFrameTiming): Promise<void> {
      const effects = getActiveAeEffects(config);
      if (effects.length === 0) return;
      assertSupported();
      const size = { width: ctx.gl.drawingBufferWidth, height: ctx.gl.drawingBufferHeight };
      const source = new Uint8Array(size.width * size.height * 4);
      readCanvasPixels(ctx, source);
      await runFrame(effects, size, timing, source, (pixels, statuses) => {
        assertApplied(effects, statuses);
        if (ctx.disposed || ctx.gl.isContextLost()) throw new Error('The WebGL context was lost while After Effects effects ran.');
        uploadAeResult(ctx, pixels, size.width, size.height);
        if (!drawAeResult(ctx)) throw new Error('The canvas size changed while After Effects effects ran.');
      });
    },

    /** Applies the effects to a picture composed from tiles. */
    async applyToCanvas2D(canvas: HTMLCanvasElement, config: AeEffectsConfig | undefined, timing: AeFrameTiming): Promise<void> {
      const effects = getActiveAeEffects(config);
      if (effects.length === 0) return;
      assertSupported();
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Failed to read the composed frame.');
      const { width, height } = canvas;
      const image = context.getImageData(0, 0, width, height);
      flipRows(image.data, width * 4);
      const source = new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.length);
      await runFrame(effects, { width, height }, timing, source, (pixels, statuses) => {
        assertApplied(effects, statuses);
        image.data.set(pixels);
      });
      flipRows(image.data, width * 4);
      context.putImageData(image, 0, 0);
    },
  };
}

export type AeEffectsRuntime = ReturnType<typeof createAeEffectsRuntime>;

export const requestAeEffectsRedraw = (): void => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AE_EFFECTS_REDRAW_EVENT));
};

/**
 * `adapters/index.ts` installs the desktop service. Importing the adapters here
 * instead would close an import cycle through the export services.
 */
export let aeEffectsRuntime: AeEffectsRuntime = createAeEffectsRuntime(browserAeEffectsService, requestAeEffectsRedraw);

export function installAeEffectsService(service: AeEffectsService): void {
  aeEffectsRuntime = createAeEffectsRuntime(service, requestAeEffectsRedraw);
}
