import { describe, expect, it } from 'vitest';
import {
  COLOR_REGION_FEATHER_MAX,
  COLOR_REGION_SMOOTH_MAX,
  COLOR_REGION_TOLERANCE_MAX,
  COLOR_REGION_TOLERANCE_MIN,
  DEFAULT_COLOR_REGIONS,
  MAX_COLOR_REGIONS,
  MAX_REGION_EXCLUDES,
  MAX_REGION_SEEDS,
  createColorRegion,
  normalizeColorRegion,
  normalizeColorRegionsConfig,
} from './colorRegions';

describe('colorRegions types and normalization', () => {
  it('defaults new regions to softLight blend mode and full opacity', () => {
    const region = createColorRegion({ seedColor: '#3a7bd5' });
    expect(region.blendMode).toBe('softLight');
    expect(region.opacity).toBe(1);
    expect(region.enabled).toBe(true);
    expect(region.seedColors).toEqual(['#3A7BD5']);
    expect(region.smooth).toBe(0);
    expect(region.contiguous).toBe(false);
  });

  it('normalizes missing or invalid config to safe defaults', () => {
    expect(normalizeColorRegionsConfig(undefined)).toEqual(DEFAULT_COLOR_REGIONS);
    expect(normalizeColorRegionsConfig(null)).toEqual(DEFAULT_COLOR_REGIONS);
    const bad = normalizeColorRegionsConfig({
      enabled: 'yes' as unknown as boolean,
      fitMode: 'stretch' as unknown as 'contain',
      activeRegionId: 'non-existent',
      regions: [{ seedColors: [] } as unknown as ReturnType<typeof createColorRegion>],
    });
    expect(bad.enabled).toBe(false);
    expect(bad.fitMode).toBe('contain');
    expect(bad.activeRegionId).toBeNull();
    expect(bad.regions).toEqual([]);
  });

  it('clamps numeric parameters, deduplicates colors, and caps counts', () => {
    const raw = {
      id: 'r1',
      name: 'Sky',
      enabled: true,
      seedColors: ['#fff', '#FFFFFF', '#112233', '#223344', '#334455', '#445566', '#556677', '#667788', '#778899', '#8899aa'],
      excludedColors: ['#000', '#010101', '#020202', '#030303', '#040404'],
      tolerance: 5,
      feather: 10,
      smooth: 120,
      opacity: -2,
      blendMode: 'unknown' as unknown as 'softLight',
      contiguous: true,
      seedPoint: [1.5, -0.5] as [number, number],
    };
    const normalized = normalizeColorRegion(raw);
    expect(normalized).not.toBeNull();
    expect(normalized!.seedColors.length).toBe(MAX_REGION_SEEDS);
    expect(normalized!.seedColors[0]).toBe('#FFFFFF');
    expect(normalized!.excludedColors.length).toBe(MAX_REGION_EXCLUDES);
    expect(normalized!.tolerance).toBe(COLOR_REGION_TOLERANCE_MAX);
    expect(normalized!.feather).toBe(COLOR_REGION_FEATHER_MAX);
    expect(normalized!.smooth).toBe(COLOR_REGION_SMOOTH_MAX);
    expect(normalized!.opacity).toBe(0);
    expect(normalized!.blendMode).toBe('softLight');
    expect(normalized!.seedPoint).toEqual([1, 0]);
  });

  it('caps total regions to MAX_COLOR_REGIONS and resolves duplicate ids', () => {
    const many = Array.from({ length: MAX_COLOR_REGIONS + 5 }, (_, idx) =>
      createColorRegion({ id: 'dup', seedColor: `#${String(idx).padStart(2, '0')}4488` }),
    );
    const config = normalizeColorRegionsConfig({ enabled: true, regions: many, activeRegionId: 'dup' });
    expect(config.regions.length).toBe(MAX_COLOR_REGIONS);
    const uniqueIds = new Set(config.regions.map(r => r.id));
    expect(uniqueIds.size).toBe(MAX_COLOR_REGIONS);
    expect(config.activeRegionId).toBe('dup');
    expect(normalizeColorRegion({ seedColors: ['#112233'], tolerance: 0 })!.tolerance).toBe(COLOR_REGION_TOLERANCE_MIN);
  });
});
