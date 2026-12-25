import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Strata Noise type: the gradient cut into stacked sheets, each
 * casting a soft shadow on the sheet below. Near the Shapes outline the stack
 * descends to its second sheet, so the sheets repeat the shape.
 */
export type StrataConfig = PatternBase & {
  layers: number;
  /** Size of the relief. */
  scale: number;
  /** How far the relief moves the sheet edges; 0 = straight steps. */
  relief: number;
  /** 0 = one color per sheet, 1 = the color changes continuously across the sheets. */
  blend: number;
  /** Darkness of the shadows. */
  shadow: number;
  /** Length of the shadows, in half canvas-short-side units. */
  shadowLength: number;
  /** Direction the light comes from, in degrees (0 = right, 90 = up). */
  lightAngle: number;
};

const settings = definePatternSettings<StrataConfig>({
  layers: 'noise.strata.layers',
  scale: 'noise.strata.scale',
  relief: 'noise.strata.relief',
  blend: 'noise.strata.blend',
  shadow: 'noise.strata.shadow',
  shadowLength: 'noise.strata.shadowLength',
  lightAngle: 'noise.strata.lightAngle',
  seed: 'noise.strata.seed',
  cycles: 'noise.strata.cycles',
  contourFollow: 'noise.strata.contourFollow',
  contourReach: 'noise.strata.contourReach',
});

export const DEFAULT_STRATA = settings.defaults;
export const normalizeStrata = settings.normalize;
