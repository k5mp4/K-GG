import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Run against npm run dev. This exercises the actual UI without the E2E bridge.
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--enable-gpu'],
})
try {
  const page = await browser.newPage({
    locale: 'en-US',
    viewport: { width: 1360, height: 820 },
  })
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('https://fonts.**/**', (route) =>
    route.fulfill({ body: '' }),
  )
  // Keep live edits in other modules from reloading the test mid-drag.
  await page.routeWebSocket(/vite-hmr|127\.0\.0\.1:5173/, () => {})
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' })
  await page
    .getByRole('button', { name: /sandbox/i })
    .first()
    .click()
  const entry = page.locator('[data-sandbox-module="fluidParticles"]')
  const toggle = entry.getByRole('switch', { name: /Fluid & Particles/ })
  const panel = entry.locator('[data-simulation-panel]')
  const original = await page.locator('#kgg-preview-canvas').elementHandle()
  page.on('console', (msg) => {
    if (
      msg.type() === 'error' ||
      msg.text().includes('GL_INVALID') ||
      msg.text().includes('unavailable')
    )
      console.log(msg.text().slice(0, 300))
  })
  const pixels = (save = false) =>
    original.evaluate((el, save) => {
      const gl = el.getContext('webgl2')
      const data = new Uint8Array(64 * 64 * 4)
      gl.readPixels(
        Math.floor(el.width / 2) - 32,
        Math.floor(el.height / 2) - 32,
        64,
        64,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      )
      if (save) el.baseline = data
      const darker = data.some(
        (v, i) => i % 4 !== 3 && v + 2 < el.baseline?.[i],
      )
      return {
        sum: data.reduce((a, b) => a + b, 0),
        error: gl.getError(),
        darker,
      }
    }, save)
  await entry.scrollIntoViewIfNeeded()
  await page.waitForFunction(
    () =>
      document.querySelector('#kgg-preview-canvas')?.getContext('webgl2') !=
      null,
  )
  await page.waitForFunction(
    () =>
      document
        .querySelector(
          '[data-sandbox-module=fluidParticles] button[role=switch]',
        )
        ?.getAttribute('aria-checked') === 'false',
  )
  await toggle.click()
  await panel.waitFor()
  const a = await pixels()
  await page.waitForFunction(
    (sum) => {
      const el = document.querySelector('#kgg-preview-canvas'),
        gl = el.getContext('webgl2')
      const data = new Uint8Array(64 * 64 * 4)
      gl.readPixels(
        Math.floor(el.width / 2) - 32,
        Math.floor(el.height / 2) - 32,
        64,
        64,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      )
      return data.reduce((a, b) => a + b, 0) !== sum
    },
    a.sum,
    { timeout: 12000 },
  )
  const b = await pixels()
  console.log({ a, b })
  assert.equal(b.error, 0)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await panel.getByRole('button', { name: 'Pause', exact: true }).click()
  await panel.getByRole('button', { name: 'Fluid', exact: true }).click()
  await panel.getByRole('switch', { name: 'Automatic jets' }).click()
  await panel.getByRole('button', { name: 'Reset' }).click()
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  const base = await pixels(true)
  // Sample a light and a dark strip of the default gradient. Use the same
  // framebuffer before and after switching modes so Diffuse cancels out.
  const strips = () =>
    original.evaluate((el) => {
      const gl = el.getContext('webgl2')
      return [0.91, 0.32].map((y) => {
        const data = new Uint8Array(256 * 48 * 4)
        gl.readPixels(
          Math.floor(el.width / 2) - 128,
          Math.floor(el.height * y) - 24,
          256,
          48,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          data,
        )
        return Array.from(data)
      })
    })
  const plain = await strips()
  await panel.getByRole('button', { name: 'Play', exact: true }).click()
  const box = await original.boundingBox()
  await page.mouse.move(box.x + box.width * 0.47, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.53, box.y + box.height / 2, {
    steps: 12,
  })
  await page.mouse.up()
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  const afterDrag = await pixels()
  console.log({ base, afterDrag })
  assert.notEqual(afterDrag.sum, base.sum)
  assert.equal(afterDrag.error, 0)
  assert.ok(afterDrag.darker, 'A screen blend cannot darken source pixels')
  await panel.getByRole('button', { name: 'Pause', exact: true }).click()
  await panel.getByRole('button', { name: 'Particles', exact: true }).click()
  await panel.getByRole('button', { name: 'Play', exact: true }).click()
  const nextFrames = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          let left = 8
          const step = () => (--left ? requestAnimationFrame(step) : resolve())
          requestAnimationFrame(step)
        }),
    )
  await nextFrames()
  const first = await strips()
  await nextFrames()
  const second = await strips()
  for (const [j, band] of first.entries()) {
    // Ramp colors can be brighter or darker than the background.
    const changed = (other) =>
      band.filter((v, i) => Math.abs(v - other[i]) > 32).length
    assert.ok(changed(plain[j]) > 120, 'Particles visible over the gradient')
    assert.ok(
      changed(second[j]) > 120,
      'Particles move with automatic jets off',
    )
  }

  // Exercise a live edit using three flat ramp intervals. A gray stop must
  // stay gray. Compare to the same scene with particles off to exclude the base.
  const palette = ['#13b675', '#868686', '#da396f']
  // Use the store instance already loaded by Vite, including its HMR query.
  const store = await page.evaluateHandle(async () => {
    const module = performance
      .getEntriesByType('resource')
      .find(
        (entry) =>
          new URL(entry.name).pathname === '/src/store/gradientStore.ts',
      )
    return (await import(module.name)).useGradientStore
  })
  const setStops = (stops) =>
    store.evaluate((state, stops) => {
      state.setState(({ gradient }) => ({ gradient: { ...gradient, stops } }))
    }, stops)
  const beforeRamp = await store.evaluate(
    (state) => state.getState().gradient.stops,
  )
  const testStops = palette.flatMap((color, i) =>
    [0.02, 0.98].map((t) => ({ color, position: (i + t) / palette.length })),
  )
  const matches = (colors) =>
    original.evaluate((el, colors) => {
      const gl = el.getContext('webgl2')
      return colors.map((color, i) => {
        const rgb = [1, 3, 5].map((p) => parseInt(color.slice(p, p + 2), 16))
        const data = new Uint8Array(96 * 256 * 4)
        gl.readPixels(
          Math.floor((el.width * (i + 0.5)) / colors.length) - 48,
          Math.floor(el.height * (i === 1 ? 0.78 : 0.5)) - 128,
          96,
          256,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          data,
        )
        let n = 0
        for (let j = 0; j < data.length; j += 4) {
          if (rgb.every((v, k) => Math.abs(data[j + k] - v) <= 1)) n++
        }
        return n
      })
    }, colors)
  await setStops(testStops)
  await nextFrames()
  const withParticles = await matches(palette)
  await panel.getByRole('button', { name: 'Pause', exact: true }).click()
  const selectColor = async (name) => {
    const choice = panel.getByRole('button', { name, exact: true })
    await choice.click()
    assert.equal(await choice.getAttribute('aria-pressed'), 'true')
    await nextFrames()
    return pixels()
  }
  const random = await selectColor('Random')
  assert.notEqual((await selectColor('Lifetime')).sum, random.sum)
  assert.notEqual((await selectColor('Random + life')).sum, random.sum)
  assert.deepEqual(await selectColor('Random'), random)
  await selectColor('Position')
  await panel.getByRole('button', { name: 'Play', exact: true }).click()
  await panel.getByRole('button', { name: 'Fluid', exact: true }).click()
  await panel.getByRole('button', { name: 'Reset' }).click()
  await nextFrames()
  const withoutParticles = await matches(palette)
  console.log({ withParticles, withoutParticles })
  for (let i = 0; i < palette.length; i++) {
    assert.ok(
      withParticles[i] > withoutParticles[i] + 20,
      'Particle cores match ' + palette[i],
    )
  }
  await setStops(beforeRamp)
  await store.dispose()
  await nextFrames()
  const heading = entry.locator('button[aria-expanded]')
  await heading.click()
  await page.waitForSelector('#kgg-preview-canvas[data-fluid-brush]', {
    state: 'detached',
  })
  assert.equal(await toggle.getAttribute('aria-checked'), 'true')
  await heading.click()
  await page.waitForSelector('#kgg-preview-canvas[data-fluid-brush]')
  await toggle.click()
  await panel.waitFor({ state: 'detached' })
  assert.deepEqual(await pixels(), base)
  await checkParticleCycle(page)
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'gpu', { value: undefined }),
  )
  await toggle.click()
  await entry.getByText(/WebGPU unavailable/).waitFor()
  assert.ok(
    await original.evaluate(
      (el) => el === document.querySelector('#kgg-preview-canvas'),
    ),
  )
  assert.deepEqual(errors, [])
  console.log(
    'Main canvas simulation, toggle, unavailable state and original canvas OK',
  )
} finally {
  await browser.close()
}

