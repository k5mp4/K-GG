import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { useGradientStore } from '../store/gradientStore';
import { PostprocessStackPanel } from './PostprocessStackPanel';
import { EffectStackPanelView } from './EffectStackPanelView';
import { buildEffectStackView } from '../features/effectStack/effectStackView';
import { STORE_DEFAULTS } from '../store/documentModel';
import { EFFECT_STACK_LABELS, effectDescriptionKey } from '../features/effectStack/effectStackLabels';
import { setEffectStackGenreClosed } from '../features/effectStack/effectStackGenreFolds';
import { BASIC_EFFECT_STACK_KINDS, EFFECT_STACK_GENRES } from '../features/effectStack/effectStackGenres';
import { EFFECT_STACK_KINDS } from '../lib/effectPipeline';
import { toggleEffectStackLayer } from '../features/effectStack/effectStackController';
import { enMessages, jaMessages } from '../i18n/messages';

const noopActions = { select: () => {}, toggle: () => {}, move: () => {}, remove: () => {}, randomize: () => {}, prefetch: () => {} };

describe('Effect Stack genres', () => {
  const markup = (keptKinds: (keyof typeof EFFECT_STACK_LABELS)[] = [], variant: 'column' | 'rail' = 'column') => renderToStaticMarkup(
    <LanguageProvider>
      <EffectStackPanelView
        variant={variant}
        view={buildEffectStackView({
          effectPipeline: STORE_DEFAULTS.effectPipeline,
          normalMapEnabled: false,
          imageGradientEnabled: false,
          programStatus: {},
          soloSnapshot: null,
          keptKinds,
          randomizing: false,
          previousOrder: [],
        })}
        actions={noopActions}
      />
    </LanguageProvider>,
  );
  const titles = (html: string) => [...html.matchAll(/effect-stack-row__title">([^<]+)</g)].map(match => match[1]);
  const split = (html: string) => html.split('data-effect-stack-genres');

  it('puts every layer in the basic ones or in exactly one genre', () => {
    expect([...BASIC_EFFECT_STACK_KINDS, ...EFFECT_STACK_GENRES.flatMap(genre => genre.kinds)].sort()).toEqual([...EFFECT_STACK_KINDS].sort());
  });

  it('starts with only the basic layers in the apply order and the others under their genre', () => {
    const [order, genres] = split(markup());
    expect(titles(order)).toEqual(['Noise', 'Slit', 'Diffuse']);
    expect(titles(genres)).toEqual(EFFECT_STACK_GENRES.flatMap(genre => genre.kinds.map(kind => EFFECT_STACK_LABELS[kind])));
    expect(genres).toContain('role="list" aria-label="Mirror &amp; Cells"');
    expect(genres).toContain('aria-label="Add Mirror to the apply order"');
    expect(genres).not.toContain('role="switch"');
  });

  it('lists a used layer in the apply order only', () => {
    const [order, genres] = split(markup(['mirror']));
    expect(titles(order)).toEqual(['Noise', 'Slit', 'Mirror', 'Diffuse']);
    expect(titles(genres)).not.toContain('Mirror');
    expect(order).toContain('aria-label="Turn off Mirror and return it to its genre"');
    expect(order).not.toContain('aria-label="Turn off Noise');
  });

  it('hides the layers of a closed genre, except in the rail', () => {
    setEffectStackGenreClosed('repeat', true);
    try {
      expect(titles(markup())).not.toContain('Voronoi');
      expect(titles(markup())).toContain('Glass');
      expect(markup([], 'rail')).toContain('aria-label="Voronoi: Off"');
    } finally {
      setEffectStackGenreClosed('repeat', false);
    }
  });
});

describe('PostprocessStackPanel Cone layer', () => {
  beforeEach(() => {
    useGradientStore.setState(useGradientStore.getInitialState(), true);
  });

  it('shows the Cone layer as a normal draggable Effect Stack layer labeled 3D', async () => {
    toggleEffectStackLayer('cone', true);
    await Promise.resolve(); // The view follows the document in a microtask.
    const markup = renderToStaticMarkup(
      <LanguageProvider>
        <PostprocessStackPanel />
      </LanguageProvider>,
    );

    expect(markup).toContain('data-effect-stack-panel');
    expect(markup).toContain('aria-label="Drag 3D"');
    expect(markup).not.toContain('aria-label="Drag Cone"');
    expect(markup).not.toContain('data-effect-stack-output-stage="cone"');
    expect(markup).not.toContain('Cone output');
  });

  it('does not show category chips', () => {
    const markup = renderToStaticMarkup(
      <LanguageProvider>
        <PostprocessStackPanel />
      </LanguageProvider>,
    );
    // Texture is now a layer row, so only the retired category names are checked.
    expect(markup).not.toMatch(/>(Transform|Structure)</);
  });
});

describe('Effect Stack window layout', () => {
  it('keeps the header fixed and scrolls the rows inside the window', () => {
    const view = buildEffectStackView({
      effectPipeline: STORE_DEFAULTS.effectPipeline,
      normalMapEnabled: false,
      imageGradientEnabled: false,
      programStatus: {},
      soloSnapshot: null,
      randomizing: false,
      previousOrder: [],
    });
    const markup = renderToStaticMarkup(
      <LanguageProvider>
        <EffectStackPanelView view={view} actions={noopActions} variant="window" />
      </LanguageProvider>,
    );
    expect(markup).toContain('h-screen');
    expect(markup).toMatch(/id="kgg-effect-stack-content"[^>]*effect-stack-order scrollbar-thin/);
    expect(markup).toMatch(/data-effect-stack-genres[^>]*effect-stack-genres scrollbar-thin/);
  });
});

describe('Effect Stack terminology', () => {
  const view = (overrides: Partial<Parameters<typeof buildEffectStackView>[0]> = {}) => buildEffectStackView({
    effectPipeline: STORE_DEFAULTS.effectPipeline,
    normalMapEnabled: false,
    imageGradientEnabled: false,
    programStatus: {},
    soloSnapshot: null,
    randomizing: false,
    previousOrder: [],
    ...overrides,
  });

  it('takes the status of a pattern Noise from the Generator, which draws it', () => {
    const effectPipeline = {
      ...STORE_DEFAULTS.effectPipeline,
      effectStack: STORE_DEFAULTS.effectPipeline.effectStack.map(layer => ({ ...layer, enabled: layer.kind === 'noise' || layer.kind === 'diffuse' })),
    };
    const status = (noiseIsPattern: boolean) => Object.fromEntries(
      view({ effectPipeline, noiseIsPattern, programStatus: { generator: 'ready' } }).layers.map(layer => [layer.kind, layer.status.labelKey]),
    );
    expect(status(true)).toMatchObject({ noise: 'stack.status.applied', diffuse: 'stack.status.applied' });
    expect(status(false)).toMatchObject({ noise: 'stack.status.preparing' });
  });

  it('shows the on/off state only in the switch, not as a status word', () => {
    const allReady = view({ programStatus: Object.fromEntries(['stackCore', 'noiseStack', 'glassV2', 'glassTile', 'datamosh', 'texture', 'distortChroma', 'ice', 'threeD', 'stretch'].map(key => [key, 'ready'])) });
    const markup = renderToStaticMarkup(
      <LanguageProvider>
        <EffectStackPanelView view={allReady} actions={noopActions} />
      </LanguageProvider>,
    );
    expect(allReady.layers.some(layer => layer.status.notice)).toBe(false);
    expect(markup).not.toContain('effect-stack-row__status');
    expect(markup).toContain('role="switch"');
  });

  it('keeps a status word for states the switch cannot show', () => {
    const pipeline = {
      ...STORE_DEFAULTS.effectPipeline,
      effectStack: STORE_DEFAULTS.effectPipeline.effectStack.map(layer => layer.kind === 'glass' ? { ...layer, enabled: true } : layer),
    };
    const markup = renderToStaticMarkup(
      <LanguageProvider>
        <EffectStackPanelView view={view({ effectPipeline: pipeline })} actions={noopActions} />
      </LanguageProvider>,
    );
    const glassView = view({ effectPipeline: pipeline });
    expect(glassView.layers.find(layer => layer.kind === 'glass')?.status.notice).toBe(true);
    expect(markup.match(/effect-stack-row__status/g)?.length).toBe(glassView.layers.filter(layer => layer.status.notice).length);
    expect(markup).toContain('Preparing…');
  });

  it('does not show the developer Stack V2 label in the browser header', () => {
    const markup = renderToStaticMarkup(
      <LanguageProvider>
        <EffectStackPanelView view={view()} actions={noopActions} />
      </LanguageProvider>,
    );
    expect(markup).not.toContain('Stack V2');
  });
});

describe('Effect Stack accessibility', () => {
  const markup = () => renderToStaticMarkup(
    <LanguageProvider>
      <EffectStackPanelView
        view={buildEffectStackView({
          effectPipeline: {
            ...STORE_DEFAULTS.effectPipeline,
            selectedKind: 'glass',
            effectStack: STORE_DEFAULTS.effectPipeline.effectStack.map(layer => layer.kind === 'glass' ? { ...layer, enabled: true } : layer),
          },
          normalMapEnabled: false,
          imageGradientEnabled: false,
          programStatus: {},
          soloSnapshot: null,
          randomizing: false,
          previousOrder: [],
        })}
        actions={noopActions}
      />
    </LanguageProvider>,
  );

  it('names every switch and solo button after its layer', () => {
    const html = markup();
    expect(html).toMatch(/role="switch"[^>]*aria-label="Enable Glass"/);
    expect(html).toContain('aria-label="Solo Glass"');
    expect(html).not.toMatch(/role="switch"[^>]*aria-label="(Enabled|Disabled)"/);
  });

  it('exposes the rows as a list that states the apply order, with one row in the Tab order', () => {
    const html = markup();
    expect(html).toContain('role="list" aria-label="Effect Stack layers, applied from top to bottom"');
    expect(html.match(/class="effect-stack-row__select" tabindex="0"/g)?.length).toBe(1);
    expect(html).toMatch(/class="effect-stack-row__select" tabindex="0" aria-current="true"/);
    expect(html).not.toContain('Applied from top to bottom');
  });
});

describe('Effect Stack row switch', () => {
  it('names the layer, exposes the state and keeps a small ON/OFF text on the row switch', () => {
    const html = renderToStaticMarkup(
      <LanguageProvider>
        <EffectStackPanelView
          view={buildEffectStackView({
            effectPipeline: STORE_DEFAULTS.effectPipeline,
            normalMapEnabled: false,
            imageGradientEnabled: false,
            programStatus: {},
            soloSnapshot: null,
            randomizing: false,
            previousOrder: [],
          })}
          actions={noopActions}
        />
      </LanguageProvider>,
    );
    expect(html).toMatch(/role="switch" aria-checked="false" aria-label="Enable Noise"[^]*?text-\[7px\][^>]*>Off</);
  });
});

describe('Effect Stack rail detail card', () => {
  it('has a short role description for every layer in both languages', () => {
    for (const kind of Object.keys(EFFECT_STACK_LABELS) as (keyof typeof EFFECT_STACK_LABELS)[]) {
      const key = effectDescriptionKey(kind);
      for (const messages of [enMessages, jaMessages]) {
        const text = (messages as Record<string, string>)[key];
        expect(text, `${key}`).toBeTruthy();
        // Two sentences, short enough for three lines in the card.
        expect(text.split(/[.。](?:\s|$)/).filter(Boolean).length, `${key}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('describes each rail icon to assistive technology instead of a native tooltip', () => {
    const html = renderToStaticMarkup(
      <LanguageProvider>
        <EffectStackPanelView
          variant="rail"
          view={buildEffectStackView({
            effectPipeline: STORE_DEFAULTS.effectPipeline,
            normalMapEnabled: false,
            imageGradientEnabled: false,
            programStatus: {},
            soloSnapshot: null,
            randomizing: false,
            previousOrder: [],
          })}
          actions={noopActions}
        />
      </LanguageProvider>,
    );
    expect(html).toContain('aria-description="Warps the image coordinates');
    expect(html).not.toMatch(/class="effect-stack-rail-row"[^>]*title=/);
  });
});