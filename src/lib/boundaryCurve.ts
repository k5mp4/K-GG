import type { Vec2Tuple } from '../types/gradient';

/**
 * Boundary curves for Freeform.
 *
 * Color points decide *which* colors exist and roughly where; a boundary curve
 * decides *where they are kept apart* and how sharply. The curve is a double
 * layer: each pixel gets a side value in -1..1 from the angle under which it sees
 * the curve (the generalized winding number), faded to 0 on the curve itself
 * over `softness`. A color point reaches a pixel at full strength when both are
 * on the same side and is attenuated otherwise.
 *
 * The side value is continuous everywhere, including around free ends and self
 * intersections, so neither dragging a curve nor pushing a color point across it
 * makes the picture jump.
 */
export type BoundaryCurve = {
  /** Cubic Bezier in UV space (origin bottom-left): start, control, control, end. */
  points: [Vec2Tuple, Vec2Tuple, Vec2Tuple, Vec2Tuple];
  /** Transition half width at the start and the end, relative to the short side. */
  softness: [number, number];
  /** 0 = no separation, 1 = colors do not cross the curve. */
  strength: number;
  /** Continue both ends straight to infinity, so the curve divides the whole canvas. */
  extend: boolean;
};

export const MAX_BOUNDARY_CURVES = 3;
export const BOUNDARY_SEGMENTS = 24;
/** Curve samples plus one far point per end. */
export const BOUNDARY_VERTICES = BOUNDARY_SEGMENTS + 3;
/** The field texture has 1024 texels, so a sharper edge would show its grid. */
export const MIN_BOUNDARY_SOFTNESS = 0.004;
export const MAX_BOUNDARY_SOFTNESS = 0.6;
/** Straight continuation of an end, in short sides. Far enough to look infinite. */
const EXTENSION = 200;

/** Half the logarithm of the largest attenuation: 1/1000 across the curve. */
const SEPARATION = Math.log(1000) / 2;

const COORDINATE_MIN = -1;
const COORDINATE_MAX = 2;

export function defaultBoundaryCurve(index = 0): BoundaryCurve {
  const shift = index * 0.14;
  return {
    points: [[0.42 + shift, 0.92], [0.24 + shift, 0.6], [0.76 + shift, 0.4], [0.58 + shift, 0.08]],
    softness: [0.16, 0.16],
    strength: 1,
    extend: true,
  };
}

