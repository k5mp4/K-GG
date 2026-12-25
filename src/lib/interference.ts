import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Interference Noise type: two sets of fine rings whose offset shows up as broad
 * color bands. Near the Shapes outline the offset becomes the distance to the
 * edge, so the bands repeat the shape.
 */
export type InterferenceConfig = PatternBase & {
  /** Fine lines per unit (half of the canvas' shorter side). */
  lines: number;
  /** Broad bands between the axis of the two centres and either side. */
  bands: number;
  /** 0 = the plain gradient, 1 = the interference chooses the whole Ramp. */
  contrast: number;
  /** Strength of the fine lines inside the bands. */
  fine: number;
  /** How much the bands waver. */
  warp: number;
};

const settings = definePatternSettings<InterferenceConfig>({
  lines: 'noise.interference.lines',
  bands: 'noise.interference.bands',
  contrast: 'noise.interference.contrast',
  fine: 'noise.interference.fine',
  warp: 'noise.interference.warp',
  seed: 'noise.interference.seed',
  cycles: 'noise.interference.cycles',
  contourFollow: 'noise.interference.contourFollow',
  contourReach: 'noise.interference.contourReach',
});

export const DEFAULT_INTERFERENCE = settings.defaults;
export const normalizeInterference = settings.normalize;
