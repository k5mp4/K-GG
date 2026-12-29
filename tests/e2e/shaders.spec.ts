import { writeFile } from 'node:fs/promises';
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
      getColorPickGeneratorVariant,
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
        // One program per moving Glass surface.
        'glassFlow', 'glassMelt', 'glassSlab', 'glassFluted', 'glassLiquid',
        'glassSheets', 'glassCellophane',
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
      // One Generator per Noise type for the Color Picks that read several colors.
      ...(Object.values(NOISE_TYPE_MAP) as number[]).map(noise => (
        [`generator:colorPick:${noise}`, getProgramSource('generator', { noiseVariant: getColorPickGeneratorVariant(noise) })] as [string, Source]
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
  // 41 base programs (3D has one per shape, moving Glass one per surface), 13 Noise types for each of the 3
  // Noise-dependent programs, 2 Generators for each of the 11 surface patterns, 4 programs for the smooth Mesh and Freeform boundaries,
  // 13 Generators for the Color Picks that read several colors,
  // 5 programs for Color Regions compositing (base, mask, blurMask, composite, present),
  // and 3 programs for the Reaction-Diffusion simulation (step, store, resolve).
  expect(results).toHaveLength(41 + 13 * 3 + 13 + 2 * 11 + 4 + 5 + 3);
});

test('Perlin shell expands, samples speed and lifetime, and repeats on seek', async ({ page }, testInfo) => {
  await page.goto('/favicon.png');
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(path);
    const { initWebGL, disposeWebGL, prepareExportPrograms } = await load('/src/lib/webgl.ts');
    const { renderFrame } = await load('/src/lib/renderFrame.ts');
    const { STORE_DEFAULTS: defaults } = await load('/src/store/documentModel.ts');
    const canvas = document.createElement('canvas');
    const width = canvas.width = 600;
    const height = canvas.height = 340;
    const ctx = await initWebGL(canvas);
    try {
      const scene = {
        ...defaults, width, height, noiseLoopPeriod: 4,
        gradient: { ...defaults.gradient, stops: [{ position: 0, color: '#6554ff' }, { position: 1, color: '#ff99c8' }] },
        effectPipeline: { ...defaults.effectPipeline, particlesEnabled: true },
        postprocess: { ...defaults.postprocess, particleEmitterType: 'perlin3d', particleCount: 120000, particleSize: 2.6 },
      };
      await prepareExportPrograms(ctx, scene);
      function draw(time: number, mix = 0, depth = 0.75, mode: 'waves' | 'persistent' = 'waves') {
        renderFrame(ctx, {
          ...scene,
          time,
          postprocess: {
            ...scene.postprocess,
            particleColorOverLife: mix,
            particleDepth: depth,
            particlePerlinMode: mode,
          },
        });
        const data = new Uint8Array(width * height * 4);
        ctx.gl.readPixels(0, 0, width, height, ctx.gl.RGBA, ctx.gl.UNSIGNED_BYTE, data);
        let lit = 0, pink = 0, blue = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 2] < 20) continue;
          lit++;
          if (data[i] > data[i + 2]) pink++;
          if (data[i] < data[i + 2] * 0.7) blue++;
        }
        return { lit, pink, blue, png: canvas.toDataURL(), data };
      }
      const early = draw(0.5);
      const middle = draw(1.4);
      const late = draw(2.9);
      const start = draw(0);
      const before = draw(3.99);
      const after = draw(0.01);
      function difference(a: Uint8Array, b: Uint8Array) {
        return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
      }
      const persistentStart = draw(0, 0, 0.75, 'persistent');
      const persistentBefore = draw(3.99, 0, 0.75, 'persistent');
      const persistentAfter = draw(0.01, 0, 0.75, 'persistent');
      const persistentMid = draw(2, 0, 0.75, 'persistent');
      const persistentRadial = draw(0, 1, 0.75, 'persistent');
      const stats = ({ lit, pink, blue, png }: typeof start) => ({ lit, pink, blue, png });
      return { early: stats(early), middle: stats(middle), late: stats(late),
        seamLit: start.lit, halfLit: draw(2).lit,
        seamDifference: difference(before.data, start.data),
        nextDifference: difference(start.data, after.data),
        agePink: draw(0.5, 1).pink,
        depthChanges: draw(1.4, 0).png !== draw(1.4, 0, 0).png,
        repeat: draw(4.5).png === early.png,
        persistent: {
          startLit: persistentStart.lit,
          midLit: persistentMid.lit,
          pink: persistentStart.pink,
          blue: persistentStart.blue,
          morphs: persistentStart.png !== persistentMid.png,
          radialMixChanges: persistentStart.png !== persistentRadial.png,
          repeat: draw(4, 0, 0.75, 'persistent').png === persistentStart.png,
          seamDifference: difference(persistentBefore.data, persistentStart.data),
          nextDifference: difference(persistentStart.data, persistentAfter.data),
        } };
    } finally {
      disposeWebGL(ctx);
    }
  });
  for (const name of ['early', 'middle', 'late'] as const) {
    const path = testInfo.outputPath(`perlin-${name}.png`);
    await writeFile(path, Buffer.from(result[name].png.split(',')[1], 'base64'));
    await testInfo.attach(name, { path, contentType: 'image/png' });
  }
  expect(result.early.pink).toBeGreaterThan(100);
  expect(result.agePink).toBe(0);
  expect(result.late.blue).toBeGreaterThan(1000);
  expect(result.seamLit).toBeGreaterThan(30000);
  expect(result.halfLit).toBeGreaterThan(30000);
  expect(result.seamDifference).toBeLessThan(result.nextDifference * 1.5 + 0.5);
  expect(result.nextDifference).toBeLessThan(8);
  expect(result.depthChanges).toBe(true);
  expect(result.repeat).toBe(true);
  expect(result.persistent.startLit).toBeGreaterThan(30000);
  expect(result.persistent.midLit).toBeGreaterThan(30000);
  expect(result.persistent.pink).toBeGreaterThan(500);
  expect(result.persistent.blue).toBeGreaterThan(500);
  expect(result.persistent.morphs).toBe(true);
  expect(result.persistent.radialMixChanges).toBe(true);
  expect(result.persistent.repeat).toBe(true);
  expect(result.persistent.seamDifference).toBeLessThan(result.persistent.nextDifference * 1.5 + 0.5);
});

