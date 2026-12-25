import { clampParameter, getParameterDefault, getParameterLimit, type ParameterLimitKey } from './parameterLimits';

/** Settings shared by every surface pattern (the Noise types in surfacePatterns.ts). */
export type PatternBase = {
  /** Selects another part of the field. */
  seed: number;
  /** Whole motion cycles per animation loop; negative values run backwards. */
  cycles: number;
  /** How strictly the pattern adapts to the Shapes outline near it. */
  contourFollow: number;
  /** Distance from the outline over which it does, relative to the shape's shorter side. */
  contourReach: number;
};

/** Defaults and normalization of a settings object made of limited numbers only. */
export function definePatternSettings<Config extends PatternBase>(limitKeys: Record<keyof Config, ParameterLimitKey>): {
  defaults: Config;
  normalize: (value: unknown) => Config;
} {
  const keys = Object.keys(limitKeys) as Array<keyof Config>;
  const defaults = Object.fromEntries(keys.map(key => [key, getParameterDefault(limitKeys[key])])) as unknown as Config;
  return {
    defaults,
    normalize: value => {
      const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof Config, unknown>>;
      return Object.fromEntries(
        keys.map(key => [key, clampParameter(raw[key], defaults[key] as number, getParameterLimit(limitKeys[key]))]),
      ) as unknown as Config;
    },
  };
}

/** Motion phase in 0..1. Whole cycles make the end of the loop equal its start. */
export function resolvePatternPhase(config: Pick<PatternBase, 'cycles'>, time: number): number {
  const phase = config.cycles * (Number.isFinite(time) ? time : 0);
  return phase - Math.floor(phase);
}

const fract = (x: number) => x - Math.floor(x);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** CPU version of patternHash in gradient.frag.glsl. */
export function patternHash(x: number, y: number): number {
  const a = fract(x * 0.1031);
  const b = fract(y * 0.1031);
  // The third component of `cell.xyx` equals the first.
  const d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33);
  return fract((a + d + b + d) * (a + d));
}
