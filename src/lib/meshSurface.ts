import type { MeshGradientConfig, Vec2Tuple } from '../types/gradient';

/**
 * Smooth Mesh surface (`mesh.surface === 'smooth'`).
 *
 * Every cell is a tensor-product bicubic Bezier patch with zero twist, bounded
 * by the same shared edges as the classic Coons patch. Collinear handles on both
 * sides of a vertex therefore give a C1 surface, not only a C0 one.
 *
 * Folds are not repaired in the geometry, so points stay where they were put.
 * 1. The surface continues past its border, so it covers the whole canvas.
 * 2. All sheets covering a pixel are averaged with the squared area ratio J² as
 *    weight. J is zero on a fold line, so sheets enter and leave continuously.
 * 3. That is continuous but can still be steep. Around overlapping sheets the
 *    result therefore changes over to a coarser level of an image pyramid.
 */
export const SMOOTH_FIELD_SIZE = 1024;
/** Total subdivisions along the longer grid axis. */
export const SMOOTH_SUBDIVISIONS = 96;
/** Floats per vertex: x, y, weight, r, g, b, a, rampV. */
export const SMOOTH_STRIDE = 8;

/** Keeps a sheet visible where its area vanishes; far below one 8-bit step when mixed. */
const WEIGHT_FLOOR = 1e-3;
const AREA_LIMIT = 4;
/**
 * The surface continues straight past its border, so a border pulled into the
 * canvas, or lying over another sheet, is not an edge either. Steps grow with
 * the distance; the last one leaves the canvas from any position.
 */
export const SKIRT_STEPS = 10;
const SKIRT_LENGTH = 4;
/** Distance at which the continuation has lost half of its area ratio, i.e. 3/4 of its weight. */
const SKIRT_FADE = 0.3;

/** Overlapping sheets are drawn from the pyramid level of this size, i.e. softened over 1/32 of the canvas. */
export const FOLD_LEVEL_SIZE = 32;
/** The softened area comes from this coarser level, so it reaches beyond the outline and has no edge itself. */
export const FOLD_MASK_SIZE = 16;
/** Share of overlap in one mask texel that counts as fully folded. */
export const FOLD_MASK_FULL = 0.25;

type Edge = Vec2Tuple[];

/** 4×4 Bezier net of one cell, row-major from bottom-left, as [x0, y0, x1, y1, ...]. */
export function cellNet(mesh: MeshGradientConfig, row: number, col: number): Float64Array {
  const { columns, points, edgeHandles } = mesh;
  const p00 = points[row * columns + col];
  const p10 = points[row * columns + col + 1];
  const p01 = points[(row + 1) * columns + col];
  const p11 = points[(row + 1) * columns + col + 1];
  const bottom: Edge = edgeHandles.horizontal[row][col];
  const top: Edge = edgeHandles.horizontal[row + 1][col];
  const left: Edge = edgeHandles.vertical[row][col];
  const right: Edge = edgeHandles.vertical[row][col + 1];
  const net = new Float64Array(32);
  const set = (y: number, x: number, p: readonly number[]) => {
    net[(y * 4 + x) * 2] = p[0];
    net[(y * 4 + x) * 2 + 1] = p[1];
  };
  // Zero twist: the inner point completes the parallelogram at its corner.
  const inner = (a: Vec2Tuple, b: Vec2Tuple, corner: Vec2Tuple) => [
    a[0] + b[0] - corner[0],
    a[1] + b[1] - corner[1],
  ];
  set(0, 0, p00); set(0, 1, bottom[0]); set(0, 2, bottom[1]); set(0, 3, p10);
  set(3, 0, p01); set(3, 1, top[0]); set(3, 2, top[1]); set(3, 3, p11);
  set(1, 0, left[0]); set(2, 0, left[1]);
  set(1, 3, right[0]); set(2, 3, right[1]);
  set(1, 1, inner(bottom[0], left[0], p00));
  set(1, 2, inner(bottom[1], right[0], p10));
  set(2, 1, inner(top[0], left[1], p01));
  set(2, 2, inner(top[1], right[1], p11));
  return net;
}

