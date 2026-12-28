import { describe, expect, it } from 'vitest';
import type { PostprocessConfig } from '../types/distortion';
import {
  GLASS_DEFAULTS,
  GLASS_LIMITS,
  GLASS_V2_COLOR_DEFAULTS,
  getPostprocessStackSamplePadding,
  isGlassOpticallyIdentity,
  isGlassParameterUsed,
  normalizeGlassRenderParameters,
  normalizeGlassV2ColorParameters,
  smoothGlassNoiseBlend,
} from './glass';
import { createDefaultEffectPipeline, updateEffectStackLayer } from './effectPipeline';

function glassConfig(overrides: Partial<PostprocessConfig> = {}): PostprocessConfig {
  return {
    enabled: true,
    effectMode: 'glass',
    effectStack: [
      { kind: 'glass', enabled: true },
      { kind: 'distort', enabled: false },
      { kind: 'mirror', enabled: false },
      { kind: 'kaleidoscope', enabled: false },
      { kind: 'prism', enabled: false },
      { kind: 'voronoi', enabled: false },
    ],
    glassMix: 1,
    glassRefraction: 32,
    glassChromaticAberration: 4,
    glassRoughness: 1.5,
    ...overrides,
  } as PostprocessConfig;
}

describe('getPostprocessStackSamplePadding', () => {
  it('adds the bounded optical sample radii and safety pixels', () => {
    expect(getPostprocessStackSamplePadding(glassConfig())).toBe(40);
  });

  it('returns no padding when Glass cannot affect the output', () => {
    expect(getPostprocessStackSamplePadding(glassConfig({ enabled: false }))).toBe(0);
    expect(getPostprocessStackSamplePadding(glassConfig({
      effectStack: [
        { kind: 'mirror', enabled: true },
        { kind: 'distort', enabled: false },
        { kind: 'kaleidoscope', enabled: false },
        { kind: 'prism', enabled: false },
        { kind: 'voronoi', enabled: false },
        { kind: 'glass', enabled: false },
      ],
    }))).toBe(0);
    expect(getPostprocessStackSamplePadding(glassConfig({ glassMix: 0 }))).toBe(0);
  });

  it('uses the V2-backed Glass layer as the authoritative padding source', () => {
    const pipeline = createDefaultEffectPipeline();
    const glassPipeline = {
      ...pipeline,
      effectStack: updateEffectStackLayer(pipeline.effectStack, 'glass', { enabled: true }),
    };

    expect(getPostprocessStackSamplePadding(
      glassConfig({ enabled: false }),
      glassPipeline,
    )).toBe(40);
  });

  it('does not reserve duplicate padding for a legacy Glass V2 alias', () => {
    const pipeline = createDefaultEffectPipeline();
    const migratedGlassPipeline = {
      ...pipeline,
      effectStack: [
        { kind: 'glass', enabled: true },
        { kind: 'glassV2', enabled: true },
        ...pipeline.effectStack.filter(layer => layer.kind !== 'glass'),
      ] as unknown as typeof pipeline.effectStack,
    };
    expect(getPostprocessStackSamplePadding(glassConfig({ enabled: false }), migratedGlassPipeline)).toBe(40);
  });

  it('clamps imported or directly entered values to renderer limits', () => {
    expect(getPostprocessStackSamplePadding(glassConfig({
      glassRefraction: 999,
      glassChromaticAberration: 999,
      glassRoughness: 999,
    }))).toBe(
      GLASS_LIMITS.refraction +
      GLASS_LIMITS.chromaticAberration +
      GLASS_LIMITS.roughness +
      2,
    );
  });
});

