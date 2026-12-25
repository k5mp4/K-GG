// One writer per tick. Consumers borrow the view/sampler on the same device.
// Sampling outside [0,1] wraps in all three axes. The owner controls lifetime.
export async function createVectorField(device, code) {
  const side = 64
  const pipeline = await device.createComputePipelineAsync({
    layout: 'auto',
    compute: {
      module: device.createShaderModule({ code }),
      entryPoint: 'generate',
    },
  })
  const clock = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const texture = device.createTexture({
    size: [side, side, side],
    dimension: '3d',
    format: 'rgba16float',
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
  })
  const view = texture.createView()
  const sampler = device.createSampler({
    addressModeU: 'repeat',
    addressModeV: 'repeat',
    addressModeW: 'repeat',
    magFilter: 'linear',
    minFilter: 'linear',
  })
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: clock } },
      { binding: 1, resource: view },
    ],
  })
  return {
    view,
    sampler,
    // Submit this encoder before updating the clock again.
    encode(encoder, phase, seed) {
      device.queue.writeBuffer(clock, 0, new Float32Array([phase, seed, 0, 0]))
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(side / 4, side / 4, side / 4)
      pass.end()
    },
    dispose() {
      texture.destroy()
      clock.destroy()
    },
  }
}
