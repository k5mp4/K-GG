import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createRiveControl, getRiveIcons, subscribeRiveUi, type RiveControl } from '../lib/riveUi';

/** Room around the artwork in every icon artboard, in artboard units. */
const MARGIN = 6;

let probe: CanvasRenderingContext2D | null = null;
const colors = new Map<string, number>();

/** Converts any computed CSS color to 0xAARRGGBB. */
function toArgb(color: string): number {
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

interface RiveIconProps {
  /** Artboard name in kgg-ui-icons.riv, such as "Icon/undo". */
  artboard: string;
  active?: boolean;
}

/**
 * Draws an icon artboard over its parent element, which holds the SVG fallback.
 * The fallback stays when the file has no artboard of this name, or when the
 * icon is not part of something clickable. Hover, press and click are read from
 * the surrounding [data-icon-host] or button; the color follows the parent's
 * text color. The parent needs the `rive-icon` class.
 */
export function RiveIcon({ artboard, active = false }: RiveIconProps) {
  const ui = useSyncExternalStore(subscribeRiveUi, getRiveIcons, getRiveIcons);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlRef = useRef<RiveControl | null>(null);
  const activeRef = useRef(active);
  const shownRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    const host = parent?.querySelector('button') ?? parent?.closest('[data-icon-host]') ?? parent?.closest('button, [role="button"]');
    if (!ui || !canvas || !parent || !host) return;
    // ShuffleButton puts the canvas beside its button instead of inside it.
    const colored = parent.contains(host) ? host : parent;
    const color = () => toArgb(getComputedStyle(colored).color);
    const enabled = () => !host.matches(':disabled, [aria-disabled="true"]');
    let control: RiveControl | null = null;
    try {
      control = createRiveControl(ui, canvas, {
        artboard,
        stateMachine: 'IconMachine',
        scale: 0,
        values: { color: color(), isHovered: enabled() && host.matches(':hover'), isPressed: false, isActive: activeRef.current },
      });
    } catch (error) {
      console.error(`[rive] ${artboard} could not be drawn.`, error);
    }
    if (!control) return;
    const drawn = control;
    controlRef.current = drawn;
    parent.dataset.riveDrawn = '';

    const size = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const scale = Math.min(width / (drawn.width - MARGIN * 2), height / (drawn.height - MARGIN * 2));
      canvas.style.width = `${drawn.width * scale}px`;
      canvas.style.height = `${drawn.height * scale}px`;
      drawn.resize(scale);
    });
    size.observe(parent);

    const listeners = new AbortController();
    const on = (target: Element, type: string, handler: () => void) => target.addEventListener(type, handler, { signal: listeners.signal });
    on(host, 'pointerenter', () => { if (enabled()) drawn.set({ isHovered: true }); });
    on(host, 'pointerleave', () => drawn.set({ isHovered: false, isPressed: false }));
    on(host, 'pointercancel', () => drawn.set({ isHovered: false, isPressed: false }));
    on(host, 'pointerdown', () => { if (enabled()) drawn.set({ isPressed: true }); });
    on(host, 'pointerup', () => drawn.set({ isPressed: false }));
    on(host, 'click', () => drawn.fire('action'));
    // `rive-icon` has a 1ms color transition, so these fire whenever the inherited color changes.
    let shownColor = color();
    const updateColor = () => {
      const next = color();
      if (next === shownColor) return;
      shownColor = next;
      drawn.set({ color: next });
    };
    on(colored, 'transitionrun', updateColor);
    on(colored, 'transitionend', updateColor);

    // Replacing one icon with another, such as play with pause, plays the new one in.
    if (shownRef.current !== null && shownRef.current !== artboard) drawn.fire('action');
    shownRef.current = artboard;

    return () => {
      listeners.abort();
      size.disconnect();
      delete parent.dataset.riveDrawn;
      controlRef.current = null;
      drawn.dispose();
    };
  }, [ui, artboard]);

  useLayoutEffect(() => {
    if (activeRef.current === active) return;
    activeRef.current = active;
    controlRef.current?.set({ isActive: active });
  }, [active]);

  if (!ui) return null;
  return <canvas ref={canvasRef} aria-hidden="true" data-rive-icon={artboard} width={0} height={0} />;
}
