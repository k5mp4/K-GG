import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { point } from '../lib/freeform';
import { useGradientStore } from '../store/gradientStore';
import { FreeformRampTrack } from './FreeformRampTrack';

function renderTrack() {
  return renderToStaticMarkup(
    <LanguageProvider>
      <FreeformRampTrack inset={8} />
    </LanguageProvider>,
  );
}

describe('FreeformRampTrack', () => {
  beforeEach(() => {
    useGradientStore.setState(useGradientStore.getInitialState(), true);
  });

  it('keeps close Freeform points on a single vertically centered row without a ramp position slider', () => {
    const initial = useGradientStore.getInitialState();
    const prevGradient = initial.gradient;
    const prevSelection = initial.selectedGradientAnchors;
    initial.gradient = {
      ...prevGradient,
      gradientType: 'freeform',
      freeform: [
        point(0.2, 0.2, '#ff0000', 0.5),
        point(0.4, 0.4, '#00ff00', 0.51),
        point(0.6, 0.6, '#0000ff', 0.52),
      ],
    };
    initial.selectedGradientAnchors = [0];
    try {
      const markup = renderTrack();
      expect(markup).toContain('role="slider"');
      expect(markup).toContain('top-1/2 -translate-x-1/2 -translate-y-1/2');
      // No multi-lane vertical offset (top: 21px etc.)
      expect(markup).not.toMatch(/top:\d+px/);
      // Ramp position Tweeq slider is removed
      expect(markup).not.toContain('Ramp position');
      expect(markup).not.toContain('ランプ位置');
    } finally {
      initial.gradient = prevGradient;
      initial.selectedGradientAnchors = prevSelection;
    }
  });
});
