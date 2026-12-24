export type Position = readonly [number, number];
export type PositionPatch = readonly [number | undefined, number | undefined];

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/**
 * Tweeq's InputPosition adds pointer pixels to the value and grows Y downward,
 * so points are edited in percent from the top left: a drag then moves the
 * point in the same direction as the pointer. Values are shown on the 0.1%
 * step, because Tweeq marks a value between steps as invalid.
 */
export function positionToInput([x, y]: Position): [number, number] {
  return [round(x * 100, 1), round((1 - y) * 100, 1)];
}

/** Normalized values of the axes that differ from what the input showed. */
export function positionFromInput(shown: Position, next: Position): PositionPatch {
  return [
    Number.isFinite(next[0]) && next[0] !== shown[0] ? round(next[0] / 100, 6) : undefined,
    Number.isFinite(next[1]) && next[1] !== shown[1] ? round(1 - next[1] / 100, 6) : undefined,
  ];
}

export function applyPositionPatch([x, y]: Position, patch: PositionPatch): [number, number] {
  return [patch[0] ?? x, patch[1] ?? y];
}

/** Moves the selected points by one shared offset, stopping where the first of them reaches 0 or 1. */
export function moveSelectedPoints<T extends { x: number; y: number }>(
  points: readonly T[],
  selected: readonly number[],
  active: T,
  patch: PositionPatch,
): T[] {
  const offset = (axis: 'x' | 'y', target: number | undefined) => {
    if (target === undefined) return 0;
    const values = selected.map(index => points[index][axis]);
    return Math.max(-Math.min(...values), Math.min(1 - Math.max(...values), target - active[axis]));
  };
  const dx = offset('x', patch[0]);
  const dy = offset('y', patch[1]);
  return points.map((point, index) => (
    selected.includes(index) ? { ...point, x: point.x + dx, y: point.y + dy } : point
  ));
}
