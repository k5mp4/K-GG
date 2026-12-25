import solver from './fluid.wgsl?raw'
import particles from './particles.wgsl?raw'
import { fluid } from './fluid.mjs'

// A separate device and canvas keep loss and resize local to this preview.
export async function startSimulation(input, present, signal, fail) {
  const adapter = await navigator.gpu?.requestAdapter()
  if (signal.aborted) return
  if (!adapter) throw Error('WebGPU adapter unavailable')
  const device = await adapter.requestDevice()
  let session
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    signal.removeEventListener('abort', dispose)
    session?.dispose()
    session?.canvas.remove()
    device.destroy()
  }
  if (signal.aborted) return dispose()
  signal.addEventListener('abort', dispose, { once: true })
  function onError(error) {
    if (disposed) return
    dispose()
    fail(error)
  }
  device.lost.then(onError)
  device.onuncapturederror = (event) => onError(event.error)
  try {
    session = await fluid(
      device,
      solver + '\n' + particles,
      true,
      () => disposed,
      2,
      { onError, present, input },
    )
    if (disposed) return session.dispose()
    const { controls, settings, reset } = session
    function values() {
      const { size: grid, ...rest } = controls
      return { ...rest, grid, ...settings }
    }
    return {
      values: values(),
      reset,
      update(key, value) {
        if (disposed) return
        if (key === 'grid') controls.size = value
        else if (Object.hasOwn(settings, key)) settings[key] = value
        else controls[key] = value
        if (key === 'count' || key === 'grid') reset()
        return values()
      },
    }
  } catch (error) {
    onError(error)
  }
}
