import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Misregistration: the picture printed in three spot colors of the Ramp, as
 * halftone plates that do not quite line up. Near the Shapes outline the dark plate
 * prints more, like ink squeezed out at the edge.
 */
export type MisregistrationConfig = PatternBase & {
  /** Halftone dots per unit (half of the canvas' shorter side). */
  dots: number;
  /** 0 = the plain picture. */
  contrast: number;
  /** Distance between the plates. */
  shift: number;
  /** How unevenly the plates take the ink. */
  unevenness: number;
  /** 0 = white, 1 = warm uncoated paper. */
  paper: number;
  /** Grain of the paper. */
  grain: number;
};

const settings = definePatternSettings<MisregistrationConfig>({
  dots: 'noise.misregistration.dots',
  contrast: 'noise.misregistration.contrast',
  shift: 'noise.misregistration.shift',
  unevenness: 'noise.misregistration.unevenness',
  paper: 'noise.misregistration.paper',
  grain: 'noise.misregistration.grain',
  seed: 'noise.misregistration.seed',
  cycles: 'noise.misregistration.cycles',
  contourFollow: 'noise.misregistration.contourFollow',
  contourReach: 'noise.misregistration.contourReach',
});

export const DEFAULT_MISREGISTRATION = settings.defaults;
export const normalizeMisregistration = settings.normalize;