describe('smoothGlassNoiseBlend', () => {
  it('preserves exact endpoints and the midpoint', () => {
    expect(smoothGlassNoiseBlend(0)).toBe(0);
    expect(smoothGlassNoiseBlend(0.5)).toBe(0.5);
    expect(smoothGlassNoiseBlend(1)).toBe(1);
  });

  it('eases the final percent into the 100% Noise Distortion endpoint', () => {
    const at99 = smoothGlassNoiseBlend(0.99);
    expect(at99).toBeGreaterThan(0.9999);
    expect(1 - at99).toBeLessThan(0.00002);
  });

  it('clamps invalid and out-of-range imported values', () => {
    expect(smoothGlassNoiseBlend(-1)).toBe(0);
    expect(smoothGlassNoiseBlend(2)).toBe(1);
    expect(smoothGlassNoiseBlend(Number.NaN)).toBe(0);
  });
});

describe('normalizeGlassRenderParameters', () => {
  it('exposes the expanded chromatic aberration ceiling to the renderer contract', () => {
    expect(GLASS_LIMITS.chromaticAberration).toBe(80);
    expect(normalizeGlassRenderParameters({ glassChromaticAberration: 80 }).chromaticAberration).toBe(80);
  });

  it('uses an adjustable refractive index with a backward-compatible 1.5 default', () => {
    expect(GLASS_DEFAULTS.ior).toBe(1.5);
    expect(GLASS_LIMITS.ior).toBe(2.5);
    expect(normalizeGlassRenderParameters({ glassIor: 1 }).ior).toBe(1);
    expect(normalizeGlassRenderParameters({ glassIor: 2.25 }).ior).toBe(2.25);
    expect(normalizeGlassRenderParameters({ glassIor: 99 }).ior).toBe(2.5);
    expect(normalizeGlassRenderParameters({ glassIor: Number.NaN }).ior).toBe(1.5);
  });

  it('normalizes Organic and Ripple surface controls with backward-compatible defaults', () => {
    expect(GLASS_DEFAULTS.surfaceType).toBe('organic');
    expect(normalizeGlassRenderParameters({ glassSurfaceType: 'ripple' }).surfaceType).toBe('ripple');
    expect(normalizeGlassRenderParameters({ glassSurfaceType: 'faceted' as never }).surfaceType).toBe('organic');
    expect(normalizeGlassRenderParameters({ glassRippleFrequency: 8.2 }).rippleFrequency).toBe(8.2);
    expect(normalizeGlassRenderParameters({ glassRippleFrequency: 99 }).rippleFrequency).toBe(18);
    expect(normalizeGlassRenderParameters({ glassRippleDepth: 0.7 }).rippleDepth).toBe(0.7);
    expect(normalizeGlassRenderParameters({ glassRippleDepth: Number.NaN }).rippleDepth).toBe(0.35);
    expect(GLASS_DEFAULTS.rippleSpeed).toBe(1);
    expect(normalizeGlassRenderParameters({ glassRippleSpeed: 4 }).rippleSpeed).toBe(4);
    expect(normalizeGlassRenderParameters({ glassRippleSpeed: 99 }).rippleSpeed).toBe(8);
    expect(normalizeGlassRenderParameters({ glassRippleSpeed: Number.NaN }).rippleSpeed).toBe(1);
  });

  it('uses finite renderer-safe values for every Glass uniform', () => {
    const params = normalizeGlassRenderParameters({
      glassScale: Number.NaN,
      glassStretch: Number.POSITIVE_INFINITY,
      glassRotation: Number.NEGATIVE_INFINITY,
      glassComplexity: Number.NaN,
      glassNoiseInfluence: Number.NaN,
      glassRefraction: Number.POSITIVE_INFINITY,
      glassIor: Number.NaN,
      glassChromaticAberration: Number.NEGATIVE_INFINITY,
      glassRoughness: Number.NaN,
      glassHighlight: Number.POSITIVE_INFINITY,
      glassMix: Number.NaN,
    });

    expect(params).toEqual(expect.objectContaining({
      scale: GLASS_DEFAULTS.scale,
      stretch: GLASS_DEFAULTS.stretch,
      complexity: GLASS_DEFAULTS.complexity,
      noiseInfluence: GLASS_DEFAULTS.noiseInfluence,
      mix: GLASS_DEFAULTS.mix,
    }));
    expect(params.refraction).toBe(GLASS_DEFAULTS.refraction);
    expect(params.ior).toBe(GLASS_DEFAULTS.ior);
    expect(params.chromaticAberration).toBe(GLASS_DEFAULTS.chromaticAberration);
    expect(params.roughness).toBe(GLASS_DEFAULTS.roughness);
    expect(params.highlight).toBe(GLASS_DEFAULTS.highlight);
    for (const value of Object.values(params)) {
      if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
    }
  });

  it('keeps sample padding and optical uniforms on the same bounded contract', () => {
    const params = normalizeGlassRenderParameters({
      glassRefraction: 999,
      glassChromaticAberration: 999,
      glassRoughness: 999,
    });
    expect(Math.ceil(params.refraction + params.chromaticAberration + params.roughness) + 2)
      .toBe(GLASS_LIMITS.refraction + GLASS_LIMITS.chromaticAberration + GLASS_LIMITS.roughness + 2);
  });

  it('reserves tiled source padding for the maximum IOR fallback offset', () => {
    expect(getPostprocessStackSamplePadding(glassConfig({
      glassRefraction: 120,
      glassIor: 2.5,
      glassChromaticAberration: 80,
      glassRoughness: 12,
    }))).toBe(120 * 3 + 80 * 3 + 12 + 2);
  });
});

