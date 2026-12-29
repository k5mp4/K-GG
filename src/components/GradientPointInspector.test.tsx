import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { useGradientStore } from '../store/gradientStore';
import type { GradientType } from '../types/gradient';
import { GradientPointInspector } from './GradientPointInspector';

function render(gradientType: GradientType, selection: number[]) {
  const state = useGradientStore.getInitialState();
  const { gradient, selectedGradientAnchors } = state;
  state.gradient = { ...gradient, gradientType, mesh: undefined };
  state.selectedGradientAnchors = selection;
  try {
    return renderToStaticMarkup(
      <LanguageProvider>
        <GradientPointInspector />
      </LanguageProvider>,
    );
  } finally {
    state.gradient = gradient;
    state.selectedGradientAnchors = selectedGradientAnchors;
  }
}

it('keeps Freeform controls on the canvas', () => {
  expect(render('freeform', [0])).toMatch(/^<div inert="">/);
});

it('offers four anchors and protects multiple selections from coordinate edits', () => {
  const html = render('fourcolor', [0, 2]);
  expect(html.match(/aria-pressed=/g)).toHaveLength(4);
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
  expect(html).not.toContain('data-tq-component="input-translate"');
});

it('edits a Bezier anchor and its control point with one position input each', () => {
  const html = render('bezier', [1]);
  expect(html.match(/data-tq-component="input-translate"/g)).toHaveLength(2);
  expect(html.match(/data-tq-vector-index=/g)).toHaveLength(4);
});

it('keeps keyframe controls for each axis', () => {
  expect(render('linear', [0]).match(/<select/g)).toHaveLength(2);
});

it('orders mesh rows from the top and ignores stale selections', () => {
  const html = render('mesh', [100]);
  expect(html.indexOf('>3</button>')).toBeGreaterThan(0);
  expect(html.indexOf('>3</button>')).toBeLessThan(html.indexOf('>1</button>'));
  expect(html).not.toContain('data-tq-component="input-translate"');
});
