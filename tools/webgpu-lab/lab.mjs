import { reference } from './gl.mjs'
import { candidate, openDevice } from './gpu.mjs'
import { fluid } from './fluid.mjs'
import { mountStudio } from './mountStudio.mjs'

function canvas(width, height) {
  return Object.assign(document.createElement('canvas'), { width, height })
}
function params(w, h, i) {
  return new Float32Array([
    w,
    h,
    i / 60,
    17,
    i ? 0.2 : 0,
    i ? 0.65 : 0,
    0,
    0,
    0.1,
    0.08,
    0.4,
    1,
    0.2,
    0.8,
    1,
    1,
    1,
    0.3,
    0.5,
    1,
    1,
    0.9,
    0.5,
    1,
  ])
}
function diff(a, b) {
  let max = 0,
    sum = 0
  for (let i = 0; i < a.length; i++) {
    if (i % 4 === 3) {
      if (a[i] !== 255 || b[i] !== 255) throw Error('Invalid alpha')
      continue
    }
    const delta = Math.abs(a[i] - b[i])
    max = Math.max(max, delta)
    sum += delta
  }
  return { max, mae: sum / (a.length * 0.75) }
}
const now = () => performance.now()
function stats(values) {
  if (!values.length) return null
  values.sort((a, b) => a - b)
  return {
    n: values.length,
    mean: values.reduce((a, b) => a + b) / values.length,
    median: values[Math.floor(values.length / 2)],
    p95: values[Math.ceil(values.length * 0.95) - 1],
  }
}
async function bench(api, w, h) {
  const data = Array.from({ length: 61 }, (_, i) => params(w, h, i))
  const cpu = [],
    wall = [],
    gpu = []
  const batches = []
  for (let j = 0; j < 6; j++) {
    const start = now()
    for (let i = 1; i <= 60; i++) api.draw(data[i], false)
    await api.sync()
    batches.push((now() - start) / 60)
  }
  for (let i = 1; i <= 60; i++) {
    const start = now()
    const q = api.draw(data[i], false)
    cpu.push(now() - start)
    await api.sync(q)
    wall.push(now() - start)
  }
  for (let i = 1; i <= 30; i++) {
    const t = await api.sync(api.draw(data[i], true))
    if (t !== null) gpu.push(t)
  }
  const bytes = new Uint8Array(w * h * 4)
  const upload = [],
    read = []
  for (let i = 0; i < 6; i++) {
    let start = now()
    api.upload(bytes)
    await api.sync()
    if (i) upload.push(now() - start)
    start = now()
    await api.read()
    if (i) read.push(now() - start)
  }
  return {
    cpu: stats(cpu),
    wall: stats(wall),
    batches: stats(batches),
    batchFps: 1000 / stats(batches).mean,
    gpu: stats(gpu),
    upload: stats(upload),
    read: stats(read),
  }
}
async function compare(w, h, sources, env) {
  let start = now()
  const gl = reference(canvas(w, h), sources)
  const glSetup = now() - start
  start = now()
  const gpu = await candidate(canvas(w, h), sources.render, env)
  const gpuSetup = now() - start
  try {
    const result = {
      w,
      h,
      targetBytes: 12 * w * h,
      glSetup,
      gpuSetup,
      gl: gl.info,
      compile: gpu.info.compile,
    }
    let base
    for (let i = 0; i <= 12; i++) {
      for (const api of [gl, gpu]) {
        api.draw(params(w, h, i))
        if (!i) api.present()
        await api.sync()
      }
      if (!i || i === 12) {
        const pixels = await gpu.read()
        result[i ? 'feedback' : 'gradient'] = diff(gl.read(), pixels)
        if (!i) base = pixels
        else result.change = diff(base, pixels)
      }
    }
    result.webgl = await bench(gl, w, h)
    result.webgpu = await bench(gpu, w, h)
    return result
  } finally {
    gl.dispose()
    gpu.dispose()
  }
}

export async function run(sources, demo, forceGL) {
  let env,
    failure,
    stopped = false
  function fallback(error) {
    if (stopped) return
    stopped = true
    env?.device.destroy()
    const target = canvas(640, 360)
    document.body.replaceChildren(
      String(error),
      document.createElement('br'),
      target,
    )
    const gl = reference(target, sources)
    gl.draw(params(640, 360, 0))
    gl.present()
    if (gl.read()[3] !== 255) throw Error('Fallback failed')
    return { fallback: String(error), gl: gl.info }
  }
  const start = now()
  try {
    if (forceGL) throw Error('Simulated adapter failure')
    env = await openDevice((message) => {
      failure = message
      if (demo && demo !== 'test-flow') fallback(message)
    })
  } catch (e) {
    return fallback(e)
  }
  const result = {
    browser: navigator.userAgent,
    init: now() - start,
    adapter: env.info,
    tests: [],
  }
  try {
    if (demo === 'flow' || demo === 'test-flow') {
      const { flow } = await import('./flow.mjs')
      result.flow = await flow(
        env.device,
        sources,
        demo === 'test-flow',
        () => stopped,
      )
      if (failure) throw Error(failure)
      return result
    }
    if (demo === 'render') {
      const target = canvas(960, 540)
      const gpu = await candidate(target, sources.render, env)
      if (stopped) return
      document.body.append(target)
      let i = 0
      function frame() {
        if (stopped) return
        gpu.draw(params(960, 540, i++))
        gpu.present()
        requestAnimationFrame(frame)
      }
      frame()
      return gpu.info
    }
    if (demo) {
      const mode = demo === 'particles' ? 1 : demo === 'combined' ? 2 : 0
      const session = await fluid(
        env.device,
        sources.fluid + '\n' + sources.particles,
        true,
        () => stopped,
        mode,
      )
      mountStudio(session)
      result.simulation = { controls: session.controls, settings: session.settings }
      return result
    }
    for (const [w, h] of [
      [321, 181],
      [1920, 1080],
      [3840, 2160],
    ]) {
      result.tests.push(await compare(w, h, sources, env))
      if (failure) throw Error(failure)
    }
    result.fluid = await fluid(env.device, sources.fluid, false)
    if (failure) throw Error(failure)
    return result
  } catch (e) {
    if (demo && demo !== 'test-flow') return fallback(e)
    throw e
  } finally {
    if (!demo || demo === 'test-flow') env.device.destroy()
  }
}
