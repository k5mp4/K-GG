import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { ColorPicker } from './ColorPicker';

it('offers a native color swatch and the same editable HEX value', () => {
  const html = renderToStaticMarkup(
    <LanguageProvider>
      <ColorPicker color="#00adcf" onChange={() => {}} />
    </LanguageProvider>,
  );
  expect(html).toContain('type="color"');
  expect(html).toContain('value="#00adcf"');
  expect(html).toContain('value="#00ADCF"');
  expect(html).toContain('data-tq-component="input-color-pad"');
  expect(html).not.toContain('hidden=""');
  expect(html).toContain('class="k-color-native"');
});
