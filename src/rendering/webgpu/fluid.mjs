import { surface } from './surface.mjs'
import { studio } from './studio.mjs'

// Match the periodic backward difference in the pressure kernel.
function divergenceRms(field, n) {
  let sum = 0
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x)
      const left = 4 * (y * n + ((x + n - 1) % n))
      const up = 4 * (((y + n - 1) % n) * n + x)
      const div = field[i] - field[left] + field[i + 1] - field[up + 1]
      sum += div * div
    }
  }
  return Math.sqrt(sum / (n * n))
}

export async function fluid(d, code, demo, stopped, initial = 0, options = {}) {
  const canvas = document.createElement('canvas')
  canvas.style.width = 'min(72vh, 95vw)'
  const ctx = surface(canvas, d)
  const module = d.createShaderModule({ code })
  const pipelines = await Promise.all(
    ['advect', 'pressure', 'project'].map((entryPoint) =>
      d.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint },
      }),
    ),
  )
  const controls = {
    size: demo ? 256 : 128,
    viscosity: 0.09,
    diffusion: 0.04,
    retention: 0.992,
    speed: 1.2,
    vorticity: 0.12,
    dye: 0.28,
    iterations: 20,
  }
  const B = GPUBufferUsage,
    U = GPUTextureUsage
  const params = d.createBuffer({ size: 112, usage: B.UNIFORM | B.COPY_DST })
  const live =
    demo &&
    (await studio(d, module, params, canvas, controls, initial, options.input))
  let fields, image, groups, tick, index
  function release() {
    fields?.forEach((b) => b.destroy())
    image?.destroy()
  }
  function reset() {
    release()
    const n = controls.size
    if (!live) canvas.width = canvas.height = n
    fields = [0, 1].map(() =>
      d.createBuffer({ size: n * n * 16, usage: B.STORAGE | B.COPY_SRC }),
    )
    image = d.createTexture({
      size: [n, n],
      format: 'rgba8unorm',
      usage: U.STORAGE_BINDING | U.COPY_SRC,
    })
    groups = pipelines.map((pipeline, k) =>
      fields.map((buffer, i) =>
        d.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { buffer: params },
            { buffer },
            { buffer: fields[1 - i] },
            ...(k === 2 ? [image.createView()] : []),
          ].map((resource, binding) => ({ binding, resource })),
        }),
      ),
    )
    tick = index = 0
    if (live) live.reset(fields)
    canvas.dataset.tick = '0'
  }
  reset()
  function step(present) {
    const {
      size: n,
      viscosity,
      diffusion,
      retention,
      speed,
      vorticity,
      dye,
      iterations,
    } = controls
    d.queue.writeBuffer(
      params,
      0,
      new Float32Array([
        n,
        tick,
        viscosity,
        diffusion,
        retention,
        speed,
        vorticity,
        dye,
        ...(live ? live.uniforms() : []),
      ]),
    )
    const encoder = d.createCommandEncoder()
    const pass = encoder.beginComputePass()
    for (let i = 0; i < iterations + 2; i++) {
      const k = i === 0 ? 0 : i === iterations + 1 ? 2 : 1
      pass.setPipeline(pipelines[k])
      pass.setBindGroup(0, groups[k][index])
      pass.dispatchWorkgroups(n / 8, n / 8)
      index = 1 - index
    }
    pass.end()
    if (live)
      live.encode(encoder, index, tick, ctx.getCurrentTexture().createView())
    else if (present)
      encoder.copyTextureToTexture(
        { texture: image },
        { texture: ctx.getCurrentTexture() },
        [n, n],
      )
    d.queue.submit([encoder.finish()])
    options.present?.(canvas)
    tick++
  }
  if (demo) {
    const session = { canvas, controls, settings: live.settings, reset }
    let closed = false
    let frameId
    function dispose() {
      if (closed) return
      closed = true
      cancelAnimationFrame(frameId)
      window.removeEventListener('pagehide', dispose)
      live.detach()
      live.dispose()
      release()
      params.destroy()
      ctx.unconfigure()
    }
    window.addEventListener('pagehide', dispose, { once: true })
    function schedule() {
      if (!closed)
        frameId = requestAnimationFrame(() =>
          loop().catch((error) => {
            dispose()
            if (options.onError) options.onError(error)
            else console.error(error)
          }),
        )
    }
    let lastView = ''
    async function loop() {
      if (closed || stopped()) return
      const view = [
        live.settings.mode,
        live.settings.size,
        live.settings.opacity,
        live.settings.colorMode,
        live.settings.lifetime,
        tick,
      ].join('/')
      if (!live.settings.paused || tick === 0) step(true)
      else if (lastView !== view) {
        d.queue.writeBuffer(params, 68, new Float32Array([live.settings.size]))
        d.queue.writeBuffer(params, 80, new Float32Array([live.settings.mode]))
        d.queue.writeBuffer(
          params,
          88,
          new Float32Array([live.settings.opacity]),
        )
        d.queue.writeBuffer(
          params,
          96,
          new Float32Array([live.settings.lifetime, live.settings.colorMode]),
        )
        const encoder = d.createCommandEncoder()
        live.draw(encoder, tick, ctx.getCurrentTexture().createView())
        d.queue.submit([encoder.finish()])
        options.present?.(canvas)
      } else {
        schedule()
        return
      }
      lastView = view
      const rendered = tick
      const mode = live.settings.mode
      await d.queue.onSubmittedWorkDone()
      if (tick === rendered) {
        canvas.dataset.tick = String(tick)
        canvas.dataset.mode = String(mode)
        canvas.dataset.grid = String(controls.size)
      }
      schedule()
    }
    schedule()
    return { ...session, dispose }
  }
  async function readField(buffer) {
    const size = controls.size ** 2 * 16
    const out = d.createBuffer({ size, usage: B.MAP_READ | B.COPY_DST })
    const encoder = d.createCommandEncoder()
    encoder.copyBufferToBuffer(buffer, 0, out, 0, size)
    d.queue.submit([encoder.finish()])
    await out.mapAsync(GPUMapMode.READ)
    const data = new Float32Array(out.getMappedRange().slice(0))
    out.unmap()
    out.destroy()
    if (!data.every(Number.isFinite)) throw Error('Non-finite field')
    return data
  }
  function replay() {
    for (let i = 0; i < 48; i++) step(i === 47)
    return readField(fields[index])
  }
  const start = performance.now()
  const a = await replay()
  const replayMs = performance.now() - start
  reset()
  const b = await replay()
  // Ping-pong leaves the input to the final projection in the other buffer.
  const before = await readField(fields[1 - index])
  release()
  params.destroy()
  ctx.unconfigure()
  return {
    controls,
    replayMs,
    divergenceBefore: divergenceRms(before, controls.size),
    divergenceAfter: divergenceRms(b, controls.size),
    velocity: a.filter((v, i) => i % 4 < 2 && Math.abs(v) > 0.01).length,
    active: a.filter((v, i) => i % 4 === 2 && v > 0.01).length,
    replay: a.every((v, i) => v === b[i]),
  }
}