export function normalizeBoundaryCurves(value: unknown): BoundaryCurve[] {
  if (!Array.isArray(value)) return [];
  const finite = (n: unknown, fallback: number, min: number, max: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  return value.slice(0, MAX_BOUNDARY_CURVES).flatMap((source, index) => {
    if (typeof source !== 'object' || source === null) return [];
    const fallback = defaultBoundaryCurve(index);
    const curve = source as Partial<Record<keyof BoundaryCurve, unknown>>;
    const points = Array.isArray(curve.points) ? curve.points : [];
    const softness = Array.isArray(curve.softness) ? curve.softness : [];
    return [{
      points: fallback.points.map((p, i) => p.map((v, axis) =>
        finite(points[i]?.[axis], v, COORDINATE_MIN, COORDINATE_MAX))) as BoundaryCurve['points'],
      softness: fallback.softness.map((v, i) =>
        finite(softness[i], v, MIN_BOUNDARY_SOFTNESS, MAX_BOUNDARY_SOFTNESS)) as BoundaryCurve['softness'],
      strength: finite(curve.strength, 1, 0, 1),
      extend: curve.extend !== false,
    }];
  });
}

export function boundaryPoint(points: BoundaryCurve['points'], t: number): Vec2Tuple {
  const m = 1 - t;
  const [a, b, c, d] = points;
  return [0, 1].map(k =>
    m * m * m * a[k] + 3 * m * m * t * b[k] + 3 * m * t * t * c[k] + t * t * t * d[k]) as Vec2Tuple;
}

/**
 * Polyline in units of the short side, as [x, y, ...]. The first and last
 * vertices are the far ends, or repeat the curve ends when `extend` is off.
 */
export function flattenBoundary(curve: BoundaryCurve, width: number, height: number): Float32Array {
  const size = Math.min(width, height);
  const sx = width / size;
  const sy = height / size;
  const out = new Float32Array(BOUNDARY_VERTICES * 2);
  for (let i = 0; i <= BOUNDARY_SEGMENTS; i++) {
    const [x, y] = boundaryPoint(curve.points, i / BOUNDARY_SEGMENTS);
    out[(i + 1) * 2] = x * sx;
    out[(i + 1) * 2 + 1] = y * sy;
  }
  const extend = (target: number, end: number, others: readonly number[]) => {
    const ex = curve.points[end][0] * sx;
    const ey = curve.points[end][1] * sy;
    let dx = 0, dy = 0;
    // Skip control points that coincide with the end.
    for (const other of others) {
      dx = ex - curve.points[other][0] * sx;
      dy = ey - curve.points[other][1] * sy;
      if (Math.hypot(dx, dy) > 1e-4) break;
    }
    const length = Math.hypot(dx, dy);
    const reach = curve.extend && length > 1e-4 ? EXTENSION / length : 0;
    out[target * 2] = ex + dx * reach;
    out[target * 2 + 1] = ey + dy * reach;
  };
  extend(0, 0, [1, 2, 3]);
  extend(BOUNDARY_VERTICES - 1, 3, [2, 1, 0]);
  return out;
}

/** Side value of one location (short-side units). Mirrors `boundarySide` in {@link BOUNDARY_GLSL}. */
export function boundarySide(vertices: Float32Array, softness: readonly [number, number], x: number, y: number): number {
  let angle = 0;
  // Closest in units of the local width. The nearest point itself switches between
  // two branches of the curve, where the width may differ; this ratio does not jump.
  let best = Infinity;
  for (let i = 0; i < BOUNDARY_VERTICES - 1; i++) {
    const ax = vertices[i * 2] - x, ay = vertices[i * 2 + 1] - y;
    const bx = vertices[i * 2 + 2] - x, by = vertices[i * 2 + 3] - y;
    angle += Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    const ex = bx - ax, ey = by - ay;
    const length2 = ex * ex + ey * ey;
    const t = Math.max(0, Math.min(1, length2 > 0 ? -(ax * ex + ay * ey) / length2 : 0));
    const dx = ax + ex * t, dy = ay + ey * t;
    const along = Math.max(0, Math.min(1, (i - 1 + t) / BOUNDARY_SEGMENTS));
    const width = softness[0] + (softness[1] - softness[0]) * along;
    best = Math.min(best, (dx * dx + dy * dy) / (width * width));
  }
  const near = Math.min(1, Math.sqrt(best));
  return Math.max(-1, Math.min(1, angle / Math.PI)) * near * (1.5 - 0.5 * near * near);
}

/**
 * Weight factor for a color point whose side is `pointSide`, seen from a pixel
 * whose side is `side`. Exponential, because the colors depend on the ratios of
 * the weights: equal steps of the side then change the mix evenly, also while a
 * point is dragged across the curve and all points end up on one side.
 */
export function boundaryFactor(pointSide: number, side: number, strength: number): number {
  return Math.exp(-SEPARATION * strength * (1 - pointSide * side));
}

export type PreparedBoundary = {
  vertices: Float32Array;
  softness: [number, number];
  strength: number;
  /** Side value of every color point. */
  pointSides: number[];
};

/**
 * Side of a color point. Points use a fixed narrow band rather than the visible
 * softness; otherwise a wide transition would also weaken points well inside.
 */
export function prepareBoundaries(
  curves: BoundaryCurve[],
  points: readonly { x: number; y: number }[],
  width: number,
  height: number,
): PreparedBoundary[] {
  const size = Math.min(width, height);
  return curves.map(curve => {
    const vertices = flattenBoundary(curve, width, height);
    return {
      vertices,
      softness: curve.softness,
      strength: curve.strength,
      pointSides: points.map(p => boundarySide(vertices, [0.03, 0.03], (p.x * width) / size, (p.y * height) / size)),
    };
  });
}

export const BOUNDARY_GLSL = `
uniform vec2 u_curve[${BOUNDARY_VERTICES * MAX_BOUNDARY_CURVES}];
uniform vec4 u_curveInfo[${MAX_BOUNDARY_CURVES}]; // softness start, softness end, strength, 0
uniform int u_curveCount;
float boundaryFactor(float pointSide, float side, float strength) {
  return exp(-${SEPARATION} * strength * (1.0 - pointSide * side));
}
float boundarySide(int curve, vec2 p) {
  int first = curve * ${BOUNDARY_VERTICES};
  float angle = 0.0, best = 1e20;
  vec2 a = u_curve[first] - p;
  for (int i = 0; i < ${BOUNDARY_VERTICES - 1}; i++) {
    vec2 b = u_curve[first + i + 1] - p;
    float c = a.x * b.y - a.y * b.x, d = dot(a, b);
    if (c != 0.0 || d != 0.0) angle += atan(c, d);
    vec2 e = b - a;
    float l = dot(e, e);
    float t = l > 0.0 ? clamp(-dot(a, e) / l, 0.0, 1.0) : 0.0;
    vec2 q = a + e * t;
    float width = mix(u_curveInfo[curve].x, u_curveInfo[curve].y, clamp((float(i) - 1.0 + t) / ${BOUNDARY_SEGMENTS}.0, 0.0, 1.0));
    best = min(best, dot(q, q) / (width * width));
    a = b;
  }
  float near = min(1.0, sqrt(best));
  return clamp(angle / 3.14159265359, -1.0, 1.0) * near * (1.5 - 0.5 * near * near);
}`;

/** Transition half width at `t`, relative to the short side. */
export function boundaryWidth(curve: BoundaryCurve, t: number): number {
  return curve.softness[0] + (curve.softness[1] - curve.softness[0]) * t;
}

/** Unit normal at `t` in screen pixels (y down). */
export function boundaryNormal(points: BoundaryCurve['points'], t: number, width: number, height: number): Vec2Tuple {
  const a = boundaryPoint(points, Math.max(0, t - 0.01));
  const b = boundaryPoint(points, Math.min(1, t + 0.01));
  const dx = (b[0] - a[0]) * width;
  const dy = (a[1] - b[1]) * height;
  const length = Math.hypot(dx, dy);
  return length > 1e-6 ? [-dy / length, dx / length] : [1, 0];
}

/** Sets the softness of one end so that the transition at `t` has the given half width. */
export function setBoundaryWidth(curve: BoundaryCurve, end: 0 | 1, t: number, value: number): BoundaryCurve {
  const share = end ? t : 1 - t;
  const softness: [number, number] = [...curve.softness];
  const next = (value - softness[1 - end] * (1 - share)) / share;
  softness[end] = Math.max(MIN_BOUNDARY_SOFTNESS, Math.min(MAX_BOUNDARY_SOFTNESS, next));
  return { ...curve, softness };
}

/** Moves some control points together and stops at the coordinate range without deforming the curve. */
export function moveBoundary(curve: BoundaryCurve, indices: readonly number[], dx: number, dy: number): BoundaryCurve {
  const shift = [dx, dy].map((delta, axis) => {
    const values = indices.map(i => curve.points[i][axis]);
    return Math.max(COORDINATE_MIN - Math.min(...values), Math.min(COORDINATE_MAX - Math.max(...values), delta));
  });
  return {
    ...curve,
    points: curve.points.map((p, i) => (indices.includes(i) ? [p[0] + shift[0], p[1] + shift[1]] : p)) as BoundaryCurve['points'],
  };
}