function basis(t: number): number[] {
  const m = 1 - t;
  return [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t];
}

function basisDerivative(t: number): number[] {
  const m = 1 - t;
  return [-3 * m * m, 3 * m * m - 6 * m * t, 6 * m * t - 3 * t * t, 3 * t * t];
}

function evaluateNet(net: Float64Array, bu: number[], bv: number[]): Vec2Tuple {
  let x = 0;
  let y = 0;
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      const w = bu[i] * bv[j];
      x += w * net[(j * 4 + i) * 2];
      y += w * net[(j * 4 + i) * 2 + 1];
    }
  }
  return [x, y];
}

export function evaluateSmoothCell(mesh: MeshGradientConfig, row: number, col: number, u: number, v: number): Vec2Tuple {
  return evaluateNet(cellNet(mesh, row, col), basis(u), basis(v));
}

export function evaluateSmoothCellDerivatives(mesh: MeshGradientConfig, row: number, col: number, u: number, v: number) {
  const net = cellNet(mesh, row, col);
  return {
    du: evaluateNet(net, basisDerivative(u), basis(v)),
    dv: evaluateNet(net, basis(u), basisDerivative(v)),
  };
}

/** Monotone (overshoot-free) C1 interpolation of evenly spaced samples. */
function monotone(values: readonly number[], index: number, t: number): number {
  const a = values[index];
  const b = values[index + 1];
  const slope = b - a;
  // The harmonic mean changes smoothly and vanishes at local extrema.
  const tangent = (p: number, q: number) => (p * q > 0 ? (2 * p * q) / (p + q) : 0);
  const m0 = index > 0 ? tangent(a - values[index - 1], slope) : slope;
  const m1 = index + 2 < values.length ? tangent(slope, values[index + 2] - b) : slope;
  const t2 = t * t;
  const t3 = t2 * t;
  return a + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * slope + (t3 - t2) * m1;
}

function gridColors(mesh: MeshGradientConfig): number[][] {
  return mesh.points.map((_, index) => {
    const hex = mesh.pointColors?.[index] ?? '#FFFFFF';
    return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
  });
}

export type SmoothMeshGeometry = {
  /** Interleaved vertices, {@link SMOOTH_STRIDE} floats each. */
  vertices: Float32Array;
  indices: Uint16Array;
};

export function smoothSubdivisions(mesh: Pick<MeshGradientConfig, 'rows' | 'columns'>): number {
  return Math.ceil(SMOOTH_SUBDIVISIONS / Math.max(mesh.rows - 1, mesh.columns - 1));
}

export type SmoothMeshReuseBuffers = {
  vertices?: Float32Array;
  indices?: Uint16Array;
  seen?: Uint8Array;
};

