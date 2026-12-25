import { describe, expect, it } from 'vitest';
import { createPresetSaveState, makePreset } from './presetModel';
import { preparePresetToDocument } from './applyPreset';
import { STORE_DEFAULTS } from '../store/documentModel';
import { createColorRegion, DEFAULT_COLOR_REGIONS } from '../types/colorRegions';

describe('colorRegions preset persistence and compatibility', () => {
  it('saves and restores colorRegions config while keeping external images out of presets', () => {
    const region = createColorRegion({
      id: 'accent',
      seedColor: '#FF4422',
      blendMode: 'softLight',
      opacity: 0.85,
      tolerance: 0.2,
      feather: 0.05,
    });
    const saveState = createPresetSaveState(
      {
        ...STORE_DEFAULTS,
        colorRegions: {
          enabled: true,
          fitMode: 'contain',
          activeRegionId: 'accent',
          regions: [region],
        },
      },
      [],
      { width: 1024, height: 1024 },
    );
    const preset = makePreset('Color Region Test', saveState);
    expect(preset.state.colorRegions?.enabled).toBe(true);
    expect(preset.state.colorRegions?.regions).toHaveLength(1);
    expect(preset.state.colorRegions?.regions[0].blendMode).toBe('softLight');
    expect(JSON.stringify(preset)).not.toContain('data:image');

    const prepared = preparePresetToDocument(preset);
    expect(prepared.patch.colorRegions?.enabled).toBe(true);
    expect(prepared.patch.colorRegions?.activeRegionId).toBe('accent');
    expect(prepared.patch.colorRegions?.regions[0].opacity).toBe(0.85);
  });

  it('defaults colorRegions cleanly when loading older presets without the field', () => {
    const legacyState = createPresetSaveState({ ...STORE_DEFAULTS }, [], { width: 800, height: 800 });
    delete legacyState.colorRegions;
    const preset = makePreset('Legacy Preset', legacyState);
    const prepared = preparePresetToDocument(preset);
    expect(prepared.patch.colorRegions).toEqual(DEFAULT_COLOR_REGIONS);
  });
});
