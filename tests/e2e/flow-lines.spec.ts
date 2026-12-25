import type { Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { expect, test } from './fixtures';
import { captureCanvasPng, dataUrlToBytes, pauseAnimation, setNormalizedTime, waitForE2EBridge, waitForWebGLReady } from './support/bridge';
import { decodePngRgba } from './support/artifacts';
import { chooseNoiseType } from './support/noise';

const WARMUP = '/src/lib/shaderWarmup.ts';
const STORE = '/src/store/gradientStore.ts';
const STOPS = [
  { position: 0, color: '#0b1a4a' },
  { position: 0.45, color: '#d8397b' },
  { position: 1, color: '#ffe9b0' },
];

/** Default document with every Effect Stack layer off, so only the gradient and Shapes are compared. */
async function open(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);
  await pauseAnimation(page);
  await page.evaluate(async path => {
    const { useGradientStore } = await import(path);
    const { effectPipeline } = useGradientStore.getState();
    useGradientStore.setState({
      effectPipeline: { ...effectPipeline, effectStack: effectPipeline.effectStack.map((layer: object) => ({ ...layer, enabled: false })) },
    });
  }, STORE);
}

async function apply(page: Page, { gradient = {}, noise = {} }: { gradient?: object; noise?: object }, shapes: object = { enabled: false }) {
  await page.evaluate(async ({ path, warmup, nextGradient, nextNoise, nextShapes }) => {
    const { useGradientStore } = await import(path);
    useGradientStore.getState().setGradient(nextGradient);
    useGradientStore.getState().setNoiseDistortion(nextNoise);
    useGradientStore.getState().setShapes(nextShapes);
    // Each surface pattern has its own program; the plain gradient is drawn until it is ready.
    const { settleSurfacePatternProgram } = await import(warmup);
    const { noiseDistortion } = useGradientStore.getState();
    await settleSurfacePatternProgram(noiseDistortion.enabled ? noiseDistortion.type : null);
  }, { path: STORE, warmup: WARMUP, nextGradient: gradient, nextNoise: noise, nextShapes: shapes });
}

async function capture(page: Page, name?: string) {
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(resolve => requestAnimationFrame(resolve));
  });
  const { dataUrl } = await captureCanvasPng(page);
  const bytes = dataUrlToBytes(dataUrl);
  if (name && process.env.KGG_FLOW_OUT) writeFileSync(`${process.env.KGG_FLOW_OUT}/${name}.png`, bytes);
  return { dataUrl, image: decodePngRgba(bytes) };
}

type Image = { width: number; height: number; rgba: ArrayLike<number> };

/** Largest channel difference over the pixels that `where` selects (centre-based, short side = 2). */
function difference(a: Image, b: Image, where: (radius: number) => boolean = () => true) {
  let largest = 0;
  const short = Math.min(a.width, a.height);
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    if (!where(Math.hypot(x + 0.5 - a.width / 2, y + 0.5 - a.height / 2) * 2 / short)) continue;
    const i = (y * a.width + x) * 4;
    for (let k = 0; k < 3; k++) largest = Math.max(largest, Math.abs(a.rgba[i + k] - b.rgba[i + k]));
  }
  return largest;
}

/** Tiled output equals the preview, and the picture moves inside the loop but closes it. */
async function expectTilesAndLoopToAgree(page: Page, preview: Image) {
  const tiled = decodePngRgba(dataUrlToBytes(await page.evaluate(async () => {
    const path = '/src/lib/tileRender.ts';
    const { renderTiledToCanvas2D } = await import(path);
    const canvas = document.querySelector<HTMLCanvasElement>('#kgg-preview-canvas')!;
    const result = await renderTiledToCanvas2D({
      canvas, fullWidth: canvas.width, fullHeight: canvas.height, tileSize: 256, time: 0, normalizedTime: 0,
    });
    return result.toDataURL('image/png') as string;
  })));
  expect(difference(tiled, preview)).toBeLessThanOrEqual(1);

  await page.evaluate(async path => {
    const { useGradientStore } = await import(path);
    const { animation } = useGradientStore.getState();
    useGradientStore.setState({ animation: { ...animation, enabled: true } });
  }, STORE);
  const at = async (time: number) => decodePngRgba(dataUrlToBytes((await setNormalizedTime(page, time)).dataUrl));
  const start = await at(0);
  expect(difference(await at(0.5), start)).toBeGreaterThan(60);
  expect(difference(await at(1), start)).toBeLessThanOrEqual(1);
}