describe('normalizeGlassV2ColorParameters', () => {
  it('uses identity-preserving defaults for legacy presets', () => {
    expect(normalizeGlassV2ColorParameters()).toEqual({
      chromaticHueDegrees: GLASS_V2_COLOR_DEFAULTS.chromaticHue,
      chromaticHueRadians: 0,
      chromaticSaturation: GLASS_V2_COLOR_DEFAULTS.chromaticSaturation,
      transmissionTint: GLASS_V2_COLOR_DEFAULTS.transmissionTint,
      highlightTint: GLASS_V2_COLOR_DEFAULTS.highlightTint,
    });
  });

  it('clamps finite values and normalizes valid tint colors', () => {
    const params = normalizeGlassV2ColorParameters({
      glassV2ChromaticHue: 999,
      glassV2ChromaticSaturation: -1,
      glassV2TransmissionTint: '#a1b2c3',
      glassV2HighlightTint: '#00ff88',
    });

    expect(params.chromaticHueDegrees).toBe(180);
    expect(params.chromaticHueRadians).toBe(Math.PI);
    expect(params.chromaticSaturation).toBe(0);
    expect(params.transmissionTint).toBe('#A1B2C3');
    expect(params.highlightTint).toBe('#00FF88');
  });

  it('rejects non-finite values and malformed tint colors', () => {
    expect(normalizeGlassV2ColorParameters({
      glassV2ChromaticHue: Number.NaN,
      glassV2ChromaticSaturation: Number.POSITIVE_INFINITY,
      glassV2TransmissionTint: '#FFF',
      glassV2HighlightTint: 'white',
    })).toEqual({
      chromaticHueDegrees: GLASS_V2_COLOR_DEFAULTS.chromaticHue,
      chromaticHueRadians: 0,
      chromaticSaturation: GLASS_V2_COLOR_DEFAULTS.chromaticSaturation,
      transmissionTint: GLASS_V2_COLOR_DEFAULTS.transmissionTint,
      highlightTint: GLASS_V2_COLOR_DEFAULTS.highlightTint,
    });
  });
});

describe('isGlassOpticallyIdentity', () => {
  it('recognizes Mix 0 and the all-zero optical endpoint', () => {
    expect(isGlassOpticallyIdentity(glassConfig({ glassMix: 0 }))).toBe(true);
    expect(isGlassOpticallyIdentity(glassConfig({
      glassRefraction: 0,
      glassChromaticAberration: 0,
      glassRoughness: 0,
      glassHighlight: 0,
    }))).toBe(true);
  });

  it('keeps a single active optical term on the Glass path', () => {
    expect(isGlassOpticallyIdentity(glassConfig({ glassRefraction: 1 }))).toBe(false);
    expect(isGlassOpticallyIdentity(glassConfig({ glassHighlight: 0.01 }))).toBe(false);
  });
});

