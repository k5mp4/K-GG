import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { updateEffectStackLayer } from '../lib/effectPipeline';
import { useGradientStore } from '../store/gradientStore';
import { PostprocessPanel } from './PostprocessPanel';

function renderPostprocessPanelWithLayerSelected(kind: 'cone' | 'stretch' | 'texture' | 'distortChroma') {
  const initialState = useGradientStore.getInitialState();
  const previousEffectPipeline = initialState.effectPipeline;
  initialState.effectPipeline = {
    ...previousEffectPipeline,
    selectedKind: kind,
    effectStack: updateEffectStackLayer(previousEffectPipeline.effectStack, kind, { enabled: true }),
  };
  try {
    return renderToStaticMarkup(
      <LanguageProvider>
        <PostprocessPanel />
      </LanguageProvider>,
    );
  } finally {
    initialState.effectPipeline = previousEffectPipeline;
  }
}

describe('PostprocessPanel layer surface', () => {
  beforeEach(() => {
    useGradientStore.setState(useGradientStore.getInitialState(), true);
  });

  it('shows the Texture settings when the Texture layer is selected', () => {
    const markup = renderPostprocessPanelWithLayerSelected('texture');

    expect(markup).toContain('data-texture-panel');
    expect(markup).toContain('Anisotropy');
    expect(markup).not.toContain('data-stretch-settings');
  });

  it('shows the Distort Chroma settings when the layer is selected', () => {
    const markup = renderPostprocessPanelWithLayerSelected('distortChroma');

    expect(markup).toContain('data-distort-chroma-panel');
    for (const label of ['Amount X', 'Amount Y', 'Warp Red', 'Warp Blue', 'Steps', 'Bump', 'Rotate', 'Lens Blur', 'White Balance']) {
      expect(markup).toContain(label);
    }
    expect(markup).not.toContain('data-texture-panel');
    expect(markup).not.toContain('type="file"');
  });

  it('keeps the Datamosh layer mounted in the Postprocess property surface', () => {
    const current = useGradientStore.getState().effectPipeline;
    useGradientStore.setState({
      effectPipeline: {
        ...current,
        selectedKind: 'datamosh',
        effectStack: updateEffectStackLayer(current.effectStack, 'datamosh', { enabled: true }),
      },
    });
    const markup = renderToStaticMarkup(
      <LanguageProvider>
        <PostprocessPanel />
      </LanguageProvider>,
    );

    expect(markup).toContain('data-datamosh-panel');
    expect(markup).toContain('Luma Stretch');
    expect(markup).toContain('Block Variance');

    useGradientStore.setState({
      effectPipeline: { ...useGradientStore.getState().effectPipeline, selectedKind: 'glass' },
    });
    const otherLayerMarkup = renderToStaticMarkup(
      <LanguageProvider>
        <PostprocessPanel />
      </LanguageProvider>,
    );
    // Hidden but mounted so a loaded video survives layer switches.
    expect(otherLayerMarkup).toContain('data-datamosh-panel');
  });

  it('keeps the existing Cone controls available in the Postprocess property surface', () => {
    const markup = renderPostprocessPanelWithLayerSelected('cone');

    expect(markup).toContain('data-cone-settings="shown"');
    expect(markup).toContain('data-cone-view-panel');
    expect(markup).toContain('Mapping');
    expect(markup).toContain('Flow Cycles');
    expect(markup).not.toContain('data-postprocess-master-toggle');
    expect(markup).toContain('data-layer-header="cone"');
  });

  it('shows the Stretch parameters when Stretch is selected in the Effect Stack', () => {
    const markup = renderPostprocessPanelWithLayerSelected('stretch');

    expect(markup).toContain('data-stretch-settings');
    for (const label of ['Stretch', 'Scan Position', 'Band Height', 'Height Variance', 'Variation', 'Seed', 'Glow Intensity']) {
      expect(markup).toContain(label);
    }
    // The Effect Stack is the only entry: no Edit Layer selector and no Postprocess master switch.
    expect(markup).not.toContain('Edit Layer');
    expect(markup).not.toContain('data-postprocess-master-toggle');
    // The header names the selected layer and owns its ON/OFF, like the Effect Stack row.
    expect(markup).toContain('data-layer-header="stretch"');
    expect(markup).toMatch(/<button[^>]*role="switch"[^>]*aria-label="Stretch"/);
    // The hidden Datamosh panel's option switches are not layer switches.
    const switches = (markup.match(/<button[^>]*role="switch"[^>]*>/g) ?? [])
      .filter(tag => !/aria-label="(Freeze|Color Drift)"/.test(tag));
    expect(switches).toHaveLength(2); // layer + Glow
  });

  it('exposes Glass IOR and refinable Chromatic Steps in Optics', () => {
    const initialState = useGradientStore.getInitialState();
    const previousPostprocess = initialState.postprocess;
    const previousEffectPipeline = initialState.effectPipeline;
    initialState.postprocess = {
      ...previousPostprocess,
      effectMode: 'glassV2',
      glassSurfaceType: 'organic',
    };
    initialState.effectPipeline = {
      ...previousEffectPipeline,
      selectedKind: 'glass',
      effectStack: updateEffectStackLayer(previousEffectPipeline.effectStack, 'glass', { enabled: true }),
    };
    let organicMarkup: string;
    let rippleMarkup: string;
    try {
      organicMarkup = renderToStaticMarkup(
        <LanguageProvider>
          <PostprocessPanel />
        </LanguageProvider>,
      );
      initialState.postprocess = { ...initialState.postprocess, glassSurfaceType: 'ripple' };
      rippleMarkup = renderToStaticMarkup(
        <LanguageProvider>
          <PostprocessPanel />
        </LanguageProvider>,
      );
    } finally {
      initialState.postprocess = previousPostprocess;
      initialState.effectPipeline = previousEffectPipeline;
    }

    expect(organicMarkup).toContain('Surface Type');
    expect(organicMarkup).toContain('Organic');
    expect(organicMarkup).toContain('IOR');
    expect(organicMarkup).toContain('Chromatic Steps');
    expect(organicMarkup).toContain('1 keeps the current dispersion samples');
    expect(organicMarkup).not.toContain('value="faceted"');
    expect(rippleMarkup).toContain('Ripple');
    expect(rippleMarkup).toContain('Frequency');
    expect(rippleMarkup).toContain('Depth');
    expect(rippleMarkup).toContain('Animation Speed');
    expect(rippleMarkup).toContain('complete Ripple cycles run in one Animation loop');
    expect(rippleMarkup).toContain('lenticular ridge');
  });

  it.each([
    ['flow', ['Complexity', 'Caustics'], ['Thickness', 'Iridescence', 'Noise Distortion']],
    ['slab', ['Thickness', 'Caustics'], ['Complexity', 'Iridescence', 'Noise Distortion']],
    ['fluted', ['Scale'], ['Caustics', 'Thickness', 'Iridescence']],
    ['liquid', ['Iridescence', 'Caustics'], ['Complexity', 'Thickness']],
    ['sheets', ['Thickness', 'Seed'], ['Complexity', 'Caustics', 'Iridescence', 'Noise Distortion']],
    ['cellophane', ['Iridescence', 'Seed'], ['Complexity', 'Caustics', 'Thickness', 'Noise Distortion']],
  ] as const)('shows only the controls the %s Glass surface uses', (surface, shown, hidden) => {
    const initialState = useGradientStore.getInitialState();
    const { postprocess, effectPipeline } = initialState;
    initialState.postprocess = { ...postprocess, effectMode: 'glassV2', glassSurfaceType: surface };
    initialState.effectPipeline = {
      ...effectPipeline,
      selectedKind: 'glass',
      effectStack: updateEffectStackLayer(effectPipeline.effectStack, 'glass', { enabled: true }),
    };
    let markup: string;
    try {
      markup = renderToStaticMarkup(<LanguageProvider><PostprocessPanel /></LanguageProvider>);
    } finally {
      Object.assign(initialState, { postprocess, effectPipeline });
    }
    // Look only at the Surface and Optics groups; the Motion group starts closed.
    const start = markup.indexOf('Surface Type');
    const glass = markup.slice(start, markup.indexOf('Transmission Tint', start));
    expect(start).toBeGreaterThan(-1);
    for (const label of shown) expect(glass, label).toContain(`>${label}<`);
    for (const label of hidden) expect(glass, label).not.toContain(`>${label}<`);
  });

  it('exposes Faceted as a static GlassTile pattern with planar surface controls', () => {
    const initialState = useGradientStore.getInitialState();
    const previousPostprocess = initialState.postprocess;
    const previousEffectPipeline = initialState.effectPipeline;
    initialState.postprocess = {
      ...previousPostprocess,
      effectMode: 'glassTile',
      glassTilePattern: 'faceted',
    };
    initialState.effectPipeline = {
      ...previousEffectPipeline,
      selectedKind: 'glassTile',
      effectStack: updateEffectStackLayer(previousEffectPipeline.effectStack, 'glassTile', { enabled: true }),
    };

    let markup: string;
    try {
      markup = renderToStaticMarkup(
        <LanguageProvider>
          <PostprocessPanel />
        </LanguageProvider>,
      );
    } finally {
      initialState.postprocess = previousPostprocess;
      initialState.effectPipeline = previousEffectPipeline;
    }

    expect(markup).toContain('Pattern');
    expect(markup).toContain('Faceted');
    expect(markup).toContain('Facet Density');
    expect(markup).toContain('Facet Depth');
    expect(markup).toContain('continuous shared-vertex triangular surface');
    expect(markup).not.toContain('Tile Size');
    expect(markup).not.toContain('Bevel');
    expect(markup).not.toContain('Surface Height');
    expect(markup).not.toContain('Curvature');
    expect(markup).not.toContain('Detail Scale');
  });
});

describe('PostprocessPanel layer names', () => {
  beforeEach(() => {
    useGradientStore.setState(useGradientStore.getInitialState(), true);
  });

  it('names the layer header as in the Effect Stack in Japanese too', () => {
    vi.stubGlobal('window', {
      localStorage: { getItem: () => 'ja', setItem: () => {} },
      navigator: { language: 'ja' },
    });
    try {
      const markup = renderPostprocessPanelWithLayerSelected('texture');
      expect(markup).toMatch(/<h2[^>]*>Texture<\/h2>/);
      expect(markup).toMatch(/<button[^>]*role="switch"[^>]*aria-label="Texture"/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