export function buildSmoothMeshGeometry(
  mesh: MeshGradientConfig,
  perCell = smoothSubdivisions(mesh),
  reuse?: SmoothMeshReuseBuffers,
): SmoothMeshGeometry {
  const { rows, columns } = mesh;
  const cellsU = columns - 1;
  const cellsV = rows - 1;
  const coreWidth = cellsU * perCell + 1;
  const coreHeight = cellsV * perCell + 1;
  const width = coreWidth + 2 * SKIRT_STEPS;
  const height = coreHeight + 2 * SKIRT_STEPS;
  const vertexCount = width * height;
  const vertexFloats = vertexCount * SMOOTH_STRIDE;
  const vertices = reuse?.vertices && reuse.vertices.length === vertexFloats
    ? reuse.vertices
    : new Float32Array(vertexFloats);
  const steps = Array.from({ length: perCell + 1 }, (_, i) => i / perCell);
  const bases = steps.map(basis);
  const slopes = steps.map(basisDerivative);
  const direct = mesh.colorMode === 'direct' && !!mesh.pointColors;
  const colors = direct ? gridColors(mesh) : [];
  // Interpolate the colors along u once per grid row, then along v per vertex.
  const rowColors = direct
    ? Array.from({ length: rows }, (_, r) => [0, 1, 2].map(channel => {
        const line = Array.from({ length: columns }, (_, c) => colors[r * columns + c][channel]);
        return Array.from({ length: coreWidth }, (_, x) => {
          const cell = Math.min(Math.floor(x / perCell), cellsU - 1);
          return monotone(line, cell, x / perCell - cell);
        });
      }))
    : [];
  const column = new Array<number>(rows);
  const areaScale = cellsU * cellsV;
  const positions = mesh.rowPositions;

  for (let row = 0; row < cellsV; row++) {
    for (let col = 0; col < cellsU; col++) {
      const net = cellNet(mesh, row, col);
      const lastRow = row === cellsV - 1;
      const lastCol = col === cellsU - 1;
      const jLimit = perCell + (lastRow ? 1 : 0);
      const iLimit = perCell + (lastCol ? 1 : 0);
      const gxBase = col * perCell + SKIRT_STEPS;
      const gyBase = row * perCell + SKIRT_STEPS;
      const rowPos0 = positions ? positions[row] : 0;
      const rowPosDelta = positions ? positions[row + 1] - rowPos0 : 0;
      for (let j = 0; j < jLimit; j++) {
        const bv = bases[j];
        const dv = slopes[j];
        const bv0 = bv[0], bv1 = bv[1], bv2 = bv[2], bv3 = bv[3];
        const dv0 = dv[0], dv1 = dv[1], dv2 = dv[2], dv3 = dv[3];
        // Collapse the 4x4 tensor-product net along v once per row (4x fewer ops).
        const rx0 = bv0 * net[0] + bv1 * net[8] + bv2 * net[16] + bv3 * net[24];
        const ry0 = bv0 * net[1] + bv1 * net[9] + bv2 * net[17] + bv3 * net[25];
        const rx1 = bv0 * net[2] + bv1 * net[10] + bv2 * net[18] + bv3 * net[26];
        const ry1 = bv0 * net[3] + bv1 * net[11] + bv2 * net[19] + bv3 * net[27];
        const rx2 = bv0 * net[4] + bv1 * net[12] + bv2 * net[20] + bv3 * net[28];
        const ry2 = bv0 * net[5] + bv1 * net[13] + bv2 * net[21] + bv3 * net[29];
        const rx3 = bv0 * net[6] + bv1 * net[14] + bv2 * net[22] + bv3 * net[30];
        const ry3 = bv0 * net[7] + bv1 * net[15] + bv2 * net[23] + bv3 * net[31];
        const rvx0 = dv0 * net[0] + dv1 * net[8] + dv2 * net[16] + dv3 * net[24];
        const rvy0 = dv0 * net[1] + dv1 * net[9] + dv2 * net[17] + dv3 * net[25];
        const rvx1 = dv0 * net[2] + dv1 * net[10] + dv2 * net[18] + dv3 * net[26];
        const rvy1 = dv0 * net[3] + dv1 * net[11] + dv2 * net[19] + dv3 * net[27];
        const rvx2 = dv0 * net[4] + dv1 * net[12] + dv2 * net[20] + dv3 * net[28];
        const rvy2 = dv0 * net[5] + dv1 * net[13] + dv2 * net[21] + dv3 * net[29];
        const rvx3 = dv0 * net[6] + dv1 * net[14] + dv2 * net[22] + dv3 * net[30];
        const rvy3 = dv0 * net[7] + dv1 * net[15] + dv2 * net[23] + dv3 * net[31];
        const stepJ = steps[j];
        const rampV = positions ? rowPos0 + stepJ * rowPosDelta : (row + stepJ) / cellsV;
        const rowOffset = (gyBase + j) * width + gxBase;
        for (let i = 0; i < iLimit; i++) {
          const bu = bases[i];
          const du = slopes[i];
          const bu0 = bu[0], bu1 = bu[1], bu2 = bu[2], bu3 = bu[3];
          const du0 = du[0], du1 = du[1], du2 = du[2], du3 = du[3];
          const x = bu0 * rx0 + bu1 * rx1 + bu2 * rx2 + bu3 * rx3;
          const y = bu0 * ry0 + bu1 * ry1 + bu2 * ry2 + bu3 * ry3;
          const xu = du0 * rx0 + du1 * rx1 + du2 * rx2 + du3 * rx3;
          const yu = du0 * ry0 + du1 * ry1 + du2 * ry2 + du3 * ry3;
          const xv = bu0 * rvx0 + bu1 * rvx1 + bu2 * rvx2 + bu3 * rvx3;
          const yv = bu0 * rvy0 + bu1 * rvy1 + bu2 * rvy2 + bu3 * rvy3;
          const o = (rowOffset + i) * SMOOTH_STRIDE;
          vertices[o] = x;
          vertices[o + 1] = y;
          vertices[o + 2] = Math.min(AREA_LIMIT, Math.abs(xu * yv - yu * xv) * areaScale);
          vertices[o + 6] = 1;
          if (direct) {
            const gx = col * perCell + i;
            for (let channel = 0; channel < 3; channel++) {
              for (let r = 0; r < rows; r++) column[r] = rowColors[r][channel][gx];
              vertices[o + 3 + channel] = Math.max(0, Math.min(1, monotone(column, row, stepJ)));
            }
          }
          vertices[o + 7] = rampV;
        }
      }
    }
  }

  addSkirt(vertices, width, height);

  const indexCount = (width - 1) * (height - 1) * 6;
  let indices: Uint16Array;
  if (reuse?.indices && reuse.indices.length === indexCount) {
    indices = reuse.indices;
  } else {
    indices = new Uint16Array(indexCount);
    let n = 0;
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const a = y * width + x;
        indices[n++] = a; indices[n++] = a + 1; indices[n++] = a + width + 1;
        indices[n++] = a; indices[n++] = a + width + 1; indices[n++] = a + width;
      }
    }
  }
  const seen = reuse?.seen && reuse.seen.length === vertexCount ? reuse.seen : new Uint8Array(vertexCount);
  if (reuse) {
    reuse.vertices = vertices;
    reuse.indices = indices;
    reuse.seen = seen;
  }
  clearFoldVertices(vertices, indices, seen);
  return { vertices, indices };
}

