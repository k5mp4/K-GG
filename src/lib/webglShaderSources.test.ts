import { describe, expect, it } from 'vitest';
import { GLASS_SURFACE_TYPE_INDEX } from './glass';
import { getGlassProgramKey, getInitialProgramSource, getProgramSource } from './webglShaderSources';
import { GRADIENT_TYPE_MAP, NOISE_TYPE_MAP } from './webgl';

// Whether each program compiles and links is checked in a real WebGL2 context
// by tests/e2e/shaders.spec.ts. These tests cover what a compiler cannot:
// which code each specialized program leaves out (compile time on slow
// drivers) and the integer contracts shared between TypeScript and GLSL.

describe('webglShaderSources compile boundaries', () => {
  it('guards each Noise dispatcher branch with its NOISE_TYPE_MAP index', () => {
    const source = getProgramSource('generator').fragment.replace(/\r\n?/g, '\n');
    const constants: Record<string, keyof typeof NOISE_TYPE_MAP> = {
      CAUSTICS_NOISE_TYPE: 'caustics',
      PHASOR_NOISE_TYPE: 'phasor',
      PERLIN_NOISE_TYPE: 'perlin',
      CHLADNI_NOISE_TYPE: 'chladni',
    };
    const guards = [...source.matchAll(
      /#if KGG_NOISE_VARIANT < 0 \|\| KGG_NOISE_VARIANT == (\d+)\n\s*if \((?:noiseType|KGG_NOISE_TYPE) == (\w+)\)/g,
    )];
    for (const [, guarded, compared] of guards) {
      const expected = constants[compared] ? NOISE_TYPE_MAP[constants[compared]] : Number(compared);
      expect(Number(guarded)).toBe(expected);
    }
    // Every type but Seamless (the dispatcher's final branch) has a guarded
    // branch; Curl and Fast Curl are also dispatched by the Generator itself.
    const guardedTypes = new Set(guards.map(([, guarded]) => Number(guarded)));
    for (const [name, value] of Object.entries(NOISE_TYPE_MAP)) {
      if (name !== 'seamless') expect(guardedTypes.has(value), name).toBe(true);
    }
    expect(source).toContain(`#if KGG_NOISE_VARIANT < 0 || KGG_NOISE_VARIANT == ${NOISE_TYPE_MAP.seamless}\n`);
  });

  it('keeps Manual Distort out of the bootstrap Generator', () => {
    const initial = getInitialProgramSource().fragment;
    expect(initial).toContain('#if !defined(KGG_BOOTSTRAP)\n    if (u_manualDistortEnabled && !rawSourceActive) {');
    expect(initial).toContain('#if !defined(KGG_BOOTSTRAP)\n    if (u_manualDistortEnabled && !u_imageGradientEnabled && !meshGradient) {');
    expect(initial).toContain('#if !defined(KGG_BOOTSTRAP)\n      if (u_manualDistortEnabled && !u_imageGradientEnabled) {');
  });

  it('keeps the bootstrap program free of the heavy noise implementations', () => {
    const initial = getInitialProgramSource().fragment;
    expect(initial).toContain('#define KGG_BOOTSTRAP');
    expect(initial).not.toContain('\r');
    expect(initial).not.toContain('float simplex3D(');
    expect(initial).not.toContain('vec2 fastCurlField(');

    const generator = getProgramSource('generator').fragment;
    expect(generator).not.toContain('#define KGG_BOOTSTRAP');
    expect(generator).toContain('float simplex3D(');
  });

  it('specializes the Glass, Prism, and stack programs with exclusive defines', () => {
    const glass = getProgramSource('glass').fragment;
    const glassV2 = getProgramSource('glassV2').fragment;
    const prism = getProgramSource('prism').fragment;
    const core = getProgramSource('stackCore').fragment;
    const general = getProgramSource('postprocess').fragment;

    expect(glass).toContain('#define KGG_LEGACY_GLASS_ONLY');
    expect(glass).not.toContain('#define KGG_GLASS_V2_ONLY');
    expect(glassV2).toContain('#define KGG_GLASS_V2_ONLY');
    expect(glassV2).not.toContain('#define KGG_LEGACY_GLASS_ONLY');
    for (const specialized of [glass, glassV2]) {
      expect(specialized).toContain('#define KGG_GLASS_ONLY');
      expect(specialized).not.toContain('#define KGG_PRISM_ONLY');
    }
    expect(prism).toContain('#define KGG_PRISM_ONLY');
    expect(prism).not.toContain('#define KGG_GLASS_ONLY');
    expect(core).toContain('#define KGG_LIGHTWEIGHT');
    expect(core).toContain('#define KGG_STACK_CORE_NO_NOISE');
    expect(core).not.toContain('vec2 noiseDisplaceRaw(');
    expect(core).not.toContain('vec2 chladniDistortion(');
    expect(general).not.toContain('#define KGG_GLASS_ONLY');
  });

  it('keeps the dedicated Glass programs below the general postprocess compile', () => {
    for (const key of ['glass', 'glassV2'] as const) {
      const specialized = getProgramSource(key).fragment;
      for (const excluded of [
        'vec2 diffuseDomainWarp(',
        'vec4 prismRays(',
        'vec2 stackSlitUv(',
        'float angleDistance(',
        'vec2 glassNoiseDomain(',
        'float glassDomainWarpScalar(',
        'causticsDistortion(',
        'phasorDistortion(',
        'chladniDistortion(',
        'u_chladni',
      ]) {
        expect(specialized, `${key} should not compile ${excluded}`).not.toContain(excluded);
      }
    }
    for (const key of ['glassTile', 'prism'] as const) {
      const source = getProgramSource(key).fragment;
      expect(source, `${key} should not compile Chladni`).not.toContain('chladniDistortion(');
      expect(source, `${key} should not declare Chladni uniforms`).not.toContain('u_chladni');
    }
    expect(getProgramSource('glassV2').fragment.length)
      .toBeLessThan(getProgramSource('postprocess').fragment.length);
  });

  it('compiles each moving Glass surface apart from the Organic and Ripple program', () => {
    expect(getGlassProgramKey('organic')).toBe('glassV2');
    expect(getGlassProgramKey('ripple')).toBe('glassV2');
    for (const surface of ['flow', 'melt', 'slab', 'fluted', 'liquid', 'sheets', 'cellophane'] as const) {
      expect(getProgramSource(getGlassProgramKey(surface)).fragment)
        .toContain(`#define KGG_GLASS_SURFACE ${GLASS_SURFACE_TYPE_INDEX[surface]}\n`);
    }
    for (const key of ['glass', 'glassV2', 'glassTile', 'prism', 'stackCore'] as const) {
      expect(getProgramSource(key).fragment, key).not.toContain('vec4 glassMotion(');
    }
    expect(getProgramSource('postprocess').fragment).toContain('vec4 glassMotion(');
  });

  it('fuses Noise and Diffuse displacement without the ramp or duplicated inputs', () => {
    const fused = getProgramSource('noiseDiffuseStack').fragment;
    expect(fused).toContain('#define KGG_STACK_NOISE_ONLY');
    expect(fused).toContain('#define KGG_DIFFUSE_DISPLACEMENT_ONLY');
    expect(fused).not.toContain('uniform sampler2D u_gradientRamp;');
  });
});

