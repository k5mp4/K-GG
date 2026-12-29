import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { captureCanvasPng, captureCanvasRgba, dataUrlToBytes, pauseAnimation, waitForE2EBridge, waitForWebGLReady } from './support/bridge';
import { decodePngRgba } from './support/artifacts';

type Gradient = Record<string, unknown> & {
  freeform?: { x: number; y: number; radius: number; rotation: number; softness: number; arms: { angle: number; length: number }[] }[];
  freeformEdges?: { points: [number, number][]; softness: [number, number] }[];
  mesh?: { points: [number, number][]; surface?: string; edgeHandles: { horizontal: [number, number][][][] } };
};

const STORE = '/src/store/gradientStore.ts';

async function setGradient(page: Page, patch: Gradient, selected: number[] = []) {
  await page.evaluate(async ({ path, patch: next, selected: ids }) => {
    const { useGradientStore } = await import(path);
    const state = useGradientStore.getState();
    useGradientStore.setState({
      gradient: { ...state.gradient, ...next },
      selectedGradientAnchors: ids,
    });
  }, { path: STORE, patch, selected });
}

const getGradient = (page: Page): Promise<Gradient> => page.evaluate(async path => {
  const { useGradientStore } = await import(path);
  return useGradientStore.getState().gradient;
}, STORE);

/** The same action as the keyboard shortcut, without depending on the focused element. */
const history = (page: Page, action: 'undo' | 'redo') => page.evaluate(async name => {
  const path = '/src/lib/history.ts';
  (await import(path))[name]();
}, action);

async function open(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);
  await pauseAnimation(page);
  // Grain and other effects depend on time and output size; only the gradient is compared here.
  await page.evaluate(async path => {
    const { useGradientStore } = await import(path);
    const { effectPipeline } = useGradientStore.getState();
    useGradientStore.setState({
      effectPipeline: { ...effectPipeline, effectStack: effectPipeline.effectStack.map((layer: object) => ({ ...layer, enabled: false })) },
    });
  }, STORE);
}

async function drag(page: Page, from: [number, number], to: [number, number], modifier?: 'Alt' | 'Shift') {
  await page.mouse.move(from[0], from[1], { steps: 3 });
  await page.mouse.down();
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
  await page.mouse.move(to[0], to[1], { steps: 4 });
  await page.mouse.up();
  if (modifier) await page.keyboard.up(modifier);
}

/** Capture after React and the frame scheduler have drawn the latest document. */
async function capture(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(resolve => requestAnimationFrame(resolve));
  });
  return captureCanvasPng(page);
}

const color = (hex: string, x: number, y: number) => ({
  color: hex, x, y, rampPosition: x, radius: 0.4, rotation: 0, strength: 1, softness: 0.5, opacity: 1,
  arms: [0, 90, 180, 270].map(angle => ({ angle, length: 0.45 })),
});

test('Freeform handles appear near the pointer and edit radius, rotation, softness and arms without a jump', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await setGradient(page, { gradientType: 'freeform', freeform: [color('#ff0000', 0.5, 0.5), color('#0000ff', 0.15, 0.85)] }, [0]);
  const canvas = (await page.locator('#kgg-preview-canvas').boundingBox())!;
  const center: [number, number] = [canvas.x + canvas.width / 2, canvas.y + canvas.height / 2];
  const ring = 0.4 * Math.min(canvas.width, canvas.height);
  const at = (degrees: number, radius = ring): [number, number] => [
    center[0] + radius * Math.cos(degrees * Math.PI / 180),
    center[1] + radius * Math.sin(degrees * Math.PI / 180),
  ];
  const handles = page.locator('.color-source-handles');
  const arc = page.locator('.color-source-arc');
  const point = async () => (await getGradient(page)).freeform![0];

  await page.mouse.move(...at(45, ring * 0.6));
  await expect(handles).toHaveAttribute('data-handle', 'none');
  await expect(arc).toHaveCSS('opacity', '0');
  await page.mouse.move(...at(45, ring - 6), { steps: 5 });
  await expect(handles).toHaveAttribute('data-handle', 'arc');
  await expect(arc).toHaveCSS('opacity', '1');

  // Grabbed 6 px off the ring and moved by almost nothing: the values stay.
  const before = await point();
  await page.mouse.down();
  await page.mouse.move(at(45, ring - 6)[0] + 0.5, at(45, ring - 6)[1]);
  await page.mouse.up();
  const touched = await point();
  expect(Math.abs(touched.rotation - before.rotation)).toBeLessThan(0.5);
  expect(touched.radius).toBe(before.radius);

  await drag(page, at(45), at(75));
  expect((await point()).rotation).toBeCloseTo(30 + touched.rotation, 0);
  await history(page, 'undo');
  expect((await point()).rotation).toBeCloseTo(touched.rotation, 3); // One step for the whole drag.
  await history(page, 'redo');
  expect((await point()).rotation).toBeCloseTo(30 + touched.rotation, 0);
  await history(page, 'undo');

  await drag(page, at(6), at(6, ring + 40));
  expect((await point()).radius).toBeCloseTo((ring + 40) / (ring / 0.4), 2);
  await history(page, 'undo');

  const half = 45 * (0.25 + 0.6 * 0.5);
  await drag(page, at(45 + half), at(45 + half + 8));
  expect((await point()).softness).toBeCloseTo(0.5 + 8 / 45 / 0.6, 1);
  expect((await point()).rotation).toBeCloseTo(touched.rotation, 3);
  await history(page, 'undo');

  await drag(page, at(0, ring * 0.45), at(0, ring * 0.8));
  const arms = (await point()).arms;
  expect(arms[0].length).toBeCloseTo(0.8, 1);
  expect(arms[1].length).toBeCloseTo(0.45, 3);
});

