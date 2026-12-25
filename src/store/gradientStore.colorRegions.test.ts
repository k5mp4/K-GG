import { beforeEach, describe, expect, it } from 'vitest';
import { useGradientStore } from './gradientStore';
import { createColorRegion, DEFAULT_COLOR_REGIONS } from '../types/colorRegions';

describe('gradientStore colorRegions bidirectional sync', () => {
  beforeEach(() => {
    useGradientStore.getState().setColorRegions({ ...DEFAULT_COLOR_REGIONS, regions: [] });
  });

  it('syncs active region gradient into state.gradient on upsert/select and mirrors edits back', () => {
    const store = useGradientStore.getState();
    const r1 = createColorRegion({ id: 'sun', seedColor: '#FF8800' });
    const r2 = createColorRegion({ id: 'sea', seedColor: '#0066CC' });

    store.upsertColorRegion(r1, true);
    expect(useGradientStore.getState().colorRegions.enabled).toBe(true);
    expect(useGradientStore.getState().colorRegions.activeRegionId).toBe('sun');

    // Editing state.gradient updates the active region's gradient
    useGradientStore.getState().setGradient({
      gradientType: 'radial',
      stops: [
        { position: 0, color: '#FFEEAA' },
        { position: 1, color: '#CC3300' },
      ],
    });
    const afterEdit = useGradientStore.getState();
    const updatedSun = afterEdit.colorRegions.regions.find(r => r.id === 'sun')!;
    expect(updatedSun.gradient.gradientType).toBe('radial');
    expect(updatedSun.gradient.stops[0].color).toBe('#FFEEAA');

    // Adding & selecting another region swaps state.gradient without losing sun's edits
    afterEdit.upsertColorRegion(r2, true);
    expect(useGradientStore.getState().colorRegions.activeRegionId).toBe('sea');
    expect(useGradientStore.getState().gradient.gradientType).toBe('linear');

    // Selecting sun back restores sun's radial gradient into state.gradient
    useGradientStore.getState().selectColorRegion('sun');
    expect(useGradientStore.getState().gradient.gradientType).toBe('radial');
    expect(useGradientStore.getState().gradient.stops[0].color).toBe('#FFEEAA');
  });

  it('updates blend mode and falls back activeRegionId cleanly on remove', () => {
    const r1 = createColorRegion({ id: 'r1', seedColor: '#111111' });
    const r2 = createColorRegion({ id: 'r2', seedColor: '#EEEEEE' });
    useGradientStore.getState().upsertColorRegion(r1, true);
    useGradientStore.getState().upsertColorRegion(r2, true);

    useGradientStore.getState().updateColorRegion('r2', { blendMode: 'overlay', opacity: 0.75 });
    const edited = useGradientStore.getState().colorRegions.regions.find(r => r.id === 'r2')!;
    expect(edited.blendMode).toBe('overlay');
    expect(edited.opacity).toBe(0.75);

    useGradientStore.getState().removeColorRegion('r2');
    expect(useGradientStore.getState().colorRegions.regions.map(r => r.id)).toEqual(['r1']);
    expect(useGradientStore.getState().colorRegions.activeRegionId).toBe('r1');
  });
});
