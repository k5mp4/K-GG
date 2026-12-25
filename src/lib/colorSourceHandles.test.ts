import { expect, it } from 'vitest';
import {
  arcHalfAngle, dragSourceArm, dragSourceHandle, HANDLE_ENTER, HANDLE_LEAVE, polar,
  regularizeArms, resolveSourceHandle, sourceSector, type SourceHandle, type SourceShape,
} from './colorSourceHandles';
import { point } from './freeform';

const SIZE = 400;
const shape: SourceShape = { ...point(0.5, 0.5, '#ffffff'), radius: 0.5 };
const ring = shape.radius * SIZE;
const at = (angle: number, distance = ring, source = shape) => resolveSourceHandle(source, SIZE, polar(angle, distance), null);

it('offers rotation in the middle of a quadrant, softness at the arc ends and radius beside it', () => {
  const half = arcHalfAngle(shape, 0);
  expect(at(45)).toEqual({ kind: 'arc', sector: 0 });
  expect(at(135)).toEqual({ kind: 'arc', sector: 1 });
  expect(at(45 + half)).toEqual({ kind: 'arcEnd', sector: 0, side: 1 });
  expect(at(45 - half)).toEqual({ kind: 'arcEnd', sector: 0, side: -1 });
  expect(at(2)).toEqual({ kind: 'ring', sector: 0 });
  expect(at(0, ring * 0.45)).toEqual({ kind: 'arm', index: 0 });
  expect(at(45, ring * 0.6)).toBeNull();
});

it('keeps a hovered handle longer than it takes to catch it', () => {
  const between = polar(45, ring + (HANDLE_ENTER + HANDLE_LEAVE) / 2);
  const arc: SourceHandle = { kind: 'arc', sector: 0 };
  expect(resolveSourceHandle(shape, SIZE, between, null)).toBeNull();
  expect(resolveSourceHandle(shape, SIZE, between, arc)).toEqual(arc);
  // Crossing an arm slightly does not make the arc jump to the next quadrant.
  expect(resolveSourceHandle(shape, SIZE, polar(94, ring), arc)).toMatchObject({ sector: 0 });
  expect(resolveSourceHandle(shape, SIZE, polar(105, ring), arc)).toMatchObject({ sector: 1 });
});

it('keeps hit areas constant on screen at any zoom', () => {
  const near = polar(45, ring + 20);
  expect(resolveSourceHandle(shape, SIZE, near, null, 1)).toBeNull();
  expect(resolveSourceHandle(shape, SIZE, near, null, 2)).toMatchObject({ kind: 'arc' }); // 50 % zoom
});

it('changes nothing at the start of any drag, wherever the handle is grabbed', () => {
  const irregular: SourceShape = {
    ...shape, rotation: 33, softness: 0.7, armMode: 'uniform',
    arms: [{ angle: -5, length: 0.3 }, { angle: 80, length: 1.2 }, { angle: 200, length: 0.6 }, { angle: 262, length: 0.9 }],
  };
  const grabbed = polar(70, ring - 9);
  const handles: SourceHandle[] = [
    { kind: 'ring', sector: 0 }, { kind: 'arc', sector: 1 },
    { kind: 'arcEnd', sector: 1, side: -1 }, { kind: 'arm', index: 1 },
  ];
  for (const handle of handles) {
    for (const [key, value] of Object.entries(dragSourceHandle(irregular, handle, SIZE, grabbed, grabbed))) {
      if (key === 'arms') {
        (value as SourceShape['arms']).forEach((arm, i) => {
          expect(arm.angle).toBeCloseTo(irregular.arms[i].angle);
          expect(arm.length).toBeCloseTo(irregular.arms[i].length);
        });
      } else expect(value).toBeCloseTo(irregular[key as 'radius']);
    }
  }
});

it('moves both arc ends symmetrically and limits the softness', () => {
  const handle = { kind: 'arcEnd', sector: 0, side: 1 } as const;
  const start = 45 + arcHalfAngle(shape, 0);
  const next = { ...shape, ...dragSourceHandle(shape, handle, SIZE, polar(start, ring), polar(start + 8, ring)) };
  expect(arcHalfAngle(next, 0)).toBeCloseTo(arcHalfAngle(shape, 0) + 8);
  expect(sourceSector(next, 0).middle).toBe(45);
  expect(dragSourceHandle(shape, handle, SIZE, polar(start, ring), polar(start + 60, ring)).softness).toBe(1);
});

it('snaps rotation with Shift and stays continuous across 180 degrees', () => {
  const arc = { kind: 'arc', sector: 0 } as const;
  expect(dragSourceHandle(shape, arc, SIZE, polar(45, ring), polar(68, ring), { constrain: true }).rotation).toBe(30);
  expect(dragSourceHandle({ ...shape, rotation: 170 }, arc, SIZE, polar(170, ring), polar(-170, ring)).rotation).toBeCloseTo(-170);
});

it('links arms by mode, and Alt releases the link for one drag', () => {
  const lengths = (arms: SourceShape['arms']) => arms.map(a => Number(a.length.toFixed(4)));
  expect(lengths(dragSourceArm({ ...shape, armMode: 'uniform' }, 1, 30, 1))).toEqual([1, 1, 1, 1]);
  expect(lengths(dragSourceArm({ ...shape, armMode: 'ellipse' }, 1, 30, 1))).toEqual([0.45, 1, 0.45, 1]);
  const arms = dragSourceArm({ ...shape, armMode: 'asymmetric' }, 1, 30, 1);
  expect(lengths(arms)).toEqual([0.45, 1, 0.45, 0.45]);
  expect(arms.map(a => a.angle)).toEqual([-60, 30, 120, 210]);
  expect(dragSourceArm(shape, 1, 30, 1)[0]).toEqual(shape.arms[0]);
  const tip = polar(0, ring * 0.45);
  const drag = (independent: boolean) =>
    dragSourceHandle({ ...shape, armMode: 'uniform' }, { kind: 'arm', index: 0 }, SIZE, tip, [tip[0] * 2, 0], { independent }).arms!;
  expect(lengths(drag(false))).toEqual([0.9, 0.9, 0.9, 0.9]);
  expect(lengths(drag(true))).toEqual([0.9, 0.45, 0.45, 0.45]);
});

it('applies the form of a link mode when the mode is chosen', () => {
  const uneven = { ...shape, arms: [10, 100, 170, 280].map((angle, i) => ({ angle, length: 0.2 + i * 0.2 })) };
  expect(regularizeArms(uneven, 'uniform').map(a => a.length)).toEqual([0.5, 0.5, 0.5, 0.5]);
  expect(regularizeArms(uneven, 'ellipse').map(a => a.angle)).toEqual([10, 100, 190, 280]);
  expect(regularizeArms(uneven, 'free')).toBe(uneven.arms);
});