/** Fills the vertices around the surface, first left and right, then below and above over the full width. */
function addSkirt(vertices: Float32Array, width: number, height: number): void {
  /** Direction from the surface across its border. A secant over two steps is stable where the tangent vanishes. */
  const outward = (border: number, inward: number, fallback: Vec2Tuple): Vec2Tuple => {
    const inner = border + 2 * inward;
    // Fades to the default direction instead of switching when the border cell collapses.
    const x = vertices[border * SMOOTH_STRIDE] - vertices[inner * SMOOTH_STRIDE] + fallback[0] * 1e-4;
    const y = vertices[border * SMOOTH_STRIDE + 1] - vertices[inner * SMOOTH_STRIDE + 1] + fallback[1] * 1e-4;
    const length = Math.hypot(x, y) || 1;
    return [x / length, y / length];
  };
  const extend = (border: number, inward: number, [x, y]: Vec2Tuple) => {
    for (let step = 1; step <= SKIRT_STEPS; step++) {
      const distance = SKIRT_LENGTH * (step / SKIRT_STEPS) ** 3;
      const target = (border - step * inward) * SMOOTH_STRIDE;
      vertices.copyWithin(target, border * SMOOTH_STRIDE, (border + 1) * SMOOTH_STRIDE);
      vertices[target] += x * distance;
      vertices[target + 1] += y * distance;
      vertices[target + 2] /= 1 + distance / SKIRT_FADE;
    }
  };
  for (let y = SKIRT_STEPS; y < height - SKIRT_STEPS; y++) {
    const left = y * width + SKIRT_STEPS;
    const right = (y + 1) * width - 1 - SKIRT_STEPS;
    extend(left, 1, outward(left, 1, [-1, 0]));
    extend(right, -1, outward(right, -1, [1, 0]));
  }
  const bottom = SKIRT_STEPS * width;
  const top = (height - 1 - SKIRT_STEPS) * width;
  for (let x = 0; x < width; x++) {
    // Corners take the direction of the nearest surface column, so they stay parallelograms.
    const column = Math.max(SKIRT_STEPS, Math.min(width - 1 - SKIRT_STEPS, x));
    extend(bottom + x, width, outward(bottom + column, width, [0, -1]));
    extend(top + x, -width, outward(top + column, -width, [0, 1]));
  }
}

