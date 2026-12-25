import { renderBridge, type ExportSessionToken } from './renderBridge';
import { applyTimeRemap } from './timeRemap';
import { getAeExportTiming } from './aeEffectsRuntime';
import {
  canvas2dToPngBlob,
  needsTiledRender,
  renderTiledToCanvas2D,
} from './tileRender';
import { useGradientStore } from '../store/gradientStore';
import { getDatamoshVideoFieldOptions, isDatamoshVideoSourceActive } from '../types/datamosh';
import type { AnimationEasing } from '../types/animation';
import type { VideoExportFrameRenderer } from '../adapters/types';
import {
  beginExportFrameDiagnostics,
  recordExportCaptureDiagnostics,
} from './exportDiagnostics';
import {
  beginVideoMotionExport,
  prepareVideoMotionExportFrame,
} from './videoMotionRuntime';

export type ExportFrameResult = {
  blob: Blob;
  normalizedTime: number;
  renderTime: number;
};

export type RenderAndCaptureExportFrameOptions = {
  session: ExportSessionToken;
  canvas: HTMLCanvasElement;
  fullWidth: number;
  fullHeight: number;
  frameIndex: number;
  totalFrames: number;
  speed: number;
  duration: number;
  easing?: AnimationEasing;
  signal?: AbortSignal;
  onTileProgress?: (progress: number) => void;
  renderFrame?: VideoExportFrameRenderer;
};

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
}

export function calcExportNormalizedTime(frameIndex: number, totalFrames: number): number {
  if (totalFrames <= 1) return 0;
  // Composition samples [0, 1). Preview loop transport must not replace the
  // keyed animation's final interval with frame zero.
  return Math.max(0, Math.min(1, frameIndex / totalFrames));
}

export function calcExportRenderTime(
  normalizedTime: number,
  speed: number,
  duration: number,
  easing?: AnimationEasing,
): number {
  const remappedTime = applyTimeRemap(normalizedTime, duration, easing);
  return remappedTime * speed * duration;
}

export async function withExportSession<T>(
  signal: AbortSignal | undefined,
  work: (session: ExportSessionToken) => Promise<T>,
): Promise<T> {
  const restoreVideoMotion = beginVideoMotionExport();
  try {
    const session = await renderBridge.beginExportSession(signal);
    try {
      return await work(session);
    } finally {
      renderBridge.endExportSession(session);
    }
  } finally {
    restoreVideoMotion();
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('toBlob returned null'))),
      'image/png',
    );
  });
}

/**
 * Browser/Tauri が共有する原子的な1フレーム生成処理。
 * GPU完了からPNG capture完了まで同じrender sequenceを検証する。
 */
export async function renderAndCaptureExportFrame(
  options: RenderAndCaptureExportFrameOptions,
): Promise<ExportFrameResult> {
  const {
    session,
    canvas,
    fullWidth,
    fullHeight,
    frameIndex,
    totalFrames,
    speed,
    duration,
    easing,
    signal,
    onTileProgress,
    renderFrame,
  } = options;
  throwIfAborted(signal);

  const normalizedTime = calcExportNormalizedTime(frameIndex, totalFrames);
  const renderTime = calcExportRenderTime(normalizedTime, speed, duration, easing);
  const state = useGradientStore.getState();
  if (isDatamoshVideoSourceActive(state.datamosh)) {
    await prepareVideoMotionExportFrame(
      normalizedTime,
      duration,
      getDatamoshVideoFieldOptions(state.datamosh),
      signal,
    );
  }
  beginExportFrameDiagnostics(frameIndex, normalizedTime, renderTime);
  const aeTiming = getAeExportTiming(frameIndex, totalFrames, duration);
  let blob: Blob;

  if (renderFrame) {
    // The custom renderer owns the composition step. It first renders the
    // processed 2D frame and then maps that frame to the visible output
    // surface (for example the 3D cloth or cone canvas), so capture never falls back to the
    // source Canvas.
    const sequence = await renderFrame({
      session,
      time: renderTime,
      normalizedTime,
      aeTiming,
    });
    throwIfAborted(signal);
    recordExportCaptureDiagnostics('begin');
    blob = await canvasToPngBlob(canvas);
    renderBridge.assertExportFrameCurrent(session, sequence);
    recordExportCaptureDiagnostics('end');
  } else if (needsTiledRender(canvas, fullWidth, fullHeight)) {
    const outputCanvas = await renderTiledToCanvas2D({
      canvas,
      fullWidth,
      fullHeight,
      time: renderTime,
      normalizedTime,
      signal,
      onProgress: onTileProgress,
      exportSession: session,
      seamless: useGradientStore.getState().seamless,
      aeEffects: useGradientStore.getState().aeEffects,
      aeTiming,
    });
    throwIfAborted(signal);
    recordExportCaptureDiagnostics('begin');
    blob = await canvas2dToPngBlob(outputCanvas);
    recordExportCaptureDiagnostics('end');
  } else {
    const sequence = renderBridge.renderExportFrame(session, renderTime, normalizedTime);
    renderBridge.finishExportFrame(session, sequence);
    await renderBridge.applyExportAeEffects(session, sequence, aeTiming);
    throwIfAborted(signal);
    recordExportCaptureDiagnostics('begin');
    blob = await canvasToPngBlob(canvas);
    renderBridge.assertExportFrameCurrent(session, sequence);
    recordExportCaptureDiagnostics('end');
  }

  throwIfAborted(signal);
  return { blob, normalizedTime, renderTime };
}
