import { describe, expect, it } from 'vitest';
import type { LatestState } from '../types/latestState';
import { createDefaultEffectPipeline, updateEffectStackLayer } from './effectPipeline';
import { getRequiredExportProgramKeys, getShapesPlacement } from './webgl';
import { GENERATOR_WITHOUT_NOISE_VARIANT, getGeneratorVariant, getInitialProgramSource, getProgramSource, NOISE_TYPE_MAP } from './webglShaderSources';
import { getSceneNoiseProgramVariants } from './sceneRenderPlan';
import { DATAMOSH_DEFAULTS } from '../types/datamosh';
import { DEFAULT_SHAPES } from '../types/shapes';
import { DEFAULT_DISTORT_CHROMA } from '../types/distortChroma';

function stateWithGlass(enabled: boolean): LatestState {
  const pipeline = createDefaultEffectPipeline();
  pipeline.effectStack = updateEffectStackLayer(pipeline.effectStack, 'glass', { enabled });
  return {
    effectPipeline: pipeline,
    imageGradient: { enabled: false },
    normalMap: { enabled: false, blur: 0 },
    postprocess: {
      glassMix: 1,
      glassRefraction: 32,
      glassChromaticAberration: 4,
      glassRoughness: 1.5,
      glassHighlight: 0.45,
      prismGlowRadius: 0,
    },
    stretch: { enabled: false },
    diffuse: { enabled: false },
  } as LatestState;
}

function stateWithGlassTile(enabled: boolean): LatestState {
  const pipeline = createDefaultEffectPipeline();
  pipeline.effectStack = updateEffectStackLayer(pipeline.effectStack, 'glassTile', { enabled });
  return {
    effectPipeline: pipeline,
    imageGradient: { enabled: false },
    normalMap: { enabled: false, blur: 0 },
    postprocess: {
      glassTileMix: 1,
      glassTileSurfaceHeight: 0.45,
      glassTileRefraction: 28,
      glassTileDispersion: 0.06,
    },
    stretch: { enabled: false },
    diffuse: { enabled: false },
  } as LatestState;
}

