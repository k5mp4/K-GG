import { dragArm, emptiestSpot, fourCornerPoints, rampLanes, shiftRampPositions, widestRampGap } from './freeform';
import { expect, it } from 'vitest';
import { sampleFreePoints, freeformField, normalizeFreeform, packPoints, point } from './freeform';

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

it('keeps ramp samples independent of geometry and combines point and ramp alpha', () => {
  const ramp = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 128]);
  const p = { ...point(0.1, 0.2, '#ffffff', 1), opacity: 0.5 };
  expect(sampleFreePoints([p], ramp)[0]).toMatchObject({ color: '#00ff00', opacity: 64 / 255 });
  expect(sampleFreePoints([{ ...p, x: 0.9 }], ramp)[0].color).toBe('#00ff00');
  expect(sampleFreePoints([{ ...p, rampPosition: 0 }], ramp)[0].color).toBe('#ff0000');
});

it('distributes legacy points along the ramp', () => {
  expect(normalizeFreeform([{}, {}, {}]).map((p) => p.rampPosition)).toEqual([0, 0.5, 1]);
});

it('links arm lengths only along the requested axes', () => {
  const p = point(0.5, 0.5, '#ffffff');
  const lengths = (a: typeof p.arms) => a.map((v) => v.length);
  expect(lengths(dragArm({ ...p, armMode: 'uniform' }, 1, 30, 1))).toEqual([1, 1, 1, 1]);
  expect(lengths(dragArm({ ...p, armMode: 'ellipse' }, 1, 30, 1))).toEqual([0.45, 1, 0.45, 1]);
  const arms = dragArm({ ...p, armMode: 'asymmetric' }, 1, 30, 1);
  expect(lengths(arms)).toEqual([0.45, 1, 0.45, 0.45]);
  expect(arms.map((a) => a.angle)).toEqual([-60, 30, 120, 210]);
  expect(dragArm(p, 1, 30, 1)[0]).toEqual(p.arms[0]);
});

it('preserves smooth defaults and supports per-point Gaussian and sharp falloff', () => {
  const a = point(0.2, 0.5, '#ff0000'),
    b = point(0.8, 0.5, '#0000ff');
  const render = (blend?: 'smooth' | 'gaussian' | 'sharp') => freeformField([{ ...a, blend }, b], 21, 21);
  expect(render()).toEqual(render('smooth'));
  const center = (10 * 21 + 10) * 4;
  expect(render('sharp')[center]).toBeLessThan(render()[center]);
  expect(render('gaussian')[center]).not.toBe(render()[center]);
  expect(packPoints([{ ...a, blend: 'unknown' }])[17]).toBe(0);
});

it('places four independent points in legacy ramp order', () => {
  const points = fourCornerPoints([[0, 0], [1, 0], [0, 1], [1, 1]]);
  expect(points.map(p => p.rampPosition)).toEqual([0, 1 / 3, 2 / 3, 1]);
  expect(points[0].arms).not.toBe(points[1].arms);
});

it('moves selected ramp references together and stops at the ramp end', () => {
  const points = [0.2, 0.5, 0.9].map((position) => point(0.5, 0.5, '#ffffff', position));
  const positions = (next: typeof points) => next.map((p) => p.rampPosition);
  expect(positions(shiftRampPositions(points, [0, 1], 0, 0.3))).toEqual([0.3, 0.6, 0.9]);
  expect(positions(shiftRampPositions(points, [0, 1], 0, 0.95))).toEqual([0.7, 1, 0.9]);
  expect(positions(shiftRampPositions(points, [2], 2, -1))).toEqual([0.2, 0.5, 0]);
});

it('adds points in the widest ramp gap and the emptiest canvas area', () => {
  expect(widestRampGap([0, 0.2, 1])).toBe(0.6);
  expect(widestRampGap([0.5, 1])).toBe(0.25);
  const [x, y] = emptiestSpot([{ x: 0.1, y: 0.1 }]);
  expect([x, y]).toEqual([0.9, 0.9]);
});

it('puts neighbouring ramp markers on separate rows', () => {
  expect(rampLanes([0.5, 0.1, 0.52], 2)).toEqual([0, 0, 1]);
});
