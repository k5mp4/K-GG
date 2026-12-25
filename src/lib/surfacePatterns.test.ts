import { describe, expect, it } from 'vitest';
import { normalizeNoiseDistortionConfig, STORE_DEFAULTS, useGradientStore } from '../store/gradientStore';
import { DEFAULT_AGATE, normalizeAgate } from './agate';
import { DEFAULT_FLOW_LINES, normalizeFlowLines } from './flowLines';
import { DEFAULT_FOLDS, normalizeFolds } from './folds';
import { DEFAULT_INTERFERENCE, normalizeInterference } from './interference';
import { DEFAULT_MISREGISTRATION, normalizeMisregistration } from './misregistration';
import { makePreset, type StoreSnapshot } from './presetModel';
import { DEFAULT_QUASICRYSTAL, normalizeQuasicrystal } from './quasicrystal';
import { DEFAULT_SCALES, normalizeScales } from './scales';
import { DEFAULT_STRATA, normalizeStrata } from './strata';
import { patternHash, resolvePatternPhase } from './surfacePattern';
import { getActiveSurfacePattern, getSurfacePatternPatch, hasSurfacePatternMotion, moveGradientPatternToNoise } from './surfacePatterns';
import { DEFAULT_THIN_FILM, normalizeThinFilm } from './thinFilm';
import { DEFAULT_VEIL, normalizeVeil } from './veil';

describe('surface pattern settings', () => {
  it('fills missing values and clamps invalid ones', () => {
    expect(normalizeFlowLines({ density: 999, scale: 'x', cycles: 1.6, contourFollow: -1 }))
      .toEqual({ ...DEFAULT_FLOW_LINES, density: 40, cycles: 2, contourFollow: 0 });
    expect(normalizeAgate(undefined)).toEqual(DEFAULT_AGATE);
    expect(normalizeAgate({ bands: 999, warp: NaN })).toEqual({ ...DEFAULT_AGATE, bands: 40 });
    expect(normalizeStrata(undefined)).toEqual(DEFAULT_STRATA);
    expect(normalizeStrata({ layers: 1, relief: 5 })).toEqual({ ...DEFAULT_STRATA, layers: 2, relief: 1 });
    expect(normalizeInterference({ lines: 999, fine: 'x' })).toEqual({ ...DEFAULT_INTERFERENCE, lines: 60 });
    expect(normalizeFolds({ density: 0, spread: 9 })).toEqual({ ...DEFAULT_FOLDS, density: 2, spread: 1 });
    expect(normalizeVeil({ fold: 9, angle: 450 })).toEqual({ ...DEFAULT_VEIL, fold: 1.5, angle: 90 });
    expect(normalizeScales({ scale: 0, ribs: 'x' })).toEqual({ ...DEFAULT_SCALES, scale: 0.2 });
    expect(normalizeQuasicrystal({ symmetry: 6.4, bands: 2 })).toEqual({ ...DEFAULT_QUASICRYSTAL, symmetry: 6, bands: 1 });
    expect(normalizeMisregistration({ dots: 999, shift: -1 })).toEqual({ ...DEFAULT_MISREGISTRATION, dots: 80, shift: 0 });
    expect(normalizeThinFilm({ thickness: -5, range: 9999 })).toEqual({ ...DEFAULT_THIN_FILM, thickness: 0, range: 2400 });
  });

  it.each([
    ['flowLines', { density: 20 }],
    ['agate', { bands: 20 }],
    ['strata', { layers: 5 }],
    ['interference', { lines: 30 }],
    ['folds', { density: 9 }],
    ['reactionDiffusion', { cells: 12 }],
    ['veil', { fold: 0.4 }],
    ['scales', { ribs: 1 }],
    ['quasicrystal', { symmetry: 5 }],
    ['misregistration', { shift: 0.8 }],
    ['thinFilm', { thickness: 400 }],
  ] as const)('stores %s on the Noise config, in the document and in a Preset', (type, change) => {
    const { setNoiseDistortion } = useGradientStore.getState();
    setNoiseDistortion({ type, enabled: true });
    const defaults = getSurfacePatternPatch(type)[type];
    expect(useGradientStore.getState().noiseDistortion[type]).toEqual(defaults);
    setNoiseDistortion({ [type]: { ...defaults, ...change } });
    // Another type keeps the settings for later.
    setNoiseDistortion({ type: 'simplex' });
    setNoiseDistortion({ type });
    const { gradient, diffuse, noiseDistortion } = useGradientStore.getState();
    const saved = JSON.parse(JSON.stringify(makePreset('pattern', { diffuse, gradient, noiseDistortion } as StoreSnapshot).state));
    expect(normalizeNoiseDistortionConfig(saved.noiseDistortion)).toEqual(noiseDistortion);
    expect(noiseDistortion).toMatchObject({ type, [type]: change });
  });

  it('is active with the Noise layer, and only moves with cycles', () => {
    expect(getSurfacePatternPatch('simplex', { agate: DEFAULT_AGATE })).toEqual({});
    const effectPipeline = (enabled: boolean) => ({ version: 'stack-v2' as const, effectStack: [{ kind: 'noise' as const, enabled }] });
    const noiseDistortion = { type: 'agate' as const, enabled: true };
    expect(getActiveSurfacePattern({ noiseDistortion, effectPipeline: effectPipeline(true) })).toBe('agate');
    expect(getActiveSurfacePattern({ noiseDistortion, effectPipeline: effectPipeline(false) })).toBeNull();
    expect(getActiveSurfacePattern({ noiseDistortion: { ...noiseDistortion, type: 'perlin' }, effectPipeline: effectPipeline(true) })).toBeNull();
    expect(hasSurfacePatternMotion({ noiseDistortion })).toBe(true);
    expect(hasSurfacePatternMotion({ noiseDistortion: { ...noiseDistortion, enabled: false } })).toBe(false);
    expect(hasSurfacePatternMotion({ noiseDistortion: { ...noiseDistortion, agate: { ...DEFAULT_AGATE, cycles: 0 } } })).toBe(false);
  });

  it('moves a pattern that a Preset still has as its gradient type', () => {
    const { gradient, noiseDistortion, effectPipeline } = STORE_DEFAULTS;
    const old = {
      gradient: { ...gradient, gradientType: 'strata', strata: { layers: 5 }, agate: {} },
      noiseDistortion,
      effectPipeline,
    } as unknown as { gradient: typeof gradient; noiseDistortion: typeof noiseDistortion; effectPipeline: typeof effectPipeline };
    const moved = moveGradientPatternToNoise(old);
    expect(moved.gradient).toEqual({ ...gradient, gradientType: 'linear' });
    expect(moved.noiseDistortion).toMatchObject({ enabled: true, type: 'strata', strata: { ...DEFAULT_STRATA, layers: 5 } });
    expect(getActiveSurfacePattern(moved)).toBe('strata');
    expect(moveGradientPatternToNoise(moved)).toBe(moved);
  });

  it('uses whole cycles in either direction', () => {
    expect(resolvePatternPhase({ cycles: 2 }, 0.25)).toBe(0.5);
    expect(resolvePatternPhase({ cycles: -1 }, 0.25)).toBe(0.75);
    expect(resolvePatternPhase({ cycles: 3 }, 1)).toBe(0);
  });
});

describe('surface patterns', () => {
  it('hashes lattice cells evenly', () => {
    const values = Array.from({ length: 400 }, (_, i) => patternHash(i % 20 - 10, Math.floor(i / 20) - 10));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(Math.abs(values.reduce((sum, value) => sum + value, 0) / values.length - 0.5)).toBeLessThan(0.06);
  });
});
