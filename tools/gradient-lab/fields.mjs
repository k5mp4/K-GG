// Candidate interpolations. Every field returns RGB floats (0..255), rows from the bottom.
import { normalizeMeshGradientConfig } from '/src/types/gradient.ts';
import { editMeshPoints, smoothMesh } from '/src/lib/gradientLayout.ts';
import { buildMeshGradientField } from '/src/lib/meshGradientField.ts';
import { buildSmoothMeshGeometry, rasterizeSmoothMesh, SKIRT_STEPS, SMOOTH_STRIDE } from '/src/lib/meshSurface.ts';
import { boundaryPoint, boundarySide, flattenBoundary, normalizeBoundaryCurves } from '/src/lib/boundaryCurve.ts';
import { freeformField, point } from '/src/lib/freeform.ts';

const RAMP = new Uint8Array(1024).fill(255);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const fromBytes = data => {
  const out = new Float32Array((data.length / 4) * 3);
  for (let i = 0; i < data.length / 4; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = data[i * 4 + k];
  return out;
};

// ---- Mesh ----------------------------------------------------------------

const COLORS = ['#ff3355', '#ff9a3c', '#ffe14d', '#20b37a', '#ffffff', '#2f8cff', '#14205c', '#7a35d6', '#ff5cc0'];
const start = normalizeMeshGradientConfig({ rows: 3, columns: 3, colorMode: 'direct', pointColors: COLORS });
export const meshBase = smoothMesh({ ...start, surface: 'smooth' }, start.points.map((_, i) => i));

/** Target positions; `meshAt(scene, t)` moves the points there in a straight line. */
export const meshScenes = {
  '基準': {},
  '中心を大きく移動': { 4: [0.93, 0.9] },
  '複数点を密集': { 1: [0.52, 0.44], 3: [0.44, 0.5], 4: [0.5, 0.5], 5: [0.56, 0.52], 7: [0.5, 0.57] },
  '端点を内側へ': { 0: [0.62, 0.6] },
  '隣接点を交差': { 3: [0.8, 0.5], 4: [0.2, 0.5] },
};

export function meshAt(scene, t = 1) {
  const moves = meshScenes[scene];
  return editMeshPoints(meshBase, meshBase.points.map((p, i) =>
    moves[i] ? p.map((v, k) => v + (moves[i][k] - v) * t) : p));
}

export const meshCandidates = {
  /** What K-GG draws without `surface`: Coons patch, handles stay behind, folds are projected away. */
  '現行 Coons': (mesh, size) => {
    const classic = { ...meshBase, surface: undefined, points: mesh.points, edgeHandles: start.edgeHandles };
    return fromBytes(buildMeshGradientField(normalizeMeshGradientConfig(classic), RAMP, 256, { width: size, height: size }));
  },
  /** Later cells cover earlier ones, as in a plain triangle draw. */
  '描画順の重ね': painter,
  'K-GG Smooth': (mesh, size) => {
    const color = rasterizeSmoothMesh(mesh, RAMP, size);
    const out = new Float32Array(size * size * 3);
    for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = color[i * 4 + k];
    return out;
  },
  /** Ignores the grid: inverse distance over the points only. */
  '格子なし 逆距離': (mesh, size) => {
    const colors = COLORS.map(rgb);
    return fill(size, (x, y, out, o) => {
      let total = 0;
      const sum = [0, 0, 0];
      mesh.points.forEach((p, i) => {
        const w = 1 / ((p[0] - x) ** 2 + (p[1] - y) ** 2 + 1e-4) ** 1.5;
        total += w;
        for (let k = 0; k < 3; k++) sum[k] += w * colors[i][k];
      });
      for (let k = 0; k < 3; k++) out[o + k] = sum[k] / total;
    });
  },
};

function painter(mesh, size) {
  const { vertices, indices } = buildSmoothMeshGeometry(mesh);
  const out = new Float32Array(size * size * 3).fill(22);
  const width = Math.sqrt(vertices.length / SMOOTH_STRIDE); // rows and columns are equal here
  const skirt = SKIRT_STEPS * (width - 1);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => indices[t + k] * SMOOTH_STRIDE);
    // The continuation past the border belongs to the Smooth surface only.
    if (t / 6 < skirt || t / 6 >= indices.length / 6 - skirt) continue;
    const column = Math.floor(t / 6) % (width - 1);
    if (column < SKIRT_STEPS || column >= width - 1 - SKIRT_STEPS) continue;
    const X = i => vertices[i] * size - 0.5, Y = i => vertices[i + 1] * size - 0.5;
    const det = (Y(b) - Y(c)) * (X(a) - X(c)) + (X(c) - X(b)) * (Y(a) - Y(c));
    if (Math.abs(det) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(X(a), X(b), X(c)))), x1 = Math.min(size - 1, Math.floor(Math.max(X(a), X(b), X(c))));
    const y0 = Math.max(0, Math.ceil(Math.min(Y(a), Y(b), Y(c)))), y1 = Math.min(size - 1, Math.floor(Math.max(Y(a), Y(b), Y(c))));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const wa = ((Y(b) - Y(c)) * (x - X(c)) + (X(c) - X(b)) * (y - Y(c))) / det;
      const wb = ((Y(c) - Y(a)) * (x - X(c)) + (X(a) - X(c)) * (y - Y(c))) / det;
      const wc = 1 - wa - wb;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      for (let k = 0; k < 3; k++) out[(y * size + x) * 3 + k] = 255 * (wa * vertices[a + 3 + k] + wb * vertices[b + 3 + k] + wc * vertices[c + 3 + k]);
    }
  }
  return out;
}

