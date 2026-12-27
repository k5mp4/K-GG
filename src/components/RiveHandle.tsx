import { useLayoutEffect, useRef } from 'react';
import { createRiveControl, toArgb, type RiveControl } from '../lib/riveUi';
import { useRiveUi } from '../lib/useRiveUi';

interface RiveHandleProps {
  /** Color of the gradient at this point. */
  color: string;
  selected: boolean;
  /** Scale of the canvas on screen, so the handle stays sharp when zoomed in. */
  zoom: number;
}

/**
 * Draws the Handle/anchor artboard over its parent `.gradient-control-point`,
 * which keeps its position and all input. The parent's CSS look stays in the
 * default UI style and when the artboard is not available.
 */
export function RiveHandle({ color, selected, zoom }: RiveHandleProps) {
  const ui = useRiveUi('handles');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlRef = useRef<RiveControl | null>(null);
  const shownRef = useRef({ color, selected, zoom });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!ui || !canvas || !host) return;
    const shown = shownRef.current;
    let control: RiveControl | null = null;
    try {
      control = createRiveControl(ui, canvas, {
        artboard: 'Handle/anchor',
        stateMachine: 'HandleMachine',
        scale: shown.zoom,
        values: { color: toArgb(shown.color), isHovered: host.matches(':hover'), isSelected: shown.selected, isDragging: false },
      });
    } catch (error) {
      console.error('[rive] The handle could not be drawn.', error);
    }
    if (!control) return;
    const drawn = control;
    controlRef.current = drawn;
    canvas.style.width = `${drawn.width}px`;
    canvas.style.height = `${drawn.height}px`;
    host.dataset.riveDrawn = '';

    const listeners = new AbortController();
    const on = (target: EventTarget, type: string, handler: () => void) => target.addEventListener(type, handler, { signal: listeners.signal });
    let dragging = false;
    // A drag can end anywhere, so its end is read from the window.
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      drawn.set({ isDragging: false });
    };
    on(host, 'pointerenter', () => drawn.set({ isHovered: true }));
    on(host, 'pointerleave', () => drawn.set({ isHovered: false }));
    on(host, 'pointerdown', () => { dragging = true; drawn.set({ isDragging: true }); });
    on(window, 'pointerup', endDrag);
    on(window, 'pointercancel', endDrag);
    on(window, 'blur', endDrag);

    return () => {
      listeners.abort();
      delete host.dataset.riveDrawn;
      controlRef.current = null;
      drawn.dispose();
    };
  }, [ui]);

  useLayoutEffect(() => {
    const shown = shownRef.current;
    shownRef.current = { color, selected, zoom };
    if (shown.zoom !== zoom) controlRef.current?.resize(zoom);
    if (shown.color !== color || shown.selected !== selected) {
      controlRef.current?.set({ color: toArgb(color), isSelected: selected });
    }
  }, [color, selected, zoom]);

  if (!ui) return null;
  return <canvas ref={canvasRef} aria-hidden="true" data-rive-handle="" width={0} height={0} />;
}
