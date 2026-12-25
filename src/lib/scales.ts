import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Scales: overlapping fish scales or feathers, each with a gradient of its own. Near the Shapes outline the colors run
 * from the edge inwards.
 */
export type ScalesConfig = PatternBase & {
  /** Size of a scale. */
  scale: number;
  /** 0 = the plain gradient. */
  contrast: number;
  /** Fine ribs that make the scales look like feathers. */
  ribs: number;
  /** Shadow a scale throws on the one below it. */
  shadow: number;
  /** How far the rows bend. */
  sway: number;
  /** Difference in color from scale to scale. */
  variation: number;
};

const settings = definePatternSettings<ScalesConfig>({
  scale: 'noise.scales.scale',
  contrast: 'noise.scales.contrast',
  ribs: 'noise.scales.ribs',
  shadow: 'noise.scales.shadow',
  sway: 'noise.scales.sway',
  variation: 'noise.scales.variation',
  seed: 'noise.scales.seed',
  cycles: 'noise.scales.cycles',
  contourFollow: 'noise.scales.contourFollow',
  contourReach: 'noise.scales.contourReach',
});

export const DEFAULT_SCALES = settings.defaults;
export const normalizeScales = settings.normalize;
