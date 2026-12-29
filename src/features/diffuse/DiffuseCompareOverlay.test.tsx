import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ enabled: false, split: 0.25, setSplit: () => {}, setTarget: () => {} }));
vi.mock('./diffuseCompareStore', () => ({
  useDiffuseCompareStore: (select: (value: typeof state) => unknown) => select(state),
}));

import { DiffuseCompareDivider, DiffuseCompareOverlay } from './DiffuseCompareOverlay';

const markup = () => renderToStaticMarkup(<><DiffuseCompareOverlay width={80} height={80} /><DiffuseCompareDivider /></>);

describe('Diffuse comparison overlay', () => {
  it('renders nothing while the comparison is off', () => {
    state.enabled = false;
    expect(markup()).toBe('');
  });

  it('clips the reference at the divider and labels both sides', () => {
    state.enabled = true;
    const html = markup();
    expect(html).toContain('clip-path:inset(0 75% 0 0)');
    expect(html).toContain('Noise Linked');
    expect(html).toContain('Current');
    expect(html).toContain('aria-valuenow="25"');
  });
});
