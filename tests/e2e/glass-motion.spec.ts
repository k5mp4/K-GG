import { expect, test } from './fixtures';
import { captureCanvasPng, dataUrlToBytes, pauseAnimation, waitForE2EBridge, waitForWebGLReady } from './support/bridge';
import { decodePngRgba } from './support/artifacts';

// Renders the moving Glass surfaces with the app's own shader sources and
// uniform values. Checks what source text cannot show: the loop closes without
// a jump, the general fallback matches the dedicated program, and a tile with
// the reserved padding matches the full frame.
test('moving Glass surfaces loop seamlessly and match across programs and tiles', async ({ page }, testInfo) => {
  await page.goto('/favicon.png');

  const { results, sheet } = await page.evaluate(async () => {
    const load = (path: string) => import(path);
    const { getProgramSource, getGlassProgramKey } = await load('/src/lib/webglShaderSources.ts');
    const glass = await load('/src/lib/glass.ts');
    const { STORE_DEFAULTS } = await load('/src/store/documentModel.ts');
    const width = 480;
    const height = 320;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true })!;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const createProgram = (key: string) => {
      const source = getProgramSource(key);
      const program = gl.createProgram()!;
      for (const [type, text] of [[gl.VERTEX_SHADER, source.vertex], [gl.FRAGMENT_SHADER, source.fragment]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.bindAttribLocation(program, 0, 'a_position');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${key}: ${gl.getProgramInfoLog(program)}`);
      return program;
    };
    const programs = new Map<string, WebGLProgram>();
    const programFor = (key: string) => {
      if (!programs.has(key)) programs.set(key, createProgram(key));
      return programs.get(key)!;
    };

    const pixels = new Uint8Array(width * height * 4);
    const blobs = [
      [-0.42, 0.18, 5.5, 219, 26, 18], [0.38, -0.22, 4.5, 250, 115, 31],
      [0.12, 0.34, 12, 255, 230, 189], [-0.16, -0.36, 11, 77, 26, 133],
    ];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = (x + 0.5 - width / 2) / height;
        const py = (y + 0.5 - height / 2) / height;
        const color = [12, 5, 9];
        for (const [cx, cy, falloff, ...rgb] of blobs) {
          const amount = Math.exp(-((px - cx) ** 2 + (py - cy) ** 2) * falloff);
          for (let c = 0; c < 3; c++) color[c] += (rgb[c] - color[c]) * amount;
        }
        pixels.set([...color, 255], (y * width + x) * 4);
      }
    }

    type Options = { fallback?: boolean; time?: number; tileX?: number; config?: Record<string, number> };
    const render = (surface: string, { fallback = false, time = 0, tileX = 0, config = {} }: Options = {}) => {
      const tileWidth = width - tileX;
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, tileX);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tileWidth, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      for (const [name, value] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      const target = programFor(fallback ? 'postprocess' : getGlassProgramKey(surface));
      gl.useProgram(target);
      const location = (name: string) => gl.getUniformLocation(target, name);
      const params = glass.normalizeGlassRenderParameters({
        ...STORE_DEFAULTS.postprocess, glassSurfaceType: surface, ...config,
      });
      gl.uniform1i(location('u_sourceTex'), 0);
      for (const sampler of ['u_gradientRamp', 'u_distortMap', 'u_diffuseCurve']) gl.uniform1i(location(sampler), 1);
      gl.uniform2f(location('u_fullResolution'), width, height);
      gl.uniform2f(location('u_tileResolution'), tileWidth, height);
      gl.uniform2f(location('u_tileOffset'), tileX, 0);
      gl.uniform1i(location('u_effectEnabled'), 1);
      gl.uniform1i(location('u_effectMode'), 9);
      gl.uniform1f(location('u_noiseLoopPeriod'), 1);
      gl.uniform1f(location('u_time'), time);
      gl.uniform1i(location('u_glassSurfaceType'), glass.GLASS_SURFACE_TYPE_INDEX[surface]);
      gl.uniform1i(location('u_glassComplexity'), params.complexity);
      gl.uniform1i(location('u_glassChromaticSteps'), params.chromaticSteps);
      gl.uniform1f(location('u_glassRotation'), params.rotationRadians);
      for (const name of [
        'scale', 'stretch', 'warp', 'seed', 'noiseInfluence', 'rippleFrequency', 'rippleDepth', 'rippleSpeed',
        'refraction', 'ior', 'chromaticAberration', 'roughness', 'highlight', 'mix', 'evolution', 'motion',
        'cycles', 'lightMotion', 'caustics', 'thickness', 'iridescence',
      ]) gl.uniform1f(location(`u_glass${name[0].toUpperCase()}${name.slice(1)}`), params[name]);
      gl.uniform1f(location('u_glassV2ChromaticSaturation'), 1);
      gl.uniform3f(location('u_glassV2TransmissionTint'), 1, 1, 1);
      gl.uniform3f(location('u_glassV2HighlightTint'), 1, 1, 1);
      gl.viewport(0, 0, tileWidth, height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const output = new Uint8Array(tileWidth * height * 4);
      gl.readPixels(0, 0, tileWidth, height, gl.RGBA, gl.UNSIGNED_BYTE, output);
      gl.deleteTexture(texture);
      return output;
    };
    const mean = (a: Uint8Array, b: Uint8Array) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
    const max = (a: Uint8Array, b: Uint8Array) => a.reduce((largest, value, i) => Math.max(largest, Math.abs(value - b[i])), 0);

    const surfaces = ['organic', 'flow', 'melt', 'slab', 'fluted', 'liquid', 'sheets', 'cellophane'];
    const times = [0, 0.17, 0.4, 0.7];
    const sheetCanvas = document.createElement('canvas');
    sheetCanvas.width = width * times.length;
    sheetCanvas.height = height * surfaces.length;
    const context = sheetCanvas.getContext('2d')!;
    surfaces.forEach((surface, row) => times.forEach((time, column) => {
      render(surface, { time });
      context.drawImage(canvas, column * width, row * height);
    }));

    const measured = surfaces.slice(1).map((surface) => {
      const start = render(surface);
      const loops = ([{}, { glassMotion: 1, glassCycles: 3, glassEvolution: 0.37, glassLightMotion: 1 }] as Array<Record<string, number>>).map((config) => {
        const at = (time: number) => render(surface, { time, config });
        return { across: mean(at(0.999), at(0.001)), before: mean(at(0.997), at(0.999)), after: mean(at(0.001), at(0.003)) };
      });
      const postprocess = { ...STORE_DEFAULTS.postprocess, enabled: true, glassSurfaceType: surface };
      const padding = glass.getPostprocessStackSamplePadding(postprocess, {
        version: 'stack-v2', effectStack: [{ kind: 'glass', enabled: true }],
      });
      const tileX = 200;
      const tile = render(surface, { tileX, time: 0.3 });
      const full = render(surface, { time: 0.3 });
      let tileDifference = 0;
      for (let y = 0; y < height; y++) {
        for (let x = tileX + padding; x < width; x++) {
          for (let c = 0; c < 3; c++) {
            tileDifference = Math.max(tileDifference, Math.abs(
              tile[(y * (width - tileX) + x - tileX) * 4 + c] - full[(y * width + x) * 4 + c],
            ));
          }
        }
      }
      return {
        surface,
        padding,
        loops,
        moves: mean(start, render(surface, { time: 0.4 })),
        changesSource: mean(start, pixels),
        routeDifference: max(start, render(surface, { fallback: true })),
        tileDifference,
        // Cellophane folds must not jump when the fold nearest to a pixel changes.
        largestStep: surface === 'cellophane'
          ? Math.max(...Array.from({ length: 20 }, (_, i) => max(
              render(surface, { time: i / 20 }), render(surface, { time: i / 20 + 1 / 600 }),
            )))
          : 0,
        error: gl.getError(),
      };
    });
    return { results: measured, sheet: sheetCanvas.toDataURL('image/png').split(',')[1] };
  });

  await testInfo.attach('glass-motion.png', { body: Buffer.from(sheet, 'base64'), contentType: 'image/png' });
  for (const result of results) {
    console.log(`[glass-motion] ${JSON.stringify(result)}`);
    expect(result.error, result.surface).toBe(0);
    expect(result.changesSource, result.surface).toBeGreaterThan(1);
    expect(result.moves, result.surface).toBeGreaterThan(1);
    for (const loop of result.loops) {
      // A step over the seam is no larger than the same step beside it.
      expect(loop.across, result.surface).toBeLessThan(Math.max(loop.before, loop.after) * 1.3 + 0.05);
    }
    expect(result.routeDifference, result.surface).toBeLessThanOrEqual(1);
    expect(result.padding, result.surface).toBeLessThan(280);
    expect(result.tileDifference, result.surface).toBeLessThanOrEqual(1);
    expect(result.largestStep, result.surface).toBeLessThan(40);
  }
});

// Each moving surface has its own program, so switching must request it and
// draw the new surface once it is ready.
test('the preview draws every moving Glass surface after switching to it', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);
  await pauseAnimation(page);
  const show = async (surface: string, enabled: boolean) => {
    await page.evaluate(async ({ store, bridge, type, on }) => {
      const { useGradientStore } = await import(store);
      const { effectPipeline, setPostprocess } = useGradientStore.getState();
      setPostprocess({ glassSurfaceType: type });
      useGradientStore.setState({
        effectPipeline: {
          ...effectPipeline,
          selectedKind: 'glass',
          effectStack: effectPipeline.effectStack.map((layer: { kind: string }) => ({ ...layer, enabled: on && layer.kind === 'glass' })),
        },
      });
      const { getEffectStackViewStore } = await import(bridge);
      const status = () => getEffectStackViewStore().getState().view.layers
        .find((layer: { kind: string }) => layer.kind === 'glass').status.labelKey;
      const deadline = performance.now() + 60_000;
      while (on && status() !== 'stack.status.applied') {
        if (performance.now() > deadline) throw new Error(`${type}: ${status()}`);
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      for (let i = 0; i < 4; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    }, {
      store: '/src/store/gradientStore.ts',
      bridge: '/src/features/effectStack/effectStackController.ts',
      type: surface,
      on: enabled,
    });
    const bytes = dataUrlToBytes((await captureCanvasPng(page)).dataUrl);
    if (enabled) await testInfo.attach(`preview-${surface}.png`, { body: Buffer.from(bytes), contentType: 'image/png' });
    return decodePngRgba(bytes).rgba;
  };
  const difference = (a: ArrayLike<number>, b: ArrayLike<number>) => {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
    return sum / a.length;
  };

  const plain = await show('organic', false);
  let previous = await show('organic', true);
  for (const surface of ['flow', 'melt', 'slab', 'fluted', 'liquid', 'sheets', 'cellophane']) {
    const image = await show(surface, true);
    expect(difference(image, plain), `${surface} against no Glass`).toBeGreaterThan(0.5);
    expect(difference(image, previous), `${surface} against the previous surface`).toBeGreaterThan(0.5);
    previous = image;
  }
});