const MORE_TYPES = ['veil', 'scales', 'quasicrystal', 'misregistration', 'thinFilm'] as const;
const LINEAR = { gradientType: 'linear', stops: STOPS };
const PLAIN = { gradient: LINEAR, noise: { enabled: false } };
const pattern = (type: string, settings: object = {}) => ({ gradient: LINEAR, noise: { enabled: true, type, [type]: settings } });
const flow = (settings: object = {}) => pattern('flowLines', settings);
const circle = { enabled: true, colorMode: 'original', source: 'circle', scale: 0.8, offsetX: 0, offsetY: 0, reveal: 'none' };

test('Flow Lines keep the plain gradient at zero strength, close the loop and match in tiles', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await apply(page, PLAIN);
  const linear = await capture(page);
  await apply(page, flow({ contrast: 0 }));
  expect(difference((await capture(page)).image, linear.image)).toBeLessThanOrEqual(1);
  await apply(page, flow());
  const lines = await capture(page, 'plain');
  expect(difference(lines.image, linear.image)).toBeGreaterThan(60);

  await expectTilesAndLoopToAgree(page, lines.image);
});

test('lines follow the Shapes outline, and original colors keep the picture unchanged inside', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await apply(page, flow({ contourFollow: 0 }));
  const free = await capture(page);
  await apply(page, flow({ contourFollow: 0 }), circle);
  // The Shapes program compiles on first use.
  await expect.poll(async () => difference((await capture(page)).image, free.image, r => r > 1), { timeout: 60_000 }).toBeGreaterThan(60);
  const cut = await capture(page);
  expect(difference(cut.image, free.image, r => r < 0.7)).toBeLessThanOrEqual(1);
  const background = [0, 1, 2].map(k => cut.image.rgba[k]);
  expect(background).toEqual([0x0b, 0x1a, 0x4a]);

  await apply(page, flow({ contourFollow: 1, contourReach: 0.2 }), circle);
  const followed = await capture(page, 'followed');
  // A reach of 0.2 of the 0.8-wide circle ends at radius 0.48.
  expect(difference(followed.image, cut.image, r => r < 0.44)).toBeLessThanOrEqual(1);
  expect(difference(followed.image, cut.image, r => r > 0.55 && r < 0.78)).toBeGreaterThan(60);

  // Along the edge the lines are parallel: going round the circle changes the
  // color only slowly, whereas the free lines cross it many times.
  const crossings = (image: Image) => {
    let changes = 0;
    let previous = 0;
    for (let degree = 0; degree < 360; degree++) {
      const angle = degree * Math.PI / 180;
      const x = Math.floor(image.width / 2 + Math.cos(angle) * 0.77 * image.width / 2);
      const y = Math.floor(image.height / 2 + Math.sin(angle) * 0.77 * image.width / 2);
      const value = image.rgba[(y * image.width + x) * 4 + 1];
      if (degree > 0) changes += Math.abs(value - previous);
      previous = value;
    }
    return changes;
  };
  expect(crossings(followed.image)).toBeLessThan(crossings(cut.image) * 0.6);
});

test('the Flow Lines panel puts the pattern on the shape with one button', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await chooseNoiseType(page, 'Flow Lines');
  await page.getByRole('button', { name: 'Show on the shape in these colors' }).first().click();
  const shapes = await page.evaluate(async path => (await import(path)).useGradientStore.getState().shapes, STORE);
  expect(shapes).toMatchObject({ enabled: true, colorMode: 'original' });
  await expect(page.getByRole('button', { name: 'Show on the shape in these colors' })).toHaveCount(0);
});

test('Agate equals the plain gradient at zero strength, closes the loop and matches in tiles', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await apply(page, PLAIN);
  const linear = await capture(page);
  await apply(page, pattern('agate', { contrast: 0 }));
  expect(difference((await capture(page)).image, linear.image)).toBeLessThanOrEqual(1);
  await apply(page, pattern('agate'));
  const agate = await capture(page, 'agate');
  expect(difference(agate.image, linear.image)).toBeGreaterThan(60);
  await expectTilesAndLoopToAgree(page, agate.image);
});

for (const type of ['interference', 'folds', ...MORE_TYPES] as const) {
  test(`${type} equals the plain gradient at zero strength, closes the loop and matches in tiles`, async ({ page, browserErrors: _browserErrors }) => {
    await open(page);
    await apply(page, PLAIN);
    const linear = await capture(page);
    await apply(page, pattern(type, { contrast: 0 }));
    expect(difference((await capture(page)).image, linear.image)).toBeLessThanOrEqual(1);
    await apply(page, pattern(type));
    const drawn = await capture(page, type);
    expect(difference(drawn.image, linear.image)).toBeGreaterThan(60);
    await expectTilesAndLoopToAgree(page, drawn.image);
  });
}

