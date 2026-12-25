import {
  clamp01,
  hexToRgb01,
  oklabToRgb,
  oklchToOklab,
  rgb01ToHex,
  rgbToOklab,
  rgbToOklch,
  wrapHue,
  type Oklab,
} from './colorSpace';
import { generatePerceptualGradient } from './perceptualGradient';
import { parseSvgViewBox } from './shapesLibrary';
import {
  cloneGradientConfig,
  createDefaultRegionGradient,
  type ColorRegion,
  type ColorRegionFitMode,
} from '../types/colorRegions';
import {
  defaultEdgeHandles,
  legacyProjection,
  normalizeMeshGradientConfig,
  type GradientConfig,
  type Vec2Tuple,
} from '../types/gradient';
import { normalizeFreeform } from './freeform';

export const COLOR_REGIONS_MAX_SOURCE_DIMENSION = 2048;
export const COLOR_REGIONS_ANALYSIS_MAX_DIMENSION = 384;
export const COLOR_REGIONS_SVG_MAX_BYTES = 2 * 1024 * 1024;
const OPAQUE_ALPHA_THRESHOLD = 20;

export type ColorRegionAnalysis = {
  /** Analysis grid width (<= 384). */
  width: number;
  /** Analysis grid height (<= 384). */
  height: number;
  /** Original full-resolution source width. */
  sourceWidth: number;
  /** Original full-resolution source height. */
  sourceHeight: number;
  /** Row-major top-down RGBA bytes of the analysis grid. */
  rgba: Uint8ClampedArray;
  /** Packed OKLab values (L, a, b) per pixel, length width * height * 3. */
  oklab: Float32Array;
  /** Dominant colors extracted from opaque pixels. */
  dominantColors: DominantColorSwatch[];
};

export type DominantColorSwatch = {
  hex: string;
  /** Share of opaque pixels (0..1). */
  share: number;
  /** Representative UV in image space (bottom-left origin). */
  samplePoint: Vec2Tuple;
};

export type UvBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export type SampledSourcePixel = {
  hex: string;
  alpha: number;
  oklab: Oklab;
  imageUv: Vec2Tuple;
};

