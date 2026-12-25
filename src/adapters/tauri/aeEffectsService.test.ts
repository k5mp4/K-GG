import { describe, expect, it, vi } from 'vitest';
import type { AeRenderRequest } from '../aeEffects';
import { createTauriAeEffectsService } from './aeEffectsService';
import type { WebView2Host } from './spoutOutputService';

const request: AeRenderRequest = { width: 2, height: 1, frame: 0, fps: 30, effects: [{ id: 'a', plugin: 'P', params: { 1: '#ffffff' } }] };
const statuses = [{ id: 'a', state: 'ok', message: null }];

type Listener = Parameters<WebView2Host['addEventListener']>[1];

function createHost() {
  const listeners: Listener[] = [];
  const released: ArrayBuffer[] = [];
  const host: WebView2Host = {
    addEventListener: (_type, listener) => { listeners.push(listener); },
    removeEventListener: () => undefined,
    releaseBuffer: buffer => { released.push(buffer); },
  };
  const post = (additionalData: unknown, bytes: number) => {
    const buffer = new ArrayBuffer(bytes);
    listeners.forEach(listener => listener({ additionalData, getBuffer: () => buffer } as unknown as Parameters<Listener>[0]));
    return buffer;
  };
  return { host, post, released };
}

describe('tauri After Effects effects service', () => {
  it('exchanges frames through one shared buffer per size', async () => {
    const { host, post, released } = createHost();
    const call = vi.fn(async (command: string, args?: unknown) => {
      if (command === 'create_ae_frame_buffer') {
        const { generation, width, height } = args as { generation: number; width: number; height: number };
        // Buffers of other features and of older requests are not taken.
        post({ kggSpoutFrame: { generation, slot: 0 } }, 1);
        post({ kggAeFrame: { generation: generation - 1 } }, 1);
        post({ kggAeFrame: { generation } }, width * height * 4);
      }
      return command === 'render_ae_shared_frame' ? statuses : undefined;
    });
    const service = createTauriAeEffectsService(call as never, host);

    const frame = await service.prepareFrame(2, 1);
    expect(frame).toHaveLength(8);
    expect(await service.prepareFrame(2, 1)).toBe(frame);
    expect(released).toHaveLength(1);
    const answer = await service.render(request, frame);
    expect(answer).toEqual({ pixels: frame, statuses });
    expect(call).toHaveBeenLastCalledWith('render_ae_shared_frame', { generation: expect.any(Number), request });

    expect(await service.prepareFrame(4, 1)).toHaveLength(16);
    expect(released).toContain(frame.buffer);
    await service.releaseFrame();
    expect(call).toHaveBeenLastCalledWith('release_ae_frame_buffer');
  });

  it('falls back to raw IPC bodies and does not ask for the same buffer again', async () => {
    const { host } = createHost();
    const call = vi.fn(async (command: string, args?: unknown) => {
      if (command === 'create_ae_frame_buffer') throw new Error('no SharedBuffer');
      return (args as Uint8Array).slice().buffer;
    });
    const service = createTauriAeEffectsService(call as never, host);
    const frame = await service.prepareFrame(2, 1);
    frame.set([1, 2, 3, 4, 5, 6, 7, 8]);
    await service.prepareFrame(2, 1);

    // The fake answers with the request body, which has the same layout.
    const answer = await service.render(request, frame);
    expect(answer.statuses).toEqual(request);
    expect([...answer.pixels]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(call.mock.calls.map(([command]) => command)).toEqual(['create_ae_frame_buffer', 'render_ae_effects']);
  });
});
