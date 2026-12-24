import { describe, expect, it } from 'vitest';
import { STORE_DEFAULTS } from '../store/gradientStore';
import { DEFAULT_MATERIAL_FIELD, normalizeMaterialFieldConfig } from '../types/materialField';
import { preparePresetToDocument } from './applyPreset';
import { compactPresetState, expandPresetState, makePreset } from './presetModel';
import { createPresetThumbnailState } from './presetThumbnail';

describe('material field preset persistence', () => {
  it('keeps the saved Ice structure through compact JSON and thumbnails', () => {
    const materialField = normalizeMaterialFieldConfig({ seed: 937, scale: 8, thickness: 1.6, cycles: 2 });
    const preset = makePreset('Field', { ...STORE_DEFAULTS, materialField });
    const restored = expandPresetState(JSON.parse(JSON.stringify(compactPresetState(preset.state))));
    expect(restored.materialField).toEqual(materialField);
    expect(createPresetThumbnailState(restored).materialField).toEqual(materialField);
  });

  it('loads and re-saves older presets without the retired structure input', () => {
    const legacy = makePreset('Legacy', STORE_DEFAULTS);
    legacy.state.gradient = { ...legacy.state.gradient, fieldInput: { source: 'cracks', influence: 0.7 } } as typeof legacy.state.gradient;
    legacy.state.materialField = { ...DEFAULT_MATERIAL_FIELD, seed: 9, cracks: 0.8 } as typeof DEFAULT_MATERIAL_FIELD;
    const prepared = preparePresetToDocument(legacy);
    expect(prepared.patch.gradient).not.toHaveProperty('fieldInput');
    expect(prepared.patch.gradient?.stops.map(stop => stop.color)).toEqual(legacy.state.gradient.stops.map(stop => stop.color));
    expect(prepared.patch.materialField).toEqual({ ...DEFAULT_MATERIAL_FIELD, seed: 9 });
    expect(makePreset('Resaved', legacy.state).state.gradient).not.toHaveProperty('fieldInput');
  });
});
