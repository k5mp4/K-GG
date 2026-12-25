import { expect, test } from '@playwright/test';

type CompileResult = {
  program: string;
  ok: boolean;
  vertexLog: string;
  fragmentLog: string;
  linkLog: string;
  ms: number;
};

// Compiles and links every WebGL program the renderer can request, exactly as
// `getProgramSource` / `getInitialProgramSource` assemble them. This replaces
// source-string assertions as the guard against GLSL syntax, missing
// declarations, duplicate uniforms, and broken #if guards.
test('every WebGL program compiles and links in a real WebGL2 context', async ({ page }) => {
  // Any same-origin document works; a static asset avoids booting the app.
  await page.goto('/favicon.png');

  const results = await page.evaluate(async (): Promise<CompileResult[]> => {
    const sourcesPath = '/src/lib/webglShaderSources.ts';
    const {
      getProgramSource,
      getInitialProgramSource,
      NOISE_TYPE_MAP,
      NOISE_VARIANT_PROGRAM_KEYS,
      SURFACE_PATTERN_TYPE_MAP,
      GENERATOR_WITHOUT_NOISE_VARIANT,
      getGeneratorVariant,
    } = await import(sourcesPath);
    const colorFieldPath = '/src/lib/colorFieldRenderer.ts';
    const { COLOR_FIELD_PROGRAMS } = await import(colorFieldPath);
    const colorRegionsPath = '/src/lib/colorRegionsRenderer.ts';
    const { COLOR_REGIONS_PROGRAMS } = await import(colorRegionsPath);
    const reactionDiffusionPath = '/src/lib/reactionDiffusionRenderer.ts';
    const { REACTION_DIFFUSION_PROGRAMS } = await import(reactionDiffusionPath);
    type Source = { vertex: string; fragment: string };
    const programs: Array<[string, Source]> = [
      ['initial', getInitialProgramSource()],
      ...[
        'generator', 'blur', 'normalMap', 'stretch', 'stackCore', 'noiseStack',
        'noiseDiffuseStack', 'glass', 'glassV2', 'glassTile', 'prism', 'postprocess',
        'prismComposite', 'particles', 'seamless', 'flowSplat', 'flowTrail',
        'flowComposite', 'datamosh', 'texture', 'distortChroma', 'ice', 'shapes',
        // One program per 3D shape.
        'threeDCone', 'threeDTorus', 'threeDLattice', 'threeDTerrain',
        'threeDRibbon', 'threeDRings', 'threeDField', 'threeDDiscs',
        'threeDCrystal', 'threeDAbstract',
      ].map(key => [key, getProgramSource(key)] as [string, Source]),
      // The renderer compiles Noise-dependent programs once per Noise type.
      ...(NOISE_VARIANT_PROGRAM_KEYS as readonly string[]).flatMap(key => (
        (Object.values(NOISE_TYPE_MAP) as number[]).map(noiseVariant => (
          [`${key}:${noiseVariant}`, getProgramSource(key, { noiseVariant })] as [string, Source]
        ))
      )),
      // One Generator per surface pattern, without and with Noise.
      ...Object.keys(SURFACE_PATTERN_TYPE_MAP).flatMap(type => (
        [GENERATOR_WITHOUT_NOISE_VARIANT, NOISE_TYPE_MAP.simplex].map(noise => (
          [`generator:${type}:${noise}`, getProgramSource('generator', { noiseVariant: getGeneratorVariant(noise, type) })] as [string, Source]
        ))
      )),
      ...Object.entries(COLOR_FIELD_PROGRAMS as Record<string, [string, string]>)
        .map(([key, [vertex, fragment]]): [string, Source] => [`colorField:${key}`, { vertex, fragment }]),
      ...Object.entries(COLOR_REGIONS_PROGRAMS as Record<string, [string, string]>)
        .map(([key, [vertex, fragment]]): [string, Source] => [`colorRegions:${key}`, { vertex, fragment }]),
      ...Object.entries(REACTION_DIFFUSION_PROGRAMS as Record<string, [string, string]>)
        .map(([key, [vertex, fragment]]): [string, Source] => [`reactionDiffusion:${key}`, { vertex, fragment }]),
    ];

    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) throw new Error('WebGL2 is unavailable');
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };

    return programs.map(([program, source]) => {
      const startedAt = performance.now();
      const vertex = compile(gl.VERTEX_SHADER, source.vertex);
      const fragment = compile(gl.FRAGMENT_SHADER, source.fragment);
      const linked = gl.createProgram()!;
      gl.attachShader(linked, vertex);
      gl.attachShader(linked, fragment);
      gl.bindAttribLocation(linked, 0, 'a_position');
      gl.linkProgram(linked);
      const result = {
        program,
        ok: Boolean(gl.getProgramParameter(linked, gl.LINK_STATUS)),
        vertexLog: gl.getShaderInfoLog(vertex) ?? '',
        fragmentLog: gl.getShaderInfoLog(fragment) ?? '',
        linkLog: gl.getProgramInfoLog(linked) ?? '',
        ms: Math.round(performance.now() - startedAt),
      };
      gl.deleteProgram(linked);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      return result;
    });
  });

  for (const result of results) console.log(`[shader] ${result.program}: ${result.ok ? 'ok' : 'FAILED'} (${result.ms}ms)`);
  const failures = results.filter(result => !result.ok);
  expect(failures, JSON.stringify(failures, null, 2)).toEqual([]);
  // 34 base programs (3D has one per shape), 13 Noise types for each of the 3
  // Noise-dependent programs, 2 Generators for each of the 11 surface patterns, 4 programs for the smooth Mesh and Freeform boundaries,
  // 5 programs for Color Regions compositing (base, mask, blurMask, composite, present),
  // and 3 programs for the Reaction-Diffusion simulation (step, store, resolve).
  expect(results).toHaveLength(34 + 13 * 3 + 2 * 11 + 4 + 5 + 3);
});
