import { beforeEach, describe, expect, it } from 'vitest';
import { applyPresetToDocument } from '../../lib/applyPreset';
import type { Preset } from '../../lib/presetModel';
import { useGradientStore } from '../../store/gradientStore';
import type { EffectStackKind } from '../../types/distortion';
import {
  getEffectStackViewStore,
  moveEffectStackLayerTo,
  removeEffectStackLayer,
  selectEffectStackLayer,
  toggleEffectStackLayer,
} from './effectStackController';

const layers = async () => {
  await Promise.resolve(); // The view follows the document in a microtask.
  return getEffectStackViewStore().getState().view.layers;
};
const placed = async () => (await layers()).filter(layer => layer.placed).map(layer => layer.kind);
const enabled = async () => (await layers()).filter(layer => layer.enabled).map(layer => layer.kind);
const loadPreset = () => applyPresetToDocument({ name: 'empty', state: {} } as unknown as Preset);

describe('Effect Stack apply order and genres', () => {
  beforeEach(() => {
    getEffectStackViewStore();
    useGradientStore.setState(useGradientStore.getInitialState(), true);
    loadPreset();
    useGradientStore.setState(useGradientStore.getInitialState(), true);
  });

  it('starts with the basic layers and adds a layer at the requested place, turned on', async () => {
    expect(await placed()).toEqual(['noise', 'slit', 'diffuse']);
    moveEffectStackLayerTo('texture', 1);
    moveEffectStackLayerTo('mirror', 4);
    expect(await placed()).toEqual(['noise', 'texture', 'slit', 'diffuse', 'mirror']);
    expect(await enabled()).toEqual(['texture', 'diffuse', 'mirror']);
  });

  it('counts only the placed layers when moving, and does not turn a placed layer on', async () => {
    moveEffectStackLayerTo('noise', 2);
    expect(await placed()).toEqual(['slit', 'diffuse', 'noise']);
    expect(await enabled()).toEqual(['diffuse']);
    moveEffectStackLayerTo('diffuse', 0);
    expect(await placed()).toEqual(['diffuse', 'slit', 'noise']);
  });

  it('keeps the place of a layer turned off, and removes it only on request', async () => {
    moveEffectStackLayerTo('glass', 0);
    toggleEffectStackLayer('glass', false);
    expect(await placed()).toEqual(['glass', 'noise', 'slit', 'diffuse']);
    removeEffectStackLayer('glass');
    removeEffectStackLayer('noise');
    expect(await placed()).toEqual(['noise', 'slit', 'diffuse']);
  });

  it('keeps the layers hidden by solo, without bringing a removed one back', async () => {
    moveEffectStackLayerTo('glass', 0);
    moveEffectStackLayerTo('mirror', 0);
    selectEffectStackLayer('voronoi', true);
    expect(await enabled()).toEqual(['voronoi']);
    expect(new Set(await placed())).toEqual(new Set<EffectStackKind>(['mirror', 'glass', 'noise', 'slit', 'voronoi', 'diffuse']));
    removeEffectStackLayer('glass');
    selectEffectStackLayer('voronoi', true);
    expect(await placed()).toEqual(['mirror', 'noise', 'slit', 'diffuse']);
    expect(await enabled()).toEqual(['mirror', 'diffuse']);
  });

  it('lists only the layers in use after a preset is loaded', async () => {
    moveEffectStackLayerTo('glass', 0);
    toggleEffectStackLayer('glass', false);
    loadPreset();
    expect(await placed()).not.toContain('glass');
  });
});
