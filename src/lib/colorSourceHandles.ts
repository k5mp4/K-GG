/**
 * Geometry and hit testing for the handles around one color source: a ring, its
 * arms, and an arc that appears on the ring near the pointer.
 *
 * Independent of React and of the renderer. Lengths are canvas pixels relative to
 * the center, `size` is the pixel length of radius 1, and angles are clockwise
 * screen degrees.
 */
export type SourceShape = {
  radius: number;
  rotation: number;
  softness: number;
  arms: { angle: number; length: number }[];
  armMode?: 'free' | 'uniform' | 'ellipse' | 'asymmetric';
};

export type SourceHandle =
  | { kind: 'arm'; index: number }
  | { kind: 'ring'; sector: number }
  | { kind: 'arc'; sector: number }
  /** One end of the arc. Both ends move together, so the arc stays symmetric. */
  | { kind: 'arcEnd'; sector: number; side: -1 | 1 };

type Offset = readonly [number, number];

/** Pointer distances in screen pixels. A handle is kept longer than it takes to catch it. */
export const HANDLE_ENTER = 11;
export const HANDLE_LEAVE = 16;
/** Kept free for the point itself. */
const CENTER = 12;
/** Degrees the pointer may pass a neighboring arm before the arc jumps over it. */
const SECTOR_SLACK = 10;
/** Pixels by which arms and arc ends win over the line they sit on. */
const TIP_PRIORITY = 5;
const KEEP_PRIORITY = 3;

const DEG = Math.PI / 180;
const wrap = (angle: number) => ((angle % 360) + 360) % 360;
/** Shortest signed difference in degrees. */
export const angleDelta = (from: number, to: number) => wrap(to - from + 180) - 180;
const angleOf = ([x, y]: Offset) => Math.atan2(y, x) / DEG;
export const polar = (angle: number, length: number): [number, number] => [
  Math.cos(angle * DEG) * length,
  Math.sin(angle * DEG) * length,
];

/** The space between arm `index` and the next arm clockwise. Stable while the source rotates. */
export function sourceSector(shape: SourceShape, index: number) {
  const start = shape.arms[index].angle;
  const gap = shape.arms.reduce(
    (best, arm, i) => (i === index ? best : Math.min(best, wrap(arm.angle - start))),
    360,
  );
  return { middle: wrap(shape.rotation + start + gap / 2), gap };
}

const ARC_MIN = 0.25;
const ARC_RANGE = 0.6;
const arcLimit = (gap: number) => Math.min(gap, 120) / 2;

/** Half the angle covered by the arc. A softer source has a longer arc. */
export function arcHalfAngle(shape: SourceShape, sector: number): number {
  return arcLimit(sourceSector(shape, sector).gap) * (ARC_MIN + ARC_RANGE * shape.softness);
}

