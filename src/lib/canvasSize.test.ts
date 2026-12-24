import { expect, it } from 'vitest';
import { normalizeCanvasSize } from './canvasSize';

it('keeps whole pixels within the supported canvas range', () => {
  expect(normalizeCanvasSize([1280.4, 719.6], [1920, 1080])).toEqual([1280, 720]);
  expect(normalizeCanvasSize([-20, 99999], [1920, 1080])).toEqual([1, 15000]);
  expect(normalizeCanvasSize([Number.NaN, 400], [1920, 1080])).toEqual([1920, 400]);
});
