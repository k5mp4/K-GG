// Usage: npm run dev, then: node tools/gradient-lab/run.mjs <output directory> [--quick]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const [output, quick] = process.argv.slice(2);
if (!output) throw new Error('Output directory is required');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1420, height: 1000 } });
page.on('pageerror', error => console.error(error.message));
page.on('console', message => { if (/error|warn/.test(message.type())) console.error(message.text()); });
await page.goto(process.env.KGG_LAB_URL ?? 'http://localhost:5173/tools/gradient-lab/index.html');
await page.waitForFunction(() => window.gradientLab);
for (const [id, call] of [['mesh', 'showMesh'], ['four', 'showFour']]) {
  const scenes = await page.evaluate(name => window.gradientLab[name], `${id}Scenes`);
  for (const [index, scene] of scenes.entries()) {
    await page.evaluate(([name, value]) => window.gradientLab[name](value), [call, scene]);
    await page.locator(`#${id}`).screenshot({ path: join(output, `${id}-${index}.png`) });
  }
}
if (!quick) {
  const result = await page.evaluate(() => window.gradientLab.measure());
  await writeFile(join(output, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result.speed, null, 2));
}
await browser.close();
