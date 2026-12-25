import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Folds Noise type: waves of one length and many directions add up to soft,
 * branching folds, shaded with colors of the Ramp. Near the Shapes outline
 * the folds run parallel to the edge.
 */
export type FoldsConfig = PatternBase & {
  /** Folds per unit (half of the canvas' shorter side). */
  density: number;
  /** Size of the broad flow that turns the folds. */
  scale: number;
  /** 0 = the plain gradient. */
  contrast: number;
  /** How much of the surface is folded. */
  spread: number;
  /** Strength of the light on the slopes. */
  shading: number;
  /** Direction the light comes from, in degrees (0 = right, 90 = up). */
  lightAngle: number;
};

const settings = definePatternSettings<FoldsConfig>({
  density: 'noise.folds.density',
  scale: 'noise.folds.scale',
  contrast: 'noise.folds.contrast',
  spread: 'noise.folds.spread',
  shading: 'noise.folds.shading',
  lightAngle: 'noise.folds.lightAngle',
  seed: 'noise.folds.seed',
  cycles: 'noise.folds.cycles',
  contourFollow: 'noise.folds.contourFollow',
  contourReach: 'noise.folds.contourReach',
});

export const DEFAULT_FOLDS = settings.defaults;
export const normalizeFolds = settings.normalize;