/**
 * The outline of a fold runs along triangle edges, not along the exact J = 0
 * curve. Vertices between triangles of opposite orientation get weight zero, so
 * the weight vanishes on the outline that is really drawn.
 */
function clearFoldVertices(vertices: Float32Array, indices: Uint16Array, seen: Uint8Array): void {
  seen.fill(0);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * SMOOTH_STRIDE, b = indices[t + 1] * SMOOTH_STRIDE, c = indices[t + 2] * SMOOTH_STRIDE;
    const area = (vertices[b] - vertices[a]) * (vertices[c + 1] - vertices[a + 1])
      - (vertices[b + 1] - vertices[a + 1]) * (vertices[c] - vertices[a]);
    const orientation = area > 0 ? 1 : 2;
    seen[indices[t]] |= orientation;
    seen[indices[t + 1]] |= orientation;
    seen[indices[t + 2]] |= orientation;
  }
  for (let i = 0; i < seen.length; i++) if (seen[i] === 3) vertices[i * SMOOTH_STRIDE + 2] = 0;
}

/** Weight of one sheet at a pixel. The GLSL in colorFieldRenderer.ts uses the same formula. */
export function sheetWeight(area: number): number {
  return area * area + WEIGHT_FLOOR;
}

export const SHEET_WEIGHT_GLSL = `v_area * v_area + ${WEIGHT_FLOOR}`;

/**
 * CPU version of the smooth field for the 2D fallback and for tests, with the
 * same steps as colorFieldRenderer.ts. `size` must be a power of two of at least
 * {@link FOLD_LEVEL_SIZE}. Returns RGBA 0..255, rows from the bottom.
 */
export function rasterizeSmoothMesh(
  mesh: MeshGradientConfig,
  rampData: Uint8Array,
  size: number,
): Float32Array {
  const width = size;
  const height = size;
  // The fallback is tiny, so it does not need the GPU tessellation density.
  const { vertices, indices } = buildSmoothMeshGeometry(mesh, Math.max(4, Math.ceil(smoothSubdivisions(mesh) / 2)));
  const sum = new Float32Array(width * height * 4);
  const total = new Float32Array(width * height);
  const count = new Uint8Array(width * height);
  const direct = mesh.colorMode === 'direct' && !!mesh.pointColors;
  const last = rampData.length / 4 - 1;
  const color = [0, 0, 0, 0];
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * SMOOTH_STRIDE;
    const b = indices[t + 1] * SMOOTH_STRIDE;
    const c = indices[t + 2] * SMOOTH_STRIDE;
    const ax = vertices[a] * width - 0.5, ay = vertices[a + 1] * height - 0.5;
    const bx = vertices[b] * width - 0.5, by = vertices[b + 1] * height - 0.5;
    const cx = vertices[c] * width - 0.5, cy = vertices[c + 1] * height - 0.5;
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (!Number.isFinite(det) || Math.abs(det) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 1e-4));
    const x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) + 1e-4));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 1e-4));
    const y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) + 1e-4));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const wa = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
        const wb = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
        const wc = 1 - wa - wb;
        if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
        const mix = (offset: number) => wa * vertices[a + offset] + wb * vertices[b + offset] + wc * vertices[c + offset];
        const weight = sheetWeight(mix(2));
        if (direct) {
          for (let k = 0; k < 4; k++) color[k] = mix(3 + k) * 255;
        } else {
          const position = Math.max(0, Math.min(1, mix(7))) * last;
          const i = Math.min(Math.floor(position), last - 1);
          for (let k = 0; k < 4; k++) {
            color[k] = rampData[i * 4 + k] + (rampData[i * 4 + 4 + k] - rampData[i * 4 + k]) * (position - i);
          }
        }
        const pixel = y * width + x;
        for (let k = 0; k < 4; k++) sum[pixel * 4 + k] += color[k] * weight;
        total[pixel] += weight;
        count[pixel] = Math.min(255, count[pixel] + 1);
      }
    }
  }
  const covered = new Float32Array(total.length);
  const fold = new Float32Array(total.length);
  for (let i = 0; i < total.length; i++) {
    if (!total[i]) continue;
    for (let k = 0; k < 4; k++) sum[i * 4 + k] /= total[i];
    covered[i] = 1;
    fold[i] = Math.min(1, count[i] - 1);
  }
  return softenFolds({ size, color: sum, covered, fold });
}