test('Strata cuts the gradient into sheets, shades them, closes the loop and matches in tiles', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  const colors = (image: Image) => {
    const x = Math.floor(image.width / 2);
    const found = new Map<string, number>();
    for (let y = 0; y < image.height; y++) {
      const i = (y * image.width + x) * 4;
      const key = [0, 1, 2].map(k => image.rgba[i + k]).join();
      found.set(key, (found.get(key) ?? 0) + 1);
    }
    return [...found.values()].filter(count => count > 10).length;
  };
  const flat = { layers: 5, relief: 0, blend: 0, shadow: 0 };
  await apply(page, pattern('strata', flat));
  const steps = await capture(page);
  expect(colors(steps.image)).toBe(5);

  await apply(page, pattern('strata', { ...flat, shadow: 1 }));
  const shaded = await capture(page);
  // Shadows only darken.
  let brighter = 0;
  for (let i = 0; i < shaded.image.rgba.length; i++) brighter = Math.max(brighter, shaded.image.rgba[i] - steps.image.rgba[i]);
  expect(brighter).toBeLessThanOrEqual(1);
  expect(difference(shaded.image, steps.image)).toBeGreaterThan(60);

  await apply(page, pattern('strata'));
  const strata = await capture(page, 'strata');
  await expectTilesAndLoopToAgree(page, strata.image);
});

for (const type of ['agate', 'strata', 'interference', 'folds', ...MORE_TYPES] as const) {
  test(`${type} follows the Shapes outline and keeps the picture beyond the reach`, async ({ page, browserErrors: _browserErrors }) => {
    await open(page);
    await apply(page, pattern(type, { contourFollow: 0 }));
    const free = await capture(page);
    await apply(page, {}, circle);
    // The Shapes program compiles on first use.
    await expect.poll(async () => difference((await capture(page)).image, free.image, r => r > 1), { timeout: 60_000 }).toBeGreaterThan(60);
    const cut = await capture(page);
    // Strata shadows reach past the outline's influence, so compare without them.
    const plain = type === 'strata' ? { shadow: 0 } : {};
    await apply(page, pattern(type, { contourFollow: 0, ...plain }), circle);
    const cutPlain = await capture(page);
    await apply(page, pattern(type, { contourFollow: 1, contourReach: 0.2, ...plain }), circle);
    const followed = await capture(page);
    expect(difference(followed.image, cutPlain.image, r => r < 0.44)).toBeLessThanOrEqual(1);
    expect(difference(followed.image, cutPlain.image, r => r > 0.55 && r < 0.78)).toBeGreaterThan(60);
    expect(difference(cut.image, free.image, r => r < 0.7)).toBeLessThanOrEqual(1);
    await apply(page, pattern(type), circle);
    await capture(page, `${type}-circle`);
    await apply(page, {}, { source: 'star', scale: 0.9 });
    await capture(page, `${type}-star`);
  });
}

test('Each pattern shows its own settings', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  const noise = () => page.evaluate(async path => (await import(path)).useGradientStore.getState().noiseDistortion, STORE);
  for (const [name, type, label] of [['Agate', 'agate', 'Band Density'], ['Strata', 'strata', 'Sheets'], ['Interference', 'interference', 'Band Count'], ['Folds', 'folds', 'Fold Density'],
    ['Light Veil', 'veil', 'Overlap'], ['Scales', 'scales', 'Ribs'], ['Quasicrystal', 'quasicrystal', 'Symmetry'], ['Misregistration', 'misregistration', 'Plate Shift'], ['Thin Film', 'thinFilm', 'Iridescence']] as const) {
    await chooseNoiseType(page, name);
    const panel = page.locator(`[data-surface-pattern-panel="${type}"]`).first();
    await expect(panel.getByText(label, { exact: true })).toBeVisible();
    expect(await noise()).toMatchObject({ type, [type]: { seed: 0, contourFollow: 1 } });
    if (process.env.KGG_FLOW_OUT) await panel.screenshot({ path: `${process.env.KGG_FLOW_OUT}/panel-${type}.png` });
  }
  await expect(page.locator('[data-surface-pattern-panel="agate"]')).toHaveCount(0);
});

