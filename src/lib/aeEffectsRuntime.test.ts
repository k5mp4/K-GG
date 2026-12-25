import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AeEffectsService, AeEffectStatus, AeRenderRequest } from '../adapters/aeEffects';
import { STORE_DEFAULTS } from '../store/gradientStore';
import { normalizeAeEffectsConfig } from '../types/aeEffects';
import { createAeEffectsRuntime, flipRows, getAeExportTiming, getAePreviewTiming } from './aeEffectsRuntime';
import type { WebGLContext } from './webgl';

const CONFIG = normalizeAeEffectsConfig({
  enabled: true,
  effects: [
    { id: 'glow', plugin: 'ACME Glow', name: 'Glow', params: { 2: 5 } },
    { id: 'off', plugin: 'ACME Off', enabled: false },
  ],
});
const TIMING = { frame: 3, fps: 30 };

/** A 1×2 canvas whose pixels are one number per row, enough to follow what was drawn. */
class FakeGl {
  drawingBufferWidth = 1;
  drawingBufferHeight = 2;
  canvas = new Uint8Array(8);
  private texture = new Uint8Array(8);
  deleted = 0;
  isContextLost = () => false;
  readPixels = (...args: unknown[]) => { (args[6] as Uint8Array).set(this.canvas); };
  texSubImage2D = (...args: unknown[]) => { this.texture = (args[8] as Uint8Array).slice(); };
  blitFramebuffer = () => { this.canvas.set(this.texture); };
  createTexture = () => ({});
  createFramebuffer = () => ({});
  deleteTexture = () => { this.deleted += 1; };
}

function createContext(): { ctx: WebGLContext; gl: FakeGl } {
  const gl = new FakeGl();
  const proxy = new Proxy(gl, { get: (target, key) => (key in target ? target[key as keyof FakeGl] : () => undefined) });
  return { gl, ctx: { gl: proxy, disposed: false } as unknown as WebGLContext };
}

/** Adds 100 to every byte when `finish` lets the call return. */
function createService(statuses: AeEffectStatus[] = [{ id: 'glow', state: 'ok' }]) {
  const requests: AeRenderRequest[] = [];
  const pending: (() => void)[] = [];
  const service: AeEffectsService = {
    supported: true,
    getCatalog: vi.fn(),
    addFolder: vi.fn(),
    removeFolder: vi.fn(),
    describe: vi.fn(),
    retry: vi.fn(),
    prepareFrame: async (width, height) => new Uint8Array(width * height * 4),
    render: (request, frame) => {
      requests.push(request);
      return new Promise(resolve => {
        pending.push(() => resolve({ pixels: frame.map(value => value + 100), statuses }));
      });
    },
    releaseFrame: vi.fn(async () => undefined),
  };
  async function finish(): Promise<void> {
    await vi.waitFor(() => expect(pending).not.toHaveLength(0));
    pending.shift()!();
  }
  return { service, requests, finish };
}