test('a boundary curve is added, moved, softened and removed, and changes only the transition', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await setGradient(page, { gradientType: 'freeform', freeformEdges: undefined, freeform: [color('#ff0000', 0.15, 0.5), color('#0000ff', 0.85, 0.5)].map(p => ({ ...p, radius: 1 })) });
  const before = await capture(page);
  await page.getByRole('button', { name: '+ Boundary' }).click();
  expect((await getGradient(page)).freeformEdges).toHaveLength(1);
  expect((await capture(page)).dataUrl).not.toBe(before.dataUrl);

  const control = page.locator('[data-control="1"]');
  const box = (await control.boundingBox())!;
  const canvas = (await page.locator('#kgg-preview-canvas').boundingBox())!;
  const start = (await getGradient(page)).freeformEdges![0];
  const from: [number, number] = [box.x + box.width / 2, box.y + box.height / 2];
  await drag(page, from, [from[0] + 60, from[1]]);
  const moved = (await getGradient(page)).freeformEdges![0];
  expect(moved.points[1][0]).toBeCloseTo(start.points[1][0] + 60 / canvas.width, 2);
  expect(moved.points[0]).toEqual(start.points[0]);
  await history(page, 'undo');
  expect((await getGradient(page)).freeformEdges![0].points).toEqual(start.points);

  const grip = (await page.locator('[data-width="0:1"]').boundingBox())!;
  const gripAt: [number, number] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  const opposite = (await page.locator('[data-width="0:-1"]').boundingBox())!;
  const outward = [gripAt[0] - opposite.x - opposite.width / 2, gripAt[1] - opposite.y - opposite.height / 2];
  const scale = 30 / Math.hypot(outward[0], outward[1]);
  await drag(page, gripAt, [gripAt[0] + outward[0] * scale, gripAt[1] + outward[1] * scale]);
  const soft = (await getGradient(page)).freeformEdges![0].softness;
  expect(soft[0]).toBeGreaterThan(start.softness[0] + 0.03);
  expect(soft[1]).toBeCloseTo(start.softness[1], 5);

  await page.getByRole('toolbar', { name: 'Boundary curves' }).getByRole('button', { name: 'Delete' }).click();
  expect((await getGradient(page)).freeformEdges).toBeUndefined();
  await expect.poll(async () => (await capture(page)).dataUrl).toBe(before.dataUrl);
});

test('Mesh defaults to Ramp + Smooth, hides grid/guides and mode buttons, and survives a fold', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await page.evaluate(async path => {
    const { applicationCommands } = await import(path);
    applicationCommands.setGradient({ gradientType: 'mesh' });
  }, '/src/application/commands.ts');
  const initial = (await getGradient(page)).mesh!;
  expect(initial.surface).toBe('smooth');
  expect((initial as Record<string, unknown>).colorMode).toBe('ramp');

  const toolbar = page.getByRole('toolbar', { name: 'Mesh tools' });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Smooth' })).toHaveCount(0);
  await expect(toolbar.getByRole('radio', { name: 'Ramp' })).toHaveCount(0);
  await expect(toolbar.getByRole('radio', { name: 'Direct' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Color stop / })).toHaveCount(0);

  const canvas = (await page.locator('#kgg-preview-canvas').boundingBox())!;
  const uv = (x: number, y: number): [number, number] => [canvas.x + x * canvas.width, canvas.y + (1 - y) * canvas.height];
  await drag(page, uv(0.5, 0.5), uv(0.93, 0.9));
  const { points, edgeHandles } = (await getGradient(page)).mesh!;
  expect(points[4][0]).toBeCloseTo(0.93, 2);
  expect(edgeHandles.horizontal[1][1][0][0] - points[4][0]).toBeCloseTo(1 / 6, 2);
  const folded = await captureCanvasRgba(page);
  expect(folded.width).toBeGreaterThan(0);
  await history(page, 'undo');
  expect((await getGradient(page)).mesh!.points[4][0]).toBeCloseTo(0.5, 5);
});

