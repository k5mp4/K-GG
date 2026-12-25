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
const circle = { enabled: true, colorMode: 'original', source: 'circle', scale: 0.8, offsetX: 0, offsetY: 0, rotation: 0, reveal: 'none' };

type Image = { width: number; height: number; rgba: ArrayLike<number> };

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

const PLAIN = { gradient: { gradientType: 'linear', stops: STOPS }, noise: { enabled: false } };
const reaction = (settings: object = {}) => ({
  gradient: PLAIN.gradient, noise: { enabled: true, type: 'reactionDiffusion', reactionDiffusion: { cells: 8, ...settings } },
});

/** The canvas after the growing pattern has been brought to its final state. */
async function capture(page: Page, name?: string): Promise<Image> {
  await page.evaluate(async () => {
    const path = '/src/lib/reactionDiffusionRenderer.ts';
    const { finishReactionDiffusionPreview } = await import(path);
    const frames = async (count: number) => { for (let i = 0; i < count; i++) await new Promise(resolve => requestAnimationFrame(resolve)); };
    await frames(4);
    finishReactionDiffusionPreview();
    await frames(2);
  });
  const bytes = dataUrlToBytes((await captureCanvasPng(page)).dataUrl);
  if (name && process.env.KGG_FLOW_OUT) writeFileSync(`${process.env.KGG_FLOW_OUT}/${name}.png`, bytes);
  return decodePngRgba(bytes);
}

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

test('Reaction-Diffusion equals the plain gradient at zero strength, closes the loop and matches in tiles', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await apply(page, PLAIN);
  const linear = await capture(page);
  await apply(page, reaction({ contrast: 0 }));
  expect(difference(await capture(page), linear)).toBeLessThanOrEqual(1);
  await apply(page, reaction());
  const grown = await capture(page, 'rd-small');
  expect(difference(grown, linear)).toBeGreaterThan(60);

  // Tiles compute the settled pattern themselves, without the preview's progress.
  const tiled = decodePngRgba(dataUrlToBytes(await page.evaluate(async () => {
    const path = '/src/lib/tileRender.ts';
    const { renderTiledToCanvas2D } = await import(path);
    const canvas = document.querySelector<HTMLCanvasElement>('#kgg-preview-canvas')!;
    const result = await renderTiledToCanvas2D({
      canvas, fullWidth: canvas.width, fullHeight: canvas.height, tileSize: 256, time: 0, normalizedTime: 0,
    });
    return result.toDataURL('image/png') as string;
  })));
  expect(difference(tiled, grown)).toBeLessThanOrEqual(1);

  await page.evaluate(async path => {
    const { useGradientStore } = await import(path);
    const { animation } = useGradientStore.getState();
    useGradientStore.setState({ animation: { ...animation, enabled: true } });
  }, STORE);
  const at = async (time: number) => decodePngRgba(dataUrlToBytes((await setNormalizedTime(page, time)).dataUrl));
  const start = await at(0);
  const later = await at(0.3);
  expect(difference(later, start)).toBeGreaterThan(60);
  expect(difference(await at(1), start)).toBeLessThanOrEqual(1);
  // Seeking backwards shows the same frame again.
  expect(difference(await at(0.3), later)).toBe(0);
});

test('an export waits for the settled pattern, and the preview reaches it by itself', async ({ page, browserErrors: _browserErrors }) => {
  test.setTimeout(180_000);
  await open(page);
  await apply(page, reaction({ cells: 6 }));
  // No waiting: the pattern has only just started to grow.
  const exported = decodePngRgba(dataUrlToBytes(await page.evaluate(async () => {
    const path = '/src/lib/exportCanvas.ts';
    const { canvasToPngBlob } = await import(path);
    const blob: Blob = await canvasToPngBlob(document.querySelector('#kgg-preview-canvas'));
    return await new Promise<string>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  })));
  await apply(page, PLAIN);
  await capture(page);
  await apply(page, reaction({ cells: 6 }));
  const watch = async () => decodePngRgba(dataUrlToBytes((await captureCanvasPng(page)).dataUrl));
  expect(difference(await watch(), exported)).toBeGreaterThan(60);
  await expect.poll(async () => difference(await watch(), exported), { timeout: 150_000, intervals: [2000] }).toBeLessThanOrEqual(1);
});

