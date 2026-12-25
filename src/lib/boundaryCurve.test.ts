import { expect, it } from 'vitest';
import {
  boundarySide, boundaryWidth, defaultBoundaryCurve, flattenBoundary, MAX_BOUNDARY_CURVES,
  moveBoundary, normalizeBoundaryCurves, setBoundaryWidth, type BoundaryCurve,
} from './boundaryCurve';
import { freeformField, point } from './freeform';

const straight: BoundaryCurve = {
  points: [[0.5, 0.9], [0.5, 0.6], [0.5, 0.4], [0.5, 0.1]], softness: [0.1, 0.1], strength: 1, extend: true,
};
const side = (curve: BoundaryCurve, x: number, y: number) =>
  boundarySide(flattenBoundary(curve, 100, 100), curve.softness, x, y);

it('gives opposite signs across the curve, zero on it, and covers the whole canvas when extended', () => {
  expect(side(straight, 0.5, 0.5)).toBeCloseTo(0);
  for (const y of [-0.5, 0.05, 0.5, 0.95, 1.5]) {
    expect(Math.abs(side(straight, 0.2, y))).toBeGreaterThan(0.95);
    expect(side(straight, 0.2, y) * side(straight, 0.8, y)).toBeLessThan(-0.9);
  }
});

it.each([
  ['open ends', { ...straight, extend: false }],
  ['a self intersection', { ...straight, extend: false, points: [[0.2, 0.3], [1.1, 0.9], [-0.1, 0.9], [0.8, 0.3]] }],
  ['two branches of different width', { ...straight, extend: false, softness: [0.1, 0.4], points: [[0.2, 0.3], [1.1, 0.9], [-0.1, 0.9], [0.8, 0.3]] }],
] as [string, BoundaryCurve][])('stays continuous around %s', (_, curve) => {
  const step = 1 / 400;
  const vertices = flattenBoundary(curve, 100, 100);
  let largest = 0;
  for (let x = 0; x < 400; x += 1) for (let y = 0; y < 400; y += 7) {
    const a = boundarySide(vertices, curve.softness, x * step, y * step);
    largest = Math.max(largest, Math.abs(boundarySide(vertices, curve.softness, (x + 1) * step, y * step) - a));
  }
  // A jump would be of order 1. The steepest ramp is 1.5 / softness per unit.
  expect(largest).toBeLessThan(0.06);
});

it('separates colors at the curve and leaves the points in place', () => {
  const points = [point(0.2, 0.5, '#ff0000'), point(0.8, 0.5, '#0000ff')].map(p => ({ ...p, radius: 1 }));
  const red = (x: number, edges?: BoundaryCurve[]) => freeformField(points, 100, 100, edges)[(50 * 100 + x) * 4];
  expect(red(40, [straight])).toBeGreaterThan(red(40) + 40);
  expect(red(60, [straight])).toBeLessThan(red(60) - 40);
  // Moving the curve moves the transition although no color point moved.
  const moved = moveBoundary(straight, [0, 1, 2, 3], -0.15, 0);
  expect(red(42, [moved])).toBeLessThan(red(42, [straight]) - 60);
});

it('does not change a field without curves or with zero separation', () => {
  const points = [point(0.2, 0.5, '#ff0000'), point(0.8, 0.4, '#0000ff')];
  expect(freeformField(points, 32, 20, [])).toEqual(freeformField(points, 32, 20));
  expect(freeformField(points, 32, 20, [{ ...straight, strength: 0 }])).toEqual(freeformField(points, 32, 20));
});

it('stays finite when a color point crosses the curve or all control points coincide', () => {
  const collapsed: BoundaryCurve = { ...straight, points: [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]] };
  for (const curve of [collapsed, { ...collapsed, extend: false }]) {
    expect(Number.isFinite(side(curve, 0.5, 0.5))).toBe(true);
    expect(Number.isFinite(side(curve, 0.3, 0.7))).toBe(true);
  }
  const red = (x: number) => freeformField([point(x, 0.5, '#ff0000'), point(0.9, 0.5, '#0000ff')], 40, 40, [straight]);
  let largest = 0;
  for (let x = 0.4; x < 0.6; x += 0.002) {
    const a = red(x), b = red(x + 0.002);
    for (let i = 0; i < a.length; i += 4) largest = Math.max(largest, Math.abs(a[i] - b[i]));
  }
  expect(largest).toBeLessThan(40);
});

it('normalizes unknown input and round-trips valid curves', () => {
  expect(normalizeBoundaryCurves(undefined)).toEqual([]);
  expect(normalizeBoundaryCurves([null, 3])).toEqual([]);
  expect(normalizeBoundaryCurves(Array(9).fill({}))).toHaveLength(MAX_BOUNDARY_CURVES);
  expect(normalizeBoundaryCurves([{ points: [[NaN, 99]], softness: [-1], strength: 5 }])[0])
    .toMatchObject({ points: [[0.42, 2], [0.24, 0.6], [0.76, 0.4], [0.58, 0.08]], softness: [0.004, 0.16], strength: 1, extend: true });
  const curves = [straight, defaultBoundaryCurve(1)];
  expect(normalizeBoundaryCurves(JSON.parse(JSON.stringify(curves)))).toEqual(curves);
});

it('sets the width where its handle is and moves without deforming at the limit', () => {
  const wide = setBoundaryWidth(straight, 0, 0.18, 0.25);
  expect(boundaryWidth(wide, 0.18)).toBeCloseTo(0.25);
  expect(wide.softness[1]).toBe(0.1);
  const moved = moveBoundary(straight, [0, 1, 2, 3], 0, 50);
  expect(moved.points[0][1] - moved.points[3][1]).toBeCloseTo(0.8);
  expect(moved.points[0][1]).toBeCloseTo(2);
});
