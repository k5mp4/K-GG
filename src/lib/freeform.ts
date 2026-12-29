import { boundaryFactor, boundarySide, normalizeBoundaryCurves, prepareBoundaries } from './boundaryCurve';

export const MAX_POINTS = 12;
export const armModes = ['free', 'uniform', 'ellipse', 'asymmetric'] as const;
export const blendModes = ['smooth', 'gaussian', 'sharp'] as const;
export type FreePoint = {
  blend?: (typeof blendModes)[number];
  armMode?: (typeof armModes)[number];
  drift?: number;
  pulse?: number;
  morph?: number;
  cycles?: number;
  rampPosition: number;
  x: number;
  y: number;
  color: string;
  radius: number;
  rotation: number;
  strength: number;
  softness: number;
  opacity: number;
  arms: { angle: number; length: number }[];
};

export function point(x: number, y: number, color: string, rampPosition = x): FreePoint {
  return {
    rampPosition,
    x,
    y,
    color,
    radius: 0.28,
    rotation: 0,
    strength: 1,
    softness: 0.5,
    opacity: 1,
    arms: [0, 90, 180, 270].map((angle) => ({ angle, length: 0.45 })),
  };
}

export function fourCornerPoints(anchors: readonly (readonly [number, number])[]): FreePoint[] {
  return anchors.map(([x, y], i) => ({ ...point(x, y, '#ffffff', i / 3), radius: 1 }));
}

const defaults = [
  point(0.2, 0.36, '#193e38', 0),
  point(0.49, 0.55, '#98b867', 1 / 3),
  point(0.72, 0.8, '#f1e8d7', 1),
  point(0.65, 0.18, '#c4ac89', 2 / 3),
];

export function normalizeFreeform(value: unknown): FreePoint[] {
  if (!Array.isArray(value) || !value.length)
    return defaults.map((p) => point(p.x, p.y, p.color, p.rampPosition));
  const limit = (n: number, fallback: number, min = 0, max = 1) =>
    Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  return Array.from(value.slice(0, MAX_POINTS), (p, i) => {
    const d = defaults[i % defaults.length];
    return {
      ...(blendModes.includes(p?.blend) ? { blend: p.blend } : {}),
      ...(armModes.includes(p?.armMode) ? { armMode: p.armMode } : {}),
      ...(p?.drift ? { drift: limit(p.drift, 0, 0, 0.5) } : {}),
      ...(p?.pulse ? { pulse: limit(p.pulse, 0) } : {}),
      ...(p?.morph ? { morph: limit(p.morph, 0) } : {}),
      ...(p?.cycles ? { cycles: Math.round(limit(p.cycles, 1, 1, 8)) } : {}),
      rampPosition: limit(p?.rampPosition, i / Math.max(1, Math.min(value.length, MAX_POINTS) - 1)),
      x: limit(p?.x, d.x),
      y: limit(p?.y, d.y),
      color: typeof p?.color === 'string' && /^#[a-f0-9]{6}$/i.test(p.color) ? p.color : d.color,
      radius: limit(p?.radius, d.radius, 0.04, 2),
      rotation: limit(p?.rotation, 0, -360, 360),
      strength: limit(p?.strength, 1, 0.01, 4),
      softness: limit(p?.softness, 0.5),
      opacity: limit(p?.opacity, 1),
      arms: d.arms.map((a, j) => ({
        angle: limit(p?.arms?.[j]?.angle, a.angle, -360, 360),
        length: limit(p?.arms?.[j]?.length, a.length, 0.08, 3),
      })),
    };
  });
}

export function sampleFreePoints(value: unknown, ramp: Uint8Array) {
  return normalizeFreeform(value).map((p) => {
    const offset = 4 * Math.round(p.rampPosition * (ramp.length / 4 - 1));
    const color = '#' + [0, 1, 2].map((i) => ramp[offset + i].toString(16).padStart(2, '0')).join('');
    return { ...p, color, opacity: (p.opacity * ramp[offset + 3]) / 255 };
  });
}

// Five vec4s per point. Directions use clockwise screen angles.
export function packPoints(value: unknown) {
  return new Float32Array(
    normalizeFreeform(value).flatMap((p) => [
      p.x,
      p.y,
      p.radius,
      p.strength,
      ...[1, 3, 5].map((k) => parseInt(p.color.slice(k, k + 2), 16) / 255),
      p.opacity,
      ...p.arms.flatMap((a) => {
        const angle = ((a.angle + p.rotation) * Math.PI) / 180;
        const scale = a.length / 0.45;
        return [Math.cos(angle) * scale, Math.sin(angle) * scale];
      }),
      p.softness,
      blendModes.indexOf(p.blend ?? 'smooth'),
      0,
      0,
    ]),
  );
}

