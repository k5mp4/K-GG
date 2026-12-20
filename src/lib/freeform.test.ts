import { expect, it } from 'vitest';
import { freeformField, normalizeFreeform, packPoints, point } from './freeform';

it('bounds imported points and repairs invalid arms', () => {
  const data = normalizeFreeform(Array(15).fill({ x: Infinity, arms: [null], color: 'bad' }));
  expect(data).toHaveLength(12);
  expect(data[0].arms).toHaveLength(4);
  expect(packPoints(data).every(Number.isFinite)).toBe(true);
  expect(normalizeFreeform([])).toHaveLength(4);
});

it('uses bottom-left coordinates and accounts for opacity', () => {
  const a = point(0.5, 0.1, '#ff0000'),
    b = point(0.5, 0.9, '#0000ff');
  const pixels = freeformField([a, b], 1, 5);
  expect(pixels[0]).toBeGreaterThan(pixels[2]);
  expect(pixels[16]).toBeLessThan(pixels[18]);
  expect([...freeformField([{ ...a, opacity: 0.5 }], 1, 1)]).toEqual([255, 0, 0, 128]);
});

it('rotates asymmetric influence with the point', () => {
  const p = point(0.5, 0.5, '#ff0000');
  p.arms[0].length = 1.5;
  const other = point(0.5, 0.5, '#0000ff');
  const pixels = freeformField([p, other], 5, 5);
  expect(pixels[56]).toBeGreaterThan(pixels[40]);
  expect(freeformField([{ ...p, rotation: 90 }, other], 5, 5)[8]).toEqual(pixels[56]);
});
