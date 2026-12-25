import { describe, expect, it } from 'vitest';
import { buildSignedDistanceField } from './contourField';

describe('outline distance', () => {
  it('is signed, in fractions of the width, and accurate for a disc', () => {
    const size = 128;
    const radius = 40;
    const at = (x: number, y: number) => Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
    const alpha = Uint8Array.from({ length: size * size }, (_, i) => (at(i % size, Math.floor(i / size)) < radius ? 255 : 0));
    const field = buildSignedDistanceField(alpha, size, size)!;
    for (const x of [8, 20, 30, 40, 100, 118]) {
      expect(Math.abs(field[64 * size + x] * size - (at(x, 64) - radius))).toBeLessThan(1);
    }
  });

  it('has no outline for an empty or full mask', () => {
    expect(buildSignedDistanceField(new Uint8Array(16), 4, 4)).toBeNull();
    expect(buildSignedDistanceField(new Uint8Array(16).fill(255), 4, 4)).toBeNull();
  });
});
