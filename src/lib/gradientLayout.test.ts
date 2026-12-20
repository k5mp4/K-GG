import { expect, it } from 'vitest';
import { normalizeMeshGradientConfig, type Vec2Tuple } from '../types/gradient';
import { arrangePoints, editMeshPoints } from './gradientLayout';

const points: Vec2Tuple[] = [
  [0, 0],
  [0.9, 0.2],
  [1, 0.4],
  [0.7, 0.6],
];
it('spaces by coordinate while retaining point order and unrelated vertices', () => {
  expect(arrangePoints(points, [2, 0, 1], 0, 'space')).toEqual([
    [0, 0],
    [0.5, 0.2],
    [1, 0.4],
    [0.7, 0.6],
  ]);
  expect(points[1]).toEqual([0.9, 0.2]);
});
it('centers or reflects only the chosen axis', () => {
  expect(arrangePoints(points, [0, 2], 1, 'align')).toEqual([
    [0, 0.2],
    [0.9, 0.2],
    [1, 0.2],
    [0.7, 0.6],
  ]);
  expect(arrangePoints(points, [0, 2], 0, 'flip')).toEqual([
    [1, 0],
    [0.9, 0.2],
    [0, 0.4],
    [0.7, 0.6],
  ]);
});
it('moves incident handles with their vertex and straightens only selected ends', () => {
  const mesh = normalizeMeshGradientConfig(undefined);
  mesh.edgeHandles.horizontal[0][0] = [
    [0.1, 0.1],
    [0.8, 0.2],
  ];
  const next = mesh.points.slice();
  next[0] = [0.25, 0.25];
  const moved = editMeshPoints(mesh, next);
  expect(moved.edgeHandles.horizontal[0][0]).toEqual([
    [0.35, 0.35],
    [0.8, 0.2],
  ]);
  expect(moved.edgeHandles.vertical[0][0][0][0]).toBe(0.25);
  const reset = editMeshPoints(moved, next, [0]);
  expect(reset.edgeHandles.horizontal[0][0][0][0]).toBeCloseTo(0.5);
  expect(reset.edgeHandles.horizontal[0][0][1]).toEqual([0.8, 0.2]);
});