function fill(size, run) {
  const out = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) run((x + 0.5) / size, (y + 0.5) / size, out, (y * size + x) * 3);
  return out;
}

// ---- Four colors ---------------------------------------------------------

const FOUR = ['#ff4b6e', '#ffc24b', '#1d2a78', '#2fc6b0'];
export const fourBase = {
  points: [[0.22, 0.78], [0.8, 0.8], [0.2, 0.2], [0.8, 0.22]],
  curve: normalizeBoundaryCurves([{ points: [[0.3, 0.97], [0.75, 0.75], [0.25, 0.3], [0.7, 0.03]], softness: [0.05, 0.2], extend: true }])[0],
};
export const fourScenes = {
  '基準': {},
  '色点を大きく移動': { points: [[0.42, 0.95], [0.95, 0.5], [0.05, 0.4], [0.6, 0.12]] },
  '色点がカーブを越える': { points: [[0.8, 0.55], [0.8, 0.8], [0.2, 0.2], [0.8, 0.22]] },
  'カーブが自己交差': { curve: { points: [[0.2, 0.3], [1.15, 1], [-0.15, 1], [0.8, 0.3]], extend: false } },
  '短い開いたカーブ': { curve: { points: [[0.35, 0.65], [0.45, 0.6], [0.55, 0.4], [0.65, 0.35]], extend: false } },
};

export function fourAt(scene, t = 1) {
  const { points, curve } = fourScenes[scene];
  const mix = (from, to) => (to ? from.map((p, i) => p.map((v, k) => v + (to[i][k] - v) * t)) : from);
  return { points: mix(fourBase.points, points), curve: { ...fourBase.curve, ...curve, points: mix(fourBase.curve.points, curve?.points) } };
}

const freePoints = points => points.map(([x, y], i) => ({ ...point(x, y, FOUR[i]), radius: 1 }));

