// All three views share a solver tick. Only the final draw depends on the view.
export async function studio(
  d,
  module,
  params,
  canvas,
  controls,
  initial,
  input = canvas,
) {
  const settings = {
    mode: initial,
    colorMode: 0,
    lifetime: 300,
    opacity: 1,
    auto: true,
    paused: false,
    radius: 0.055,
    count: input === canvas ? 32000 : 52000,
    size: input === canvas ? 1.55 : 1.8,
    inertia: 0.86,
    coupling: input !== canvas ? 0.55 : initial === 1 ? 0 : 0.9,
  }
  const side = 960,
    U = GPUTextureUsage
  // Keep the displacement and particle data in separate halves of a single
  // opaque canvas. This avoids losing data to browser alpha conversion.
  const integrated = input !== canvas
  canvas.width = integrated ? 2 * side : side
  canvas.height = side
  const [transport, drift, background, dots] = await Promise.all([
    ...['transport', 'drift'].map((entryPoint) =>
      d.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint },
      }),
    ),
    ...[false, true].map((particle) =>
      d.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module, entryPoint: particle ? 'particle' : 'screen' },
        primitive: { topology: particle ? 'triangle-strip' : 'triangle-list' },
        fragment: {
          module,
          entryPoint: particle ? 'glowing' : 'background',
          targets: [
            {
              format: 'rgba8unorm',
              blend: particle
                ? {
                    color: {
                      srcFactor: 'one',
                      dstFactor: integrated ? 'one-minus-src-alpha' : 'one',
                    },
                    alpha: { srcFactor: 'zero', dstFactor: 'one' },
                  }
                : undefined,
            },
          ],
        },
      }),
    ),
  ])
  const sampler = d.createSampler({
    minFilter: 'linear',
    magFilter: 'linear',
    addressModeU: 'repeat',
    addressModeV: 'repeat',
  })
  function bind(pipeline, entries) {
    return d.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: Object.entries({ 0: { buffer: params }, ...entries }).map(
        ([key, resource]) => ({ binding: Number(key), resource }),
      ),
    })
  }
  let ink = [],
    particles,
    move,
    paint,
    display,
    render
  const pointer = [0, 0, 0, 0]
  let down = false,
    pending = false
  function dispose() {
    ink.forEach((t) => t.destroy())
    particles?.destroy()
  }
  function reset(fields) {
    dispose()
    const n = controls.size
    ink = fields.map(() =>
      d.createTexture({
        format: 'rgba16float',
        size: [n, n],
        usage: U.STORAGE_BINDING | U.TEXTURE_BINDING,
      }),
    )
    const views = ink.map((t) => t.createView())
    particles = d.createBuffer({
      size: settings.count * 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    })
    move = fields.map((buffer) =>
      bind(drift, { 1: { buffer }, 7: { buffer: particles } }),
    )
    paint = fields.map((buffer) =>
      views.map((view, i) =>
        bind(transport, {
          1: { buffer },
          4: view,
          5: views[1 - i],
          6: sampler,
        }),
      ),
    )
    display = views.map((view) => bind(background, { 4: view, 6: sampler }))
    render = bind(dots, { 8: { buffer: particles } })
    pointer.fill(0)
    down = pending = false
  }
  function uniforms() {
    const v = [
      ...pointer,
      settings.radius,
      +settings.auto,
      +(down || pending),
      1,
      settings.count,
      settings.size,
      settings.inertia,
      settings.coupling,
      settings.mode,
      side,
      settings.opacity,
      +(input === canvas),
      settings.lifetime,
      settings.colorMode,
      0,
      0,
    ]
    pointer[2] = pointer[3] = 0
    pending = false
    return v
  }
  function encode(encoder, fieldIndex, frame, view) {
    const n = controls.size / 8
    const cp = encoder.beginComputePass()
    cp.setPipeline(transport)
    cp.setBindGroup(0, paint[fieldIndex][frame % 2])
    cp.dispatchWorkgroups(n, n)
    cp.setPipeline(drift)
    cp.setBindGroup(0, move[fieldIndex])
    cp.dispatchWorkgroups(Math.ceil(settings.count / 128))
    cp.end()
    draw(encoder, frame + 1, view)
  }
  function draw(encoder, tick, view) {
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        { view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] },
      ],
    })
    pass.setViewport(0, 0, side, side, 0, 1)
    pass.setPipeline(background)
    pass.setBindGroup(0, display[tick % 2])
    pass.draw(3)
    if (settings.mode !== 0) {
      if (integrated) {
        pass.setViewport(side, 0, side, side, 0, 1)
        pass.setScissorRect(side, 0, side, side)
      }
      pass.setPipeline(dots)
      pass.setBindGroup(0, render)
      pass.draw(4, settings.count)
    }
    pass.end()
  }
  function track(e) {
    pending = true
    const box = input.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width,
      y = (e.clientY - box.top) / box.height
    if (down) {
      for (const [i, v] of [x, y].entries()) {
        pointer[i + 2] = Math.max(
          -7,
          Math.min(7, pointer[i + 2] + (v - pointer[i]) * controls.size),
        )
      }
    }
    pointer[0] = x
    pointer[1] = y
  }
  function start(e) {
    if (input !== canvas && !input.hasAttribute('data-fluid-brush')) return
    if (!settings.paused && e.isPrimary && e.button === 0 && !e.altKey) {
      input.setPointerCapture(e.pointerId)
      track(e)
      down = true
    }
  }
  function movePointer(e) {
    if (down && e.isPrimary) track(e)
  }
  function stop() {
    down = false
  }
  input.addEventListener('pointerdown', start)
  input.addEventListener('pointermove', movePointer)
  input.addEventListener('lostpointercapture', stop)
  function detach() {
    input.removeEventListener('pointerdown', start)
    input.removeEventListener('pointermove', movePointer)
    input.removeEventListener('lostpointercapture', stop)
  }
  return { reset, dispose, detach, uniforms, encode, draw, settings }
}
