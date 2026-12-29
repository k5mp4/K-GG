import type { MessageKey } from '../../i18n/messages';
import type { EffectStackKind } from '../../types/distortion';

/** Layers that are always listed in the apply order. */
export const BASIC_EFFECT_STACK_KINDS: readonly EffectStackKind[] = ['noise', 'slit', 'diffuse'];

export const isBasicEffectStackKind = (kind: EffectStackKind): boolean => BASIC_EFFECT_STACK_KINDS.includes(kind);

export type EffectStackGenreId = 'repeat' | 'warp' | 'glass' | 'surface';

export type EffectStackGenre = {
  id: EffectStackGenreId;
  labelKey: MessageKey;
  kinds: readonly EffectStackKind[];
};

/**
 * The other layers by what the effect does to the image. A layer waits under
 * its genre until it is used, then moves into the apply order.
 */
export const EFFECT_STACK_GENRES: readonly EffectStackGenre[] = [
  { id: 'repeat', labelKey: 'stack.genre.repeat', kinds: ['mirror', 'kaleidoscope', 'voronoi'] },
  { id: 'warp', labelKey: 'stack.genre.warp', kinds: ['distort', 'stretch', 'datamosh'] },
  { id: 'glass', labelKey: 'stack.genre.glass', kinds: ['glass', 'glassTile', 'ice', 'distortChroma'] },
  { id: 'surface', labelKey: 'stack.genre.surface', kinds: ['cone', 'texture'] },
];