type PyramidLevel = { size: number; color: Float32Array; covered: Float32Array; fold: Float32Array };

function halve(fine: PyramidLevel): PyramidLevel {
  const size = fine.size / 2;
  const level = { size, color: new Float32Array(size * size * 4), covered: new Float32Array(size * size), fold: new Float32Array(size * size) };
  for (let i = 0; i < size * size; i++) {
    const first = Math.floor(i / size) * 2 * fine.size + (i % size) * 2;
    let covered = 0;
    for (const j of [first, first + 1, first + fine.size, first + fine.size + 1]) {
      level.fold[i] += fine.fold[j] / 4;
      if (!fine.covered[j]) continue;
      covered++;
      for (let k = 0; k < 4; k++) level.color[i * 4 + k] += fine.color[j * 4 + k];
    }
    if (covered) for (let k = 0; k < 4; k++) level.color[i * 4 + k] /= covered;
    level.covered[i] = covered ? 1 : 0;
  }
  return level;
}

/** Doubles the size with a tent filter, the same as four bilinear samples half a texel apart. */
function double(source: Float32Array, size: number, channels: number): Float32Array {
  const out = new Float32Array(size * size * 4 * channels);
  const weights: [number, number, number][] = [[-1, 0.375, 0.125], [0, 0.5, 0.5], [1, 0.125, 0.375]];
  const clamp = (v: number) => Math.max(0, Math.min(size - 1, v));
  for (let y = 0; y < size * 2; y++) for (let x = 0; x < size * 2; x++) {
    for (const [dy, evenY, oddY] of weights) for (const [dx, evenX, oddX] of weights) {
      const weight = (y % 2 ? oddY : evenY) * (x % 2 ? oddX : evenX);
      const from = clamp((y >> 1) + dy) * size + clamp((x >> 1) + dx);
      for (let k = 0; k < channels; k++) out[(y * size * 2 + x) * channels + k] += weight * source[from * channels + k];
    }
  }
  return out;
}

/** Overlap in the texel or a neighbor, so the mask is already full on the outline of a fold. */
function foldMask(fold: Float32Array, size: number): Float32Array {
  return fold.map((_, i) => {
    let largest = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = (i % size) + dx, y = Math.floor(i / size) + dy;
      if (x >= 0 && y >= 0 && x < size && y < size) largest = Math.max(largest, fold[y * size + x]);
    }
    return Math.min(1, largest / FOLD_MASK_FULL);
  });
}

function softenFolds(base: PyramidLevel): Float32Array {
  const levels = [base];
  while (levels[levels.length - 1].size > 1) levels.push(halve(levels[levels.length - 1]));
  let result = levels[levels.length - 1].color;
  let mask: Float32Array | null = null;
  for (let l = levels.length - 2; l >= 0; l--) {
    const { size, color, covered, fold } = levels[l];
    const coarse = double(result, size / 2, 4);
    mask = size === FOLD_MASK_SIZE ? foldMask(fold, size) : mask && double(mask, size / 2, 1);
    result = color.slice();
    for (let i = 0; i < covered.length; i++) {
      const amount = !covered[i] ? 1 : mask && size > FOLD_LEVEL_SIZE ? mask[i] : 0;
      for (let k = 0; k < 4; k++) result[i * 4 + k] += (coarse[i * 4 + k] - result[i * 4 + k]) * amount;
    }
  }
  return result;
}

