import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { waitForE2EBridge, waitForWebGLReady } from './support/bridge';

const STORE = '/src/store/gradientStore.ts';

/** The parts drawn by Rive belong to the ink style. */
const useInkStyle = (page: Page) => page.addInitScript(() => localStorage.setItem('kgg.ui-style', 'ink'));

/** Every value the Noise type takes, including ones it only passes through. */
const recordedTypes = (page: Page) => page.evaluate(() => (window as Window & { __types?: string[] }).__types);

test('gradient type controls stay in place as Ramp settings expand', async ({ page, browserErrors: _browserErrors }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);

  const panel = page.locator('#gradient-ramp-content');
  const linear = panel.getByRole('radio', { name: /^Linear:/ });
  const editor = panel.getByRole('button', { name: 'Open Gradient Ramp editor' });
  const shape = panel.getByLabel('Radial shape');
  const freeformTrack = panel.getByRole('group', { name: 'Freeform ramp positions' });
  const stopActions = panel.getByRole('group', { name: 'Ramp stop controls' });
  const mirror = stopActions.getByRole('button', { name: 'Mirror', exact: true });
  const restore = stopActions.getByRole('button', { name: 'Restore the state before shuffling' });

  await expect(linear).toHaveAttribute('aria-checked', 'true');
  await expect(shape).toBeHidden();
  await expect(freeformTrack).toBeHidden();
  expect((await linear.boundingBox())!.y - (await editor.boundingBox())!.y).toBeLessThan(36);
  const typeRowY = (await linear.boundingBox())!.y;

  await panel.getByRole('radio', { name: /^Radial:/ }).click();
  await shape.selectOption('diamond');
  await expect(panel.getByRole('radio', { name: /^Radial:/ })).toHaveAttribute('aria-checked', 'true');

  const animated = await panel.getByRole('radio', { name: /^Freeform:/ }).evaluate(async (button: HTMLButtonElement) => {
    button.click();
    await Promise.resolve();
    return button.closest('#gradient-ramp-content')!.getAnimations({ subtree: true }).some(animation => {
      const keyframes = (animation.effect as KeyframeEffect).getKeyframes();
      return keyframes[0]?.height === '0px' && Number.parseFloat(String(keyframes.at(-1)?.height)) > 0;
    });
  });
  expect(animated).toBe(true);
  await expect(shape).toBeHidden();
  await expect(freeformTrack).toBeVisible();
  expect((await linear.boundingBox())!.y).toBeCloseTo(typeRowY, 0);

  await mirror.click();
  await expect(mirror).toHaveAttribute('aria-pressed', 'true');
  await expect(restore).toBeDisabled();
  const mirrorBox = await mirror.boundingBox();
  const deleteStop = stopActions.getByRole('button', { name: 'Delete selected stop' });
  expect(mirrorBox!.y).toBeCloseTo((await deleteStop.boundingBox())!.y, 0);
  await stopActions.getByRole('button', { name: 'Shuffle', exact: true }).click();
  await expect(restore).toBeEnabled();
  expect(await mirror.boundingBox()).toEqual(mirrorBox);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await linear.click();
  await expect(freeformTrack).toBeHidden();
  await expect(mirror).toHaveAttribute('aria-pressed', 'true');
});

test('a text dropdown changes the setting only for a clicked option or Enter', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);
  const layers = page.locator('[data-effect-stack-workspace]');
  await layers.getByRole('button', { name: 'Noise', exact: true }).click();
  await page.evaluate(async path => {
    const { useGradientStore } = await import(path);
    const root = window as Window & { __types?: string[] };
    useGradientStore.getState().setNoiseDistortion({ enabled: true, type: 'simplex' });
    root.__types = [];
    useGradientStore.subscribe((state: { noiseDistortion: { type: string } }) => {
      const { type } = state.noiseDistortion;
      if (root.__types!.at(-1) !== type) root.__types!.push(type);
    });
  }, STORE);
  const field = page.locator('[data-module="noise"] [data-tq-component="input-dropdown"]').first();
  const option = (name: string) => page.getByRole('option', { name, exact: true });
  // Tweeq treats a release within 500ms of opening as part of the opening click.
  // Holding its clock keeps that independent of how fast the machine is.
  const holdClock = () => page.evaluate(() => { const at = performance.now(); performance.now = () => at; });
  const releaseClock = async () => {
    await page.evaluate(() => { delete (performance as { now?: unknown }).now; });
    await page.waitForTimeout(600);
  };
  const hoverPerlin = async () => {
    await holdClock();
    await field.click();
    await option('Perlin').hover();
    await expect(option('Perlin')).toHaveAttribute('aria-selected', 'true');
  };

  await hoverPerlin();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);

  await hoverPerlin();
  await releaseClock();
  await page.getByRole('heading', { name: 'K-GG' }).first().click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  expect((await recordedTypes(page))!.filter(type => type !== 'simplex')).toEqual([]);

  // Clicked soon after opening, and after a pause: Tweeq closes the list differently.
  await hoverPerlin();
  await option('Voronoi').click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(field.locator('input')).toHaveValue('Voronoi');
  await hoverPerlin();
  await releaseClock();
  await option('Simplex').click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(field.locator('input')).toHaveValue('Simplex');
  await hoverPerlin();
  await option('Voronoi').click();
  await expect(field.locator('input')).toHaveValue('Voronoi');
  expect(await recordedTypes(page)).toEqual(['voronoi', 'simplex', 'voronoi']);

  await holdClock();
  await field.click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(field.locator('input')).toHaveValue('Caustics');
  expect(await recordedTypes(page)).toEqual(['voronoi', 'simplex', 'voronoi', 'caustics']);
});

