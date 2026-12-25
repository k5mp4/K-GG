import { createVectorField } from './vectorField.mjs'
import { surface } from '../../src/rendering/webgpu/surface.mjs'
import { FLOW_GRADIENT_DEFAULTS } from '../../src/types/flowGradient'
import { getParameterLimit } from '../../src/lib/parameterLimits'
import { getTrailRetention } from '../../src/lib/flowSimulation'
import {
  gradientRampPresets,
  buildRampTextureData,
} from '../../src/lib/gradientRampUtils'
import { RAMP_TEX_WIDTH as rampWidth } from '../../src/lib/constants'

const modes = ['Flow Gradient', 'Ramp Warp', 'Vector Field']
export async function flow(d, sources, test, stopped) {
  const width = test ? 320 : 1024,
    height = test ? 180 : 576
  const canvas = Object.assign(document.createElement('canvas'), {
    width,
    height,
  })
  const ctx = surface(canvas, d)
  // A narrower footprint keeps the core readable on this fixed-size canvas.
  const config = { ...FLOW_GRADIENT_DEFAULTS, ribbonWidth: 2.5 }
  const field = await createVectorField(d, sources.vectorField)
  const module = d.createShaderModule({ code: sources.flow })
  const add = { srcFactor: 'one', dstFactor: 'one', operation: 'add' }
  const [integrate, splat, composite] = await Promise.all([
    d.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'integrate' },
    }),
    d.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'sprite' },
      primitive: { topology: 'triangle-strip' },
      fragment: {
        module,
        entryPoint: 'splat',
        targets: [{ format: 'r16float', blend: { color: add, alpha: add } }],
      },
    }),
    d.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'triangle' },
      fragment: {
        module,
        entryPoint: 'composite',
        targets: [{ format: 'r16float' }, { format: 'rgba8unorm' }],
      },
    }),
  ])
  const B = GPUBufferUsage,
    U = GPUTextureUsage
  const params = d.createBuffer({ size: 80, usage: B.UNIFORM | B.COPY_DST })
  const particles = d.createBuffer({
    size: 32 * getParameterLimit('flow.particleCount').max,
    usage: B.STORAGE,
  })
  const target = (format) =>
    d.createTexture({
      size: [width, height],
      format,
      usage: U.TEXTURE_BINDING | U.RENDER_ATTACHMENT | U.COPY_SRC,
    })
  const density = target('r16float'),
    trails = [target('r16float'), target('r16float')]
  const output = target('rgba8unorm')
  const ramp = d.createTexture({
    size: [rampWidth, 1],
    format: 'rgba8unorm',
    usage: U.TEXTURE_BINDING | U.COPY_DST,
  })
  function palette(name) {
    const data = buildRampTextureData(gradientRampPresets[name])
    d.queue.writeTexture(
      { texture: ramp },
      data,
      { bytesPerRow: data.length },
      [rampWidth, 1],
    )
  }
  palette('Kagaribi_15')
  const sampler = d.createSampler({ minFilter: 'linear', magFilter: 'linear' })
  const group = (pipeline, bindings) =>
    d.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: Object.entries(bindings).map(([key, resource]) => ({
        binding: Number(key),
        resource,
      })),
    })
  const common = { 0: { buffer: params }, 1: field.view, 2: field.sampler }
  const computeGroup = group(integrate, { ...common, 3: { buffer: particles } })
  const spriteGroup = group(splat, {
    0: { buffer: params },
    4: { buffer: particles },
  })
  const views = trails.map((t) => t.createView()),
    densityView = density.createView(),
    colorView = output.createView()
  const groups = views.map((view) =>
    group(composite, {
      ...common,
      5: densityView,
      6: view,
      7: ramp.createView(),
      8: sampler,
    }),
  )
  let index = 0,
    mode = 0,
    tick = 0,
    warp = 1,
    paused = false
  const attachment = (view) => ({
    view,
    loadOp: 'clear',
    clearValue: [0, 0, 0, 0],
    storeOp: 'store',
  })
  function draw(frame, reset) {
    const c = config,
      phase = (frame % 600) / 600
    d.queue.writeBuffer(
      params,
      0,
      new Float32Array([
        width,
        height,
        phase,
        c.particleCount,
        c.curlScale,
        c.curlStrength,
        c.speed,
        c.seed,
        c.ribbonWidth,
        c.stretch,
        c.particleSize,
        c.density,
        c.particleOpacity,
        getTrailRetention(c.trail),
        c.contrast,
        c.flowOpacity,
        mode,
        warp,
        Number(reset),
        0,
      ]),
    )
    const encoder = d.createCommandEncoder()
    field.encode(encoder, phase, c.seed)
    const cp = encoder.beginComputePass()
    cp.setPipeline(integrate)
    cp.setBindGroup(0, computeGroup)
    cp.dispatchWorkgroups(Math.ceil(c.particleCount / 64))
    cp.end()
    const sp = encoder.beginRenderPass({
      colorAttachments: [attachment(densityView)],
    })
    sp.setPipeline(splat)
    sp.setBindGroup(0, spriteGroup)
    sp.draw(4, c.particleCount)
    sp.end()
    const pass = encoder.beginRenderPass({
      colorAttachments: [attachment(views[1 - index]), attachment(colorView)],
    })
    pass.setPipeline(composite)
    pass.setBindGroup(0, groups[index])
    pass.draw(3)
    pass.end()
    index = 1 - index
    encoder.copyTextureToTexture(
      { texture: output },
      { texture: ctx.getCurrentTexture() },
      [width, height],
    )
    d.queue.submit([encoder.finish()])
  }
  function dispose() {
    ctx.unconfigure()
    field.dispose()
    for (const r of [params, particles, ramp, density, ...trails, output])
      r.destroy()
  }
  if (test) {
    const out = d.createBuffer({
      size: width * height * 4,
      usage: B.COPY_DST | B.MAP_READ,
    })
    async function capture(view, seed = 42, frame = 30, reset = true) {
      mode = view
      config.seed = seed
      draw(frame, reset)
      const encoder = d.createCommandEncoder()
      encoder.copyTextureToBuffer(
        { texture: output },
        { buffer: out, bytesPerRow: width * 4 },
        [width, height],
      )
      d.queue.submit([encoder.finish()])
      await out.mapAsync(GPUMapMode.READ)
      const data = new Uint8Array(out.getMappedRange().slice(0))
      out.unmap()
      return data
    }
    const differs = (a, b) => a.some((x, i) => x !== b[i])
    try {
      const a = await capture(0)
      const seed = differs(a, await capture(0, 43))
      const trail = differs(a, await capture(0, 42, 30, false))
      const replay = !differs(a, await capture(0))
      const fieldChanged = differs(await capture(2), await capture(2, 43))
      const warped = await capture(1)
      const warpChanged = differs(warped, await capture(1, 43))
      warp = 0
      const flat = await capture(1)
      const bypass = !differs(flat, await capture(1, 43))
      palette('mono')
      const rampChanged = differs(a, await capture(0))
      config.flowOpacity = 0
      const invisible = await capture(0)
      return {
        lit: a.filter((x, i) => i % 4 === 3 && x > 0).length,
        replay,
        seed,
        trail,
        field: fieldChanged,
        warp: warpChanged && bypass && differs(flat, warped),
        ramp: rampChanged,
        opacity: invisible.every((x) => x === 0),
      }
    } finally {
      out.destroy()
      dispose()
    }
  }

  document.body.style =
    'margin:0;background:#101114;color:#eaeaf0;font:14px system-ui'
  const root = document.createElement('main')
  root.style =
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:24px;min-height:100vh'
  canvas.style = 'width:min(100vw, max(62vw, 560px));max-width:1100px'
  const panel = document.createElement('section')
  panel.style =
    'display:grid;width:min(320px,90vw);gap:10px;padding:16px;color-scheme:dark;accent-color:#ff9169'
  root.append(canvas, panel)
  document.body.append(root)
  const title = document.createElement('strong')
  title.textContent = 'K-GG   /   WebGPU Flow'
  title.style = 'font-size:19px;margin-bottom:8px'
  panel.append(title)
  let dirty = true
  const rows = new Map()
  function updateControls() {
    for (const [key, row] of rows) {
      const shared = key === 'seed' || key === 'curlScale'
      row.style.display =
        shared || (key === 'warp' ? mode === 1 : mode === 0) ? 'grid' : 'none'
    }
  }
  function select(label, values, initial, change) {
    const input = document.createElement('select')
    for (const v of values) input.add(new Option(v, v))
    input.value = initial
    input.setAttribute('aria-label', label)
    input.style =
      'background:#23242a;border:1px solid #393b43;border-radius:6px;padding:7px 10px;font:inherit'
    input.onchange = () => {
      change(input.value)
      updateControls()
      dirty = true
    }
    panel.append(input)
  }
  select('View', modes, modes[0], (v) => (mode = modes.indexOf(v)))
  select('Ramp', Object.keys(gradientRampPresets), 'Kagaribi_15', palette)
  for (const key of [...Object.keys(config), 'warp']) {
    const isWarp = key === 'warp'
    const { min, max, step } = isWarp
      ? { min: 0, max: 3, step: 0.01 }
      : getParameterLimit('flow.' + key)
    const input = Object.assign(document.createElement('input'), {
      type: 'range',
      min,
      max,
      step,
      value: isWarp ? warp : config[key],
    })
    const label = document.createElement('label')
    label.style =
      'display:grid;grid-template-columns:120px 1fr 55px;align-items:center;font-variant-numeric:tabular-nums'
    input.style = 'min-width:0'
    const value = document.createElement('output')
    value.style.textAlign = 'right'
    value.textContent = input.value
    label.append(
      key.replace(/[A-Z]/g, (m) => ' ' + m.toLowerCase()),
      input,
      value,
    )
    input.oninput = () => {
      if (isWarp) warp = input.valueAsNumber
      else config[key] = input.valueAsNumber
      value.textContent = input.value
      dirty = true
    }
    panel.append(label)
    rows.set(key, label)
  }
  updateControls()
  const pause = document.createElement('button')
  pause.textContent = 'Pause'
  pause.onclick = () => {
    paused = !paused
    pause.textContent = paused ? 'Play' : 'Pause'
  }
  const reset = document.createElement('button')
  reset.textContent = 'Restart'
  reset.onclick = () => {
    tick = 0
    dirty = true
  }
  const buttons = document.createElement('div')
  buttons.style = 'display:flex;gap:8px;margin-top:8px'
  for (const button of [pause, reset]) {
    button.style =
      'flex:1;background:#303138;font:inherit;padding:8px;border:none;border-radius:6px;cursor:pointer'
    buttons.append(button)
  }
  panel.append(buttons)
  let closed = false
  window.addEventListener(
    'pagehide',
    () => {
      closed = true
      dispose()
    },
    { once: true },
  )
  async function loop() {
    if (closed || stopped()) return
    if (!paused || dirty) {
      draw(paused ? Math.max(0, tick - 1) : tick, dirty)
      dirty = false
      if (!paused) tick++
      await d.queue.onSubmittedWorkDone()
      canvas.dataset.tick = String(tick)
      canvas.dataset.view = modes[mode]
    }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  return { width, height, modes }
}