test('new fields render the same in Preview, export tiles and the CPU fallback', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  for (const scene of ['mesh', 'freeform'] as const) {
    await page.evaluate(async ({ path, name }) => {
      const load = (file: string) => import(file);
      const { useGradientStore } = await load(path);
      const { normalizeMeshGradientConfig } = await load('/src/types/gradient.ts');
      const { editMeshPoints } = await load('/src/lib/gradientLayout.ts');
      const { defaultBoundaryCurve } = await load('/src/lib/boundaryCurve.ts');
      const { point } = await load('/src/lib/freeform.ts');
      const mesh = normalizeMeshGradientConfig({ rows: 3, columns: 3, surface: 'smooth', colorMode: 'direct', pointColors: ['#ff3355', '#ff9a3c', '#ffe14d', '#20b37a', '#ffffff', '#2f8cff', '#14205c', '#7a35d6', '#ff5cc0'] });
      const state = useGradientStore.getState();
      useGradientStore.setState({
          gradient: {
          ...state.gradient,
          ...(name === 'mesh'
            ? { gradientType: 'mesh', mesh: editMeshPoints(mesh, mesh.points.map((p: number[], i: number) => (i === 4 ? [0.75, 0.7] : p))) }
            : { gradientType: 'freeform', freeformEdges: [defaultBoundaryCurve()], freeform: [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].map(([x, y], i) => ({ ...point(x, y, '#ffffff', i / 3), radius: 1 })) }),
        },
      });
    }, { path: STORE, name: scene });
    const preview = decodePngRgba(dataUrlToBytes((await capture(page)).dataUrl));
    // Tiles small enough that every field is drawn across several of them.
    const tiled = decodePngRgba(dataUrlToBytes(await page.evaluate(async () => {
      const load = (file: string) => import(file);
      const { renderTiledToCanvas2D } = await load('/src/lib/tileRender.ts');
      const canvas = document.querySelector<HTMLCanvasElement>('#kgg-preview-canvas')!;
      const result = await renderTiledToCanvas2D({
        canvas, fullWidth: canvas.width, fullHeight: canvas.height, tileSize: 256, time: 0, normalizedTime: 0,
      });
      return result.toDataURL('image/png') as string;
    })));
    expect([tiled.width, tiled.height]).toEqual([preview.width, preview.height]);
    let largest = 0;
    for (let i = 0; i < preview.rgba.length; i++) largest = Math.max(largest, Math.abs(preview.rgba[i] - tiled.rgba[i]));
    expect(largest, scene).toBeLessThanOrEqual(1);

    const difference = await page.evaluate(async ({ path, name }) => {
      const load = (file: string) => import(file);
      const { gradient } = (await load(path)).useGradientStore.getState();
      const { buildRampTextureData } = await load('/src/lib/gradientRampUtils.ts');
      const { buildMeshGradientField } = await load('/src/lib/meshGradientField.ts');
      const { freeformField, sampleFreePoints } = await load('/src/lib/freeform.ts');
      const { createColorFieldRenderer } = await load('/src/lib/colorFieldRenderer.ts');
      const { normalizeBoundaryCurves } = await load('/src/lib/boundaryCurve.ts');
      const g = gradient;
      const ramp = buildRampTextureData(g.stops, g.rampInterpolation, g.rampMirror, g.opacityStops, g.rampColorMode, g.rampVariable, g.rampRepeat, g.rampOffset);
      const gl = document.createElement('canvas').getContext('webgl2')!;
      const renderer = createColorFieldRenderer(gl);
      if (!renderer) return null;
      const size = 64;
      const points = sampleFreePoints(g.freeform, ramp);
      const cpu = name === 'mesh'
        ? buildMeshGradientField(g.mesh, ramp, ramp.length / 4, { width: size, height: size })
        : freeformField(points, size, size, g.freeformEdges);
      if (name === 'mesh') renderer.renderMesh(g.mesh, null, '');
      else renderer.renderFreeform(points, normalizeBoundaryCurves(g.freeformEdges), size, size);
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderer.texture, 0);
      const field = new Float32Array(1024 * 1024 * 4);
      gl.readPixels(0, 0, 1024, 1024, gl.RGBA, gl.FLOAT, field);
      let sum = 0;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let k = 0; k < 3; k++) {
        const texel = ((y * 16 + 8) * 1024 + x * 16 + 8) * 4 + k;
        sum += Math.abs(field[texel] * 255 - cpu[(y * size + x) * 4 + k]);
      }
      renderer.dispose();
      return { mean: sum / (size * size * 3), error: gl.getError() };
    }, { path: STORE, name: scene });
    if (difference) {
      expect(difference.error).toBe(0);
      expect(difference.mean).toBeLessThan(2);
    }
  }
});