test('the pattern follows the Shapes outline and moves with the shape', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await apply(page, reaction({ contourFollow: 0 }));
  const free = await capture(page);
  await apply(page, reaction({ contourFollow: 0 }), circle);
  // The Shapes program compiles on first use.
  await expect.poll(async () => difference(await capture(page), free, r => r > 1), { timeout: 60_000 }).toBeGreaterThan(60);
  const cut = await capture(page);
  expect(difference(cut, free, r => r < 0.7)).toBeLessThanOrEqual(1);

  await apply(page, reaction({ contourFollow: 1, contrast: 1 }), circle);
  const followed = await capture(page, 'rd-followed-small');
  // The first row runs along the edge without a break.
  const ring = Array.from({ length: 360 }, (_, degree) => {
    const angle = degree * Math.PI / 180;
    const values = [0.72, 0.74, 0.76, 0.78].map(radius => {
      const x = Math.floor(followed.width / 2 + Math.cos(angle) * radius * Math.min(followed.width, followed.height) / 2);
      const y = Math.floor(followed.height / 2 + Math.sin(angle) * radius * Math.min(followed.width, followed.height) / 2);
      return followed.rgba[(y * followed.width + x) * 4 + 1];
    });
    return Math.max(...values);
  });
  expect(Math.min(...ring)).toBeGreaterThan(110);

  // Half a turn of the shape turns the picture without another simulation.
  await apply(page, reaction({ contourFollow: 1, contrast: 1 }), { ...circle, rotation: 180 });
  const turned = await capture(page);
  let largest = 0;
  for (let y = 0; y < turned.height; y++) for (let x = 0; x < turned.width; x++) {
    if (Math.hypot(x + 0.5 - turned.width / 2, y + 0.5 - turned.height / 2) * 2 / Math.min(turned.width, turned.height) > 0.77) continue;
    const a = (y * turned.width + x) * 4;
    const b = ((turned.height - 1 - y) * turned.width + turned.width - 1 - x) * 4;
    largest = Math.max(largest, Math.abs(turned.rgba[a + 1] - followed.rgba[b + 1]));
  }
  expect(largest).toBeLessThanOrEqual(3);
});

test('every pattern grows, on the canvas and from an outline', async ({ page, browserErrors: _browserErrors }) => {
  test.setTimeout(300_000);
  await open(page);
  const cells = process.env.KGG_FLOW_OUT ? 20 : 8;
  for (const pattern of ['maze', 'coral', 'spots', 'holes']) {
    for (const [name, shapes] of [['canvas', { enabled: false }], ['star', { ...circle, source: 'star', scale: 0.9 }]] as const) {
      await apply(page, reaction({ pattern, cells, contrast: 1, contourFollow: 1 }), shapes);
      if (name === 'star') await expect.poll(async () => (await capture(page)).rgba[0], { timeout: 60_000 }).toBe(0x0b);
      const image = await capture(page, `rd-${pattern}-${name}`);
      let bright = 0;
      for (let i = 0; i < image.rgba.length; i += 4) if (image.rgba[i] > 200) bright++;
      const share = bright / (image.rgba.length / 4);
      expect(share, `${pattern} on ${name}`).toBeGreaterThan(0.03);
      expect(share, `${pattern} on ${name}`).toBeLessThan(0.95);
    }
  }
});

test('the Reaction-Diffusion panel changes the pattern and puts it on the shape', async ({ page, browserErrors: _browserErrors }) => {
  await open(page);
  await chooseNoiseType(page, 'Reaction-Diffusion');
  const panel = page.locator('[data-surface-pattern-panel="reactionDiffusion"]').first();
  await expect(panel.getByText('Fineness')).toBeVisible();
  await expect(panel.getByText('Follow Distance')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Show on the shape in these colors' }).click();
  const state = await page.evaluate(async path => {
    const { noiseDistortion, shapes } = (await import(path)).useGradientStore.getState();
    return { type: noiseDistortion.type, settings: noiseDistortion.reactionDiffusion, shapes };
  }, STORE);
  expect(state).toMatchObject({ type: 'reactionDiffusion', settings: { pattern: 'maze' }, shapes: { enabled: true, colorMode: 'original' } });
});
