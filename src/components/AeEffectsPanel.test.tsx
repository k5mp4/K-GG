import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserAeEffectsService } from '../adapters/browser/aeEffectsService';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { installAeEffectsService } from '../lib/aeEffectsRuntime';
import { useGradientStore } from '../store/gradientStore';
import { normalizeAeEffectsConfig } from '../types/aeEffects';
import { AeEffectsPanel, getAeSliderStep } from './AeEffectsPanel';

function render(): string {
  const initial = useGradientStore.getInitialState();
  const previous = initial.aeEffects;
  initial.aeEffects = normalizeAeEffectsConfig({ enabled: true, effects: [{ plugin: 'ACME Glow', name: 'Glow' }] });
  try {
    return renderToStaticMarkup(<LanguageProvider><AeEffectsPanel /></LanguageProvider>);
  } finally {
    initial.aeEffects = previous;
  }
}

describe('AeEffectsPanel', () => {
  afterEach(() => installAeEffectsService(browserAeEffectsService));

  it('keeps the effects of a document listed where plugins cannot run', () => {
    const markup = render();
    expect(markup).toContain('data-ae-effect="ACME Glow"');
    expect(markup).toContain('desktop app for Windows');
    expect(markup).not.toContain('type="search"');
  });

  it('offers the installed plugins and folders on the desktop', () => {
    installAeEffectsService({ ...browserAeEffectsService, supported: true, getCatalog: vi.fn() });
    const markup = render();
    expect(markup).toContain('type="search"');
    expect(markup).toContain('Add Folder');
    expect(markup).toContain('license of each plug-in');
    expect(markup).toContain('not affiliated with Adobe');
    expect(markup).not.toContain('desktop app for Windows');
  });

  it('chooses slider steps that fit the range', () => {
    expect(getAeSliderStep(0, 100)).toBe(1);
    expect(getAeSliderStep(0, 1)).toBeCloseTo(0.01);
    expect(getAeSliderStep(5, 5)).toBe(0.01);
  });
});
