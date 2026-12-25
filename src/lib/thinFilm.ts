import { definePatternSettings, type PatternBase } from './surfacePattern';

/**
 * Thin Film: light reflected by an oil or soap film over the picture. The
 * thickness of the film chooses the color of the shine. The film gets thicker towards the Shapes
 * outline.
 */
export type ThinFilmConfig = PatternBase & {
  /** Size of the waves in the film. */
  scale: number;
  /** 0 = the plain picture. */
  contrast: number;
  /** Thickness at the lowest point, in nanometers. */
  thickness: number;
  /** Difference in thickness, in nanometers. */
  range: number;
  /** Amount of interference colors. */
  iridescence: number;
  /** Strength of the highlights. */
  gloss: number;
};

const settings = definePatternSettings<ThinFilmConfig>({
  scale: 'noise.thinFilm.scale',
  contrast: 'noise.thinFilm.contrast',
  thickness: 'noise.thinFilm.thickness',
  range: 'noise.thinFilm.range',
  iridescence: 'noise.thinFilm.iridescence',
  gloss: 'noise.thinFilm.gloss',
  seed: 'noise.thinFilm.seed',
  cycles: 'noise.thinFilm.cycles',
  contourFollow: 'noise.thinFilm.contourFollow',
  contourReach: 'noise.thinFilm.contourReach',
});

export const DEFAULT_THIN_FILM = settings.defaults;
export const normalizeThinFilm = settings.normalize;
