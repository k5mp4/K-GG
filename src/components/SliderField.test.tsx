import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { SliderField } from './SliderField';

const render = (value: number) => renderToStaticMarkup(
  <LanguageProvider>
    <SliderField label="Offset" value={value} min={-10} max={10} step={1} onChange={() => {}} />
  </LanguageProvider>,
);

describe('SliderField', () => {
  it('marks a value left of the origin so the grain gathers at its end', () => {
    expect(render(-4)).toContain('data-bar-side="left"');
    expect(render(0)).not.toContain('data-bar-side');
    expect(render(4)).not.toContain('data-bar-side');
  });
});