describe('After Effects effects runtime', () => {
  let redraws: number;
  beforeEach(() => { redraws = 0; });

  it('shows the finished frame in the Preview without blocking the draw', async () => {
    const { ctx, gl } = createContext();
    const { service, requests, finish } = createService();
    const runtime = createAeEffectsRuntime(service, () => { redraws += 1; });

    gl.canvas.fill(1);
    runtime.preview(ctx, CONFIG, TIMING, 0);
    expect(gl.canvas[0]).toBe(1);
    await finish();
    await runtime.settlePreview();

    expect(gl.canvas[0]).toBe(101);
    expect(requests).toEqual([{ width: 1, height: 2, ...TIMING, effects: [{ id: 'glow', plugin: 'ACME Glow', params: { 2: 5 } }] }]);
    expect(redraws).toBe(0);
  });

  it('keeps the last result while busy and asks once for the newest frame', async () => {
    const { ctx, gl } = createContext();
    const { service, requests, finish } = createService();
    const runtime = createAeEffectsRuntime(service, () => {
      redraws += 1;
      gl.canvas.fill(9);
      runtime.preview(ctx, CONFIG, TIMING, 0);
    });
    gl.canvas.fill(1);
    runtime.preview(ctx, CONFIG, TIMING, 0);
    for (const value of [2, 3]) {
      gl.canvas.fill(value);
      runtime.preview(ctx, CONFIG, TIMING, 0);
    }
    await finish();
    await vi.waitFor(() => expect(redraws).toBe(1));
    // The newest scene is being processed; the canvas still shows the previous result.
    expect(gl.canvas[0]).toBe(101);
    await finish();
    await runtime.settlePreview();
    expect(gl.canvas[0]).toBe(109);
    expect(requests).toHaveLength(2);
    expect(redraws).toBe(1);
  });

  it('leaves the canvas alone and frees its resources once the effects are off', async () => {
    const { ctx, gl } = createContext();
    const { service, finish } = createService();
    const runtime = createAeEffectsRuntime(service, () => undefined);
    runtime.preview(ctx, CONFIG, TIMING, 0);
    await finish();
    await runtime.settlePreview();

    gl.canvas.fill(7);
    runtime.preview(ctx, { ...CONFIG, enabled: false }, TIMING, 0);
    expect(gl.canvas[0]).toBe(7);
    expect(gl.deleted).toBe(1);
    await vi.waitFor(() => expect(service.releaseFrame).toHaveBeenCalledOnce());
  });

  it('reports a failed call in the Preview and recovers with the next frame', async () => {
    const { ctx, gl } = createContext();
    const { service, finish } = createService();
    const render = service.render;
    service.render = async () => { throw new Error('worker gone'); };
    const runtime = createAeEffectsRuntime(service, () => undefined);
    gl.canvas.fill(1);
    runtime.preview(ctx, CONFIG, TIMING, 0);
    await expect(runtime.settlePreview()).rejects.toThrow('worker gone');
    expect(gl.canvas[0]).toBe(1);

    service.render = render;
    runtime.preview(ctx, CONFIG, TIMING, 0);
    await finish();
    await runtime.settlePreview();
    expect(runtime.getReport()).toEqual({ statuses: [{ id: 'glow', state: 'ok' }], error: null });
  });

  it('waits for the export frame and applies the effects to it', async () => {
    const { ctx, gl } = createContext();
    const { service, finish } = createService();
    const runtime = createAeEffectsRuntime(service, () => undefined);
    gl.canvas.fill(5);
    const applied = runtime.applyToCanvas(ctx, CONFIG, TIMING);
    await finish();
    await applied;
    expect(gl.canvas[0]).toBe(105);
  });

  it.each([
    ['missing', 'is not installed'],
    ['crashed', 'crashed'],
  ] as const)('stops an export when an effect is %s', async (state, reason) => {
    const { ctx } = createContext();
    const { service, finish } = createService([{ id: 'glow', state }]);
    const runtime = createAeEffectsRuntime(service, () => undefined);
    const applied = runtime.applyToCanvas(ctx, CONFIG, TIMING);
    const expectation = expect(applied).rejects.toThrow(new RegExp(`"Glow".*${reason}`));
    await finish();
    await expectation;
  });

  it('refuses to export without the effects where plugins cannot run', async () => {
    const { ctx } = createContext();
    const { service } = createService();
    const runtime = createAeEffectsRuntime({ ...service, supported: false }, () => undefined);
    runtime.preview(ctx, CONFIG, TIMING, 0);
    await expect(runtime.settlePreview()).rejects.toThrow('desktop app');
    await expect(runtime.applyToCanvas(ctx, CONFIG, TIMING)).rejects.toThrow('desktop app');
    await expect(runtime.applyToCanvas(ctx, { ...CONFIG, enabled: false }, TIMING)).resolves.toBeUndefined();
  });

  it('gives Preview and export the same time', () => {
    const animation = { ...STORE_DEFAULTS.animation, enabled: true, duration: 2, fps: 30 as const };
    expect(getAePreviewTiming(animation, 0.5)).toEqual({ frame: 30, fps: 30 });
    expect(getAePreviewTiming({ ...animation, enabled: false }, 0.5)).toEqual({ frame: 0, fps: 30 });
    expect(getAeExportTiming(60, 120, 2)).toEqual({ frame: 60, fps: 60 });
  });

  it('flips rows for pictures composed top-down', () => {
    const pixels = new Uint8Array([1, 1, 2, 2, 3, 3]);
    flipRows(pixels, 2);
    expect([...pixels]).toEqual([3, 3, 2, 2, 1, 1]);
  });
});
