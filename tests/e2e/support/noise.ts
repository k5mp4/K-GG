import type { Page } from '@playwright/test';

/** Opens the Noise properties from the Layers, turns Noise on and picks one of its types. */
export async function chooseNoiseType(page: Page, name: string) {
  const panel = page.locator('[data-module="noise"]');
  if (await panel.getAttribute('aria-hidden') === 'true') {
    const layers = page.locator('[data-effect-stack-workspace]');
    if (!await layers.isVisible()) await page.getByRole('button', { name: 'Open layers', exact: true }).click();
    await layers.getByRole('button', { name: 'Noise', exact: true }).click();
  }
  await page.evaluate(async path => {
    (await import(path)).useGradientStore.getState().setNoiseDistortion({ enabled: true });
  }, '/src/store/gradientStore.ts');
  // The Type list is the first list of the panel; its field shows the current type.
  await panel.locator('[data-tq-component="input-dropdown"]').first().click();
  await page.getByRole('option', { name, exact: true }).click();
}