describe('TypeScript and GLSL integer contracts', () => {
  it('keeps gradient type values stable for the generator shader', () => {
    expect(GRADIENT_TYPE_MAP).toEqual({ linear: 0, radial: 1, fourcolor: 2, diamond: 3, angle: 4, bezier: 5, mesh: 6, freeform: 7 });
    expect(getInitialProgramSource().fragment).toContain('if (u_gradientType == 6) return sampleMeshGradient(sampleUV);');
  });

  it('matches the Noise type constants declared in GLSL', () => {
    // Existing values are persisted in rendered output contracts; new types
    // are appended and never renumber the older ones.
    expect(NOISE_TYPE_MAP).toEqual({
      simplex: 0,
      fbm: 1,
      voronoi: 2,
      curl: 3,
      domain_warp_anim: 4,
      seamless: 5,
      ridged_fbm: 6,
      ae_fractal: 7,
      fast_curl: 8,
      caustics: 9,
      phasor: 10,
      perlin: 11,
      chladni: 12,
    });
    for (const key of ['generator', 'noiseStack', 'noiseDiffuseStack', 'postprocess'] as const) {
      const source = getProgramSource(key).fragment;
      expect(source).toContain(`const int CAUSTICS_NOISE_TYPE = ${NOISE_TYPE_MAP.caustics};`);
      expect(source).toContain(`const int PHASOR_NOISE_TYPE = ${NOISE_TYPE_MAP.phasor};`);
      expect(source).toContain(`const int PERLIN_NOISE_TYPE = ${NOISE_TYPE_MAP.perlin};`);
      expect(source).toContain(`const int CHLADNI_NOISE_TYPE = ${NOISE_TYPE_MAP.chladni};`);
    }
  });

  it('keeps the bootstrap program free of the Chladni implementation', () => {
    expect(getInitialProgramSource().fragment).not.toContain('vec2 chladniDistortion(');
  });
});