// Match sampleFreeform in gradient.frag.glsl (and colorFieldRenderer.ts with
// boundary curves) for the 2D fallback.
export function freeformField(value: unknown, w: number, h: number, edges?: unknown) {
  const data = packPoints(value);
  const boundaries = prepareBoundaries(normalizeBoundaryCurves(edges), normalizeFreeform(value), w, h);
  const size = Math.min(w, h);
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0,
        total = 0;
      const sides = boundaries.map((c) =>
        boundarySide(c.vertices, c.softness, (x + 0.5) / size, (y + 0.5) / size),
      );
      for (let i = 0; i < data.length; i += 20) {
        const dx = x + 0.5 - data[i] * w,
          dy = data[i + 1] * h - y - 0.5;
        const dist = dx * dx + dy * dy;
        let spread = 0;
        for (let j = i + 8; j < i + 16; j += 2) spread += Math.max(0, dx * data[j] + dy * data[j + 1]) ** 2;
        const radius = data[i + 2] * Math.min(w, h);
        const q = dist / (radius * radius * Math.max(spread / Math.max(dist, 1e-8), 1e-6));
        const spreadBase = 0.04 + data[i + 16] * 0.6;
        const falloff = spreadBase + q;
        let weight = data[i + 3] / (falloff * falloff);
        // Retain a small distance-dependent tail beyond the Gaussian's precision.
        if (data[i + 17] === 1)
          weight = Math.max(
            weight * 1e-5,
            (data[i + 3] * Math.exp(-q / spreadBase)) / (spreadBase * spreadBase),
          );
        if (data[i + 17] === 2) weight *= Math.max(1e-5, (spreadBase / falloff) ** 2);
        boundaries.forEach((c, k) => {
          weight *= boundaryFactor(c.pointSides[i / 20], sides[k], c.strength);
        });
        total += weight;
        const alpha = weight * data[i + 7];
        r += alpha * data[i + 4];
        g += alpha * data[i + 5];
        b += alpha * data[i + 6];
        a += alpha;
      }
      const scale = 255 / Math.max(a, 1e-35);
      pixels.set([r * scale, g * scale, b * scale, (255 * a) / Math.max(total, 1e-35)], (y * w + x) * 4);
    }
  return pixels;
}

export function hasFreeformMotion(value: unknown) {
  return (
    Array.isArray(value) &&
    value
      .slice(0, MAX_POINTS)
      .some((p) => [p?.drift, p?.pulse, p?.morph].some((v) => Number.isFinite(v) && v > 0))
  );
}

// Animate a copy of the authored geometry. Integer frequencies return exactly
// to the authored values at the seam, even for a remapped timeline.
export function animateFreeform(value: unknown, time: number) {
  const points = normalizeFreeform(value);
  if (!Number.isFinite(time) || time % 1 === 0) return points;
  return normalizeFreeform(
    points.map((p, i) => {
      const t = 2 * Math.PI * time * (p.cycles ?? 1);
      const phase = i * 2.399963;
      const wave = (offset: number) => 0.5 * (Math.sin(t + offset) - Math.sin(offset));
      const drift = p.drift ?? 0;
      return {
        ...p,
        x: p.x + drift * wave(phase),
        y: p.y + drift * wave(phase + Math.PI / 2),
        radius: p.radius * (1 + (p.pulse ?? 0) * Math.sin(t)),
        arms: p.arms.map((a, k) => ({
          ...a,
          length: a.length * (1 + (p.morph ?? 0) * wave(phase + (k * Math.PI) / 2)),
        })),
      };
    }),
  );
}

/** Moves the selected ramp references together so that `index` lands on `target`, stopping at 0 or 1. */
export function shiftRampPositions(points: FreePoint[], selected: readonly number[], index: number, target: number) {
  const positions = selected.map((i) => points[i].rampPosition);
  const delta = Math.max(
    -Math.min(...positions),
    Math.min(1 - Math.max(...positions), target - points[index].rampPosition),
  );
  return points.map((p, i) =>
    selected.includes(i) ? { ...p, rampPosition: Number((p.rampPosition + delta).toFixed(3)) } : p,
  );
}

/** Middle of the widest stretch of the ramp that no point refers to. */
export function widestRampGap(positions: readonly number[]) {
  const sorted = [0, ...positions, 1].sort((a, b) => a - b);
  let start = 0;
  for (let i = 1; i < sorted.length - 1; i++)
    if (sorted[i + 1] - sorted[i] > sorted[start + 1] - sorted[start]) start = i;
  return Number(((sorted[start] + sorted[start + 1]) / 2).toFixed(3));
}

/** Canvas position farthest from every existing point, away from the edges. */
export function emptiestSpot(points: readonly { x: number; y: number }[]): [number, number] {
  let best: [number, number] = [0.5, 0.5];
  let bestDistance = -1;
  for (let i = 2; i <= 18; i++)
    for (let j = 2; j <= 18; j++) {
      const x = i / 20,
        y = j / 20;
      const distance = Math.min(...points.map((p) => Math.hypot(p.x - x, p.y - y)));
      if (distance > bestDistance) {
        bestDistance = distance;
        best = [x, y];
      }
    }
  return best;
}

/** Row for each marker, so that markers close to each other stay separately selectable. */
export function rampLanes(positions: readonly number[], count: number, spacing = 0.07) {
  const last = Array.from({ length: count }, () => -Infinity);
  const lanes = positions.map(() => 0);
  for (const i of positions.map((_, i) => i).sort((a, b) => positions[a] - positions[b])) {
    const free = last.findIndex((position) => positions[i] - position >= spacing);
    lanes[i] = free < 0 ? last.indexOf(Math.min(...last)) : free;
    last[lanes[i]] = positions[i];
  }
  return lanes;
}
