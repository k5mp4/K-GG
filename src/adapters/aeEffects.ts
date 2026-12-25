import type { AeParamValue } from '../types/aeEffects';

export type AePlugin = { key: string; name: string; category: string };

export type AeEffectsCatalog = {
  supported: boolean;
  sharedFolder: string | null;
  folders: string[];
  plugins: AePlugin[];
};

export type AeParamKind =
  | 'float' | 'integer' | 'angle' | 'checkbox' | 'color' | 'popup' | 'point' | 'point3d'
  | 'groupStart' | 'groupEnd' | 'unsupported';

export type AeParamDescription = {
  index: number;
  name: string;
  kind: AeParamKind;
  min?: number;
  max?: number;
  choices?: string[];
  default?: AeParamValue;
  hidden: boolean;
};

export type AeEffectStatus = {
  id: string;
  state: 'ok' | 'missing' | 'failed' | 'crashed';
  message?: string | null;
};

export type AeRenderRequest = {
  width: number;
  height: number;
  frame: number;
  fps: number;
  effects: { id: string; plugin: string; params: Record<string, AeParamValue> }[];
};

/** Runs After Effects effect plugins. Frames are 8-bit RGBA, straight alpha, bottom row first. */
export interface AeEffectsService {
  supported: boolean;
  getCatalog(rescan?: boolean): Promise<AeEffectsCatalog>;
  addFolder(): Promise<AeEffectsCatalog>;
  removeFolder(folder: string): Promise<AeEffectsCatalog>;
  describe(plugin: string): Promise<AeParamDescription[]>;
  /** Lets plugins that crashed or hung run again. */
  retry(): Promise<void>;
  /** Memory to write the next frame into. It stays valid until the next call. */
  prepareFrame(width: number, height: number): Promise<Uint8Array>;
  render(request: AeRenderRequest, frame: Uint8Array): Promise<{ pixels: Uint8Array; statuses: AeEffectStatus[] }>;
  releaseFrame(): Promise<void>;
}
