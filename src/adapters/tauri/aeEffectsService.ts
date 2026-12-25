import { invoke } from '@tauri-apps/api/core';
import type { AeEffectsService, AeEffectStatus, AeRenderRequest } from '../aeEffects';
import { getWebView2Host, type WebView2Host } from './spoutOutputService';

/** How long to wait for WebView2 to deliver the posted shared buffer. */
const SHARED_BUFFER_TIMEOUT_MS = 3000;

type Invoke = typeof invoke;
type SharedFrame = { generation: number; view: Uint8Array };

function frameGeneration(data: unknown): number | null {
  const generation = (data as { kggAeFrame?: { generation?: unknown } } | null | undefined)?.kggAeFrame?.generation;
  return typeof generation === 'number' ? generation : null;
}

/** `u32` little-endian JSON length, JSON, pixels: what `render_ae_effects` reads and answers with. */
function encodeBody(request: AeRenderRequest, pixels: Uint8Array): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(request));
  const body = new Uint8Array(4 + json.length + pixels.length);
  new DataView(body.buffer).setUint32(0, json.length, true);
  body.set(json, 4);
  body.set(pixels, 4 + json.length);
  return body;
}

function decodeBody(answer: ArrayBuffer): { pixels: Uint8Array; statuses: AeEffectStatus[] } {
  const length = new DataView(answer).getUint32(0, true);
  return {
    statuses: JSON.parse(new TextDecoder().decode(new Uint8Array(answer, 4, length))) as AeEffectStatus[],
    pixels: new Uint8Array(answer, 4 + length),
  };
}

export function createTauriAeEffectsService(
  call: Invoke = invoke,
  host: WebView2Host | null = getWebView2Host(),
): AeEffectsService {
  // A reloaded page must not reuse the generation of the buffer it left behind.
  let generation = Date.now();
  let shared: SharedFrame | null = null;
  let plain = new Uint8Array(0);
  /** The size whose shared buffer could not be created, so it is not tried on every frame. */
  let refusedLength = 0;
  let waiting: { generation: number; resolve: (frame: SharedFrame | null) => void } | null = null;

  host?.addEventListener('sharedbufferreceived', event => {
    const received = frameGeneration(event.additionalData);
    if (received === null) return;
    const buffer = event.getBuffer();
    if (waiting?.generation !== received) {
      host.releaseBuffer(buffer);
      return;
    }
    waiting.resolve({ generation: received, view: new Uint8Array(buffer) });
    waiting = null;
  });

  function releaseLocal(): void {
    if (shared) host?.releaseBuffer(shared.view.buffer as ArrayBuffer);
    shared = null;
  }

  async function createShared(width: number, height: number): Promise<SharedFrame | null> {
    const next = ++generation;
    const received = new Promise<SharedFrame | null>(resolve => {
      waiting = { generation: next, resolve };
    });
    const giveUp = () => {
      if (waiting?.generation !== next) return;
      waiting.resolve(null);
      waiting = null;
    };
    const timer = globalThis.setTimeout(giveUp, SHARED_BUFFER_TIMEOUT_MS);
    try {
      await call('create_ae_frame_buffer', { generation: next, width, height });
      return await received;
    } catch {
      // Older WebView2 runtimes have no SharedBuffer: frames go through IPC.
      giveUp();
      return null;
    } finally {
      globalThis.clearTimeout(timer);
    }
  }

  return {
    supported: true,
    getCatalog: (rescan = false) => call('get_ae_effects_catalog', { rescan }),
    addFolder: () => call('add_ae_plugin_folder'),
    removeFolder: folder => call('remove_ae_plugin_folder', { folder }),
    describe: plugin => call('describe_ae_plugin', { plugin }),
    retry: () => call('retry_ae_effects'),
    async prepareFrame(width, height) {
      const length = width * height * 4;
      if (shared?.view.length === length) return shared.view;
      releaseLocal();
      if (host && refusedLength !== length) {
        shared = await createShared(width, height);
        if (shared?.view.length === length) return shared.view;
        releaseLocal();
        refusedLength = length;
      }
      if (plain.length !== length) plain = new Uint8Array(length);
      return plain;
    },
    async render(request, frame) {
      if (!shared || frame !== shared.view) {
        return decodeBody(await call<ArrayBuffer>('render_ae_effects', encodeBody(request, frame)));
      }
      try {
        const statuses = await call<AeEffectStatus[]>('render_ae_shared_frame', { generation: shared.generation, request });
        return { pixels: frame, statuses };
      } catch (error) {
        // The native side may no longer hold this buffer, so start with a new one.
        releaseLocal();
        throw error;
      }
    },
    async releaseFrame() {
      plain = new Uint8Array(0);
      if (!shared) return;
      releaseLocal();
      await call('release_ae_frame_buffer');
    },
  };
}

export const tauriAeEffectsService: AeEffectsService = createTauriAeEffectsService();
