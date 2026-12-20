import { expect, it } from 'vitest';
import { normalizeMeshGradientConfig, type Vec2Tuple } from '../types/gradient';
import { arrangePoints, editMeshPoints, selectionTransform, smoothMesh } from './gradientLayout';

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

it('rotates in pixels on a wide canvas and preserves unrelated points', () => {
  const pts: Vec2Tuple[] = [
    [0.25, 0.5],
    [0.75, 0.5],
    [0.1, 0.2],
  ];
  const rotate = selectionTransform(pts, [0, 1], 2, 90, 1);
  const next = pts.map(rotate);
  expect(next[0][0]).toBeCloseTo(0.5);
  expect(next[0][1]).toBeCloseTo(1);
  expect(next[1][1]).toBeCloseTo(0);
  expect(next[2]).toBe(pts[2]);
  expect(rotate([0.25, 0.7], 0)[0]).toBeCloseTo(0.6);
});
it('scales mesh tips around the selected bounds', () => {
  const mesh = normalizeMeshGradientConfig(undefined);
  const move = selectionTransform(mesh.points, [0, 1], 1, 0, 0.5);
  const result = editMeshPoints(mesh, mesh.points.map(move), [], move);
  expect(result.points[0]).toEqual([0.25, 0]);
  expect(result.edgeHandles.horizontal[0][0][0][0]).toBeCloseTo(0.25 + 1 / 6);
  expect(result.edgeHandles.vertical[0][0][1]).toEqual(mesh.edgeHandles.vertical[0][0][1]);
});
it('smooths only the selected knot while preserving its position', () => {
  const mesh = normalizeMeshGradientConfig({ rows: 3, columns: 3 });
  mesh.points[4] = [0.4, 0.7];
  const result = smoothMesh(mesh, [4]);
  expect(result.points).toEqual(mesh.points);
  const row = result.edgeHandles.horizontal[1];
  expect(row[0][1][0] + row[1][0][0]).toBeCloseTo(0.8);
  expect(row[0][1][1]).toBeCloseTo(0.7);
  expect(row[0][0]).toEqual(mesh.edgeHandles.horizontal[1][0][0]);
  expect(mesh.edgeHandles.horizontal[1][0][1]).not.toEqual(row[0][1]);
});
