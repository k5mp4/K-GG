import { expect, it } from 'vitest';
import { normalizeMeshGradientConfig } from '../types/gradient';
import { evaluateMeshCell, evaluateMeshPatch } from './meshGradientField';
import { readMeshRampField } from './meshRampFieldTestUtils';
import { subdivideMesh } from './subdivideMesh';

it('preserves curved patches on both sides of an internal edge', () => {
  const mesh = normalizeMeshGradientConfig({ rows: 2, columns: 3 });
  mesh.edgeHandles.vertical[0][1][0] = [0.8, 0.25];
  mesh.edgeHandles.horizontal[1][0][1] = [0.3, 0.6];
  const next = subdivideMesh(mesh);
  expect([next.rows, next.columns]).toEqual([3, 5]);
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 4; c++) {
      const old = evaluateMeshCell(mesh, 0, Math.floor(c / 2), ((c % 2) + 0.38) / 2, (r + 0.73) / 2);
      const p = evaluateMeshCell(next, r, c, 0.38, 0.73);
      expect(p[0]).toBeCloseTo(old[0], 9);
      expect(p[1]).toBeCloseTo(old[1], 9);
    }
});

it('averages direct colors and respects grid limits', () => {
  const mesh = normalizeMeshGradientConfig({
    colorMode: 'direct',
    pointColors: ['#000000', '#ff0000', '#00ff00', '#0000ff'],
  });
  expect(subdivideMesh(mesh).pointColors?.[4]).toBe('#404040');
  const full = normalizeMeshGradientConfig({ rows: 5, columns: 2 });
  expect(subdivideMesh(full)).toBe(full);
});

it('splits one row while preserving the curve and logical ramp position', () => {
  const mesh = normalizeMeshGradientConfig({ rows: 3, columns: 3 });
  mesh.edgeHandles.vertical[0][1][0] = [0.7, 0.15];
  const next = subdivideMesh(mesh, { axis: 'row', interval: 0 });
  expect(next.rowPositions).toEqual([0, 0.25, 0.5, 1]);
  expect(next.columns).toBe(3);
  for (const v of [0.1, 0.25, 0.45, 0.7, 0.95]) {
    const old = evaluateMeshPatch(mesh, 0.35, v);
    const p = evaluateMeshPatch(next, 0.35, v);
    expect(p[0]).toBeCloseTo(old[0], 9);
    expect(p[1]).toBeCloseTo(old[1], 9);
  }
  const more = subdivideMesh(next, { axis: 'column', interval: 1 });
  expect(more.rowPositions).toEqual(next.rowPositions);
  expect(more.columns).toBe(4);
  expect(more.points[1]).toEqual(next.points[1]);
  expect(
    normalizeMeshGradientConfig({ ...more, rowPositions: [0, 0.5, 0.2, 1] }).rowPositions,
  ).toBeUndefined();
});

it('keeps ramp lookup after local insertion on a flat mesh', () => {
  const mesh = normalizeMeshGradientConfig({ rows: 3, columns: 2 });
  const next = subdivideMesh(mesh, { axis: 'row', interval: 1 });
  const opts = { width: 12, height: 12 };
  const a = readMeshRampField(mesh, opts),
    b = readMeshRampField(next, opts);
  expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeLessThanOrEqual(1.01 / 255);
});
