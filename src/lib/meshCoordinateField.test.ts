import { describe, expect, it } from 'vitest';
import { DEFAULT_MESH_GRADIENT, normalizeMeshGradientConfig } from '../types/gradient';
import { stabilizeMesh, evaluateMeshCellDerivatives, buildMeshCoordinateField, buildMeshGradientField, meshCoordinateFieldSignature } from './meshGradientField';

const curvedMesh = normalizeMeshGradientConfig({
  ...DEFAULT_MESH_GRADIENT,
  edgeHandles: {
    horizontal: [[[[-2, 2], [3, -1]]], [[[3, 4], [-2, 3]]]],
    vertical: [[[[2, 3], [-1, 2]], [[-1, -2], [2, -1]]]],
  },
});

describe('Mesh logical-v lookup for field-driven ramps', () => {
  it('follows the logical v axis of an undeformed mesh', () => {
    const field = buildMeshCoordinateField(normalizeMeshGradientConfig(DEFAULT_MESH_GRADIENT), { width: 9, height: 9, subdivisions: 32 });
    expect(field).toHaveLength(81);
    for (let y = 0; y < 9; y += 1) {
      // Pixel centers sit at (y + 0.5) / 9 in the bottom-left-origin field.
      expect(field[y * 9 + 4]).toBeCloseTo((y + 0.5) / 9, 2);
    }
  });

  it('stays finite and inside [0, 1] for folded patches', () => {
    const folded = buildMeshCoordinateField(curvedMesh, { width: 48, height: 32, subdivisions: 16 });
    expect(Array.from(folded).every(value => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true);
  });

  it('agrees with the baked ramp colors, so influence 0 and 1 share the same v', () => {
    const rampWidth = 256;
    const ramp = new Uint8Array(rampWidth * 4).map((_, index) => (index % 4 === 3 ? 255 : Math.floor(index / 4)));
    const size = { width: 32, height: 24, subdivisions: 24 };
    const colors = buildMeshGradientField(curvedMesh, ramp, rampWidth, size);
    const coordinates = buildMeshCoordinateField(curvedMesh, size);
    let maxDifference = 0;
    for (let pixel = 0; pixel < coordinates.length; pixel += 1) {
      maxDifference = Math.max(maxDifference, Math.abs(colors[pixel * 4] - coordinates[pixel] * 255));
    }
    expect(maxDifference).toBeLessThanOrEqual(2);
  });

  it('keys the lookup on geometry and size, never on colors', () => {
    const base = normalizeMeshGradientConfig(DEFAULT_MESH_GRADIENT);
    const recolored = normalizeMeshGradientConfig({ ...base, colorMode: 'direct', pointColors: ['#ff0000', '#00ff00', '#0000ff', '#ffffff'] });
    expect(meshCoordinateFieldSignature(recolored, 512, 64)).toBe(meshCoordinateFieldSignature(base, 512, 64));
    expect(meshCoordinateFieldSignature(curvedMesh, 512, 64)).not.toBe(meshCoordinateFieldSignature(base, 512, 64));
    expect(meshCoordinateFieldSignature(base, 256, 64)).not.toBe(meshCoordinateFieldSignature(base, 512, 64));
  });
});

it('prevents a deep tangent from folding a 3 by 4 ramp without diffusion', () => {
  const mesh = normalizeMeshGradientConfig({ rows: 3, columns: 4, points: [] });
  mesh.points[10] = [0.554, 1];
  mesh.edgeHandles.horizontal[2][1][1] = [0.555, 0.5];
  mesh.edgeHandles.horizontal[2][2][0] = [0.78, 0.5];
  mesh.edgeHandles.vertical[1][2][1] = [0.667, 0.33];
  const fixed = stabilizeMesh(mesh);
  expect(fixed).not.toBe(mesh);
  expect(fixed.points).toEqual(mesh.points);
  expect(stabilizeMesh(fixed)).toBe(fixed);
  for (const col of [1, 2]) {
    for (let i = 0; i <= 40; i++) {
      for (let j = 0; j <= 40; j++) {
        const { du, dv } = evaluateMeshCellDerivatives(fixed, 1, col, i / 40, j / 40);
        expect(du[0] * dv[1] - du[1] * dv[0]).toBeGreaterThan(0);
      }
    }
  }
});

it('limits only the dragged shared edge and keeps the ramp continuous across it', () => {
  const start = normalizeMeshGradientConfig({ rows: 3, columns: 4, points: [] });
  const target = structuredClone(start);
  target.edgeHandles.horizontal[1][1][0] = [0.45, -1];
  const fixed = stabilizeMesh(target, start, { orientation: 'h', row: 1, col: 1 });
  expect(fixed.edgeHandles.horizontal[1][1][0][1]).toBeGreaterThan(-1);
  expect(fixed.edgeHandles.horizontal[1][1][0][1]).toBeLessThan(0.5);
  expect(fixed.edgeHandles.vertical).toEqual(start.edgeHandles.vertical);
  const field = buildMeshCoordinateField(fixed, { width: 128 });
  let jump = 0;
  for (let i = 128; i < field.length; i++) jump = Math.max(jump, Math.abs(field[i] - field[i - 128]));
  expect(jump).toBeLessThan(0.15);
});

it('extends the top edge into uncovered pixels instead of exposing the background ramp', () => {
  const mesh = normalizeMeshGradientConfig({ rows: 3, columns: 3 });
  mesh.edgeHandles.horizontal[2][0][1] = [0.4, 0.54];
  const field = buildMeshCoordinateField(mesh, { width: 128 });
  expect(field[127 * 128 + 42]).toBeGreaterThan(0.97);
  expect(field[120 * 128 + 42]).toBeGreaterThan(0.97);
});

it('keeps crossed anchors editable while rendering a continuous field', () => {
  const mesh = normalizeMeshGradientConfig({ rows: 3, columns: 3 });
  mesh.points[4] = [0.82, 1.35];
  const original = structuredClone(mesh);
  const field = buildMeshCoordinateField(mesh, { width: 128 });
  expect(mesh).toEqual(original);
  let jump = 0;
  for (let i = 128; i < field.length; i++) {
    jump = Math.max(jump, Math.abs(field[i] - field[i - 128]));
    if (i % 128) jump = Math.max(jump, Math.abs(field[i] - field[i - 1]));
  }
  expect(jump).toBeLessThan(0.18);
});
