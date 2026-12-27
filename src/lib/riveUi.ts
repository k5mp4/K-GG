import type { RuntimeLoader } from '@rive-app/canvas-lite';
import wasmUrl from '@rive-app/canvas-lite/rive.wasm?url&no-inline';
// See the README files in rive/. An inlined data: URL would be blocked by the desktop CSP.
import controlsUrl from '../assets/rive/kgg-ui-controls.riv?url&no-inline';
import iconsUrl from '../assets/rive/kgg-ui-icons.riv?url&no-inline';
import handlesUrl from '../assets/rive/kgg-ui-handles.riv?url&no-inline';

type Runtime = Awaited<ReturnType<typeof RuntimeLoader.awaitInstance>>;
type File = Awaited<ReturnType<Runtime['load']>>;
type RiveFileName = 'controls' | 'icons' | 'handles';

/** A loaded file together with the runtime that reads it. */
export interface RiveUi {
  runtime: Runtime;
  file: File;
}

const FILE_URLS: Record<RiveFileName, string> = { controls: controlsUrl, icons: iconsUrl, handles: handlesUrl };
const loaded: Partial<Record<RiveFileName, RiveUi>> = {};
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Loads the runtime and all files once. Until then, or for a file that fails, the UI keeps its CSS and SVG look. */
export function loadRiveUi(): Promise<void> {
  loading ??= (async () => {
    try {
      const { RuntimeLoader } = await import('@rive-app/canvas-lite');
      // Both default to a CDN; K-GG only runs the bundled file.
      RuntimeLoader.setWasmUrl(wasmUrl);
      RuntimeLoader.setWasmFallbackUrl(null);
      const runtime = await RuntimeLoader.awaitInstance();
      await Promise.all((Object.keys(FILE_URLS) as RiveFileName[]).map(async name => {
        try {
          const response = await fetch(FILE_URLS[name]);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const file = await runtime.load(new Uint8Array(await response.arrayBuffer()), undefined, false);
          if (!file) throw new Error('The file could not be read');
          loaded[name] = { runtime, file };
          listeners.forEach(listener => listener());
        } catch (error) {
          console.warn(`[rive] The ${name} file is not used.`, error);
        }
      }));
    } catch (error) {
      console.warn('[rive] The UI keeps its CSS and SVG look.', error);
    }
  })();
  return loading;
}

export const getRiveControls = () => loaded.controls ?? null;
export const getRiveIcons = () => loaded.icons ?? null;
export const getRiveHandles = () => loaded.handles ?? null;

export function subscribeRiveUi(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

let probe: CanvasRenderingContext2D | null = null;
const colors = new Map<string, number>();

/** Converts any computed CSS color to 0xAARRGGBB. */
export function toArgb(color: string): number {
  let argb = colors.get(color);
  if (argb === undefined) {
    probe ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = color;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
    argb = ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
    colors.set(color, argb);
  }
  return argb;
}

/** View model values: booleans, and colors as 0xAARRGGBB. */
export type RiveValues = Record<string, boolean | number>;

export interface RiveControlOptions {
  artboard: string;
  stateMachine: string;
  /** CSS pixels per artboard unit. */
  scale: number;
  values: RiveValues;
}

export interface RiveControl {
  /** Artboard size in artboard units. */
  readonly width: number;
  readonly height: number;
  /** Writes view model properties and animates to the new state. */
  set(values: RiveValues): void;
  /** Fires a view model trigger. Skipped when reduced motion is on, because it only plays an animation. */
  fire(name: string): void;
  resize(scale: number): void;
  dispose(): void;
}

/**
 * Runs one artboard on a canvas, or returns null when the file has no such artboard.
 * Frames are only requested while the state machine is moving.
 */
export function createRiveControl({ runtime, file }: RiveUi, canvas: HTMLCanvasElement, options: RiveControlOptions): RiveControl | null {
  const artboard = file.artboardByName(options.artboard);
  if (!artboard) return null;
  const machine = new runtime.StateMachineInstance(artboard.stateMachineByName(options.stateMachine), artboard);
  const model = file.defaultArtboardViewModel(artboard).instance();
  const renderer = runtime.makeRenderer(canvas);
  const { minX, minY, maxX, maxY } = artboard.bounds;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let scale = options.scale;
  let frame = 0;
  let last: number | null = null;

  const write = (values: RiveValues) => {
    for (const [name, value] of Object.entries(values)) {
      if (typeof value === 'boolean') model.boolean(name).value = value;
      else model.color(name).value = value;
    }
  };

  const draw = () => {
    const ratio = window.devicePixelRatio * scale;
    const width = Math.round((maxX - minX) * ratio);
    const height = Math.round((maxY - minY) * ratio);
    if (!width || !height) return;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    renderer.clear();
    renderer.save();
    renderer.align(runtime.Fit.contain, runtime.Alignment.center, { minX: 0, minY: 0, maxX: width, maxY: height }, artboard.bounds);
    artboard.draw(renderer);
    renderer.restore();
    renderer.flush();
    runtime.resolveAnimationFrame();
  };

  /** Jumps past every transition: one step enters it, the next ones finish and leave it. */
  const settle = () => {
    for (let i = 0; i < 4; i++) machine.advanceAndApply(i === 0 ? 0 : 1);
    draw();
  };

  const tick = (now: number) => {
    // The first frame applies the new values without skipping any of the animation.
    const first = last === null;
    const seconds = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
    last = now;
    const moving = machine.advanceAndApply(seconds);
    draw();
    frame = moving || first ? requestAnimationFrame(tick) : 0;
  };

  const animate = () => {
    if (reducedMotion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      settle();
    } else if (!frame) {
      last = null;
      frame = requestAnimationFrame(tick);
    }
  };

  machine.bindViewModelInstance(model);
  write(options.values);
  settle();

  return {
    width: maxX - minX,
    height: maxY - minY,
    set(values) {
      write(values);
      animate();
    },
    fire(name) {
      if (reducedMotion.matches) return;
      model.trigger(name).trigger();
      animate();
    },
    resize(next) {
      if (next === scale) return;
      scale = next;
      draw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      renderer.delete();
      machine.delete();
      artboard.delete();
      model.unref();
    },
  };
}