export function sameHandle(a: SourceHandle | null, b: SourceHandle | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function sectorAt(shape: SourceShape, angle: number, previous: SourceHandle | null): number {
  const outside = (index: number) => {
    const { middle, gap } = sourceSector(shape, index);
    return gap > 0 ? Math.abs(angleDelta(middle, angle)) - gap / 2 : Infinity;
  };
  if (previous && previous.kind !== 'arm' && outside(previous.sector) < SECTOR_SLACK) return previous.sector;
  return shape.arms.reduce((best, _, i) => (outside(i) < outside(best) ? i : best), 0);
}

export function resolveSourceHandle(
  shape: SourceShape,
  size: number,
  pointer: Offset,
  previous: SourceHandle | null,
  /** Screen pixels to canvas pixels: 1 / zoom, larger for touch. */
  scale = 1,
): SourceHandle | null {
  const ring = shape.radius * size;
  const distance = Math.hypot(...pointer);
  if (distance < Math.min(CENTER * scale, ring / 3)) return null;
  const angle = angleOf(pointer);
  const sector = sectorAt(shape, angle, previous);
  const { middle } = sourceSector(shape, sector);
  const half = arcHalfAngle(shape, sector);
  const to = ([x, y]: Offset) => Math.hypot(pointer[0] - x, pointer[1] - y);
  const tip = TIP_PRIORITY * scale;
  const onArc = Math.abs(angleDelta(middle, angle)) <= half;
  const candidates: [SourceHandle, number, number][] = [
    ...shape.arms.map((arm, index): [SourceHandle, number, number] => [
      { kind: 'arm', index }, to(polar(arm.angle + shape.rotation, ring * arm.length)), tip,
    ]),
    ...([-1, 1] as const).map((side): [SourceHandle, number, number] => [
      { kind: 'arcEnd', sector, side }, to(polar(middle + side * half, ring)), tip,
    ]),
    [{ kind: onArc ? 'arc' : 'ring', sector }, Math.abs(distance - ring), 0],
  ];
  let result: SourceHandle | null = null;
  let best = Infinity;
  for (const [handle, d, priority] of candidates) {
    const kept = sameHandle(handle, previous);
    if (d > (kept ? HANDLE_LEAVE : HANDLE_ENTER) * scale) continue;
    const score = d - priority - (kept ? KEEP_PRIORITY * scale : 0);
    if (score < best) {
      best = score;
      result = handle;
    }
  }
  return result;
}

/**
 * Turns one arm to `angle` and `length`. Linked arms follow relatively, so a
 * shape that no longer matches its mode does not jump when a drag starts.
 */
export function dragSourceArm(shape: SourceShape, index: number, angle: number, length: number): SourceShape['arms'] {
  const mode = shape.armMode ?? 'free';
  const turn = angle - shape.arms[index].angle;
  const ratio = length / shape.arms[index].length;
  return shape.arms.map((arm, i) => {
    if (i === index) return { angle: angle % 360, length };
    if (mode === 'free') return arm;
    const linked = mode === 'uniform' || (mode === 'ellipse' && (i - index) % 2 === 0);
    return { angle: (arm.angle + turn) % 360, length: linked ? arm.length * ratio : arm.length };
  });
}

/** Brings the arms into the form a link mode promises. Used when the mode is chosen, not while dragging. */
export function regularizeArms(shape: SourceShape, mode: NonNullable<SourceShape['armMode']>): SourceShape['arms'] {
  if (mode === 'free') return shape.arms;
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const lengths = shape.arms.map(arm => arm.length);
  return shape.arms.map((arm, i) => ({
    angle: (shape.arms[0].angle + i * 90) % 360,
    length: mode === 'uniform' ? mean(lengths)
      : mode === 'ellipse' ? mean(lengths.filter((_, j) => (j - i) % 2 === 0))
      : arm.length,
  }));
}

export type SourceDragOptions = {
  /** Move only this arm, whatever the link mode is. */
  independent?: boolean;
  /** Arms: scale all of them together. Rotation: steps of 15 degrees. */
  constrain?: boolean;
};

/** Every value changes by how far the pointer moved, so grabbing a handle off-center changes nothing. */
export function dragSourceHandle(
  shape: SourceShape,
  handle: SourceHandle,
  size: number,
  from: Offset,
  to: Offset,
  { independent = false, constrain = false }: SourceDragOptions = {},
): Partial<SourceShape> {
  const turn = angleDelta(angleOf(from), angleOf(to));
  if (handle.kind === 'ring') {
    const grow = (Math.hypot(...to) - Math.hypot(...from)) / size;
    return { radius: Math.max(0.04, Math.min(2, shape.radius + grow)) };
  }
  if (handle.kind === 'arc') {
    const rotation = shape.rotation + turn;
    return { rotation: angleDelta(0, constrain ? Math.round(rotation / 15) * 15 : rotation) };
  }
  if (handle.kind === 'arcEnd') {
    const limit = arcLimit(sourceSector(shape, handle.sector).gap);
    const half = arcHalfAngle(shape, handle.sector) + handle.side * turn;
    return limit > 0 ? { softness: Math.max(0, Math.min(1, (half / limit - ARC_MIN) / ARC_RANGE)) } : {};
  }
  // Measured from the tip: the pointer offset at the start stays the same throughout.
  const arm = shape.arms[handle.index];
  const reach = shape.radius * size;
  const [x, y] = polar(arm.angle + shape.rotation, reach * arm.length);
  const next: Offset = [x + to[0] - from[0], y + to[1] - from[1]];
  const armMode = independent ? 'free' : constrain ? 'uniform' : shape.armMode;
  const length = Math.max(0.08, Math.min(3, Math.hypot(...next) / reach));
  const angle = arm.angle + angleDelta(arm.angle, angleOf(next) - shape.rotation);
  return { arms: dragSourceArm({ ...shape, armMode }, handle.index, angle, length) };
}
