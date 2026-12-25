import type { ShapesMask } from './shapesLibrary';

/**
 * Distance to the outline of a Shapes mask. Every surface pattern that adapts
 * to the loaded shape (Flow Lines, Agate, Strata) reads this one field.
 */

/** Squared distance to the nearest zero of `f` along one line (Felzenszwalb & Huttenlocher). */
function distanceTransform1d(f: Float64Array, n: number, out: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q += 1) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k -= 1;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1] < q) k += 1;
    out[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

function distanceTo(target: (index: number) => boolean, width: number, height: number): Float64Array {
  const FAR = 1e12;
  const field = new Float64Array(width * height);
  for (let i = 0; i < field.length; i += 1) field[i] = target(i) ? 0 : FAR;
  const size = Math.max(width, height);
  const line = new Float64Array(size);
  const out = new Float64Array(size);
  const v = new Int32Array(size);
  const z = new Float64Array(size + 1);
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) line[y] = field[y * width + x];
    distanceTransform1d(line, height, out, v, z);
    for (let y = 0; y < height; y += 1) field[y * width + x] = out[y];
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) line[x] = field[y * width + x];
    distanceTransform1d(line, width, out, v, z);
    for (let x = 0; x < width; x += 1) field[y * width + x] = Math.sqrt(out[x]);
  }
  return field;
}

function boxBlur(source: Float32Array, width: number, height: number, radius: number): Float32Array {
  const pass = (input: Float32Array, stepAlong: number, count: number, stepAcross: number, lines: number) => {
    const output = new Float32Array(input.length);
    for (let line = 0; line < lines; line += 1) {
      const at = (i: number) => line * stepAcross + Math.min(count - 1, Math.max(0, i)) * stepAlong;
      let sum = 0;
      for (let i = -radius; i <= radius; i += 1) sum += input[at(i)];
      for (let i = 0; i < count; i += 1) {
        output[at(i)] = sum / (radius * 2 + 1);
        sum += input[at(i + radius + 1)] - input[at(i - radius)];
      }
    }
    return output;
  };
  return pass(pass(source, 1, width, width, height), width, height, 1, width);
}

/**
 * Signed distance to the outline of an alpha mask (positive outside), as a
 * fraction of `width`. Null when the mask has no outline. The light blur
 * removes the pixel steps, which would show as jagged lines.
 */
export function buildSignedDistanceField(alpha: ArrayLike<number>, width: number, height: number): Float32Array | null {
  let filled = 0;
  for (let i = 0; i < width * height; i += 1) if (alpha[i] >= 128) filled += 1;
  if (filled === 0 || filled === width * height) return null;
  const outside = distanceTo(i => alpha[i] >= 128, width, height);
  const inside = distanceTo(i => alpha[i] < 128, width, height);
  let field = new Float32Array(width * height);
  for (let i = 0; i < field.length; i += 1) {
    field[i] = (outside[i] > 0 ? outside[i] - 0.5 : 0.5 - inside[i]) / width;
  }
  for (let pass = 0; pass < 3; pass += 1) field = boxBlur(field, width, height, 3) as Float32Array<ArrayBuffer>;
  return field;
}

export type ContourField = { data: Float32Array; width: number; height: number };

const CONTOUR_FIELD_SIZE = 512;
const contourFields = new WeakMap<ShapesMask, ContourField | null>();

/** Distance field of a Shapes mask, computed once per mask. */
export function getContourField(mask: ShapesMask): ContourField | null {
  const cached = contourFields.get(mask);
  if (cached !== undefined) return cached;
  const { canvas } = mask;
  const ratio = Math.min(1, CONTOUR_FIELD_SIZE / Math.max(canvas.width, canvas.height, 1));
  const width = Math.max(1, Math.round(canvas.width * ratio));
  const height = Math.max(1, Math.round(canvas.height * ratio));
  const small = document.createElement('canvas');
  small.width = width;
  small.height = height;
  const context = small.getContext('2d', { willReadFrequently: true });
  let field: ContourField | null = null;
  if (context) {
    context.imageSmoothingQuality = 'high';
    context.drawImage(canvas, 0, 0, width, height);
    const rgba = context.getImageData(0, 0, width, height).data;
    const alpha = new Uint8Array(width * height);
    for (let i = 0; i < alpha.length; i += 1) alpha[i] = rgba[i * 4 + 3];
    const data = buildSignedDistanceField(alpha, width, height);
    field = data ? { data, width, height } : null;
  }
  contourFields.set(mask, field);
  return field;
}