/** Share of the switch drawn white (the thumb) left and right of its center. */
const thumbSide = (page: Page, name: string) => page.getByRole('switch', { name, exact: true }).locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
  let left = 0;
  let right = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < 200 || data[i + 3] < 200) continue;
    if ((i / 4) % width < width / 2) left++; else right++;
  }
  return left === right ? 'none' : left > right ? 'left' : 'right';
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`the Rive switch follows its value and stops drawing at rest (motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await useInkStyle(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForE2EBridge(page);
    await waitForWebGLReady(page);
    const name = 'Enable Slit';
    const toggle = page.getByRole('switch', { name, exact: true });
    await expect(toggle.locator('canvas')).toHaveCount(1);
    const wasOn = await toggle.getAttribute('aria-checked') === 'true';
    const side = (on: boolean) => on ? 'right' : 'left';
    expect(await thumbSide(page, name)).toBe(side(wasOn));

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', String(!wasOn));
    await expect.poll(() => thumbSide(page, name)).toBe(side(!wasOn));
    // Enter, because Space is the app's playback shortcut.
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => thumbSide(page, name)).toBe(side(wasOn));

    await page.mouse.move(2, 2);
    await page.waitForTimeout(1500);
    const draws = await toggle.locator('canvas').evaluate(async (canvas: HTMLCanvasElement) => {
      const context = canvas.getContext('2d')!;
      let count = 0;
      const { clearRect } = context;
      context.clearRect = (...args) => { count++; clearRect.apply(context, args); };
      await new Promise(resolve => setTimeout(resolve, 500));
      return count;
    });
    expect(draws).toBe(0);
  });
}

test('animated icons follow the text color, and come to rest', async ({ page }) => {
  await useInkStyle(page);
  // Reading pixels makes Chromium move a canvas from GPU to CPU drawing, which changes its antialiasing.
  // Drawing on the CPU from the start keeps the pictures comparable.
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      return getContext.call(this, type, type === '2d' ? { ...options, willReadFrequently: true } : options);
    } as typeof getContext;
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);
  const button = page.locator('button:has([data-rive-icon="Icon/help"])').first();
  const icon = button.locator('.rive-icon');
  await expect(icon).toHaveAttribute('data-rive-drawn', '');
  await expect(icon.locator('svg')).toBeHidden();

  /** The most opaque pixel, and the whole picture. */
  const read = () => icon.evaluate(element => {
    const canvas = element.querySelector('canvas')!;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let best = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > data[best + 3]) best = i;
    return { drawn: `rgb(${data[best]}, ${data[best + 1]}, ${data[best + 2]})`, text: getComputedStyle(element).color, picture: data.join() };
  });
  const rest = await read();
  expect(rest.drawn).toBe(rest.text);

  await button.hover();
  await expect.poll(async () => { const now = await read(); return now.drawn === now.text && now.text !== rest.text; }).toBe(true);
  await page.mouse.move(2, 2);
  await expect.poll(async () => (await read()).picture === rest.picture).toBe(true);
});

test('icons keep their SVG when the Rive file cannot be read', async ({ page }) => {
  await useInkStyle(page);
  // The dev server also serves a script under this name, which the app needs to start.
  await page.route('**/kgg-ui-icons*.riv*', route => route.request().resourceType() === 'fetch'
    ? route.fulfill({ body: 'not a Rive file' })
    : route.continue());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);
  await expect(page.getByRole('switch', { name: 'Enable Slit', exact: true }).locator('canvas')).toHaveCount(1);
  await expect(page.locator('[data-rive-icon]')).toHaveCount(0);
  await expect(page.locator('.rive-icon > svg').first()).toBeVisible();
});

test('the Linear handles are drawn by Rive and move only by dragging', async ({ page }) => {
  await useInkStyle(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);
  await page.evaluate(async path => {
    const { useGradientStore } = await import(path);
    const state = useGradientStore.getState();
    state.setGradient({ gradientType: 'linear', anchors: [[0.3, 0.3], [0.7, 0.7]] });
    useGradientStore.setState({ selectedGradientAnchors: [] });
  }, STORE);
  const anchors = () => page.evaluate(async path => {
    const { useGradientStore } = await import(path);
    const { gradient, selectedGradientAnchors } = useGradientStore.getState();
    return { a: gradient.anchors[0] as number[], b: gradient.anchors[1] as number[], selected: selectedGradientAnchors as number[] };
  }, STORE);
  const points = page.locator('.gradient-control-point[data-rive-drawn]');
  await expect(points).toHaveCount(2);
  const point = points.first();
  /** How far the picture reaches from its center, in CSS pixels, and the color at the center. */
  const read = () => point.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
    let reach = 0;
    for (let x = 0; x < width; x++) if (data[(Math.floor(height / 2) * width + x) * 4 + 3] > 40) reach = Math.max(reach, Math.abs(x + 0.5 - width / 2));
    const center = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
    return { reach: reach * canvas.offsetWidth / width, center: [...data.slice(center, center + 4)] };
  });
  const rest = await read();
  expect(rest.center[3]).toBe(255);

  await point.hover();
  await expect.poll(async () => (await read()).reach).toBeGreaterThan(rest.reach);
  expect((await anchors()).a).toEqual([0.3, 0.3]);

  const box = (await point.boundingBox())!;
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.down();
  await expect.poll(async () => (await read()).reach).toBeLessThanOrEqual(rest.reach + 0.5);
  await page.mouse.move(from.x + 60, from.y, { steps: 5 });
  await page.mouse.up();
  const moved = await anchors();
  expect(moved.a[0]).toBeGreaterThan(0.31);
  expect(moved.b).toEqual([0.7, 0.7]);
  expect(moved.selected).toEqual([0]);
  const after = (await point.boundingBox())!;
  expect(after.x - box.x).toBeCloseTo(60, 0);

  // At rest and selected it no longer draws, and the ring reaches past the unselected point.
  await page.mouse.move(2, 2);
  await page.waitForTimeout(1000);
  const draws = await point.locator('canvas').evaluate(async (canvas: HTMLCanvasElement) => {
    const context = canvas.getContext('2d')!;
    let count = 0;
    const { clearRect } = context;
    context.clearRect = (...args) => { count++; clearRect.apply(context, args); };
    await new Promise(resolve => setTimeout(resolve, 500));
    return count;
  });
  expect(draws).toBe(0);
  expect((await read()).reach).toBeGreaterThan(rest.reach);
});

test('the style is Kagaribi by default, and Ink after choosing it in the settings', async ({ page }) => {
  const riveRequests: string[] = [];
  page.on('request', request => { if (request.resourceType() === 'fetch' && request.url().includes('.riv')) riveRequests.push(request.url()); });
  const root = page.locator('html');
  const slit = page.getByRole('switch', { name: 'Enable Slit', exact: true });
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);
  await expect(root).not.toHaveAttribute('data-ui-style');
  expect(await background()).toBe('rgb(20, 20, 20)');
  await expect(slit).toHaveText('Off');
  await expect(page.locator('[data-rive-icon]')).toHaveCount(0);
  expect(riveRequests).toEqual([]);

  const openSettings = () => page.locator('button:has(> [data-icon="settings"]), button[title^="Property Modules"]').first().click();
  await openSettings();
  await page.getByRole('radio', { name: 'Ink (blue)' }).click();
  await expect(root).toHaveAttribute('data-ui-style', 'ink');
  expect(await background()).toBe('rgb(11, 12, 15)');
  await expect(slit.locator('canvas')).toHaveCount(1);
  await expect(page.locator('[data-rive-icon]').first()).toBeAttached();

  // The saved style is applied before the app starts, so it does not flash.
  await page.route('**/src/main.tsx*', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(root).toHaveAttribute('data-ui-style', 'ink');
  await expect(page.locator('#kgg-boot-splash')).toHaveCSS('background-color', 'rgb(11, 12, 15)');
  await page.unroute('**/src/main.tsx*');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await waitForWebGLReady(page);

  await openSettings();
  await page.getByRole('radio', { name: 'Kagaribi (red)' }).click();
  await expect(root).not.toHaveAttribute('data-ui-style');
  await expect(slit).toHaveText('Off');
  await expect(page.locator('[data-rive-icon]')).toHaveCount(0);
});