test('Sandbox Perlin controls preserve the ramp and restore the phase after toggling', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kgg.ui-language', 'en'));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^Sandbox Off$/i }).click();
  const panel = page.locator('[data-sandbox-module="perlin3d"]');
  const readSettings = () => page.evaluate(async () => {
    const path = '/src/store/gradientStore.ts';
    const { useGradientStore } = await import(path);
    const { gradient, postprocess, effectPipeline } = useGradientStore.getState();
    return { count: postprocess.particleCount, size: postprocess.particleSize, stops: gradient.stops, phase: postprocess.particleDirection,
      mode: postprocess.particlePerlinMode, emitter: postprocess.particleEmitterType, enabled: effectPipeline.particlesEnabled };
  });
  const { stops } = await readSettings();
  await panel.getByLabel('Perlin Particles 3D off').click();
  await expect(panel.getByText('Lifetime mix', { exact: true })).toBeVisible();
  expect(await readSettings()).toEqual({ count: 480000, size: 2.6, stops, phase: 80, mode: 'waves', emitter: 'perlin3d', enabled: true });
  await panel.locator('[data-tq-component="input-dropdown"]').first().click();
  await page.getByRole('option', { name: 'Persistent', exact: true }).click();
  await expect(panel.getByText('Radial mix', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/application/commands.ts';
    const { applicationCommands } = await import(path);
    applicationCommands.setPostprocess({ particleDirection: 135 });
  });
  await panel.getByLabel('Perlin Particles 3D on').click();
  expect((await readSettings()).enabled).toBe(false);
  await panel.getByLabel('Perlin Particles 3D off').click();
  expect(await readSettings()).toEqual({ count: 480000, size: 2.6, stops, phase: 135, mode: 'persistent', emitter: 'perlin3d', enabled: true });
});
