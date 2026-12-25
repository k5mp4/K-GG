import { beforeEach, describe, expect, it } from 'vitest';
import { STORE_DEFAULTS, useGradientStore } from '../store/gradientStore';
import { AE_EFFECTS_MAX, DEFAULT_AE_EFFECTS, getActiveAeEffects, normalizeAeEffectsConfig } from '../types/aeEffects';
import { applyPresetToDocument } from './applyPreset';
import { isPreset, makePreset, type StoreSnapshot } from './presetModel';

const BASE_STATE = {
  gradient: STORE_DEFAULTS.gradient,
  noiseDistortion: STORE_DEFAULTS.noiseDistortion,
  diffuse: STORE_DEFAULTS.diffuse,
  slitScan: STORE_DEFAULTS.slitScan,
  normalMap: STORE_DEFAULTS.normalMap,
  animation: STORE_DEFAULTS.animation,
} as unknown as StoreSnapshot;

const CONFIG = normalizeAeEffectsConfig({
  enabled: true,
  effects: [{
    id: 'a', plugin: 'ACME Glow', name: 'Glow', enabled: true,
    params: { 1: 0.5, 2: true, 3: '#ff8800', 4: [0.25, 0.75], 5: [0, 0, 1] },
  }],
});

describe('After Effects effects in Presets', () => {
  beforeEach(() => {
    useGradientStore.setState(useGradientStore.getInitialState(), true);
  });

  it('survive saving, JSON and loading', () => {
    const reloaded: unknown = JSON.parse(JSON.stringify(makePreset('AE', { ...BASE_STATE, aeEffects: CONFIG })));
    if (!isPreset(reloaded)) throw new Error('Expected the serialized preset to reload');
    applyPresetToDocument(reloaded);
    expect(useGradientStore.getState().aeEffects).toEqual(CONFIG);
  });

  it('are switched off by Presets saved before the setting existed', () => {
    useGradientStore.getState().setAeEffects(CONFIG);
    const legacy = makePreset('Legacy', BASE_STATE);
    delete legacy.state.aeEffects;
    applyPresetToDocument(legacy);
    expect(useGradientStore.getState().aeEffects).toEqual(DEFAULT_AE_EFFECTS);
  });

  it('drop what a hand-edited file must not bring in', () => {
    const effect = { id: 'same', plugin: 'P', params: { 1: Infinity, 2: 'C:\\x.aex', x: 1, 3: [1], 4: 2 } };
    const config = normalizeAeEffectsConfig({ enabled: 'yes', effects: [null, { plugin: 5 }, ...Array(20).fill(effect)] });
    expect(config.enabled).toBe(false);
    expect(config.effects).toHaveLength(AE_EFFECTS_MAX);
    expect(new Set(config.effects.map(({ id }) => id)).size).toBe(AE_EFFECTS_MAX);
    expect(config.effects[0]).toEqual({ id: 'same', plugin: 'P', name: 'P', enabled: true, params: { 4: 2 } });
  });

  it('run only when the module and the effect are on', () => {
    expect(getActiveAeEffects(CONFIG)).toHaveLength(1);
    expect(getActiveAeEffects({ ...CONFIG, enabled: false })).toEqual([]);
    expect(getActiveAeEffects({ ...CONFIG, effects: [{ ...CONFIG.effects[0], enabled: false }] })).toEqual([]);
  });
});
