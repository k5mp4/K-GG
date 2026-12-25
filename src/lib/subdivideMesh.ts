import { evaluateMeshCell, evaluateMeshCellDerivatives } from './meshGradientField';
import {
  MESH_GRID_MAX,
  normalizeMeshGradientConfig,
  type MeshGradientConfig,
  type Vec2Tuple,
} from '../types/gradient';

export function canSubdivide(mesh: MeshGradientConfig) {
  return 2 * Math.max(mesh.rows, mesh.columns) - 1 <= MESH_GRID_MAX;
}

export type Split = { axis: 'row' | 'column'; interval: number };

export function subdivideMesh(mesh: MeshGradientConfig, split?: Split) {
  const size = split?.axis === 'row' ? mesh.rows : mesh.columns;
  if (
    split
      ? size >= MESH_GRID_MAX ||
        !Number.isInteger(split.interval) ||
        split.interval < 0 ||
        split.interval >= size - 1
      : !canSubdivide(mesh)
  )
    return mesh;
  const samples = (count: number, axis: Split['axis']) =>
    Array.from({ length: count }, (_, i) =>
      i < count - 1 && (!split || (split.axis === axis && split.interval === i)) ? [i, i + 0.5] : [i],
    ).flat();
  const ys = samples(mesh.rows, 'row'),
    xs = samples(mesh.columns, 'column');
  const rows = ys.length,
    columns = xs.length;
  const rowPositions = ys.map((y) => {
    const lo = Math.floor(y),
      hi = Math.ceil(y);
    return mesh.rowPositions ? (mesh.rowPositions[lo] + mesh.rowPositions[hi]) / 2 : y / (mesh.rows - 1);
  });
  const points: Vec2Tuple[] = [];
  const pointColors: string[] = [];
  // Every constant-u or constant-v slice of a Coons patch is cubic.
  // A half-length segment has control offsets equal to 1/6 of its original derivative.
  function edge(r: number, c: number, horizontal: boolean) {
    const row = Math.min(Math.floor(ys[r]), mesh.rows - 2);
    const col = Math.min(Math.floor(xs[c]), mesh.columns - 2);
    return [0, 1].map((k): Vec2Tuple => {
      const u = xs[c + (horizontal ? k : 0)] - col;
      const v = ys[r + (horizontal ? 0 : k)] - row;
      const p = evaluateMeshCell(mesh, row, col, u, v);
      const d = evaluateMeshCellDerivatives(mesh, row, col, u, v)[horizontal ? 'du' : 'dv'];
      const span = horizontal ? xs[c + 1] - xs[c] : ys[r + 1] - ys[r];
      const t = (k === 0 ? span : -span) / 3;
      return [p[0] + t * d[0], p[1] + t * d[1]];
    });
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const row = Math.min(Math.floor(ys[r]), mesh.rows - 2);
      const col = Math.min(Math.floor(xs[c]), mesh.columns - 2);
      points.push(evaluateMeshCell(mesh, row, col, xs[c] - col, ys[r] - row));
      const colors = mesh.pointColors;
      if (colors) {
        const samples = [Math.floor(ys[r]), Math.ceil(ys[r])].flatMap((y) =>
          [Math.floor(xs[c]), Math.ceil(xs[c])].map((x) => colors[y * mesh.columns + x]),
        );
        pointColors.push(
          '#' +
            [1, 3, 5]
              .map((start) => {
                const sum = samples.reduce((n, hex) => n + parseInt(hex.slice(start, start + 2), 16), 0);
                return Math.round(sum / 4)
                  .toString(16)
                  .padStart(2, '0');
              })
              .join(''),
        );
      }
    }
  }
  const horizontal = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: columns - 1 }, (_, c) => edge(r, c, true)),
  );
  const vertical = Array.from({ length: rows - 1 }, (_, r) =>
    Array.from({ length: columns }, (_, c) => edge(r, c, false)),
  );
  return normalizeMeshGradientConfig({
    rows,
    columns,
    points,
    pointColors,
    ...(mesh.rowPositions || split?.axis === 'row' ? { rowPositions } : {}),
    colorMode: mesh.colorMode,
    surface: mesh.surface,
    edgeHandles: { horizontal, vertical },
  });
}
