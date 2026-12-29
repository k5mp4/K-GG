import { describe, expect, it } from 'vitest';
import { normalizePostprocessConfig, STORE_DEFAULTS } from '../store/gradientStore';
import { compactPresetState, expandPresetState } from './presetModel';
import { createPresetThumbnailState } from './presetThumbnail';

describe('Perlin Particles 3D presets', () => {
  it('keeps the selected emitter, mode, phase, cycle and speed-to-age mix through storage and thumbnails', () => {
    const settings = {
      particleEmitterType: 'perlin3d' as const,
      particlePerlinMode: 'persistent' as const,
      particleDirection: 135,
      particleLifeCycle: 5,
      particleColorOverLife: 0.4,
    };
    const compact = compactPresetState({
      ...STORE_DEFAULTS,
      postprocess: { ...STORE_DEFAULTS.postprocess, ...settings },
      effectPipeline: { ...STORE_DEFAULTS.effectPipeline, particlesEnabled: true },
    });
    const restored = expandPresetState(JSON.parse(JSON.stringify(compact)));
    expect(normalizePostprocessConfig(restored.postprocess)).toMatchObject(settings);
    const thumbnail = createPresetThumbnailState(restored);
    expect(thumbnail.postprocess).toMatchObject(settings);
    expect(thumbnail.effectPipeline.particlesEnabled).toBe(true);
  });

  it('defaults missing or invalid particlePerlinMode in older presets to waves', () => {
    const legacy = { ...STORE_DEFAULTS.postprocess } as Record<string, unknown>;
    delete legacy.particlePerlinMode;
    expect(normalizePostprocessConfig(legacy).particlePerlinMode).toBe('waves');
    expect(normalizePostprocessConfig({ ...legacy, particlePerlinMode: 'unknown' as never }).particlePerlinMode).toBe('waves');
  });
});