function oklabDistance(L1: number, a1: number, b1: number, L2: number, a2: number, b2: number): number {
  const dL = L1 - L2;
  const da = a1 - a2;
  const db = b1 - b2;
  return Math.sqrt(dL * dL + da * da + db * db);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Maps canvas UV (bottom-left origin [0..1]) to source image UV (bottom-left origin).
 * Returns null if the point falls outside the fitted image under `contain`.
 */
export function canvasUvToImageUv(
  canvasUv: Vec2Tuple,
  canvasWidth: number,
  canvasHeight: number,
  imageWidth: number,
  imageHeight: number,
  fitMode: ColorRegionFitMode,
): Vec2Tuple | null {
  const cAspect = Math.max(canvasWidth, 1) / Math.max(canvasHeight, 1);
  const iAspect = Math.max(imageWidth, 1) / Math.max(imageHeight, 1);
  let u = canvasUv[0];
  let v = canvasUv[1];

  if (fitMode === 'contain') {
    if (iAspect > cAspect) {
      // Image is wider than canvas: letterboxed vertically
      const scaleY = cAspect / iAspect;
      v = (v - 0.5) / scaleY + 0.5;
    } else {
      // Image is taller than canvas: pillarboxed horizontally
      const scaleX = iAspect / cAspect;
      u = (u - 0.5) / scaleX + 0.5;
    }
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    return [u, v];
  }

  if (fitMode === 'cover') {
    if (iAspect > cAspect) {
      u = 0.5 + (u - 0.5) * (cAspect / iAspect);
    } else {
      v = 0.5 + (v - 0.5) * (iAspect / cAspect);
    }
    return [clamp01(u), clamp01(v)];
  }

  // 'fill'
  return [clamp01(u), clamp01(v)];
}

/**
 * Inverse of canvasUvToImageUv: maps source image UV (bottom-left origin) to canvas UV.
 */
export function imageUvToCanvasUv(
  imageUv: Vec2Tuple,
  canvasWidth: number,
  canvasHeight: number,
  imageWidth: number,
  imageHeight: number,
  fitMode: ColorRegionFitMode,
): Vec2Tuple {
  const cAspect = Math.max(canvasWidth, 1) / Math.max(canvasHeight, 1);
  const iAspect = Math.max(imageWidth, 1) / Math.max(imageHeight, 1);
  let u = imageUv[0];
  let v = imageUv[1];

  if (fitMode === 'contain') {
    if (iAspect > cAspect) {
      const scaleY = cAspect / iAspect;
      v = 0.5 + (v - 0.5) * scaleY;
    } else {
      const scaleX = iAspect / cAspect;
      u = 0.5 + (u - 0.5) * scaleX;
    }
    return [u, v];
  }

  if (fitMode === 'cover') {
    if (iAspect > cAspect) {
      u = 0.5 + (u - 0.5) * (iAspect / cAspect);
    } else {
      v = 0.5 + (v - 0.5) * (cAspect / iAspect);
    }
    return [u, v];
  }

  return [u, v];
}

/**
 * Pure extraction of dominant color clusters in OKLab space from opaque pixels.
 */
export function extractDominantColors(
  rgba: Uint8ClampedArray,
  oklab: Float32Array,
  width: number,
  height: number,
  maxColors = 8,
): DominantColorSwatch[] {
  const totalPixels = width * height;
  if (totalPixels === 0) return [];

  // Quantize sRGB into 4-bit bins (16^3 = 4096 max) for fast exact frequency grouping.
  type Bin = {
    count: number;
    sumR: number;
    sumG: number;
    sumB: number;
    sumL: number;
    sumA: number;
    sumLabB: number;
    sampleIndex: number;
  };
  const bins = new Map<number, Bin>();
  let opaqueCount = 0;

  for (let i = 0; i < totalPixels; i += 1) {
    const a = rgba[i * 4 + 3];
    if (a < OPAQUE_ALPHA_THRESHOLD) continue;
    opaqueCount += 1;
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let bin = bins.get(key);
    if (!bin) {
      bin = { count: 0, sumR: 0, sumG: 0, sumB: 0, sumL: 0, sumA: 0, sumLabB: 0, sampleIndex: i };
      bins.set(key, bin);
    }
    bin.count += 1;
    bin.sumR += r;
    bin.sumG += g;
    bin.sumB += b;
    bin.sumL += oklab[i * 3];
    bin.sumA += oklab[i * 3 + 1];
    bin.sumLabB += oklab[i * 3 + 2];
  }

  if (opaqueCount === 0) return [];

  const sortedBins = Array.from(bins.values()).sort((x, y) => y.count - x.count);
  const MERGE_DISTANCE = 0.085;
  const MIN_SHARE = 0.004;

  type Cluster = {
    count: number;
    L: number;
    a: number;
    b: number;
    r: number;
    g: number;
    blue: number;
    sampleIndex: number;
  };
  const clusters: Cluster[] = [];

  for (const bin of sortedBins) {
    const L = bin.sumL / bin.count;
    const a = bin.sumA / bin.count;
    const b = bin.sumLabB / bin.count;
    const r = bin.sumR / bin.count / 255;
    const g = bin.sumG / bin.count / 255;
    const blue = bin.sumB / bin.count / 255;

    let merged = false;
    for (const cluster of clusters) {
      if (oklabDistance(L, a, b, cluster.L, cluster.a, cluster.b) <= MERGE_DISTANCE) {
        const nextCount = cluster.count + bin.count;
        const w1 = cluster.count / nextCount;
        const w2 = bin.count / nextCount;
        cluster.L = cluster.L * w1 + L * w2;
        cluster.a = cluster.a * w1 + a * w2;
        cluster.b = cluster.b * w1 + b * w2;
        cluster.r = cluster.r * w1 + r * w2;
        cluster.g = cluster.g * w1 + g * w2;
        cluster.blue = cluster.blue * w1 + blue * w2;
        cluster.count = nextCount;
        merged = true;
        break;
      }
    }
    if (!merged && clusters.length < maxColors * 2) {
      clusters.push({ count: bin.count, L, a, b, r, g, blue, sampleIndex: bin.sampleIndex });
    }
  }

  return clusters
    .sort((x, y) => y.count - x.count)
    .filter((c, idx) => idx === 0 || c.count / opaqueCount >= MIN_SHARE)
    .slice(0, maxColors)
    .map(c => {
      const px = c.sampleIndex % width;
      const py = Math.floor(c.sampleIndex / width);
      return {
        hex: rgb01ToHex({ r: c.r, g: c.g, b: c.blue }),
        share: c.count / opaqueCount,
        samplePoint: [
          (px + 0.5) / width,
          1 - (py + 0.5) / height,
        ] as Vec2Tuple,
      };
    });
}

/** Builds a pure analysis object from top-down RGBA pixel data. */
export function buildColorRegionAnalysisFromImageData(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  sourceWidth = width,
  sourceHeight = height,
): ColorRegionAnalysis {
  const count = width * height;
  const oklab = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const lab = rgbToOklab({
      r: rgba[i * 4] / 255,
      g: rgba[i * 4 + 1] / 255,
      b: rgba[i * 4 + 2] / 255,
    });
    oklab[i * 3] = lab.L;
    oklab[i * 3 + 1] = lab.a;
    oklab[i * 3 + 2] = lab.b;
  }
  const dominantColors = extractDominantColors(rgba, oklab, width, height, 8);
  return {
    width,
    height,
    sourceWidth,
    sourceHeight,
    rgba,
    oklab,
    dominantColors,
  };
}

