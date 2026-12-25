import { expect, it } from 'vitest';
import { normalizeMeshGradientConfig, type MeshGradientConfig, type Vec2Tuple } from '../types/gradient';
import { editMeshPoints, smoothMesh, smoothStraightVertices } from './gradientLayout';
import { buildMeshGradientField, evaluateMeshCell, evaluateMeshCellDerivatives, stabilizeMesh } from './meshGradientField';
import { handlesAreLinked, moveMeshHandle, rasterizeSmoothMesh } from './meshSurface';

const COLORS = ['#ff0040', '#ff9000', '#fff000', '#00c060', '#ffffff', '#0080ff', '#102080', '#8020c0', '#ff40c0'];
const base = normalizeMeshGradientConfig({ rows: 3, columns: 3, colorMode: 'direct', pointColors: COLORS });
const smooth = smoothMesh({ ...base, surface: 'smooth' }, base.points.map((_, i) => i));
const ramp = new Uint8Array(256 * 4).map((_, i) => (i % 4 === 3 ? 255 : i >> 2));
const move = (mesh: MeshGradientConfig, moves: Record<number, Vec2Tuple>) =>
  editMeshPoints(mesh, mesh.points.map((p, i) => moves[i] ?? p));

const scenes: Record<string, MeshGradientConfig> = {
  'a far center': move(smooth, { 4: [0.92, 0.9] }),
  'clustered points': move(smooth, { 1: [0.52, 0.45], 3: [0.45, 0.5], 4: [0.5, 0.5], 5: [0.55, 0.52], 7: [0.5, 0.56] }),
  'an end point inside': move(smooth, { 0: [0.6, 0.6] }),
  'crossed neighbors': move(smooth, { 3: [0.8, 0.5], 4: [0.2, 0.5] }),
};

it('is smooth across cells', () => {
  const mesh = move(smooth, { 4: [0.6, 0.4] });
  for (const v of [0, 0.3, 0.8]) {
    const left = evaluateMeshCellDerivatives(mesh, 0, 0, 1, v).du;
    const right = evaluateMeshCellDerivatives(mesh, 0, 1, 0, v).du;
    left.forEach((value, axis) => expect(value).toBeCloseTo(right[axis], 6));
  }
});

function largestStep(mesh: MeshGradientConfig, size: number) {
  const color = rasterizeSmoothMesh(mesh, ramp, size);
  let largest = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size - 1; x++) {
    const i = y * size + x;
    for (let k = 0; k < 3; k++) largest = Math.max(largest, Math.abs(color[i * 4 + k] - color[i * 4 + 4 + k]));
  }
  return largest;
}

it.each(Object.entries(scenes))('has no color jump with %s', (_, mesh) => {
  // The step between neighboring pixels shrinks with the pixels. A real edge would keep its height.
  expect(largestStep(mesh, 512)).toBeLessThan(0.8 * largestStep(mesh, 128));
  expect(stabilizeMesh(mesh)).toBe(mesh);
});

it('does not pop while a point is dragged through a fold', () => {
  let largest = 0;
  let previous: Uint8Array | null = null;
  for (let step = 0; step <= 60; step++) {
    const next = buildMeshGradientField(move(smooth, { 4: [0.5 + step * 0.008, 0.5 + step * 0.008] }), ramp, 256, { width: 48, height: 48 });
    if (previous) {
      let sum = 0;
      for (let i = 0; i < next.length; i++) sum += Math.abs(next[i] - previous[i]);
      largest = Math.max(largest, sum / next.length);
    }
    previous = next;
  }
  // Mean change per 8-bit channel for a pointer step of about 1 % of the canvas.
  expect(largest).toBeLessThan(4);
});

it('turns the opposite handle along, copies its length, or leaves it alone', () => {
  const ref = { orientation: 'h', row: 1, col: 1, handleIndex: 0 } as const; // right of the center
  const target: Vec2Tuple = [0.6, 0.7];
  const opposite = (link: 'smooth' | 'symmetric' | 'free') => {
    const edgeHandles = moveMeshHandle(smooth, ref, target, link, 1);
    expect(edgeHandles.horizontal[1][1][0]).toEqual(target);
    return { ...smooth, edgeHandles };
  };
  expect(handlesAreLinked(smooth, ref, 1)).toBe(true);
  expect(handlesAreLinked(opposite('smooth'), ref, 1)).toBe(true);
  expect(handlesAreLinked(opposite('free'), ref, 1)).toBe(false);
  const mirrored = opposite('symmetric').edgeHandles.horizontal[1][0][1];
  expect(mirrored[0]).toBeCloseTo(0.4);
  expect(mirrored[1]).toBeCloseTo(0.3);
});

it('is opt-in: a mesh without the field keeps the classic surface and stays without it', () => {
  expect('surface' in base && base.surface !== undefined).toBe(false);
  expect(JSON.stringify(base)).not.toContain('surface');
  expect(normalizeMeshGradientConfig({ ...base, surface: 'other' } as unknown as MeshGradientConfig).surface).toBeUndefined();
  expect(normalizeMeshGradientConfig(JSON.parse(JSON.stringify(smooth)))).toEqual(smooth);
});

it('keeps edited handles when the smooth surface is switched on', () => {
  const edited = { ...base, surface: 'smooth' as const, edgeHandles: structuredClone(base.edgeHandles) };
  edited.edgeHandles.horizontal[0][0][0] = [0.1, 0.2];
  const result = smoothStraightVertices(edited);
  expect(result.edgeHandles.horizontal[0][0][0]).toEqual([0.1, 0.2]);
  expect(evaluateMeshCell(result, 0, 0, 0, 0)).toEqual(result.points[0]);
});
