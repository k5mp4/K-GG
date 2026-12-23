import { describe, expect, it } from 'vitest';
import { DEFAULT_MESH_GRADIENT, defaultEdgeHandles, legacyProjection, normalizeMeshGradientConfig, type MeshGradientConfig, type Vec2Tuple } from '../types/gradient';
import {
  edgesAroundPoints,
  evaluateMeshAt,
  nearestMeshUV,
  rampGuideOccurrences,
  stopPositionFromGuideV,
} from './meshCanvasEditing';

function grid3x3(): MeshGradientConfig {
  const rows = 3;
  const columns = 3;
  const points: Vec2Tuple[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) points.push([col / 2, row / 2]);
  }
  // Pull the center point so the mesh is not the identity mapping.
  points[4] = [0.65, 0.35];
  const edgeHandles = defaultEdgeHandles(points, rows, columns);
  return normalizeMeshGradientConfig({
    rows,
    columns,
    points,
    edgeHandles,
    colorMode: 'ramp',
    ...legacyProjection({ points, edgeHandles, rows, columns }),
  });
}

describe('rampGuideOccurrences / stopPositionFromGuideV', () => {
  it('maps a plain stop one-to-one onto the mesh v axis', () => {
    expect(rampGuideOccurrences(0.3, 1, false)).toEqual([{ v: 0.3, cycle: 0, mirrored: false }]);
    expect(stopPositionFromGuideV(0.62, { cycle: 0, mirrored: false }, 1, false)).toBeCloseTo(0.62);
  });

  it('round-trips every repeat/mirror occurrence back to the stop position', () => {
    for (const [repeat, mirror, position] of [[2, false, 0.4], [3, true, 0.2], [4, true, 0.45]] as const) {
      for (const occurrence of rampGuideOccurrences(position, repeat, mirror)) {
        expect(stopPositionFromGuideV(occurrence.v, occurrence, repeat, mirror)).toBeCloseTo(position, 4);
      }
    }
  });

  it('keeps dragged stops inside the editable ramp range', () => {
    expect(stopPositionFromGuideV(1, { cycle: 0, mirrored: false }, 1, true)).toBe(0.5);
    expect(stopPositionFromGuideV(-0.5, { cycle: 0, mirrored: false }, 1, false)).toBe(0);
    expect(stopPositionFromGuideV(0.9, { cycle: 0, mirrored: false }, 2, false)).toBe(1);
  });

  it('shows only the first cycle when the ramp repeats many times', () => {
    expect(rampGuideOccurrences(0.5, 8, false)).toEqual([{ v: 0.0625, cycle: 0, mirrored: false }]);
  });
});

describe('nearestMeshUV', () => {
  it('inverts the default 2x2 mesh', () => {
    const mesh = normalizeMeshGradientConfig(DEFAULT_MESH_GRADIENT);
    const [u, v] = nearestMeshUV(mesh, [0.25, 0.7]);
    expect(u).toBeCloseTo(0.25, 2);
    expect(v).toBeCloseTo(0.7, 2);
  });

  it('finds the logical coordinate of a point on a deformed mesh', () => {
    const mesh = grid3x3();
    const target = evaluateMeshAt(mesh, 0.4, 0.3);
    const [u, v] = nearestMeshUV(mesh, target, 16 / 9);
    const found = evaluateMeshAt(mesh, u, v);
    expect(found[0]).toBeCloseTo(target[0], 3);
    expect(found[1]).toBeCloseTo(target[1], 3);
    expect(v).toBeCloseTo(0.3, 2);
  });

  it('clamps pointers outside the mesh to its boundary', () => {
    const mesh = normalizeMeshGradientConfig(DEFAULT_MESH_GRADIENT);
    expect(nearestMeshUV(mesh, [0.5, 1.4])[1]).toBeCloseTo(1, 3);
  });
});

describe('edgesAroundPoints', () => {
  it('returns only the edges touching the selected points', () => {
    // 3x3 grid, center point index 4.
    expect(edgesAroundPoints([4], 3, 3)).toEqual({
      horizontal: [{ row: 1, col: 0 }, { row: 1, col: 1 }],
      vertical: [{ row: 0, col: 1 }, { row: 1, col: 1 }],
    });
    expect(edgesAroundPoints([], 3, 3)).toEqual({ horizontal: [], vertical: [] });
  });
});
