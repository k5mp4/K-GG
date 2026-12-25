import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const flowTest = process.argv.includes('--test-flow')
const demo = process.argv.includes('--particles')
  ? 'particles'
  : process.argv.includes('--combined')
    ? 'combined'
    : process.argv.includes('--flow')
      ? 'flow'
      : process.argv.includes('--render')
        ? 'render'
        : process.argv.includes('--demo')
          ? 'fluid'
          : false
const channel =
  process.argv.find((arg) => arg.startsWith('--channel='))?.slice(10) ??
  'chromium'
assert.ok(['chromium', 'chrome', 'msedge'].includes(channel))
const probe = process.argv.includes('--probe')
const browser = await chromium.launch({
  channel,
  headless: !demo,
  args: ['--enable-gpu'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  const files = [
    'gl.mjs',
    'gpu.mjs',
    'lab.mjs',
    'mountStudio.mjs',
    'vectorField.mjs',
  ]
  const shared = '../../src/rendering/webgpu/'
  let flowModule
  if (demo === 'flow' || flowTest) {
    const { build } = await import('esbuild')
    const bundle = await build({
      entryPoints: [fileURLToPath(new URL('flow.mjs', import.meta.url))],
      bundle: true,
      format: 'esm',
      write: false,
    })
    flowModule = bundle.outputFiles[0].text
  }
  await page.route('https://localhost/**', async (route) => {
    const file = new URL(route.request().url()).pathname.slice(1)
    if (file === 'flow.mjs' && flowModule)
      return route.fulfill({ body: flowModule, contentType: 'text/javascript' })
    const runtime = ['fluid.mjs', 'studio.mjs', 'surface.mjs'].includes(file)
    if (files.includes(file) || runtime)
      return route.fulfill({
        path: fileURLToPath(
          new URL(runtime ? shared + file : file, import.meta.url),
        ),
        contentType: 'text/javascript',
      })
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>K-GG GPU Lab</title><body style="background:#15151b;color:white;font:16px system-ui"></body>',
    })
  })
  await page.goto('https://localhost/')
  const sources = {}
  for (const [key, file] of Object.entries({
    gradient: '../../src/shaders/gradient.frag.glsl',
    noise: '../../src/shaders/noise.glsl',
    render: 'render.wgsl',
    fluid: shared + 'fluid.wgsl',
    particles: shared + 'particles.wgsl',
    flow: 'flow.wgsl',
    vectorField: 'vectorField.wgsl',
  })) {
    sources[key] = await readFile(new URL(file, import.meta.url), 'utf8')
  }
  const result = await page.evaluate(
    async ({ sources, demo, forceGL }) => {
      const lab = await import('/lab.mjs')
      return lab.run(sources, demo, forceGL)
    },
    {
      sources,
      demo: flowTest ? 'test-flow' : probe ? 'probe' : demo,
      forceGL: process.argv.includes('--gl'),
    },
  )
  console.log(
    JSON.stringify({ channel, version: browser.version(), ...result }, null, 2),
  )
  if (flowTest) {
    assert.ok(result.flow, result.fallback)
    const { lit, replay, seed, warp, field, trail, ramp, opacity } = result.flow
    assert.ok(
      lit > 100 && replay && seed && warp && field && trail && ramp && opacity,
    )
    await page.evaluate(async (sources) => {
      const lab = await import('/lab.mjs')
      await lab.run(sources, 'flow', false)
    }, sources)
    await page.waitForFunction(
      () => Number(document.querySelector('canvas')?.dataset.tick) >= 3,
    )
    await page.getByRole('button', { name: 'Pause' }).click()
    await page.getByLabel('Ramp', { exact: true }).selectOption('mono')
    for (const view of ['Ramp Warp', 'Vector Field', 'Flow Gradient']) {
      await page.getByLabel('View', { exact: true }).selectOption(view)
      await page.waitForFunction(
        (v) => document.querySelector('canvas')?.dataset.view === v,
        view,
      )
    }
    await page.getByRole('button', { name: 'Restart' }).click()
    await page.waitForFunction(
      () => document.querySelector('canvas')?.dataset.tick === '0',
    )
    await page.getByRole('button', { name: 'Play' }).click()
    await page.waitForFunction(
      () => Number(document.querySelector('canvas')?.dataset.tick) >= 2,
    )
  } else if (probe) {
    assert.equal(result.fallback, undefined)
    const canvas = page.locator('canvas')
    await page.getByLabel('Grid', { exact: true }).fill('128')
    await page.getByLabel('Pressure', { exact: true }).fill('11')
    await page.getByRole('button', { name: 'Reset' }).click()
    await page.waitForFunction(
      () => Number(document.querySelector('canvas')?.dataset.tick) >= 10,
    )
    assert.equal(await canvas.getAttribute('data-grid'), '128')
    await page.getByLabel('Automatic jets').uncheck()
    await page.getByRole('button', { name: 'Reset' }).click()
    await page.waitForFunction(
      () => Number(document.querySelector('canvas')?.dataset.tick) > 3,
    )
    const empty = await canvas.screenshot()
    const box = await canvas.boundingBox()
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.4)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.65, {
      steps: 22,
    })
    await page.mouse.up()
    await page.getByRole('button', { name: 'Pause' }).click()
    const ink = await canvas.screenshot()
    assert.notDeepEqual(ink, empty)
    const views = page.getByLabel('View', { exact: true })
    await views.selectOption('Particles')
    await page.waitForFunction(
      () => document.querySelector('canvas')?.dataset.mode === '1',
    )
    const particles = await canvas.screenshot()
    assert.notDeepEqual(particles, ink)
    await page.getByLabel('Fluid tracking').fill('0')
    await page.getByLabel('Particles', { exact: true }).fill('17000')
    await page.getByRole('button', { name: 'Play' }).click()
    await page.waitForFunction(
      () => Number(document.querySelector('canvas')?.dataset.tick) > 5,
    )
    const moving = await canvas.screenshot()
    await page.waitForFunction(
      () => Number(document.querySelector('canvas')?.dataset.tick) > 30,
    )
    assert.notDeepEqual(await canvas.screenshot(), moving)
    await views.selectOption('Fluid + Particles')
    await page.waitForFunction(
      () => document.querySelector('canvas')?.dataset.mode === '2',
    )
  } else if (demo) await page.waitForEvent('close', { timeout: 0 })
  else if (result.fallback)
    assert.ok(process.argv.includes('--gl'), result.fallback)
  else {
    for (const test of result.tests) {
      assert.ok(test.gradient.max <= 2 && test.gradient.mae < 0.1)
      assert.ok(
        test.feedback.mae < 1 && test.feedback.max <= 12 && test.change.mae > 1,
      )
    }
    assert.ok(
      result.fluid.active > 0 &&
        result.fluid.divergenceAfter < result.fluid.divergenceBefore &&
        result.fluid.replay &&
        result.fluid.velocity > 0,
    )
  }
} finally {
  await browser.close()
}