export function sampleSourceColorAtCanvasUv(
  analysis: ColorRegionAnalysis,
  canvasUv: Vec2Tuple,
  canvasWidth: number,
  canvasHeight: number,
  fitMode: ColorRegionFitMode,
): SampledSourcePixel | null {
  const imageUv = canvasUvToImageUv(
    canvasUv,
    canvasWidth,
    canvasHeight,
    analysis.sourceWidth,
    analysis.sourceHeight,
    fitMode,
  );
  if (!imageUv) return null;
  const x = Math.max(0, Math.min(analysis.width - 1, Math.floor(imageUv[0] * analysis.width)));
  const y = Math.max(0, Math.min(analysis.height - 1, Math.floor((1 - imageUv[1]) * analysis.height)));
  const idx = y * analysis.width + x;
  const alpha = analysis.rgba[idx * 4 + 3] / 255;
  if (analysis.rgba[idx * 4 + 3] < OPAQUE_ALPHA_THRESHOLD) return null;
  const hex = rgb01ToHex({
    r: analysis.rgba[idx * 4] / 255,
    g: analysis.rgba[idx * 4 + 1] / 255,
    b: analysis.rgba[idx * 4 + 2] / 255,
  });
  return {
    hex,
    alpha,
    oklab: {
      L: analysis.oklab[idx * 3],
      a: analysis.oklab[idx * 3 + 1],
      b: analysis.oklab[idx * 3 + 2],
    },
    imageUv,
  };
}

/**
 * Evaluates a single pixel's OKLab soft color match against seed & excluded colors.
 */
export function evaluateColorMatch(
  L: number,
  a: number,
  b: number,
  seeds: readonly Oklab[],
  excludes: readonly Oklab[],
  tolerance: number,
  feather: number,
): number {
  if (seeds.length === 0) return 0;
  let minSeedDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < seeds.length; i += 1) {
    const s = seeds[i];
    const d = oklabDistance(L, a, b, s.L, s.a, s.b);
    if (d < minSeedDist) minSeedDist = d;
  }
  let weight = 1 - smoothstep(tolerance, tolerance + Math.max(feather, 1e-4), minSeedDist);
  if (weight <= 0) return 0;

  if (excludes.length > 0) {
    let minExcludeDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < excludes.length; i += 1) {
      const e = excludes[i];
      const d = oklabDistance(L, a, b, e.L, e.a, e.b);
      if (d < minExcludeDist) minExcludeDist = d;
    }
    const excludeCutoff = tolerance * 0.75;
    const keep = smoothstep(excludeCutoff, excludeCutoff + Math.max(feather, 1e-4), minExcludeDist);
    weight *= keep;
  }
  return weight;
}

