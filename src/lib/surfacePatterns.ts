import type { EffectPipelineConfig, NoiseDistortionConfig } from '../types/distortion';
import type { GradientConfig } from '../types/gradient';
import { normalizeAgate } from './agate';
import { normalizeFlowLines } from './flowLines';
import { normalizeFolds } from './folds';
import { normalizeInterference } from './interference';
import { normalizeMisregistration } from './misregistration';
import { normalizeQuasicrystal } from './quasicrystal';
import { normalizeReactionDiffusion } from './reactionDiffusion';
import { normalizeScales } from './scales';
import { normalizeStrata } from './strata';
import { normalizeThinFilm } from './thinFilm';
import { normalizeVeil } from './veil';

/**
 * Noise types that draw a pattern with the colors of the gradient. The other
 * types move the coordinates of the picture; these choose the Ramp position
 * itself, so the Generator draws them. Misregistration and Thin Film work on
 * the color found there instead. Their settings are stored on the Noise
 * config under the type's own name.
 */
const SURFACE_PATTERNS = {
  flowLines: normalizeFlowLines,
  agate: normalizeAgate,
  strata: normalizeStrata,
  reactionDiffusion: normalizeReactionDiffusion,
  interference: normalizeInterference,
  folds: normalizeFolds,
  veil: normalizeVeil,
  scales: normalizeScales,
  quasicrystal: normalizeQuasicrystal,
  misregistration: normalizeMisregistration,
  thinFilm: normalizeThinFilm,
} as const;

export type SurfacePatternType = keyof typeof SURFACE_PATTERNS;
export type SurfacePatternSettings = Partial<Pick<NoiseDistortionConfig, SurfacePatternType>>;

export const SURFACE_PATTERN_TYPES = Object.keys(SURFACE_PATTERNS) as SurfacePatternType[];

export function isSurfacePatternType(type: unknown): type is SurfacePatternType {
  return typeof type === 'string' && Object.prototype.hasOwnProperty.call(SURFACE_PATTERNS, type);
}

/** `{ [type]: normalized settings }` for a pattern type, `{}` for every other type. */
export function getSurfacePatternPatch(
  type: unknown,
  source: Partial<Record<SurfacePatternType, unknown>> = {},
): SurfacePatternSettings {
  return isSurfacePatternType(type) ? { [type]: SURFACE_PATTERNS[type](source[type]) } : {};
}

type PatternScene = {
  noiseDistortion?: Partial<NoiseDistortionConfig>;
  effectPipeline?: Pick<EffectPipelineConfig, 'version' | 'effectStack'>;
};

/** The pattern a scene draws, or null when Noise is off or displaces the picture. */
export function getActiveSurfacePattern({ noiseDistortion, effectPipeline }: PatternScene): SurfacePatternType | null {
  const type = noiseDistortion?.type;
  if (!isSurfacePatternType(type)) return null;
  const enabled = effectPipeline?.version === 'stack-v2'
    ? effectPipeline.effectStack.some(layer => layer.kind === 'noise' && layer.enabled)
    : noiseDistortion?.enabled === true;
  return enabled ? type : null;
}

/** The pipeline without its Noise layer: a pattern is part of the Generator, not of the stack. */
export function withoutNoiseLayer(pipeline: EffectPipelineConfig): EffectPipelineConfig {
  return {
    ...pipeline,
    effectStack: pipeline.effectStack.map(layer => (layer.kind === 'noise' ? { ...layer, enabled: false } : layer)),
  };
}

export function hasSurfacePatternMotion(scene: PatternScene): boolean {
  const type = getActiveSurfacePattern(scene);
  return type !== null && SURFACE_PATTERNS[type](scene.noiseDistortion?.[type]).cycles !== 0;
}

/**
 * Patterns were gradient types before they became Noise types. Moves one that a
 * saved scene still has in its gradient; it replaces the Noise of that scene.
 */
export function moveGradientPatternToNoise<T extends {
  gradient?: GradientConfig;
  noiseDistortion?: NoiseDistortionConfig;
  effectPipeline?: EffectPipelineConfig;
}>(state: T): T {
  const type: unknown = state.gradient?.gradientType;
  if (!isSurfacePatternType(type)) return state;
  const saved = state.gradient as unknown as Record<string, unknown>;
  const patterns: readonly string[] = SURFACE_PATTERN_TYPES;
  return {
    ...state,
    gradient: {
      ...Object.fromEntries(Object.entries(saved).filter(([key]) => !patterns.includes(key))),
      gradientType: 'linear',
    },
    noiseDistortion: { ...state.noiseDistortion, enabled: true, type, ...getSurfacePatternPatch(type, saved) },
    ...(Array.isArray(state.effectPipeline?.effectStack) ? {
      effectPipeline: {
        ...state.effectPipeline,
        effectStack: state.effectPipeline.effectStack.map(layer => (layer.kind === 'noise' ? { ...layer, enabled: true } : layer)),
      },
    } : {}),
  } as T;
}
