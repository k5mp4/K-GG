export type CanvasSize = readonly [number, number];

export const CANVAS_SIZE_MIN = 1;
export const CANVAS_SIZE_MAX = 15000;

/** Whole pixels within the supported range; a value that is not a number keeps the previous one. */
export function normalizeCanvasSize(next: CanvasSize, previous: CanvasSize): CanvasSize {
  const axis = (value: number, fallback: number) => (
    Number.isFinite(value) ? Math.max(CANVAS_SIZE_MIN, Math.min(CANVAS_SIZE_MAX, Math.round(value))) : fallback
  );
  return [axis(next[0], previous[0]), axis(next[1], previous[1])];
}
