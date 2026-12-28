/** Edge length of the tileable blue noise the Diffuse shaders read. Mirrored in diffuse-scatter.glsl. */
export const BLUE_NOISE_SIZE = 128;

const FILTER_SIGMA = 1.5;
const FILTER_RADIUS = 5;
const FILTER_PASSES = 16;

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Acklam's inverse normal CDF; accurate to about 1e-9 for the ranks used here. */
function inverseNormal(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const tail = (q: number) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5])
    / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < 0.02425) return tail(Math.sqrt(-2 * Math.log(p)));
  if (p > 0.97575) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q
    / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/**
 * Tileable noise with a normal distribution (mean 0, variance 1) and little
 * low-frequency energy: white noise is repeatedly high-pass filtered on the
 * torus and mapped back to the target distribution by rank.
 */
export function createGaussianBlueNoise(seed: number, size = BLUE_NOISE_SIZE): Float32Array {
  const count = size * size;
  const random = createRandom(seed);
  let values: Float32Array<ArrayBufferLike> = Float32Array.from({ length: count }, random);
  const kernel = Array.from({ length: FILTER_RADIUS * 2 + 1 }, (_, index) => (
    Math.exp(-((index - FILTER_RADIUS) ** 2) / (2 * FILTER_SIGMA ** 2))
  ));
  const kernelSum = kernel.reduce((sum, weight) => sum + weight, 0);
  const wrap = (value: number) => ((value % size) + size) % size;
  const order = Uint32Array.from({ length: count }, (_, index) => index);
  const quantiles = Float32Array.from({ length: count }, (_, rank) => inverseNormal((rank + 0.5) / count));

  for (let pass = 0; pass < FILTER_PASSES; pass++) {
    const horizontal = new Float32Array(count);
    const filtered = new Float32Array(count);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let k = 0; k < kernel.length; k++) sum += kernel[k] * values[y * size + wrap(x + k - FILTER_RADIUS)];
      horizontal[y * size + x] = sum / kernelSum;
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let k = 0; k < kernel.length; k++) sum += kernel[k] * horizontal[wrap(y + k - FILTER_RADIUS) * size + x];
      filtered[y * size + x] = values[y * size + x] - sum / kernelSum;
    }
    order.sort((left, right) => filtered[left] - filtered[right] || left - right);
    const ranked = new Float32Array(count);
    for (let rank = 0; rank < count; rank++) ranked[order[rank]] = quantiles[rank];
    values = ranked;
  }
  return values as Float32Array;
}

/** RGBA32F texels: independent X and Y displacements in R and G. */
export function createDiffuseBlueNoiseTexels(): Float32Array {
  const x = createGaussianBlueNoise(11);
  const y = createGaussianBlueNoise(977);
  const texels = new Float32Array(BLUE_NOISE_SIZE * BLUE_NOISE_SIZE * 4);
  for (let index = 0; index < x.length; index++) {
    texels[index * 4] = x[index];
    texels[index * 4 + 1] = y[index];
    texels[index * 4 + 3] = 1;
  }
  return texels;
}

/** Correlation between lattice neighbours `dx`, `dy` apart, for values of variance 1. */
export function measureLatticeCorrelation(values: Float32Array, dx: number, dy: number, size = BLUE_NOISE_SIZE): number {
  let sum = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    sum += values[y * size + x] * values[((y + dy) % size) * size + ((x + dx) % size)];
  }
  return sum / (size * size);
}
