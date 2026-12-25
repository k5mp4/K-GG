import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Quasicrystal: waves from evenly spread directions add up to a symmetric
 * pattern that never repeats. Near the Shapes outline the rings run
 * along the edge.
 */
export type QuasicrystalConfig = PatternBase & {
  /** Number of wave directions. */
  symmetry: number;
  /** Size of the pattern. */
  scale: number;
  /** 0 = the plain gradient. */
  contrast: number;
  /** How many rings the waves are cut into. */
  bands: number;
};

const settings = definePatternSettings<QuasicrystalConfig>({
  symmetry: 'noise.quasicrystal.symmetry',
  scale: 'noise.quasicrystal.scale',
  contrast: 'noise.quasicrystal.contrast',
  bands: 'noise.quasicrystal.bands',
  seed: 'noise.quasicrystal.seed',
  cycles: 'noise.quasicrystal.cycles',
  contourFollow: 'noise.quasicrystal.contourFollow',
  contourReach: 'noise.quasicrystal.contourReach',
});

export const DEFAULT_QUASICRYSTAL = settings.defaults;
export const normalizeQuasicrystal = settings.normalize;
