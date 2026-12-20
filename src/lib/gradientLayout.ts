import {
  defaultEdgeHandles,
  normalizeMeshGradientConfig,
  type MeshGradientConfig,
  type Vec2Tuple,
} from '../types/gradient';

export type Layout = 'align' | 'space' | 'flip';
export type Axis = 0 | 1;

export function arrangePoints(points: Vec2Tuple[], ids: number[], axis: Axis, mode: Layout) {
  const order = [...new Set(ids)].filter((i) => points[i]).sort((a, b) => points[a][axis] - points[b][axis]);
  if (order.length < 2) return points;
  const result = points.slice();
  const lo = points[order[0]][axis],
    hi = points[order[order.length - 1]][axis];
  order.forEach((index, rank) => {
    const next: Vec2Tuple = [...points[index]];
    next[axis] =
      mode === 'align'
        ? (lo + hi) / 2
        : mode === 'flip'
          ? lo + hi - next[axis]
          : lo + ((hi - lo) * rank) / (order.length - 1);
    result[index] = next;
  });
  return result;
}

// Move each tangent with its owner. Straightening only changes selected ends.
export function editMeshPoints(mesh: MeshGradientConfig, points: Vec2Tuple[], straighten: number[] = []) {
  const straight = defaultEdgeHandles(points, mesh.rows, mesh.columns);
  const edges = (orientation: 'horizontal' | 'vertical') =>
    mesh.edgeHandles[orientation].map((row, r) =>
      row.map((edge, c) =>
        edge.map((tip, k): Vec2Tuple => {
          const index = r * mesh.columns + c + k * (orientation === 'horizontal' ? 1 : mesh.columns);
          if (straighten.includes(index)) return straight[orientation][r][c][k];
          return [
            tip[0] + (points[index][0] - mesh.points[index][0]),
            tip[1] + (points[index][1] - mesh.points[index][1]),
          ];
        }),
      ),
    );
  return normalizeMeshGradientConfig({
    ...mesh,
    points,
    edgeHandles: { horizontal: edges('horizontal'), vertical: edges('vertical') },
  });
}
