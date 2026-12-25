/** Same limit as `MAX_EFFECTS` in src-tauri/src/ae_effects/client.rs. */
export const AE_EFFECTS_MAX = 8;
const MAX_TEXT = 256;
const MAX_PARAMS = 1024;

/** Points are fractions of the frame from the top left; colours are `#rrggbb`. */
export type AeParamValue = number | boolean | string | number[];

export type AeEffect = {
  id: string;
  /** Identifies the plugin on any machine. File paths are never stored. */
  plugin: string;
  /** Shown when the plugin is not installed. */
  name: string;
  enabled: boolean;
  /** Changed parameters by their index in the plugin. The others keep the plugin's default. */
  params: Record<string, AeParamValue>;
};

export type AeEffectsConfig = {
  enabled: boolean;
  effects: AeEffect[];
};

export const DEFAULT_AE_EFFECTS: AeEffectsConfig = { enabled: false, effects: [] };

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
);

function isParamValue(value: unknown): value is AeParamValue {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return /^#[0-9a-f]{6}$/i.test(value);
  if (Array.isArray(value)) return (value.length === 2 || value.length === 3) && value.every(Number.isFinite);
  return typeof value === 'boolean';
}

function normalizeEffect(value: unknown): AeEffect | null {
  if (!isRecord(value) || typeof value.plugin !== 'string' || !value.plugin || value.plugin.length > MAX_TEXT) return null;
  return {
    id: typeof value.id === 'string' && value.id && value.id.length <= MAX_TEXT ? value.id : crypto.randomUUID(),
    plugin: value.plugin,
    name: typeof value.name === 'string' && value.name ? value.name.slice(0, MAX_TEXT) : value.plugin,
    enabled: value.enabled !== false,
    params: Object.fromEntries(Object.entries(isRecord(value.params) ? value.params : {})
      .filter(([index, param]) => /^\d{1,5}$/.test(index) && isParamValue(param))
      .slice(0, MAX_PARAMS)) as AeEffect['params'],
  };
}

export function normalizeAeEffectsConfig(value: unknown): AeEffectsConfig {
  const raw = isRecord(value) ? value : {};
  const ids = new Set<string>();
  const effects = (Array.isArray(raw.effects) ? raw.effects : [])
    .flatMap(effect => normalizeEffect(effect) ?? [])
    .slice(0, AE_EFFECTS_MAX)
    .map(effect => {
      const unique = ids.has(effect.id) ? { ...effect, id: crypto.randomUUID() } : effect;
      ids.add(unique.id);
      return unique;
    });
  return { enabled: raw.enabled === true, effects };
}

/** The effects that run, in order. */
export function getActiveAeEffects(config: AeEffectsConfig | undefined): AeEffect[] {
  return config?.enabled ? config.effects.filter(effect => effect.enabled) : [];
}
