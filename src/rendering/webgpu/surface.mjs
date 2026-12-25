export function surface(canvas, device) {
  const ctx = canvas.getContext('webgpu')
  ctx.configure({
    device,
    format: 'rgba8unorm',
    alphaMode: 'opaque',
    colorSpace: 'srgb',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
  })
  return ctx
}