describe('moving Glass surfaces', () => {
  const MOVING = ['flow', 'melt', 'slab', 'fluted', 'liquid', 'sheets', 'cellophane'] as const;

  it('normalizes their parameters and rejects unknown surfaces', () => {
    expect(normalizeGlassRenderParameters({})).toMatchObject({
      surfaceType: 'organic', cycles: 1, lightMotion: 0.6, caustics: 0.5, thickness: 0.5, iridescence: 0.5,
    });
    expect(normalizeGlassRenderParameters({
      glassSurfaceType: 'liquid', glassCycles: 2.6, glassLightMotion: 4, glassCaustics: -1, glassThickness: Number.NaN,
    })).toMatchObject({ surfaceType: 'liquid', cycles: 3, lightMotion: 1, caustics: 0, thickness: 0.5 });
    expect(normalizeGlassRenderParameters({ glassSurfaceType: 'unknown' as never }).surfaceType).toBe('organic');
  });

  it.each([
    ['organic', ['glassNoiseInfluence', 'glassComplexity'], ['glassCycles', 'glassCaustics']],
    ['ripple', ['glassRippleDepth', 'glassNoiseInfluence'], ['glassScale', 'glassCycles']],
    ['flow', ['glassComplexity', 'glassCycles', 'glassCaustics'], ['glassNoiseInfluence', 'glassThickness', 'glassIridescence']],
    ['melt', ['glassComplexity', 'glassCycles', 'glassCaustics'], ['glassNoiseInfluence', 'glassThickness', 'glassIridescence']],
    ['slab', ['glassThickness', 'glassSeed'], ['glassComplexity', 'glassIridescence']],
    ['fluted', ['glassScale', 'glassLightMotion'], ['glassSeed', 'glassCaustics', 'glassThickness']],
    ['liquid', ['glassIridescence', 'glassSeed'], ['glassComplexity', 'glassThickness', 'glassRippleDepth']],
    ['sheets', ['glassThickness', 'glassSeed', 'glassCycles'], ['glassComplexity', 'glassCaustics', 'glassIridescence']],
    ['cellophane', ['glassIridescence', 'glassSeed', 'glassCycles'], ['glassComplexity', 'glassCaustics', 'glassThickness']],
  ] as const)('names the parameters %s uses', (surface, used, unused) => {
    for (const field of used) expect(isGlassParameterUsed(field, surface), field).toBe(true);
    for (const field of unused) expect(isGlassParameterUsed(field, surface), field).toBe(false);
    expect(isGlassParameterUsed('glassRefraction', surface)).toBe(true);
  });

  it.each(MOVING)('stays visible for %s until Mix is 0', surface => {
    const flat = { glassRefraction: 0, glassChromaticAberration: 0, glassRoughness: 0, glassHighlight: 0 };
    expect(isGlassOpticallyIdentity(glassConfig({ ...flat, glassSurfaceType: surface }))).toBe(false);
    expect(isGlassOpticallyIdentity(glassConfig({ glassSurfaceType: surface, glassMix: 0 }))).toBe(true);
  });

  it.each(MOVING)('reserves the largest sample offset of %s for tiles', surface => {
    const pipeline = createDefaultEffectPipeline();
    pipeline.effectStack = updateEffectStackLayer(pipeline.effectStack, 'glass', { enabled: true });
    const scatter = surface === 'fluted' ? 9 : 3;
    expect(getPostprocessStackSamplePadding(glassConfig({ glassSurfaceType: surface }), pipeline))
      .toBe(Math.ceil(32 * 2.5 + 4 * 1.5 + scatter) + 2);
  });
});