test('a pattern is drawn in every color region, and the preview comes to rest', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  const redraws = await page.evaluate(async ({ store, warmup, stops }) => {
    const sourcePath = '/src/features/colorRegions/colorRegionsSourceStore.ts';
    const typesPath = '/src/types/colorRegions.ts';
    const analysisPath = '/src/lib/colorRegions.ts';
    const { useGradientStore } = await import(store);
    const { settleSurfacePatternProgram } = await import(warmup);
    const { useColorRegionsSourceStore } = await import(sourcePath);
    const { createColorRegion } = await import(typesPath);
    const { buildColorRegionAnalysisFromImageData } = await import(analysisPath);
    const colors = ['#ff0000', '#00ff00', '#0000ff'];
    const source = document.createElement('canvas');
    source.width = source.height = 300;
    const context = source.getContext('2d')!;
    colors.forEach((color, i) => { context.fillStyle = color; context.fillRect(i * 100, 0, 100, 300); });
    const analysis = buildColorRegionAnalysisFromImageData(context.getImageData(0, 0, 300, 300).data, 300, 300);
    useColorRegionsSourceStore.getState().setSource(source, analysis, 'test');
    const { gradient } = useGradientStore.getState();
    const types = ['linear', 'radial', 'mesh'];
    useGradientStore.getState().setNoiseDistortion({ enabled: true, type: 'folds' });
    useGradientStore.setState({
      colorRegions: {
        ...useGradientStore.getState().colorRegions,
        enabled: true,
        regions: types.map((gradientType, i) => createColorRegion({
          id: gradientType, seedColor: colors[i], blendMode: 'normal', gradient: { ...gradient, gradientType, stops },
        })),
      },
    });
    await settleSurfacePatternProgram('folds');
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    await wait(1000);
    let events = 0;
    const count = () => { events += 1; };
    addEventListener('kgg:webgl-lazy-program-state', count);
    await wait(1000);
    removeEventListener('kgg:webgl-lazy-program-state', count);
    return events;
  }, { store: STORE, warmup: WARMUP, stops: STOPS });
  expect(redraws).toBeLessThan(5);
  const { image } = await capture(page, 'regions');
  // The plain gradient has one color per row; every pattern varies along it.
  for (const third of [0, 1, 2]) {
    const values = Array.from({ length: Math.floor(image.width / 3) - 20 }, (_, i) => (
      image.rgba[(Math.floor(image.height / 2) * image.width + Math.floor(image.width * third / 3) + 10 + i) * 4 + 1]
    ));
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(40);
  }
});

test('patterns draw on every gradient type, and leave it unchanged at zero strength', async ({ page, browserErrors: _browserErrors }) => {
  test.setTimeout(480_000);
  await open(page);
  for (const gradientType of ['radial', 'diamond', 'angle', 'bezier', 'mesh', 'freeform']) {
    const gradient = { gradientType, stops: STOPS };
    await apply(page, { gradient, noise: { enabled: false } });
    const plain = (await capture(page)).image;
    await apply(page, { gradient, noise: { enabled: true, type: 'folds', folds: { contrast: 0 } } });
    expect(difference((await capture(page)).image, plain), gradientType).toBeLessThanOrEqual(1);
    // Thin Film and Misregistration change the color, the others the Ramp position.
    for (const type of ['folds', 'strata', 'scales', 'misregistration', 'thinFilm']) {
      await apply(page, { gradient, noise: { enabled: true, type, [type]: {} } });
      expect(difference((await capture(page, `${type}-on-${gradientType}`)).image, plain), `${type} on ${gradientType}`).toBeGreaterThan(40);
    }
  }
});

test('a pattern does not depend on the place of Noise in the Effect Stack', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await apply(page, pattern('interference'));
  const alone = await capture(page);
  await page.evaluate(async path => (await import(path)).useGradientStore.getState().setDiffuse({ enabled: true, amount: 0.5 }), STORE);
  // The Diffuse program compiles on first use.
  await expect.poll(async () => difference((await capture(page)).image, alone.image), { timeout: 60_000 }).toBeGreaterThan(30);
  const first = await capture(page);
  await page.evaluate(async path => {
    const { useGradientStore } = await import(path);
    const { effectPipeline } = useGradientStore.getState();
    useGradientStore.setState({ effectPipeline: { ...effectPipeline, effectStack: [...effectPipeline.effectStack].reverse() } });
  }, STORE);
  expect(difference((await capture(page)).image, first.image)).toBe(0);
});
