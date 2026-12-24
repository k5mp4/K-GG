import { beforeEach, describe, expect, it } from 'vitest';
import { applicationCommands } from '../application/commands';
import { preparePresetToDocument } from '../lib/applyPreset';
import { redo, resetHistoryForTest, undo } from '../lib/history';
import { makePreset } from '../lib/presetModel';
import { DEFAULT_MATERIAL_FIELD } from '../types/materialField';
import { STORE_DEFAULTS, useGradientStore } from './gradientStore';
import { selectDocumentState } from './selectors';

describe('material field document state', () => {
  beforeEach(() => {
    useGradientStore.setState(useGradientStore.getInitialState(), true);
    resetHistoryForTest();
  });

  it('merges normalized structure without enabling effects', () => {
    const original = useGradientStore.getState();
    applicationCommands.setMaterialField({ seed: 8.7, scale: 99 });
    const state = useGradientStore.getState();
    expect(state.materialField).toMatchObject({ seed: 9, scale: 32, morph: DEFAULT_MATERIAL_FIELD.morph });
    expect(state.gradient.stops).toBe(original.gradient.stops);
    expect(state.effectPipeline).toBe(original.effectPipeline);
    expect(selectDocumentState(state).materialField).toBe(state.materialField);
    expect(STORE_DEFAULTS.materialField).toEqual(DEFAULT_MATERIAL_FIELD);
  });

  it('undoes and redoes the structure', () => {
    applicationCommands.setMaterialField({ seed: 42 });
    undo();
    expect(useGradientStore.getState().materialField).toEqual(DEFAULT_MATERIAL_FIELD);
    redo();
    expect(useGradientStore.getState().materialField.seed).toBe(42);
  });

  it('resets missing legacy settings on preset load instead of inheriting the open document', () => {
    applicationCommands.setMaterialField({ seed: 123 });
    const legacy = makePreset('Legacy', STORE_DEFAULTS);
    delete legacy.state.materialField;
    const prepared = preparePresetToDocument(legacy);
    expect(prepared.patch.materialField).toEqual(DEFAULT_MATERIAL_FIELD);
  });
});
