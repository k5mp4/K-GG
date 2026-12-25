import type { LatestState } from './latestState';
import type { ShapesMask } from '../lib/shapesLibrary';
import type { ColorRegionAnalysis } from '../lib/colorRegions';

/** Tile coordinates are expressed in final-output pixel space. */
export type TileRenderOptions = {
  viewport: [number, number];
  offset: [number, number];
};

/**
 * Fully named input for one low-level frame render.
 *
 * The renderer still owns the implementation, but callers no longer need to
 * rely on a long positional argument list.  The fields intentionally mirror
 * the existing render() contract one-for-one so this is a structural seam,
 * not a new rendering policy.
 */
export type RenderFrameRequest = {
  gradient: LatestState['gradient'];
  noiseDistortion: LatestState['noiseDistortion'];
  diffuse: LatestState['diffuse'];
  slitScan: LatestState['slitScan'];
  stretch: LatestState['stretch'];
  normalMap: LatestState['normalMap'];
  manualDistort: LatestState['manualDistort'];
  postprocess: LatestState['postprocess'];
  width: LatestState['width'];
  height: LatestState['height'];
  time?: number;
  animDirection?: number;
  slitAnimTimeOverride?: number | null;
  stretchScanOverride?: number | null;
  tile?: TileRenderOptions;
  sourceImageCanvas?: LatestState['sourceImageCanvas'];
  imageGradientSource?: LatestState['imageGradientSource'];
  imageGradient: LatestState['imageGradient'];
  colorRegions?: LatestState['colorRegions'];
  colorRegionsSource?: HTMLCanvasElement | null;
  colorRegionsSourceVersion?: number;
  colorRegionsAnalysis?: ColorRegionAnalysis | null;
  colorRegionsCompareOriginal?: boolean;
  noiseLoopPeriod?: number;
  animationSpeed?: number;
  imageMaskSource?: LatestState['imageMaskSource'];
  imageMaskEnabled?: LatestState['imageMaskEnabled'];
  effectPipeline?: LatestState['effectPipeline'];
  clothGradient?: LatestState['clothGradient'];
  clothTime?: number;
  clothLoopPeriod?: number;
  seamless?: LatestState['seamless'];
  texture?: LatestState['texture'];
  textureImageSource?: LatestState['textureImageSource'];
  textureNormalizedTime?: number;
  distortChroma?: LatestState['distortChroma'];
  distortChromaImageSource?: LatestState['distortChromaImageSource'];
  flowGradient?: LatestState['flowGradient'];
  flowNormalizedTime?: number;
  flowLoopEnabled?: boolean;
  flowSessionId?: string;
  datamosh?: LatestState['datamosh'];
  coneView?: LatestState['coneView'];
  /** Shared Material Field after keyframes, and its loop phase in turns. */
  materialField?: LatestState['materialField'];
  materialPhase?: number;
  /** Ice optics after keyframes, and its light phase in turns. */
  ice?: LatestState['ice'];
  iceLightPhase?: number;
  iceSurfacePhase?: number;
  /** SANDBOX Shapes, applied after the whole frame by renderShapesPass. */
  shapes?: LatestState['shapes'];
  shapesMask?: ShapesMask | null;
  shapesNormalizedTime?: number;
  shapesAnimated?: boolean;
  /** Loop phase that moves the surface patterns (Flow Lines, Agate, Strata, Interference, Folds and the others in surfacePatterns.ts); 0 while Animation is off. */
  patternTime?: number;
};