/**
 * Computes a soft mask (0..255, top-down row-major) for a region over the analysis grid.
 * When `region.contiguous` is true and `seedPoint` is set, restricts the mask to
 * pixels connected to the seed point via 4-neighbor BFS flood-fill.
 */
export function computeColorRegionMask(
  analysis: ColorRegionAnalysis,
  region: Pick<ColorRegion, 'seedColors' | 'excludedColors' | 'tolerance' | 'feather' | 'contiguous' | 'seedPoint'>,
): Uint8Array {
  const { width, height, rgba, oklab } = analysis;
  const count = width * height;
  const mask = new Uint8Array(count);
  if (region.seedColors.length === 0) return mask;

  const seeds = region.seedColors.map(hex => rgbToOklab(hexToRgb01(hex)));
  const excludes = region.excludedColors.map(hex => rgbToOklab(hexToRgb01(hex)));

  if (!region.contiguous || !region.seedPoint) {
    for (let i = 0; i < count; i += 1) {
      const alpha = rgba[i * 4 + 3] / 255;
      if (alpha <= 0) continue;
      const w = evaluateColorMatch(
        oklab[i * 3],
        oklab[i * 3 + 1],
        oklab[i * 3 + 2],
        seeds,
        excludes,
        region.tolerance,
        region.feather,
      );
      if (w > 0) mask[i] = Math.round(clamp01(w * alpha) * 255);
    }
    return mask;
  }

  // Contiguous flood-fill from seedPoint (image UV, bottom-left origin).
  const sx = Math.max(0, Math.min(width - 1, Math.floor(region.seedPoint[0] * width)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor((1 - region.seedPoint[1]) * height)));
  const startIdx = sy * width + sx;
  const visited = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;

  const visit = (idx: number) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    const alpha = rgba[idx * 4 + 3] / 255;
    if (alpha <= 0) return;
    const w = evaluateColorMatch(
      oklab[idx * 3],
      oklab[idx * 3 + 1],
      oklab[idx * 3 + 2],
      seeds,
      excludes,
      region.tolerance,
      region.feather,
    );
    if (w <= 0.01) return;
    mask[idx] = Math.round(clamp01(w * alpha) * 255);
    queue[tail] = idx;
    tail += 1;
  };

  visit(startIdx);
  while (head < tail) {
    const idx = queue[head];
    head += 1;
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) visit(idx - 1);
    if (x + 1 < width) visit(idx + 1);
    if (y > 0) visit(idx - width);
    if (y + 1 < height) visit(idx + width);
  }
  return mask;
}

/**
 * Finds the tight bounding box of a region in Canvas UV space (bottom-left origin).
 * Returns null if the region matches zero pixels.
 */
export function computeRegionBoundingBox(
  analysis: ColorRegionAnalysis,
  region: Pick<ColorRegion, 'seedColors' | 'excludedColors' | 'tolerance' | 'feather' | 'contiguous' | 'seedPoint'>,
  canvasWidth: number,
  canvasHeight: number,
  fitMode: ColorRegionFitMode,
): UvBounds | null {
  const mask = computeColorRegionMask(analysis, region);
  const { width, height } = analysis;
  let minPx = width;
  let maxPx = -1;
  let minPy = height;
  let maxPy = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (mask[row + x] < 32) continue;
      if (x < minPx) minPx = x;
      if (x > maxPx) maxPx = x;
      if (y < minPy) minPy = y;
      if (y > maxPy) maxPy = y;
    }
  }
  if (maxPx < minPx || maxPy < minPy) return null;

  // Top-down pixel coords -> bottom-left image UV -> canvas UV.
  const imgMinX = minPx / width;
  const imgMaxX = (maxPx + 1) / width;
  const imgMinY = 1 - (maxPy + 1) / height;
  const imgMaxY = 1 - minPy / height;

  const bl = imageUvToCanvasUv([imgMinX, imgMinY], canvasWidth, canvasHeight, analysis.sourceWidth, analysis.sourceHeight, fitMode);
  const tr = imageUvToCanvasUv([imgMaxX, imgMaxY], canvasWidth, canvasHeight, analysis.sourceWidth, analysis.sourceHeight, fitMode);

  const minX = Math.max(0, Math.min(1, bl[0]));
  const maxX = Math.max(0, Math.min(1, tr[0]));
  const minY = Math.max(0, Math.min(1, bl[1]));
  const maxY = Math.max(0, Math.min(1, tr[1]));

  if (maxX - minX < 0.002 && maxY - minY < 0.002) return null;
  return { minX, maxX, minY, maxY };
}

