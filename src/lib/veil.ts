import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Light Veil: a thin sheet folded over itself, seen against the light. The
 * sheet is brighter where more layers of it overlap. Near the Shapes outline the folds run
 * along the edge.
 */
export type VeilConfig = PatternBase & {
  /** Size of the folds. */
  scale: number;
  /** 0 = the plain gradient. */
  contrast: number;
  /** How far the sheet folds back over itself. */
  fold: number;
  /** Blur of the edges of the sheet. */
  softness: number;
  /** Direction the folds run in, in degrees (90 = up). */
  angle: number;
};

const settings = definePatternSettings<VeilConfig>({
  scale: 'noise.veil.scale',
  contrast: 'noise.veil.contrast',
  fold: 'noise.veil.fold',
  softness: 'noise.veil.softness',
  angle: 'noise.veil.angle',
  seed: 'noise.veil.seed',
  cycles: 'noise.veil.cycles',
  contourFollow: 'noise.veil.contourFollow',
  contourReach: 'noise.veil.contourReach',
});

export const DEFAULT_VEIL = settings.defaults;
export const normalizeVeil = settings.normalize;
