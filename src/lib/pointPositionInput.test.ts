import { describe, expect, it } from 'vitest';
import { applyPositionPatch, moveSelectedPoints, positionFromInput, positionToInput } from './pointPositionInput';

describe('point position input', () => {
  it('shows percent from the top left and returns to the bottom-left origin', () => {
    expect(positionToInput([0.25, 1])).toEqual([25, 0]);
    expect(positionFromInput([25, 0], [30, 10])).toEqual([0.3, 0.9]);
  });

  it('moves a point down when the input is dragged down', () => {
    const shown = positionToInput([0.5, 0.5]);
    const [, y] = positionFromInput(shown, [shown[0], shown[1] + 8]);
    expect(y).toBeCloseTo(0.42);
  });

  it('reports only the axis that changed', () => {
    const point: [number, number] = [1 / 3, 2 / 3];
    const shown = positionToInput(point);
    const patch = positionFromInput(shown, [40, shown[1]]);
    expect(patch).toEqual([0.4, undefined]);
    expect(applyPositionPatch(point, patch)).toEqual([0.4, 2 / 3]);
  });

  it('ignores values that are not numbers', () => {
    expect(positionFromInput([10, 20], [Number.NaN, 20])).toEqual([undefined, undefined]);
  });

  it('moves every selected point together and stops at the canvas edge', () => {
    const points = [{ x: 0.2, y: 0.5 }, { x: 0.7, y: 0.5 }, { x: 0.1, y: 0.1 }];
    const moved = moveSelectedPoints(points, [0, 1], points[0], [0.9, undefined]);
    expect(moved[0].x).toBeCloseTo(0.5);
    expect(moved[1].x).toBeCloseTo(1);
    expect(moved[2]).toBe(points[2]);
  });
});