export const fourCandidates = {
  /** The former four-color type, with the four colors placed on the ramp. */
  '旧4色 逆距離': ({ points }, size) => {
    const colors = FOUR.map(rgb);
    return fill(size, (x, y, out, o) => {
      const w = points.map(p => 1 / Math.max((p[0] - x) ** 2 + (p[1] - y) ** 2, 1e-4));
      const t = (w[1] + 2 * w[2] + 3 * w[3]) / (w[0] + w[1] + w[2] + w[3]);
      const i = Math.min(2, Math.floor(t));
      for (let k = 0; k < 3; k++) out[o + k] = colors[i][k] + (colors[i + 1][k] - colors[i][k]) * (t - i);
    });
  },
  'Freeform（境界なし）': ({ points }, size) => fromBytes(freeformField(freePoints(points), size, size)),
  /** Two separate blends, chosen by the nearest side of the curve. */
  '領域分割': ({ points, curve }, size) => {
    const line = polyline(curve);
    const sides = points.map(p => signedDistance(line, ...p));
    const halves = [1, -1].map(sign => {
      const inside = freePoints(points).filter((_, i) => sides[i] * sign > 0);
      return freeformField(inside.length ? inside : freePoints(points), size, size);
    });
    return fill(size, (x, y, out, o) => {
      const i = (o / 3) * 4;
      const t = Math.max(0, Math.min(1, 0.5 + signedDistance(line, x, y) / 0.24));
      const s = t * t * (3 - 2 * t);
      for (let k = 0; k < 3; k++) out[o + k] = halves[1][i + k] * (1 - s) + halves[0][i + k] * s;
    });
  },
  /** Laplace equation: points are fixed colors, the curve insulates. */
  '拡散（Laplace）': diffuse,
  'K-GG 境界カーブ': ({ points, curve }, size) => fromBytes(freeformField(freePoints(points), size, size, [curve])),
};

function polyline(curve) {
  return Array.from({ length: 49 }, (_, i) => boundaryPoint(curve.points, i / 48));
}

function signedDistance(line, x, y) {
  let best = Infinity, sign = 1;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1];
    const ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    const d = Math.hypot(x - ax - ex * t, y - ay - ey * t);
    if (d < best) { best = d; sign = Math.sign(ex * (y - ay) - ey * (x - ax)) || 1; }
  }
  return best * sign;
}

function diffuse({ points, curve }, size) {
  // Coarse to fine, a fixed number of sweeps per level.
  let field = null;
  for (let n = 16; n <= size; n *= 2) {
    const next = new Float32Array(n * n * 3).fill(128);
    if (field) for (let i = 0; i < n * n; i++) {
      const j = ((i / n) >> 1) * (n / 2) + ((i % n) >> 1);
      for (let k = 0; k < 3; k++) next[i * 3 + k] = field[j * 3 + k];
    }
    const vertices = flattenBoundary(curve, n, n);
    const side = new Int8Array(n * n);
    for (let i = 0; i < n * n; i++) side[i] = Math.sign(boundarySide(vertices, [1e-6, 1e-6], ((i % n) + 0.5) / n, (Math.floor(i / n) + 0.5) / n)) || 1;
    const fixed = new Map();
    points.forEach((p, i) => {
      const r = Math.max(1, Math.round(n * 0.02)), cx = Math.round(p[0] * n), cy = Math.round(p[1] * n);
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r && cx + x >= 0 && cy + y >= 0 && cx + x < n && cy + y < n) fixed.set((cy + y) * n + cx + x, rgb(FOUR[i]));
      }
    });
    for (let sweep = 0; sweep < 60; sweep++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const color = fixed.get(i);
      if (color) { for (let k = 0; k < 3; k++) next[i * 3 + k] = color[k]; continue; }
      let count = 0, r = 0, g = 0, b = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (x + dx < 0 || y + dy < 0 || x + dx >= n || y + dy >= n) continue;
        const j = i + dy * n + dx;
        if (side[j] !== side[i]) continue;
        count++; r += next[j * 3]; g += next[j * 3 + 1]; b += next[j * 3 + 2];
      }
      if (count) { next[i * 3] = r / count; next[i * 3 + 1] = g / count; next[i * 3 + 2] = b / count; }
    }
    field = next;
  }
  return field;
}

// ---- Metrics -------------------------------------------------------------

/** Largest difference between neighboring pixels in any channel, 0..255. */
export function largestStep(field, size) {
  let largest = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let k = 0; k < 3; k++) {
    const i = (y * size + x) * 3 + k;
    if (x + 1 < size) largest = Math.max(largest, Math.abs(field[i] - field[i + 3]));
    if (y + 1 < size) largest = Math.max(largest, Math.abs(field[i] - field[i + size * 3]));
  }
  return largest;
}

/** Mean difference between two frames, 0..255. */
export function frameChange(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}
