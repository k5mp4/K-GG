import { test, expect } from './fixtures';
import { pauseAnimation, waitForE2EBridge } from './support/bridge';

test('workspace adapts to small screens while preserving editors and preview', async ({ page, browserErrors: _browserErrors }, testInfo) => {
  await page.setViewportSize({ width: 640, height: 480 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await pauseAnimation(page);
  const workspace = page.locator('[data-workspace-layout]');
  const canvas = await page.locator('#kgg-preview-canvas').elementHandle();
  const properties = page.locator('#property-modules-panel');
  const settings = page.locator('#gradient-settings-panel');

  await expect(workspace).toHaveAttribute('data-workspace-layout', 'overlay');
  // The top bar's Editor/VJ switch is docked-only; in overlay it must not cover the tabs.
  await expect(page.locator('[data-layout-mode-switch]')).toBeHidden();
  await expect(properties.getByRole('button')).toHaveCount(0); // Closed editors are inert.
  expect(await properties.locator('button').first().evaluate(button => {
    button.focus();
    return document.activeElement === button;
  })).toBe(false);
  await page.getByRole('navigation').getByRole('button', { name: /Export/ }).click();
  await expect(properties.getByRole('button', { name: 'Close Property Modules' })).toBeVisible();
  await expect(properties.getByRole('button', { name: 'Close Property Modules' })).toBeFocused();
  expect(await properties.locator('[data-module="diffuse"] input').first().evaluate(input => {
    input.focus();
    return document.activeElement === input;
  })).toBe(false);
  await properties.getByRole('textbox').first().fill('responsive-check');
  await properties.getByRole('button', { name: 'Close Property Modules' }).click();
  await expect(page.getByRole('navigation').getByRole('button', { name: /Export/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Open K-GG', exact: true }).click();
  await expect(settings.getByRole('button', { name: 'Close K-GG', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open K-GG', exact: true })).toBeFocused();
  // Below the dock breakpoint the Layers live in the left overlay panel, never on the preview.
  await expect(page.locator('[data-canvas-workspace] [data-effect-stack-workspace]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open layers', exact: true }).click();
  const layers = properties.locator('[data-effect-stack-workspace]');
  await expect(layers).toBeVisible();
  await expect(properties.getByRole('radio', { name: 'Layers' })).toHaveAttribute('aria-checked', 'true');
  const layerTitles = layers.locator('#kgg-effect-stack-content .effect-stack-row__title');
  const originalOrder = await layerTitles.allTextContents();
  const dragHandle = await layers.locator('.effect-stack-row__drag-handle').first().boundingBox();
  expect(dragHandle).not.toBeNull();
  await page.mouse.move(dragHandle!.x + 5, dragHandle!.y + 5);
  await page.mouse.down();
  await expect(layers).toBeVisible();
  await page.mouse.move(dragHandle!.x + 5, dragHandle!.y + 43, { steps: 5 });
  await page.mouse.up();
  await expect(layers).toBeVisible();
  await expect.poll(() => layerTitles.allTextContents()).toEqual([originalOrder[1], originalOrder[0], ...originalOrder.slice(2)]);
  const rows = layers.locator('[data-effect-stack-genres]');
  const previewWidthBeforeScroll = (await page.locator('#kgg-preview-canvas').boundingBox())!.width;
  await rows.hover({ position: { x: 100, y: 100 } });
  await page.mouse.wheel(0, 500);
  await expect.poll(() => rows.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect((await page.locator('#kgg-preview-canvas').boundingBox())!.width).toBeCloseTo(previewWidthBeforeScroll, 1);
  await layers.getByText('Texture', { exact: true }).scrollIntoViewIfNeeded();
  await expect(layers.getByText('Texture', { exact: true })).toBeInViewport();
  await layers.getByText('Texture', { exact: true }).click();
  await expect(layers).toBeHidden();
  await expect(properties.getByRole('radio', { name: 'Properties' })).toHaveAttribute('aria-checked', 'true');
  await expect(properties.getByRole('button', { name: 'Close Property Modules' })).toBeVisible();
  await expect(properties.locator('[data-module="postprocess"]')).not.toHaveAttribute('inert');
  await properties.getByRole('button', { name: 'Close Property Modules' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Export/ }).click();
  await properties.getByRole('button', { name: 'Close Property Modules' }).click();

  await page.getByRole('button', { name: 'Open Animation', exact: true }).click();
  const timeline = page.locator('#animation-timeline-panel');
  await expect(timeline).toBeVisible();
  await expect.poll(async () => (await timeline.boundingBox())?.height ?? 999).toBeLessThanOrEqual(218);
  const preview = page.locator('[data-canvas-workspace]');
  await expect.poll(async () => (await preview.boundingBox())?.height ?? 0).toBeGreaterThan(200);
  await page.screenshot({ path: testInfo.outputPath('workspace-640x480-timeline.png') });
  await page.getByRole('button', { name: 'Close Animation', exact: true }).click();

  for (const size of [{ width: 320, height: 568 }, { width: 800, height: 600 }, { width: 1024, height: 720 }, { width: 1440, height: 960 }]) {
    await page.setViewportSize(size);
    await expect(workspace).toHaveAttribute('data-workspace-layout', size.width < 1000 ? 'overlay' : 'docked');
    await expect.poll(async () => (await preview.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(Math.min(320, size.width));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await canvas!.evaluate(node => node.isConnected)).toBe(true);
    await expect(page.getByRole('navigation').getByRole('button', { name: /Export/ })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: testInfo.outputPath(`workspace-${size.width}x${size.height}.png`) });
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('navigation').getByRole('button', { name: /Preset/ }).click();
  await expect(properties.getByRole('button', { name: 'Close Property Modules' })).toBeInViewport();
  await expect.poll(async () => {
    const panel = await properties.boundingBox();
    const module = await properties.locator('[data-module="preset"]').boundingBox();
    return Math.abs((module?.x ?? -1000) - (panel?.x ?? 0));
  }).toBeLessThan(1);
  await page.screenshot({ path: testInfo.outputPath('workspace-320-panel.png') });
  await page.getByRole('navigation').getByRole('button', { name: /Export/ }).click();
  await expect(properties.getByRole('textbox').first()).toHaveValue('responsive-check');

  await page.setViewportSize({ width: 1440, height: 960 });
  await expect(workspace).toHaveAttribute('data-workspace-layout', 'docked');
  const resizeHandle = await properties.locator('[class*="cursor-col-resize"]').boundingBox();
  expect(resizeHandle).not.toBeNull();
  await page.mouse.move(resizeHandle!.x + 2, resizeHandle!.y + 100);
  await page.mouse.down();
  await page.mouse.move(resizeHandle!.x + 102, resizeHandle!.y + 100);
  await page.mouse.up();
  await expect.poll(async () => (await properties.boundingBox())!.width).toBeCloseTo(388, 0);
  const preferredWidth = (await properties.boundingBox())!.width;
  await page.getByRole('button', { name: 'Open Animation', exact: true }).click();
  await expect.poll(async () => (await timeline.boundingBox())!.height).toBeGreaterThanOrEqual(300);
  // The open animation is still easing the height, so wait for it before reading the preferred height.
  await expect.poll(() => timeline.evaluate(element => element.parentElement!.getAnimations().length)).toBe(0);
  const preferredTimelineHeight = (await timeline.boundingBox())!.height;
  await page.setViewportSize({ width: 640, height: 480 });
  await expect.poll(async () => (await timeline.boundingBox())!.height).toBeLessThanOrEqual(218);
  await page.setViewportSize({ width: 1440, height: 960 });
  await expect.poll(async () => (await timeline.boundingBox())!.height).toBeCloseTo(preferredTimelineHeight, 0);
  await expect.poll(async () => (await properties.boundingBox())!.width).toBeCloseTo(preferredWidth, 0);
});

test('docked Layers column stays beside the preview regardless of timeline and window size', async ({ page, browserErrors: _browserErrors }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await pauseAnimation(page);
  const workspace = page.locator('[data-workspace-layout]');
  const layers = page.locator('[data-effect-stack-workspace]');
  const preview = page.locator('[data-canvas-workspace]');
  const properties = page.locator('#property-modules-panel');

  await expect(workspace).toHaveAttribute('data-workspace-layout', 'docked');
  await expect(layers).toHaveAttribute('data-layers-presentation', 'column');
  await expect(preview.locator('[data-effect-stack-workspace]')).toHaveCount(0);
  const layersBox = (await layers.boundingBox())!;
  const propertiesBox = (await properties.boundingBox())!;
  const previewBox = (await preview.boundingBox())!;
  // Layers | Properties | Preview, side by side without overlap.
  expect(layersBox.x + layersBox.width).toBeLessThanOrEqual(propertiesBox.x + 1);
  expect(propertiesBox.x + propertiesBox.width).toBeLessThanOrEqual(previewBox.x + 1);
  // All layer names fit without truncation.
  expect(await layers.locator('.effect-stack-row__title').evaluateAll(titles => titles.filter(title => title.scrollWidth > title.clientWidth).map(title => title.textContent))).toEqual([]);
  // The Color Histogram is opt-in.
  await expect(page.locator('#color-histogram-content')).toHaveCount(0);

  await page.getByRole('button', { name: 'Open Animation', exact: true }).click();
  await expect(page.locator('#animation-timeline-panel')).toBeVisible();
  await expect(layers).toHaveAttribute('data-layers-presentation', 'column');
  await page.getByRole('button', { name: 'Close Animation', exact: true }).click();

  const columnOrder = await layers.locator('#kgg-effect-stack-content .effect-stack-row__title').allTextContents();
  await layers.getByRole('button', { name: 'Collapse layers to icons' }).click();
  await expect(layers).toHaveAttribute('data-layers-presentation', 'rail');
  // The dock eases to the rail width instead of jumping.
  await expect.poll(async () => (await layers.boundingBox())!.width).toBeCloseTo(48, 0);
  await layers.getByRole('button', { name: /^Glass:/ }).click();
  await expect(properties.locator('[data-module="postprocess"]')).not.toHaveAttribute('inert');
  // The Effect Stack is the only entry to layers: the TOP bar names the edited layer and lists the modes.
  const nav = page.getByRole('navigation');
  await expect(nav.getByRole('button', { name: /^(Diffuse|Noise|Slit|Postprocess)\b/ })).toHaveCount(0);
  await expect(properties.locator('[data-module="postprocess"]').getByText('Edit Layer', { exact: true })).toHaveCount(0);
  await expect(properties.locator('[data-layer-header="glass"]')).toBeVisible();
  const editing = nav.getByRole('button', { name: 'Editing: Glass', exact: true });
  await expect(editing).toHaveAttribute('aria-pressed', 'true');
  await nav.getByRole('button', { name: /^Export\b/ }).click();
  await expect(editing).toHaveAttribute('aria-pressed', 'false');
  await editing.click();
  await expect(properties.locator('[data-module="postprocess"]')).not.toHaveAttribute('inert');
  // Rail rows reorder by dragging, like the column rows.
  const railRows = layers.locator('#kgg-effect-stack-content .effect-stack-rail-row');
  const railNames = () => railRows.evaluateAll(rows => rows
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    .map(row => row.getAttribute('aria-label')!.split(':')[0]));
  await expect.poll(railNames).toEqual(columnOrder);
  const firstRow = (await railRows.nth(0).boundingBox())!;
  await page.mouse.move(firstRow.x + firstRow.width / 2, firstRow.y + 10);
  await page.mouse.down();
  await page.mouse.move(firstRow.x + firstRow.width / 2, firstRow.y + 48, { steps: 5 });
  await page.mouse.up();
  await expect.poll(railNames).toEqual([columnOrder[1], columnOrder[0], ...columnOrder.slice(2)]);
  await layers.getByRole('button', { name: 'Expand layers' }).click();
  await expect(layers).toHaveAttribute('data-layers-presentation', 'column');
  await expect.poll(async () => (await layers.boundingBox())!.width).toBeCloseTo(216, 0);
  await expect(layers.locator('#kgg-effect-stack-content .effect-stack-row__title')).toHaveText([columnOrder[1], columnOrder[0], ...columnOrder.slice(2)]);

  // A narrower dock workspace falls back to the rail first, and returns to the column when it widens.
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(layers).toHaveAttribute('data-layers-presentation', 'rail');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(layers).toHaveAttribute('data-layers-presentation', 'column');
});

test('Effect Stack rows are operable from the keyboard with named switches', async ({ page, browserErrors: _browserErrors }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await pauseAnimation(page);
  const layers = page.locator('[data-effect-stack-workspace]');
  await expect(layers).toHaveAttribute('data-layers-presentation', 'column');

  const list = layers.getByRole('list', { name: 'Effect Stack layers, applied from top to bottom' });
  await expect(list).toBeVisible();
  // Only the basic layers start in the apply order; each switch names its layer.
  await expect(list.getByRole('switch', { name: /^Enable / })).toHaveCount(3);
  await layers.getByRole('button', { name: 'Add Glass to the apply order', exact: true }).click();
  await expect(list.getByRole('switch', { name: 'Enable Glass', exact: true })).toBeChecked();
  await expect(list.locator('.effect-stack-row__select').last()).toBeFocused();

  // Text is at least 11px (the ON/OFF text inside switches is deliberately secondary)
  // and Off rows are not dimmed with opacity.
  const textStyles = await layers.evaluate(root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const sizes: number[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || !node.textContent?.trim() || parent.getClientRects().length === 0) continue;
      if (parent.closest('[role="switch"]')) continue;
      sizes.push(parseFloat(getComputedStyle(parent).fontSize));
    }
    const opacities = [...root.querySelectorAll<HTMLElement>('.effect-stack-row')].map(row => Number(getComputedStyle(row).opacity));
    return { minSize: Math.min(...sizes), minOpacity: Math.min(...opacities) };
  });
  expect(textStyles.minSize).toBeGreaterThanOrEqual(11);
  expect(textStyles.minOpacity).toBe(1);

  const selectButtons = list.locator('.effect-stack-row__select');
  const names = () => list.locator('.effect-stack-row').evaluateAll(rows => rows
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    .map(row => row.querySelector('.effect-stack-row__title')!.textContent));
  const order = await names();
  // One row is in the Tab order (roving focus).
  await expect(list.locator('.effect-stack-row__select[tabindex="0"]')).toHaveCount(1);

  const rowButton = (name: string) => selectButtons.filter({ has: page.locator('.effect-stack-row__title', { hasText: new RegExp(`^${name}$`) }) });
  await rowButton(order[0]!).focus();
  await page.keyboard.press('ArrowDown');
  await expect(rowButton(order[1]!)).toBeFocused();
  await expect(rowButton(order[1]!)).toHaveAttribute('aria-current', 'true');

  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(names).toEqual([order[1], order[0], ...order.slice(2)]);
  await expect(rowButton(order[1]!)).toBeFocused();

  await page.keyboard.press('End');
  // The arrow keys, Home and End run from the apply order through the genres.
  await expect(layers.getByRole('button', { name: 'Texture', exact: true })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(rowButton(order[1]!)).toBeFocused();

  // Delete returns a layer to its genre; the basic layers stay.
  await page.keyboard.press('Delete');
  await expect.poll(names).toEqual([order[1], order[0], ...order.slice(2)]);
  await rowButton('Glass').focus();
  await page.keyboard.press('Delete');
  await expect(list.locator('.effect-stack-row__title', { hasText: /^Glass$/ })).toHaveCount(0);
  await expect(layers.getByRole('list', { name: 'Glass & Refraction' }).getByRole('button', { name: 'Glass', exact: true })).toBeFocused();
  await rowButton(order[1]!).focus();

  // Solo is a real button, revealed when its row has focus.
  const solo = list.getByRole('button', { name: `Solo ${order[1]}`, exact: true });
  await expect(solo).toBeVisible();
});

test('layers are dragged between their genre and the apply order', async ({ page, browserErrors: _browserErrors }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await pauseAnimation(page);
  const layers = page.locator('[data-effect-stack-workspace]');
  const order = layers.locator('#kgg-effect-stack-content');
  const genres = layers.locator('[data-effect-stack-genres]');
  const ghost = page.locator('[data-effect-stack-ghost]');
  const names = () => order.locator('.effect-stack-row').evaluateAll(rows => rows
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    .map(row => row.querySelector('.effect-stack-row__title')!.textContent));
  const enabledOrder = () => page.evaluate(async path => (await import(path)).useGradientStore.getState().effectPipeline.effectStack
    .filter((layer: { enabled: boolean }) => layer.enabled).map((layer: { kind: string }) => layer.kind), '/src/store/gradientStore.ts');
  const center = async (locator: ReturnType<typeof order.locator>) => {
    const box = (await locator.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const row = (area: typeof order, name: string) => area.locator('.effect-stack-row').filter({ has: page.locator('.effect-stack-row__title', { hasText: new RegExp(`^${name}$`) }) });
  await expect.poll(names).toEqual(['Noise', 'Slit', 'Diffuse']);

  // Dropped on the place of Diffuse, Mirror is added before it and turned on.
  const from = await center(row(genres, 'Mirror'));
  const to = await center(row(order, 'Diffuse'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await expect(ghost).toHaveText('Mirror');
  await expect(order).toHaveAttribute('data-drop-target', 'true');
  await page.mouse.up();
  await expect(ghost).toHaveCount(0);
  await expect.poll(names).toEqual(['Noise', 'Slit', 'Mirror', 'Diffuse']);
  await expect.poll(enabledOrder).toEqual(['mirror', 'diffuse']);
  await expect(row(genres, 'Mirror')).toHaveCount(0);

  // Released outside the apply order, a layer stays in its genre and is not selected.
  const voronoi = await center(row(genres, 'Voronoi'));
  await page.mouse.move(voronoi.x, voronoi.y);
  await page.mouse.down();
  await page.mouse.move(voronoi.x, voronoi.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect.poll(names).toEqual(['Noise', 'Slit', 'Mirror', 'Diffuse']);
  await expect(page.locator('[data-layer-header="mirror"]')).toBeVisible();

  // Turned off, it keeps its place; dragged onto the genres, it returns there.
  await order.getByRole('switch', { name: 'Enable Mirror', exact: true }).click();
  await expect.poll(enabledOrder).toEqual(['diffuse']);
  await expect.poll(names).toEqual(['Noise', 'Slit', 'Mirror', 'Diffuse']);
  await order.getByRole('switch', { name: 'Enable Mirror', exact: true }).click();
  const handle = await center(order.getByRole('button', { name: 'Drag Mirror', exact: true }));
  const target = await center(genres);
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 8 });
  await expect(genres).toHaveAttribute('data-drop-target', 'true');
  await page.mouse.up();
  await expect.poll(names).toEqual(['Noise', 'Slit', 'Diffuse']);
  await expect.poll(enabledOrder).toEqual(['diffuse']);

  // A closed genre stays closed after a reload.
  await genres.getByRole('button', { name: 'Mirror & Cells' }).click();
  await expect(row(genres, 'Mirror')).toHaveCount(0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await expect(genres.getByRole('button', { name: 'Mirror & Cells' })).toHaveAttribute('aria-expanded', 'false');
  await expect(row(genres, 'Glass')).toBeVisible();
});

test('canvas size and anchor positions use the Tweeq vector inputs', async ({ page, browserErrors: _browserErrors }) => {
  // Headless Chromium locks the pointer synchronously, which makes Tweeq's later setPointerCapture throw.
  await page.addInitScript(() => { Reflect.deleteProperty(Element.prototype, 'requestPointerLock'); });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await pauseAnimation(page);
  const settings = page.locator('#gradient-settings-panel');
  const canvas = page.locator('#kgg-preview-canvas');
  const size = () => canvas.evaluate((element: HTMLCanvasElement) => [element.width, element.height]);
  const [initialW, initialH] = await size();
  const sizeInput = settings.getByRole('group', { name: 'Canvas Size' });
  const width = sizeInput.getByRole('textbox', { name: 'Width' });
  const height = sizeInput.getByRole('textbox', { name: 'Height' });

  // The draft follows typing with the ratio kept; the canvas changes on confirmation only.
  await width.fill(String(initialW * 2));
  await expect(height).toHaveValue(String(initialH * 2));
  expect(await size()).toEqual([initialW, initialH]);
  await width.press('Enter');
  await expect.poll(size).toEqual([initialW * 2, initialH * 2]);
  const lock = sizeInput.getByRole('button', { name: 'Lock aspect ratio' });
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'false');
  await height.fill('300');
  await height.press('Enter');
  await expect.poll(size).toEqual([initialW * 2, 300]);

  const anchors = () => page.evaluate(async () => {
    const { useGradientStore, GRADIENT_ANCHOR_DEFAULTS } = await import(/* @vite-ignore */ '/src/store/gradientStore.ts' as string);
    const { gradient, keyframeTracks } = useGradientStore.getState();
    return {
      point: (gradient.anchors ?? GRADIENT_ANCHOR_DEFAULTS[gradient.gradientType])[0] as [number, number],
      keys: (keyframeTracks['gradientAnchor.0.x']?.keyframes ?? []).map((key: { value: number }) => key.value) as number[],
    };
  });
  await settings.getByRole('button', { name: 'Anchors', exact: true }).click();
  await settings.getByRole('button', { name: 'Anchors A' }).click();
  const position = settings.getByRole('group', { name: 'Position', exact: true });
  await position.getByRole('textbox', { name: 'Position X' }).fill('40');
  await position.getByRole('textbox', { name: 'Position X' }).press('Enter');
  const before = (await anchors()).point;
  expect(before[0]).toBeCloseTo(0.4);

  // Dragging the pad down moves the point down on the canvas (a smaller stored Y).
  const pad = position.getByRole('button', { name: 'Position' });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, box.y + 20, { steps: 5 });
  await page.mouse.move(box.x + 30, box.y + 40, { steps: 5 });
  await page.mouse.up();
  const dragged = (await anchors()).point;
  expect(dragged[0]).toBeGreaterThan(before[0]);
  expect(dragged[1]).toBeLessThan(before[1]);

  // A keyed axis writes its key and leaves the base position alone.
  await position.locator('..').getByRole('combobox', { name: /X/ }).selectOption('keys');
  await position.getByRole('textbox', { name: 'Position X' }).fill('25');
  await position.getByRole('textbox', { name: 'Position X' }).press('Enter');
  const keyed = await anchors();
  expect(keyed.point).toEqual(dragged);
  expect(keyed.keys.some(value => Math.abs(value - 0.25) < 1e-6)).toBe(true);
});

test('editing an effect keeps the running animation loop', async ({ page, browserErrors: _browserErrors }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const [{ applicationCommands }, { getAnimationPlaybackRevision }, { renderBridge }] = await Promise.all([
      load('/src/application/commands.ts'), load('/src/lib/animation.ts'), load('/src/lib/renderBridge.ts'),
    ]);
    const settle = () => new Promise(resolve => setTimeout(resolve, 500));
    applicationCommands.setAnimation({ enabled: true });
    await settle();
    if (!renderBridge.isPaused()) renderBridge.togglePause();
    renderBridge.seekTo(0.5);
    await settle();
    const canvas = document.querySelector<HTMLCanvasElement>('#kgg-preview-canvas')!;
    const revision = getAnimationPlaybackRevision();
    const image = canvas.toDataURL();
    applicationCommands.setGradient({ rampRepeat: 5 });
    applicationCommands.setConeView({ depth: 12 });
    await settle();
    const edited = { revision: getAnimationPlaybackRevision() - revision, time: renderBridge.getCurrentNormalizedTime(), redrawn: canvas.toDataURL() !== image };
    applicationCommands.setAnimation({ duration: 7 });
    await settle();
    return { edited, timeAfterDuration: renderBridge.getCurrentNormalizedTime(), recreated: getAnimationPlaybackRevision() > revision };
  });
  expect(result.edited.revision).toBe(0);
  expect(result.edited.redrawn).toBe(true);
  expect(result.edited.time).toBeCloseTo(0.5, 1);
  expect(result.recreated).toBe(true);
  expect(result.timeAfterDuration).toBeCloseTo(0.5, 1);
});

test('Freeform points can be adjusted and added on the gradient ramp', async ({ page, browserErrors: _browserErrors }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForE2EBridge(page);
  await pauseAnimation(page);
  await page.evaluate(async () => {
    const { applicationCommands } = await import(/* @vite-ignore */ '/src/application/commands.ts' as string);
    applicationCommands.setGradient({ gradientType: 'freeform', freeform: undefined });
  });
  const track = page.locator('#gradient-settings-panel').getByRole('group', { name: 'Freeform ramp positions' });
  const markers = track.getByRole('slider');
  await expect(markers).toHaveCount(4);
  await track.scrollIntoViewIfNeeded();

  // Marker 1 starts at 0%; dragging it right changes only its ramp reference.
  const box = (await markers.nth(0).boundingBox())!;
  const area = (await track.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width / 4, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(markers.nth(0)).toHaveAttribute('data-selected', 'true');
  const dragged = Number(await markers.nth(0).getAttribute('aria-valuenow'));
  expect(dragged).toBeGreaterThan(18);
  expect(dragged).toBeLessThan(28);
  await expect(markers.nth(1)).toHaveAttribute('aria-valuenow', '33.3');
  await markers.nth(0).press('ArrowRight');
  await expect(markers.nth(0)).toHaveAttribute('aria-valuenow', String(Number((dragged + 0.1).toFixed(1))));

  await track.click({ position: { x: area.width / 2, y: area.height - 4 } });
  await expect(markers).toHaveCount(5);
  await expect(markers.nth(4)).toHaveAttribute('data-selected', 'true');
  await expect(markers.nth(4)).toHaveAttribute('aria-valuenow', /^(49|50)/);
  const add = page.getByRole('button', { name: 'Add point' });
  for (let count = 6; count <= 12; count += 1) {
    await add.click();
    await expect(markers).toHaveCount(count);
  }
  await expect(add).toBeDisabled();
  await markers.nth(11).press('Delete');
  await expect(markers).toHaveCount(11);
});