/**
 * Fits a GradientConfig's spatial anchors / points to a Canvas UV bounding box.
 */
export function fitGradientToBounds(gradient: GradientConfig, bounds: UvBounds): GradientConfig {
  const next = cloneGradientConfig(gradient);
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cy = (bounds.minY + bounds.maxY) * 0.5;
  const spanX = Math.max(bounds.maxX - bounds.minX, 0.02);
  const spanY = Math.max(bounds.maxY - bounds.minY, 0.02);

  const type = next.gradientType;
  if (type === 'radial' || type === 'diamond' || type === 'angle') {
    const radius = Math.max(spanX, spanY) * 0.55;
    next.anchors = [
      [cx, cy],
      [cx + radius, cy],
      [cx, cy],
      [cx, cy],
    ];
  } else if (type === 'fourcolor') {
    next.anchors = [
      [bounds.minX, bounds.minY],
      [bounds.maxX, bounds.minY],
      [bounds.minX, bounds.maxY],
      [bounds.maxX, bounds.maxY],
    ];
  } else if (type === 'bezier') {
    const a0: Vec2Tuple = [bounds.minX, bounds.maxY];
    const a1: Vec2Tuple = [bounds.maxX, bounds.minY];
    next.anchors = [a0, a1, [cx, cy], [cx, cy]];
    next.bezierControls = [
      [a0[0] + (a1[0] - a0[0]) / 3, a0[1] + (a1[1] - a0[1]) / 3],
      [a0[0] + (a1[0] - a0[0]) * (2 / 3), a0[1] + (a1[1] - a0[1]) * (2 / 3)],
    ];
  } else if (type === 'freeform') {
    const points = normalizeFreeform(next.freeform);
    const scale = Math.max(spanX, spanY);
    next.freeform = points.map((pt, idx) => {
      const fx = idx % 2 === 0 ? 0.18 : 0.82;
      const fy = idx < 2 ? 0.82 : 0.18;
      return {
        ...pt,
        x: bounds.minX + spanX * fx,
        y: bounds.minY + spanY * fy,
        radius: Math.max(0.08, Math.min(0.6, scale * 0.55)),
      };
    });
  } else if (type === 'mesh') {
    const mesh = normalizeMeshGradientConfig(next.mesh);
    const points: Vec2Tuple[] = [];
    for (let r = 0; r < mesh.rows; r += 1) {
      const v = mesh.rows === 1 ? 0 : r / (mesh.rows - 1);
      for (let c = 0; c < mesh.columns; c += 1) {
        const u = mesh.columns === 1 ? 0 : c / (mesh.columns - 1);
        points.push([bounds.minX + u * spanX, bounds.minY + v * spanY]);
      }
    }
    const edgeHandles = defaultEdgeHandles(points, mesh.rows, mesh.columns);
    const projection = legacyProjection({ points, edgeHandles, rows: mesh.rows, columns: mesh.columns });
    next.mesh = normalizeMeshGradientConfig({
      ...mesh,
      points,
      edgeHandles,
      ...projection,
    });
  } else {
    // linear: pleasant top-left to bottom-right lighting diagonal across the region
    next.anchors = [
      [bounds.minX, bounds.maxY],
      [bounds.maxX, bounds.minY],
      [cx, cy],
      [cx, cy],
    ];
  }
  return next;
}

/**
 * Generates an immediately attractive Soft Light gradient tailored to a seed color,
 * highlighting warm/bright top and deeper shifted shadow bottom.
 */
