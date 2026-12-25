import { surface } from './surface.mjs'
export { surface }
export async function openDevice(onFailure) {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) throw Error('No WebGPU adapter')
  const timer = adapter.features.has('timestamp-query')
  const device = await adapter.requestDevice({
    requiredFeatures: timer ? ['timestamp-query'] : [],
  })
  device.lost.then((e) => {
    if (e.reason !== 'destroyed') onFailure(e.message || 'Device lost')
  })
  device.onuncapturederror = (e) => onFailure(e.error.message)
  const { vendor, architecture, description, isFallbackAdapter } = adapter.info
  function limits(source) {
    const result = {}
    for (const key in source) result[key] = source[key]
    return result
  }
  return {
    device,
    timer,
    info: {
      vendor,
      architecture,
      description,
      isFallbackAdapter,
      features: [...adapter.features],
      adapterLimits: limits(adapter.limits),
      deviceLimits: limits(device.limits),
      preferred: navigator.gpu.getPreferredCanvasFormat(),
      timer,
    },
  }
}

export async function candidate(canvas, code, { device: d, timer, info }) {
  const ctx = surface(canvas, d)
  const size = [canvas.width, canvas.height]
  const U = GPUTextureUsage,
    B = GPUBufferUsage
  const textures = Array.from({ length: 3 }, () =>
    d.createTexture({
      size,
      format: 'rgba8unorm',
      usage: U.RENDER_ATTACHMENT | U.TEXTURE_BINDING | U.COPY_SRC | U.COPY_DST,
    }),
  )
  const views = textures.map((t) => t.createView())
  const buffer = (size, usage) => d.createBuffer({ size, usage })
  const params = buffer(96, B.UNIFORM | B.COPY_DST)
  const start = performance.now()
  const module = d.createShaderModule({ code })
  const pipelines = await Promise.all(
    ['gradient', 'composite'].map((entryPoint) =>
      d.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module, entryPoint: 'triangle' },
        fragment: { module, entryPoint, targets: [{ format: 'rgba8unorm' }] },
      }),
    ),
  )
  const compile = performance.now() - start
  const groups = views.map((view, i) =>
    d.createBindGroup({
      layout: pipelines[+!!i].getBindGroupLayout(0),
      entries: [{ buffer: params }, ...(i ? [views[0], view] : [])].map(
        (resource, binding) => ({ binding, resource }),
      ),
    }),
  )
  const querySet = timer && d.createQuerySet({ type: 'timestamp', count: 2 })
  const resolve = timer && buffer(16, B.QUERY_RESOLVE | B.COPY_SRC)
  const times = timer && buffer(16, B.MAP_READ | B.COPY_DST)
  const bytesPerRow = Math.ceil(size[0] / 64) * 256
  const readback = buffer(bytesPerRow * size[1], B.MAP_READ | B.COPY_DST)
  let last = 1
  return {
    info: { ...info, compile },
    draw(data, measure) {
      d.queue.writeBuffer(params, 0, data)
      const encoder = d.createCommandEncoder()
      const timed = measure && timer
      for (const i of [0, 1]) {
        const timestampWrites = timed
          ? {
              querySet,
              ...(i
                ? { endOfPassWriteIndex: 1 }
                : { beginningOfPassWriteIndex: 0 }),
            }
          : undefined
        const pass = encoder.beginRenderPass({
          timestampWrites,
          colorAttachments: [
            {
              view: views[i ? 3 - last : 0],
              loadOp: 'clear',
              clearValue: [0, 0, 0, 0],
              storeOp: 'store',
            },
          ],
        })
        pass.setPipeline(pipelines[i])
        pass.setBindGroup(0, groups[i ? last : 0])
        pass.draw(3)
        pass.end()
      }
      last = 3 - last
      if (timed) {
        encoder.resolveQuerySet(querySet, 0, 2, resolve, 0)
        encoder.copyBufferToBuffer(resolve, 0, times, 0, 16)
      }
      d.queue.submit([encoder.finish()])
      return timed
    },
    async sync(timed) {
      await d.queue.onSubmittedWorkDone()
      if (!timed) return null
      await times.mapAsync(GPUMapMode.READ)
      const [a, b] = new BigUint64Array(times.getMappedRange())
      times.unmap()
      return Number(b - a) / 1e6
    },
    upload(data) {
      d.queue.writeTexture(
        { texture: textures[0] },
        data,
        { bytesPerRow: size[0] * 4 },
        size,
      )
    },
    async read() {
      const encoder = d.createCommandEncoder()
      encoder.copyTextureToBuffer(
        { texture: textures[last] },
        { buffer: readback, bytesPerRow },
        size,
      )
      d.queue.submit([encoder.finish()])
      await readback.mapAsync(GPUMapMode.READ)
      const bytes = new Uint8Array(readback.getMappedRange())
      const result = new Uint8Array(size[0] * size[1] * 4)
      for (let y = 0; y < size[1]; y++)
        result.set(
          bytes.subarray(y * bytesPerRow, y * bytesPerRow + size[0] * 4),
          (size[1] - 1 - y) * size[0] * 4,
        )
      readback.unmap()
      return result
    },
    present() {
      const encoder = d.createCommandEncoder()
      encoder.copyTextureToTexture(
        { texture: textures[last] },
        { texture: ctx.getCurrentTexture() },
        size,
      )
      d.queue.submit([encoder.finish()])
    },
    dispose() {
      ctx.unconfigure()
      for (const resource of [
        ...textures,
        params,
        querySet,
        resolve,
        times,
        readback,
      ])
        if (resource) resource.destroy()
    },
  }
}