export type MeshHandleRef = { orientation: 'h' | 'v'; row: number; col: number; handleIndex: 0 | 1 };

/** Vertex that owns a handle, and the handle on the other side of that vertex on the same grid line. */
export function handleOwner(mesh: Pick<MeshGradientConfig, 'rows' | 'columns'>, ref: MeshHandleRef) {
  const { orientation, row, col, handleIndex } = ref;
  const step = handleIndex === 0 ? -1 : 1;
  const horizontal = orientation === 'h';
  const owner = horizontal ? row * mesh.columns + col + handleIndex : (row + handleIndex) * mesh.columns + col;
  const opposite: MeshHandleRef = {
    orientation,
    row: horizontal ? row : row + step,
    col: horizontal ? col + step : col,
    handleIndex: handleIndex === 0 ? 1 : 0,
  };
  const exists = horizontal
    ? opposite.col >= 0 && opposite.col < mesh.columns - 1
    : opposite.row >= 0 && opposite.row < mesh.rows - 1;
  return { owner, opposite: exists ? opposite : null };
}

export type HandleLink = 'smooth' | 'symmetric' | 'free';

/** True while both handles of a vertex lie on one line, i.e. the surface is smooth there. */
export function handlesAreLinked(mesh: MeshGradientConfig, ref: MeshHandleRef, aspect: number): boolean {
  const { owner, opposite } = handleOwner(mesh, ref);
  if (!opposite) return false;
  const table = (r: MeshHandleRef) => (r.orientation === 'h' ? mesh.edgeHandles.horizontal : mesh.edgeHandles.vertical)[r.row][r.col][r.handleIndex];
  const p = mesh.points[owner];
  const [ax, ay] = [(table(ref)[0] - p[0]) * aspect, table(ref)[1] - p[1]];
  const [bx, by] = [(table(opposite)[0] - p[0]) * aspect, table(opposite)[1] - p[1]];
  const lengths = Math.hypot(ax, ay) * Math.hypot(bx, by);
  return lengths < 1e-9 || (ax * bx + ay * by) / lengths < -0.9995;
}

/** Moves one handle; `smooth` turns the opposite handle with it, `symmetric` also copies the length. */
export function moveMeshHandle(
  mesh: MeshGradientConfig,
  ref: MeshHandleRef,
  position: Vec2Tuple,
  link: HandleLink,
  aspect: number,
): MeshGradientConfig['edgeHandles'] {
  const clone = (rows: Vec2Tuple[][][]) => rows.map(row => row.map(edge => edge.slice()));
  const edgeHandles = { horizontal: clone(mesh.edgeHandles.horizontal), vertical: clone(mesh.edgeHandles.vertical) };
  const edge = (r: MeshHandleRef) => (r.orientation === 'h' ? edgeHandles.horizontal : edgeHandles.vertical)[r.row][r.col];
  edge(ref)[ref.handleIndex] = position;
  const { owner, opposite } = handleOwner(mesh, ref);
  if (link === 'free' || !opposite) return edgeHandles;
  const p = mesh.points[owner];
  const dx = (position[0] - p[0]) * aspect;
  const dy = position[1] - p[1];
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return edgeHandles;
  const before = edge(opposite)[opposite.handleIndex];
  const kept = link === 'symmetric' ? length : Math.hypot((before[0] - p[0]) * aspect, before[1] - p[1]);
  edge(opposite)[opposite.handleIndex] = [p[0] - (dx / length) * kept / aspect, p[1] - (dy / length) * kept];
  return edgeHandles;
}