export function createSmartRegionGradient(seedHex: string, bounds?: UvBounds | null): GradientConfig {
  const base = rgbToOklch(hexToRgb01(seedHex));
  const hue = base.C < 0.015 ? 220 : base.H;
  const hiColor = rgb01ToHex(oklabToRgb(oklchToOklab({
    L: clamp01(Math.max(base.L + 0.24, 0.78)),
    C: Math.min(0.18, Math.max(base.C * 0.85, 0.06)),
    H: wrapHue(hue - 22),
  })));
  const midColor = rgb01ToHex(oklabToRgb(oklchToOklab({
    L: clamp01(Math.max(0.35, Math.min(0.75, base.L + 0.04))),
    C: Math.min(0.22, Math.max(base.C * 1.15, 0.1)),
    H: wrapHue(hue + 8),
  })));
  const loColor = rgb01ToHex(oklabToRgb(oklchToOklab({
    L: clamp01(Math.min(base.L - 0.24, 0.24)),
    C: Math.min(0.18, Math.max(base.C * 0.9, 0.08)),
    H: wrapHue(hue + 38),
  })));
  const grad: GradientConfig = {
    ...createDefaultRegionGradient(seedHex),
    stops: [
      { position: 0, color: hiColor },
      { position: 0.5, color: midColor },
      { position: 1, color: loColor },
    ],
  };
  return bounds ? fitGradientToBounds(grad, bounds) : grad;
}

/**
 * Generates cohesive, harmonious gradients across multiple regions in one click
 * using K-GG's perceptual OKLCH trajectory generator.
 */
export function generateHarmonyGradientsForRegions(
  regions: readonly ColorRegion[],
  variationIndex = 0,
): Map<string, GradientConfig> {
  const result = new Map<string, GradientConfig>();
  if (regions.length === 0) return result;
  const families = ['sweep', 'soft', 'deep', 'pastel', 'accent'] as const;
  const baseHueShift = (variationIndex * 53) % 360;
  const family = families[Math.abs(variationIndex) % families.length];

  regions.forEach((region, index) => {
    const seed = rgbToOklch(hexToRgb01(region.seedColors[0] ?? '#808080'));
    const startHue = wrapHue((seed.C < 0.015 ? 200 : seed.H) + baseHueShift + index * 32);
    const stops = generatePerceptualGradient({
      family,
      baseHue: startHue,
      hueTravel: 95,
      brightness: 0.54,
      contrast: 0.62,
      chroma: 0.78,
      accentPosition: 0.5,
      accentWidth: 0.25,
      stopCount: 4,
    });
    const next = cloneGradientConfig(region.gradient);
    next.stops = stops.map(s => ({ position: s.position, color: s.color }));
    next.rampColorMode = 'oklab';
    next.rampInterpolation = 'ease';
    result.set(region.id, next);
  });
  return result;
}

/**
 * Finds the topmost region that matches the clicked canvas point (or null if none matches).
 */
export function findRegionAtCanvasUv(
  analysis: ColorRegionAnalysis,
  regions: readonly ColorRegion[],
  canvasUv: Vec2Tuple,
  canvasWidth: number,
  canvasHeight: number,
  fitMode: ColorRegionFitMode,
): ColorRegion | null {
  const sampled = sampleSourceColorAtCanvasUv(analysis, canvasUv, canvasWidth, canvasHeight, fitMode);
  if (!sampled) return null;
  const px = Math.max(0, Math.min(analysis.width - 1, Math.floor(sampled.imageUv[0] * analysis.width)));
  const py = Math.max(0, Math.min(analysis.height - 1, Math.floor((1 - sampled.imageUv[1]) * analysis.height)));
  const idx = py * analysis.width + px;

  for (let i = regions.length - 1; i >= 0; i -= 1) {
    const region = regions[i];
    if (region.contiguous) {
      const mask = computeColorRegionMask(analysis, region);
      if (mask[idx] >= 64) return region;
    } else {
      const seeds = region.seedColors.map(hex => rgbToOklab(hexToRgb01(hex)));
      const excludes = region.excludedColors.map(hex => rgbToOklab(hexToRgb01(hex)));
      const weight = evaluateColorMatch(
        sampled.oklab.L,
        sampled.oklab.a,
        sampled.oklab.b,
        seeds,
        excludes,
        region.tolerance,
        region.feather,
      );
      if (weight >= 0.35) return region;
    }
  }
  return null;
}