describe('export WebGL program plan', () => {
  it.each([
    ['Glass disabled', false, []],
    ['Glass enabled', true, ['stackCore', 'glassV2']],
  ])('requires the dedicated programs for %s', (_label, enabled, expected) => {
    expect(getRequiredExportProgramKeys(stateWithGlass(enabled))).toEqual(expected);
  });

  it.each([['flow', 'glassFlow'], ['liquid', 'glassLiquid']] as const)(
    'requires only the program of the selected moving Glass surface %s', (surface, key) => {
      const state = stateWithGlass(true);
      state.postprocess = { ...state.postprocess, glassSurfaceType: surface };
      expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', key]);
    });

  it.each([
    ['GlassTile disabled', false, []],
    ['GlassTile enabled', true, ['stackCore', 'glassTile']],
  ])('requires the dedicated GlassTile program for %s', (_label, enabled, expected) => {
    expect(getRequiredExportProgramKeys(stateWithGlassTile(enabled))).toEqual(expected);
  });

  it('requests Stack Core for Stipple over a protected Image Gradient', () => {
    const state = stateWithGlass(false);
    state.imageGradient = { ...state.imageGradient, enabled: true };
    state.imageGradientSource = { width: 1, height: 1 } as unknown as HTMLCanvasElement;
    state.diffuse = { enabled: true, mode: 'legacy' } as LatestState['diffuse'];

    expect(getRequiredExportProgramKeys(state)).toEqual(['generator', 'stackCore']);
  });

  it('requests Stack Core and Seamless for the enabled Seamless stage', () => {
    const state = stateWithGlass(false);
    state.seamless = { enabled: true, blendWidth: 0.25 };

    expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', 'seamless']);
  });

  it('requests the full Generator for an analytic prefix and keeps Glass on the texture path', () => {
    const state = stateWithGlass(true);
    state.effectPipeline.effectStack = [
      { kind: 'noise', enabled: true },
      { kind: 'diffuse', enabled: true },
      { kind: 'glass', enabled: true },
      ...state.effectPipeline.effectStack.filter(layer => !['noise', 'diffuse', 'glass'].includes(layer.kind)),
    ];
    state.gradient = { gradientType: 'linear' } as LatestState['gradient'];
    state.noiseDistortion = { type: 'simplex', noiseLoopMode: 'legacy' } as LatestState['noiseDistortion'];
    state.diffuse = { enabled: true, mode: 'block' } as LatestState['diffuse'];

    expect(getRequiredExportProgramKeys(state)).toEqual(['generator', 'stackCore', 'glassV2']);
  });

  it('does not request the analytic Generator when Seamless is configured', () => {
    const state = stateWithGlass(false);
    state.gradient = { gradientType: 'linear' } as LatestState['gradient'];
    state.noiseDistortion = { type: 'simplex', noiseLoopMode: 'legacy' } as LatestState['noiseDistortion'];
    state.diffuse = { enabled: true, mode: 'block' } as LatestState['diffuse'];
    state.effectPipeline.effectStack = updateEffectStackLayer(state.effectPipeline.effectStack, 'noise', { enabled: true });
    state.seamless = { enabled: true, blendWidth: 0.25 };

    expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', 'noiseDiffuseStack', 'seamless']);
  });

  it('requests the combined Noise + Diffuse program after a texture boundary', () => {
    const state = stateWithGlass(true);
    state.effectPipeline.effectStack = [
      { kind: 'glass', enabled: true },
      { kind: 'noise', enabled: true },
      { kind: 'diffuse', enabled: true },
      ...state.effectPipeline.effectStack.filter(layer => !['noise', 'diffuse', 'glass'].includes(layer.kind)),
    ];
    state.gradient = { gradientType: 'linear' } as LatestState['gradient'];
    state.noiseDistortion = { type: 'simplex', noiseLoopMode: 'legacy' } as LatestState['noiseDistortion'];
    state.diffuse = { enabled: true, mode: 'block' } as LatestState['diffuse'];

    expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', 'noiseDiffuseStack', 'glassV2']);
  });

  it('requests Stack Core and the Texture program from the enabled Texture layer', () => {
    const state = stateWithGlass(false);
    state.effectPipeline.effectStack = updateEffectStackLayer(state.effectPipeline.effectStack, 'texture', { enabled: true });

    expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', 'texture']);
  });

  it('requests Stack Core and the Distort Chroma program from the enabled layer, plus blur for a blurred Lens', () => {
    const state = stateWithGlass(false);
    state.effectPipeline.effectStack = updateEffectStackLayer(state.effectPipeline.effectStack, 'distortChroma', { enabled: true });

    state.distortChroma = { ...DEFAULT_DISTORT_CHROMA, enabled: true, lensBlur: 0 };
    expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', 'distortChroma']);

    state.distortChroma = { ...DEFAULT_DISTORT_CHROMA, enabled: true, lensBlur: 3 };
    expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', 'blur', 'distortChroma']);
  });

  it('does not request the Distort Chroma program while the layer is off or the Image Gradient is protected', () => {
    const state = stateWithGlass(false);
    expect(getRequiredExportProgramKeys(state)).not.toContain('distortChroma');

    state.effectPipeline.effectStack = updateEffectStackLayer(state.effectPipeline.effectStack, 'distortChroma', { enabled: true });
    state.imageGradient = { enabled: true } as LatestState['imageGradient'];
    state.imageGradientSource = {} as HTMLCanvasElement;
    expect(getRequiredExportProgramKeys(state)).not.toContain('distortChroma');
  });

  it('exposes the Distort Chroma uniforms, a bounded loop, and global-pixel wrapping', () => {
    const source = getProgramSource('distortChroma');

    expect(source.fragment.indexOf('precision highp float;')).toBe(0);
    for (const name of [
      'u_sourceTex', 'u_lensTex', 'u_amount', 'u_warpRed', 'u_warpBlue', 'u_steps', 'u_bump',
      'u_rotate', 'u_tap', 'u_color1', 'u_color2', 'u_color3', 'u_wrap', 'u_fullResolution', 'u_tileOffset',
    ]) {
      expect(source.fragment).toContain(name);
    }
    // GLSL ES 1.00 loops need constant bounds, so Steps is a break condition.
    expect(source.fragment).toContain('const int MAX_STEPS = 32;');
    expect(source.fragment).toContain('gl_FragCoord.xy + u_tileOffset');
  });

  it('requests the Shapes program only while SANDBOX Shapes is on', () => {
    const state = stateWithGlass(false);
    expect(getRequiredExportProgramKeys(state)).not.toContain('shapes');
    state.shapes = { ...DEFAULT_SHAPES, enabled: true };
    expect(getRequiredExportProgramKeys(state)).toContain('shapes');
  });

  it('measures Shapes lengths against the shorter content side and pads the mask extent', () => {
    // A 3:1 text-like shape contained in 80% of a 1000×500 canvas.
    const placement = getShapesPlacement(
      { ...DEFAULT_SHAPES, scale: 0.8, offsetX: 0.5, offsetY: 0.5 },
      { aspect: 3, contentScale: [0.5, 0.25] },
      1000,
      500,
    );
    expect(placement.unit).toBeCloseTo(800 / 3, 6);
    expect(placement.extent[0]).toBeCloseTo(1600, 6);
    expect(placement.extent[1]).toBeCloseTo((800 / 3) / 0.25, 6);
    // +Y offset moves the shape down, i.e. to a lower bottom-up coordinate.
    expect(placement.center).toEqual([500 + 125, 250 - 125]);
    expect(placement.contentHalf[1]).toBeCloseTo(0.5, 6);
  });

  it('keeps the Shapes shader tile-safe and on GLSL ES 3.00 for explicit-LOD blur', () => {
    const source = getProgramSource('shapes');

    expect(source.vertex.startsWith('#version 300 es')).toBe(true);
    expect(source.fragment.trimStart().startsWith('#version 300 es')).toBe(true);
    expect(source.fragment).toContain('gl_FragCoord.xy + u_tileOffset');
    expect(source.fragment).toContain('textureLod(u_maskTex');
  });

  it('does not request the Texture program while the layer is off', () => {
    const state = stateWithGlass(false);

    expect(getRequiredExportProgramKeys(state)).not.toContain('texture');
  });

  it('exposes the Texture shader uniforms and keeps it tile-safe', () => {
    const source = getProgramSource('texture');

    expect(source.fragment.indexOf('precision highp float;')).toBe(0);
    for (const name of ['u_sourceTex', 'u_textureImage', 'u_fullResolution', 'u_tileOffset', 'u_lightAngle', 'u_anisotropy', 'u_diffraction']) {
      expect(source.fragment).toContain(name);
    }
    expect(source.fragment).toContain('gl_FragCoord.xy + u_tileOffset');
  });

  it('requests all Flow Gradient passes when the fixed stage is enabled', () => {
    const state = stateWithGlass(false);
    state.effectPipeline.flowGradientEnabled = true;

    expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', 'flowSplat', 'flowTrail', 'flowComposite']);
  });

  it('requests the Datamosh program from the enabled Effect Stack layer', () => {
    const state = stateWithGlass(false);
    state.effectPipeline.effectStack = updateEffectStackLayer(state.effectPipeline.effectStack, 'datamosh', { enabled: true });
    // The V2 layer is the source of truth, not the mirrored config flag.
    state.datamosh = { ...DATAMOSH_DEFAULTS, enabled: false };

    expect(getRequiredExportProgramKeys(state)).toEqual(['stackCore', 'datamosh']);
  });

  it('assembles the Datamosh program from uniforms, motion field, pixel stretch, and composite chunks', () => {
    const source = getProgramSource('datamosh');

    expect(source.fragment.indexOf('precision highp float;')).toBe(0);
    expect(source.fragment).toContain('vec2 datamoshMotionField(vec2 uv, vec2 window)');
    expect(source.fragment).toContain('u_previousInputTex');
    expect(source.fragment).toContain('u_historyTex');
    expect(source.fragment).toContain('floor(uv * blockCount)');
    expect(source.fragment.indexOf('datamoshMotionField(vec2 uv, vec2 window)')).toBeLessThan(source.fragment.indexOf('void main()'));
    // The Pixel Stretch source uses the motion-field hash and replaces the combine.
    expect(source.fragment).toContain('if (u_motionSource == 3) return dmPixelStretchMotion(uv);');
    expect(source.fragment.indexOf('float dmHash12(vec2 p)')).toBeLessThan(source.fragment.indexOf('vec4 dmPixelStretchCombine('));
    expect(source.fragment.indexOf('vec4 dmPixelStretchCombine(')).toBeLessThan(source.fragment.indexOf('void main()'));
  });

  it('exposes the standalone Seamless shader uniforms', () => {
    const source = getProgramSource('seamless');

    expect(source.fragment).toContain('u_sourceTex');
    expect(source.fragment).toContain('u_blendWidth');
    expect(source.fragment).toContain('u_axis');
  });

  it('exposes the Flow Gradient shader stages', () => {
    const splat = getProgramSource('flowSplat');
    const trail = getProgramSource('flowTrail');
    const composite = getProgramSource('flowComposite');

    expect(splat.vertex).toContain('gl_InstanceID');
    expect(splat.fragment).toContain('u_density');
    expect(splat.fragment).toContain('u_particleOpacity');
    expect(splat.vertex).toContain('u_particleSize');
    expect(trail.fragment).toContain('u_previousTrailTex');
    expect(composite.fragment).toContain('u_gradientRamp');
    expect(composite.fragment).toContain('u_flowOpacity');
    expect(composite.fragment).toContain('u_fullResolution');
    expect(composite.fragment).toContain('u_tileOffset');
    expect(composite.fragment).toContain('texture2D(u_trailTex');
    expect(composite.fragment).not.toMatch(/\btexture\s*\(/);
  });

  it('reconstructs Flow as a smooth density field instead of additive particle sprites', () => {
    const splat = getProgramSource('flowSplat');
    const trail = getProgramSource('flowTrail');
    const composite = getProgramSource('flowComposite');

    expect(splat.vertex).toContain('hashUint');
    expect(splat.vertex).toContain('sphericalEmitterDirection');
    expect(splat.vertex).toContain('float z = seedA * 2.0 - 1.0;');
    expect(splat.vertex).toContain('SPHERE_TRAVEL_SCALE');
    expect(splat.vertex).toContain('STREAMLINE_PARTICLES');
    expect(splat.vertex).toContain('uint streamline = particle / STREAMLINE_PARTICLES;');
    expect(splat.vertex).toContain('float pathSample =');
    expect(splat.vertex).toContain('RADIAL_EMITTER_BIAS');
    expect(splat.vertex).toContain('CURL_SAMPLE_OFFSET');
    expect(splat.vertex).toContain('FIELD_SPREAD');
    expect(splat.vertex).toContain('SCREEN_FIELD_SCALE');
    expect(splat.vertex).toContain('CAMERA_Z');
    expect(splat.vertex).toContain('FIBONACCI_SPHERE_COUNT');
    expect(splat.vertex).toContain('sphereIndex');
    expect(splat.vertex).toContain('curlField3D');
    expect(splat.vertex).toContain('dot(curl, emitterDirection)');
    expect(splat.vertex).toContain('integrateEmitterParticle');
    expect(splat.vertex).toContain('v_alpha = depthFade');
    expect(splat.vertex).toContain('projectFlowPoint');
    expect(splat.vertex).toContain('DEPTH_NEAR');
    expect(splat.vertex).toContain('DEPTH_FAR');
    expect(splat.fragment).toContain('PARTICLE_DENSITY_WEIGHT');
    expect(splat.fragment).toContain('RIBBON_EDGE_SHARPNESS');
    expect(splat.fragment).toContain('RIBBON_EDGE_SHARPNESS = 3.5');
    expect(splat.fragment).toContain('CAPSULE_LONGITUDINAL_FEATHER');
    expect(splat.fragment).toContain('abs(v_corner.x)');
    expect(trail.fragment).toContain('sampleSmoothDensity');
    expect(trail.fragment).toContain('sampleSmoothTrail');
    expect(trail.fragment).toContain('vec2 texel = 1.5 / u_resolution');
    expect(trail.fragment).toContain('mix(density, previous, retention)');
    expect(composite.fragment).toContain('1.0 - exp(-trail * DENSITY_RESPONSE)');
    expect(composite.fragment).toContain('PARTICLE_TINT');
    expect(composite.fragment).toContain('vec3(1.0) - exp(-PARTICLE_TINT * trail * PARTICLE_SCREEN_RESPONSE)');
    expect(composite.fragment).toContain('screenParticle');
    expect(composite.fragment).toContain('mix(0.28, 1.0, density)');
    expect(composite.fragment).toContain('float particleColorMix = 0.10 + 0.55 * smoothstep(0.18, 0.72, density);');
    expect(composite.fragment).not.toContain('0.72 + 0.28 * smoothstep');
    expect(composite.fragment).toContain('densityMask');
    expect(composite.fragment).toContain('smoothstep(0.004, 0.025, density)');
    expect(composite.fragment).toContain('u_flowOpacity');
    expect(composite.fragment).toContain('(gl_FragCoord.xy + u_tileOffset) / u_fullResolution');
    expect(composite.fragment).toContain('flowColor.a * densityMask');
    expect(composite.fragment).not.toContain('source.a * densityMask');
    expect(composite.fragment).not.toContain('source.rgb +');
  });
});

function stateWithAnalyticNoise(noiseType: LatestState['noiseDistortion']['type']): LatestState {
  const state = stateWithGlass(false);
  state.effectPipeline.effectStack = [
    { kind: 'noise', enabled: true },
    { kind: 'diffuse', enabled: true },
    ...state.effectPipeline.effectStack.filter(layer => !['noise', 'diffuse'].includes(layer.kind)),
  ];
  state.gradient = { gradientType: 'linear' } as LatestState['gradient'];
  state.noiseDistortion = { type: noiseType, noiseLoopMode: 'legacy', enabled: true } as LatestState['noiseDistortion'];
  state.diffuse = { enabled: true, mode: 'block' } as LatestState['diffuse'];
  state.manualDistort = { enabled: false } as LatestState['manualDistort'];
  return state;
}

describe('Noise program variants', () => {
  it('compiles the Generator for the Noise type only when the analytic prefix folds Noise into it', () => {
    expect(getSceneNoiseProgramVariants(stateWithAnalyticNoise('fbm'))).toEqual({
      generator: NOISE_TYPE_MAP.fbm,
      noiseStack: NOISE_TYPE_MAP.fbm,
      noiseDiffuseStack: NOISE_TYPE_MAP.fbm,
    });

    const textureNoise = stateWithAnalyticNoise('fbm');
    textureNoise.effectPipeline.effectStack = [
      { kind: 'glass', enabled: true },
      ...textureNoise.effectPipeline.effectStack.filter(layer => layer.kind !== 'glass'),
    ];
    expect(getSceneNoiseProgramVariants(textureNoise).generator).toBe(GENERATOR_WITHOUT_NOISE_VARIANT);
  });

  it('keeps the Noise-free bootstrap Generator while the analytic Noise variant is pending', () => {
    const state = stateWithAnalyticNoise('simplex');

    expect(getSceneNoiseProgramVariants(state, { analyticNoisePending: true }).generator)
      .toBe(GENERATOR_WITHOUT_NOISE_VARIANT);
    // The fallback presents Noise through its stack pass, so startup and
    // prefetch wait for those programs instead of the Generator variant.
    expect(getRequiredExportProgramKeys(state)).toEqual(['generator']);
    expect(getRequiredExportProgramKeys(state, { analyticNoisePending: true })).not.toContain('generator');
  });

  it('uses a full Generator variant for Legacy Noise and Manual Distort', () => {
    const legacy = stateWithAnalyticNoise('perlin');
    legacy.effectPipeline = { ...legacy.effectPipeline, version: 'legacy-v1' };
    expect(getSceneNoiseProgramVariants(legacy).generator).toBe(NOISE_TYPE_MAP.perlin);

    legacy.noiseDistortion = { ...legacy.noiseDistortion, enabled: false };
    expect(getSceneNoiseProgramVariants(legacy).generator).toBe(GENERATOR_WITHOUT_NOISE_VARIANT);

    legacy.manualDistort = { enabled: true } as LatestState['manualDistort'];
    expect(getSceneNoiseProgramVariants(legacy).generator).toBe(NOISE_TYPE_MAP.perlin);
  });

  it('gives every surface pattern its own Generator and leaves the others free of patterns', () => {
    const state = stateWithAnalyticNoise('folds');
    // The pattern is not a stack pass: only its Generator is required, as light as the bootstrap program.
    const { generator } = getSceneNoiseProgramVariants(state);
    expect(generator).toBe(getGeneratorVariant(GENERATOR_WITHOUT_NOISE_VARIANT, 'folds'));
    expect(getRequiredExportProgramKeys(state)).toEqual(['generator']);
    expect(getProgramSource('generator', { noiseVariant: generator }).fragment)
      .toBe(`#define KGG_PATTERN 6\n${getInitialProgramSource().fragment}`);

    // The same holds after another layer, and for gradients without a Ramp position.
    state.effectPipeline.effectStack = [{ kind: 'glass', enabled: true }, ...state.effectPipeline.effectStack.filter(layer => layer.kind !== 'glass')];
    state.gradient = { ...state.gradient, gradientType: 'mesh' };
    expect(getSceneNoiseProgramVariants(state).generator).toBe(generator);
    expect(getRequiredExportProgramKeys(state)).toContain('generator');
    expect(getRequiredExportProgramKeys(state)).not.toContain('noiseStack');

    // Manual Distort of a Legacy scene needs the full Generator.
    state.effectPipeline = { ...state.effectPipeline, version: 'legacy-v1' };
    state.manualDistort = { enabled: true } as LatestState['manualDistort'];
    const full = getSceneNoiseProgramVariants(state).generator;
    expect(getProgramSource('generator', { noiseVariant: full }).fragment).toMatch(/^#define KGG_PATTERN 6\n#define KGG_NOISE_VARIANT 0\n/);

    state.effectPipeline = { ...stateWithAnalyticNoise('folds').effectPipeline };
    state.effectPipeline.effectStack = state.effectPipeline.effectStack.map(layer => ({ ...layer, enabled: false }));
    expect(getSceneNoiseProgramVariants(state).generator).toBe(GENERATOR_WITHOUT_NOISE_VARIANT);
    expect(getInitialProgramSource().fragment).not.toMatch(/#define KGG_PATTERN [1-9]/);
  });

  it('defines the variant only for Noise-dependent programs', () => {
    expect(getProgramSource('noiseStack', { noiseVariant: NOISE_TYPE_MAP.caustics }).fragment)
      .toMatch(/^#define KGG_NOISE_VARIANT 9\n/);
    expect(getProgramSource('generator', { noiseVariant: GENERATOR_WITHOUT_NOISE_VARIANT }).fragment)
      .toBe(getProgramSource('generator').fragment);
    expect(getProgramSource('glassV2', { noiseVariant: 3 }).fragment).toBe(getProgramSource('glassV2').fragment);
  });
});