// Run a single real tracer through two four-tick lives. Read only the atlas
// here so ramp interpolation and the background cannot mask a color change.
async function checkParticleCycle(page) {
  const samples = await page.evaluate(async () => {
    const { startSimulation } =
      await import('/src/rendering/webgpu/preview.mjs')
    const controller = new AbortController()
    const scratch = document.createElement('canvas')
    scratch.width = scratch.height = 960
    const ctx = scratch.getContext('2d', { willReadFrequently: true })
    const samples = []
    let session
    try {
      const done = new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error('Particle probe timed out')),
          30000,
        )
        function capture(source) {
          ctx.drawImage(source, -960, 0)
          const data = ctx.getImageData(0, 0, 960, 960).data
          let pixel = 0
          for (let i = 0; i < data.length; i += 4)
            if (data[i + 1] > data[pixel + 1]) pixel = i
          if (data[pixel + 1] !== 255)
            throw Error('Missing opaque particle core')
          samples.push({ ramp: data[pixel], pixel })
          if (samples.length === 24) {
            clearTimeout(timeout)
            resolve()
          } else if (samples.length % 8 === 0) {
            // Reset after the presenting step has advanced its tick counter.
            queueMicrotask(() => {
              session.update('colorMode', 1 + samples.length / 8)
              session.reset()
            })
          }
        }
        startSimulation(
          document.createElement('canvas'),
          capture,
          controller.signal,
          reject,
        )
          .then((s) => {
            session = s
            for (const [key, value] of Object.entries({
              mode: 1,
              auto: false,
              grid: 64,
              count: 1,
              size: 5,
              speed: 0,
              lifetime: 4,
              colorMode: 1,
            }))
              s.update(key, value)
          })
          .catch(reject)
      })
      await done
      return samples
    } finally {
      controller.abort()
    }
  })
  const ramp = samples.map((s) => s.ramp)
  console.log({ ramp })
  const birth =
    samples.slice(1, 5).findIndex((s) => s.pixel !== samples[0].pixel) + 1
  assert.ok(birth > 0)
  assert.notEqual(ramp[birth - 1], ramp[birth])
  assert.equal(new Set(ramp.slice(birth, birth + 4)).size, 1)
  assert.deepEqual(ramp.slice(8 + birth, 12 + birth), [0, 85, 170, 255])
  const changing = ramp.slice(16 + birth, 20 + birth)
  assert.equal(changing[0], ramp[birth])
  assert.notEqual(changing[3], changing[0])
  for (let i = 1; i < 3; i++)
    assert.ok(
      Math.abs(changing[i] - ((3 - i) * changing[0] + i * changing[3]) / 3) <=
        1,
    )
}
