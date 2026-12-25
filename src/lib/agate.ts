import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Agate Noise type: bands of irregular tone along the contours of a smooth
 * field. Near the Shapes outline the field becomes the distance to the edge,
 * so the layers grow inwards from the shape.
 */
export type AgateConfig = PatternBase & {
  /** Bands per unit of the field. */
  bands: number;
  /** Size of the pattern. */
  scale: number;
  /** 0 = the plain gradient, 1 = the bands choose the whole Ramp. */
  contrast: number;
  /** Strength of the thin bands inside the broad ones. */
  fine: number;
  /** How much the bands waver. */
  warp: number;
};

const settings = definePatternSettings<AgateConfig>({
  bands: 'noise.agate.bands',
  scale: 'noise.agate.scale',
  contrast: 'noise.agate.contrast',
  fine: 'noise.agate.fine',
  warp: 'noise.agate.warp',
  seed: 'noise.agate.seed',
  cycles: 'noise.agate.cycles',
  contourFollow: 'noise.agate.contourFollow',
  contourReach: 'noise.agate.contourReach',
});

export const DEFAULT_AGATE = settings.defaults;
export const normalizeAgate = settings.normalize;
