import type { KeyboardEvent, PointerEvent } from 'react';
import { useDiffuseCompareStore } from './diffuseCompareStore';

const LABEL = 'pointer-events-none absolute bottom-2 whitespace-nowrap bg-k-bg/90 px-2 py-1 text-[10px] text-k-text';

/** Left of the divider: the current Noise Linked Diffuse. Right: the canvas below, with the edited settings. */
export function DiffuseCompareOverlay({ width, height }: { width: number; height: number }) {
  const enabled = useDiffuseCompareStore(state => state.enabled);
  const split = useDiffuseCompareStore(state => state.split);
  const setTarget = useDiffuseCompareStore(state => state.setTarget);
  if (!enabled) return null;
  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: 2 }} data-testid="diffuse-compare">
      <canvas
        ref={setTarget}
        width={width}
        height={height}
        className="absolute inset-0 h-full w-full"
        style={{ clipPath: `inset(0 ${(1 - split) * 100}% 0 0)` }}
      />
      <span className={`${LABEL} left-2`}>Noise Linked</span>
      <span className={`${LABEL} right-2`}>Current</span>
    </div>
  );
}

/** Sits above the gradient guides, and leaves the top and bottom edges free for their handles. */
export function DiffuseCompareDivider() {
  const enabled = useDiffuseCompareStore(state => state.enabled);
  const split = useDiffuseCompareStore(state => state.split);
  const setSplit = useDiffuseCompareStore(state => state.setSplit);
  if (!enabled) return null;

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId);
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const bounds = event.currentTarget.parentElement!.getBoundingClientRect();
    setSplit((event.clientX - bounds.left) / bounds.width);
  };
  const nudge = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowLeft' ? -0.02 : event.key === 'ArrowRight' ? 0.02 : 0;
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    setSplit(split + step);
  };

  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: 21 }} data-viewport-ui>
      <div
        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-k-text shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
        style={{ left: `${split * 100}%` }}
      />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Diffuse comparison divider"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split * 100)}
        className="pointer-events-auto absolute inset-y-8 flex w-5 -translate-x-1/2 cursor-ew-resize touch-none items-center justify-center"
        style={{ left: `${split * 100}%` }}
        onPointerDown={drag}
        onPointerMove={drag}
        onKeyDown={nudge}
      >
        <div className="h-10 w-2.5 border border-k-bg bg-k-text" />
      </div>
    </div>
  );
}
