import { expect, it } from 'vitest';
import { enclosedAnchors } from '../lib/gradientSelection';

it('selects owners once, including tips on the edge and reverse drags', () => {
  const points = [
    { x: 10, y: 20, index: 0 },
    { x: 15, y: 20, index: 0 },
    { x: 30, y: 25, index: 1 },
    { x: 31, y: 25, index: 2 },
  ];
  expect(enclosedAnchors(points, 30, 25, 10, 15, [])).toEqual([0, 1]);
  expect(enclosedAnchors(points, 14, 18, 16, 22, [2])).toEqual([2, 0]);
  expect(enclosedAnchors(points, 0, 0, 2, 2, [])).toEqual([]);
});