// ===== Safe SVG & Image File Loading =====

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_REMOVED_ELEMENTS = [
  'script', 'foreignObject', 'iframe', 'audio', 'video',
  'animate', 'animateMotion', 'animateTransform', 'set',
];

export function isUnsafeSvgHref(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  // Allow only internal fragment references (#id)
  return trimmed.length > 0 && !trimmed.startsWith('#');
}

/**
 * Sanitizes an SVG document while preserving its authored fill/stroke colors and alpha.
 */
export function prepareColorRegionSvg(
  markup: string,
  maxDimension = COLOR_REGIONS_MAX_SOURCE_DIMENSION,
): { markup: string; width: number; height: number } {
  if (markup.length > COLOR_REGIONS_SVG_MAX_BYTES) {
    throw new Error('SVGファイルが大きすぎます（上限 2 MiB）');
  }
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('有効なSVGファイルではありません');
  }
  for (const tag of SVG_REMOVED_ELEMENTS) {
    for (const el of Array.from(svg.getElementsByTagName(tag))) el.remove();
  }
  for (const el of [svg, ...Array.from(svg.getElementsByTagName('*'))]) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }
      if ((name === 'href' || name === 'xlink:href') && isUnsafeSvgHref(attr.value)) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === 'style' && /url\(\s*['"]?(?:https?:|data:|javascript:)/i.test(attr.value)) {
        el.removeAttribute(attr.name);
      }
    }
  }

  const viewBox = parseSvgViewBox(svg) ?? { x: 0, y: 0, width: 1024, height: 1024 };
  const scale = maxDimension / Math.max(viewBox.width, viewBox.height);
  const width = Math.max(1, Math.round(viewBox.width * scale));
  const height = Math.max(1, Math.round(viewBox.height * scale));
  svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', SVG_NS);

  return {
    markup: new XMLSerializer().serializeToString(svg),
    width,
    height,
  };
}

function createAnalysisFromCanvas(sourceCanvas: HTMLCanvasElement): ColorRegionAnalysis {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const scale = Math.min(1, COLOR_REGIONS_ANALYSIS_MAX_DIMENSION / Math.max(sw, sh, 1));
  const aw = Math.max(1, Math.round(sw * scale));
  const ah = Math.max(1, Math.round(sh * scale));
  const small = document.createElement('canvas');
  small.width = aw;
  small.height = ah;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2Dコンテキストの取得に失敗しました');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceCanvas, 0, 0, aw, ah);
  const data = ctx.getImageData(0, 0, aw, ah).data;
  return buildColorRegionAnalysisFromImageData(data, aw, ah, sw, sh);
}

/**
 * Loads a PNG/JPG/WebP/SVG file into a full-resolution canvas and precomputed OKLab analysis grid.
 */
export async function loadColorRegionSourceFromFile(
  file: File,
  maxDimension = COLOR_REGIONS_MAX_SOURCE_DIMENSION,
): Promise<{ canvas: HTMLCanvasElement; analysis: ColorRegionAnalysis; name: string }> {
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  let url: string;
  let targetW = 0;
  let targetH = 0;

  if (isSvg) {
    const markup = await file.text();
    const prepared = prepareColorRegionSvg(markup, maxDimension);
    targetW = prepared.width;
    targetH = prepared.height;
    url = URL.createObjectURL(new Blob([prepared.markup], { type: 'image/svg+xml' }));
  } else {
    url = URL.createObjectURL(file);
  }

  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const naturalW = targetW || img.naturalWidth || img.width || 1024;
    const naturalH = targetH || img.naturalHeight || img.height || 1024;
    const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH, 1));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2Dコンテキストの取得に失敗しました');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const analysis = createAnalysisFromCanvas(canvas);
    return { canvas, analysis, name: file.name };
  } finally {
    URL.revokeObjectURL(url);
  }
}
