import { evaluateMeshCell, evaluateMeshCellDerivatives } from './meshGradientField';
import { MESH_GRID_MAX, normalizeMeshGradientConfig, type MeshGradientConfig, type Vec2Tuple } from '../types/gradient';

export function canSubdivide(mesh: MeshGradientConfig) {
  return 2 * Math.max(mesh.rows, mesh.columns) - 1 <= MESH_GRID_MAX;
}

export function subdivideMesh(mesh: MeshGradientConfig) {
  if (!canSubdivide(mesh)) return mesh;
  const rows = mesh.rows * 2 - 1;
  const columns = mesh.columns * 2 - 1;
  const points: Vec2Tuple[] = [];
  const pointColors: string[] = [];
  // Every constant-u or constant-v slice of a Coons patch is cubic.
  // A half-length segment has control offsets equal to 1/6 of its original derivative.
  function edge(r: number, c: number, horizontal: boolean) {
    const row = Math.min(Math.floor(r / 2), mesh.rows - 2);
    const col = Math.min(Math.floor(c / 2), mesh.columns - 2);
    return [0, 1].map((k): Vec2Tuple => {
      const u = (c + (horizontal ? k : 0)) / 2 - col;
      const v = (r + (horizontal ? 0 : k)) / 2 - row;
      const p = evaluateMeshCell(mesh, row, col, u, v);
      const d = evaluateMeshCellDerivatives(mesh, row, col, u, v)[horizontal ? 'du' : 'dv'];
      const t = k === 0 ? 1 / 6 : -1 / 6;
      return [p[0] + t * d[0], p[1] + t * d[1]];
    });
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const row = Math.min(Math.floor(r / 2), mesh.rows - 2);
      const col = Math.min(Math.floor(c / 2), mesh.columns - 2);
      points.push(evaluateMeshCell(mesh, row, col, c / 2 - col, r / 2 - row));
      const colors = mesh.pointColors;
      if (colors) {
        const samples = [Math.floor(r / 2), Math.ceil(r / 2)].flatMap(y =>
          [Math.floor(c / 2), Math.ceil(c / 2)].map(x => colors[y * mesh.columns + x]));
        pointColors.push('#' + [1, 3, 5].map(start => {
          const sum = samples.reduce((n, hex) => n + parseInt(hex.slice(start, start + 2), 16), 0);
          return Math.round(sum / 4).toString(16).padStart(2, '0');
        }).join(''));
      }
    }
  }
  const horizontal = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: columns - 1 }, (_, c) => edge(r, c, true)));
  const vertical = Array.from({ length: rows - 1 }, (_, r) =>
    Array.from({ length: columns }, (_, c) => edge(r, c, false)));
  return normalizeMeshGradientConfig({ rows, columns, points, pointColors, colorMode: mesh.colorMode,
    edgeHandles: { horizontal, vertical } });
}
