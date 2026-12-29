import { describe, expect, it } from 'vitest';
import { STORE_DEFAULTS, useGradientStore } from '../../store/gradientStore';
import { createDefaultEffectPipeline, getV2RenderPlan, type V2RenderPlanOptions } from '../../lib/effectPipeline';
import { getColorPickGeneratorVariant, getProgramSource } from '../../lib/webglShaderSources';
import { getEffectiveDiffuseColorPick, type DiffuseConfig, type EffectStackKind } from '../../types/distortion';
import { getDiffuseCompareReference } from './diffuseCompare';

describe('Diffuse Color Pick', () => {
  const plan = (kinds: EffectStackKind[], options: Partial<V2RenderPlanOptions> = {}) => {
    const pipeline = createDefaultEffectPipeline();
    const rank = (kind: EffectStackKind) => kinds.includes(kind) ? kinds.indexOf(kind) : 99;
    const effectStack = pipeline.effectStack
      .map(layer => ({ ...layer, enabled: kinds.includes(layer.kind) }))
      .sort((a, b) => rank(a.kind) - rank(b.kind));
    return getV2RenderPlan({ ...pipeline, effectStack }, {
      normalMapEnabled: false, normalMapBlur: 0, prismGlowRadius: 0, gradientType: 'linear', noiseType: 'simplex',
      diffuseMode: 'smooth', diffuseApplyMode: 'noiseLinked', diffuseColorPick: 'beforeColor', ...options,
    });
  };

  it('ignores the pick where Diffuse takes one color', () => {
    expect(getEffectiveDiffuseColorPick({ mode: 'block', colorPick: 'average' })).toBe('average');
    expect(getEffectiveDiffuseColorPick({ mode: 'dither', colorPick: 'average' })).toBe('single');
    expect(getEffectiveDiffuseColorPick({ mode: 'smooth' })).toBe('single');
  });

  it('shakes the ramp position in the Generator from any stack position', () => {
    for (const kinds of [['diffuse'], ['slit', 'diffuse'], ['diffuse', 'slit']] as EffectStackKind[][]) {
      expect(plan(kinds).analyticPrefix.consumedLayers).toEqual(['diffuse']);
    }
    for (const applyMode of ['noiseLinked', 'uniform'] as const) {
      expect(plan(['noise', 'slit', 'diffuse'], { diffuseApplyMode: applyMode }).analyticPrefix)
        .toMatchObject({ consumedLayers: ['noise', 'diffuse'], firstTextureLayerIndex: 1 });
    }
  });

  it('scatters positions when the Generator cannot know the final ramp position', () => {
    expect(plan(['noise', 'diffuse'], { gradientType: 'mesh' }).noiseDiffuseComposition.enabled).toBe(true);
    expect(plan(['noise', 'diffuse'], { noiseLoopMode: 'seamless' }).noiseDiffuseComposition.enabled).toBe(true);
    expect(plan(['slit', 'noise', 'diffuse']).noiseDiffuseComposition.enabled).toBe(true);
  });

  it('keeps the usual place for the other picks', () => {
    for (const kinds of [['noise', 'diffuse'], ['noise', 'slit', 'diffuse'], ['noise', 'diffuse', 'slit']] as EffectStackKind[][]) {
      const similar = plan(kinds, { diffuseColorPick: 'similar' });
      const single = plan(kinds, { diffuseColorPick: 'single' });
      expect(similar.analyticPrefix).toEqual(single.analyticPrefix);
      expect(similar.noiseDiffuseComposition).toEqual(single.noiseDiffuseComposition);
    }
  });

  it('compiles the several-colors Generator only when Noise and Diffuse are evaluated together there', () => {
    for (const diffuseColorPick of ['similar', 'average', 'misregister'] as const) {
      expect(plan(['noise', 'diffuse'], { diffuseColorPick }).generatorPicksColors).toBe(true);
    }
    expect(plan(['noise', 'diffuse'], { diffuseColorPick: 'average', diffuseApplyMode: 'uniform' }).generatorPicksColors).toBe(false);
    const alone = plan(['diffuse'], { diffuseColorPick: 'average' });
    expect(alone.generatorPicksColors).toBe(false);
    expect(alone.framebufferAllocationMode).not.toBe('direct');
    const source = (noiseVariant: number) => getProgramSource('generator', { noiseVariant }).fragment;
    expect(source(getColorPickGeneratorVariant(3))).toContain('#define KGG_COLOR_PICK\n#define KGG_NOISE_VARIANT 3\n');
    expect(source(3)).not.toContain('#define KGG_COLOR_PICK');
  });
});

describe('Diffuse grain and contrast settings', () => {
  it('keeps the previous picture by default', () => {
    expect(STORE_DEFAULTS.diffuse).toMatchObject({ applyMode: 'noiseLinked', grainPattern: 'classic', colorPick: 'single', linkContrast: 0 });
    expect(getDiffuseCompareReference(STORE_DEFAULTS.diffuse)).toEqual(STORE_DEFAULTS.diffuse);
  });

  it('compares against Classic Noise Linked with the same Scatter, Grain, and Seed', () => {
    const edited: DiffuseConfig = { ...STORE_DEFAULTS.diffuse, scatter: 33, seed: 4, applyMode: 'uniform', grainPattern: 'shards', colorPick: 'average', linkContrast: 0.5 };
    expect(getDiffuseCompareReference(edited)).toMatchObject({ scatter: 33, seed: 4, applyMode: 'noiseLinked', grainPattern: 'classic', colorPick: 'single', linkContrast: 0 });
  });

  it('repairs invalid values', () => {
    const { setDiffuse } = useGradientStore.getState();
    setDiffuse({ grainPattern: 'pink', colorPick: 'darkest', linkContrast: 9, applyMode: 'blurMap' } as unknown as Partial<DiffuseConfig>);
    const { diffuse } = useGradientStore.getState();
    expect(diffuse).toMatchObject({ grainPattern: 'classic', colorPick: 'single', linkContrast: 1, applyMode: 'noiseLinked' });
    setDiffuse(STORE_DEFAULTS.diffuse);
  });
});
