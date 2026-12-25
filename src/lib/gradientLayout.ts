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
export function editMeshPoints(
  mesh: MeshGradientConfig,
  points: Vec2Tuple[],
  straighten: number[] = [],
  transform?: PointTransform,
) {
  const straight = defaultEdgeHandles(points, mesh.rows, mesh.columns);
  const edges = (orientation: 'horizontal' | 'vertical') =>
    mesh.edgeHandles[orientation].map((row, r) =>
      row.map((edge, c) =>
        edge.map((tip, k): Vec2Tuple => {
          const index = r * mesh.columns + c + k * (orientation === 'horizontal' ? 1 : mesh.columns);
          if (transform) return transform(tip, index);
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

export type PointTransform = (point: Vec2Tuple, owner: number) => Vec2Tuple;

// UV has its origin at the bottom left. Positive UI angles rotate clockwise.
export function selectionTransform(
  points: Vec2Tuple[],
  ids: number[],
  aspect: number,
  degrees: number,
  scale: number,
): PointTransform {
  const selected = new Set(ids.filter((i) => points[i]));
  if (!selected.size || !(aspect > 0) || !Number.isFinite(aspect)) return (p) => p;
  const center = (axis: Axis) => {
    const values = Array.from(selected, (i) => points[i][axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  const cx = center(0),
    cy = center(1);
  const angle = (degrees * Math.PI) / 180;
  const c = scale * Math.cos(angle),
    s = scale * Math.sin(angle);
  return (p, i) => {
    if (!selected.has(i)) return p;
    const x = (p[0] - cx) * aspect,
      y = p[1] - cy;
    return [cx + (x * c + y * s) / aspect, cy + y * c - x * s];
  };
}

// Central differences give both sides of a knot the same first derivative.
// At a boundary use the one-sided secant. Leave other endpoints untouched.
export function smoothMesh(mesh: MeshGradientConfig, ids: number[]) {
  const result = normalizeMeshGradientConfig(mesh);
  for (const index of ids) {
    const p = mesh.points[index];
    if (!p) continue;
    const row = Math.floor(index / mesh.columns),
      col = index % mesh.columns;
    for (const horizontal of [true, false]) {
      const stride = horizontal ? 1 : mesh.columns;
      const before = horizontal ? col > 0 : row > 0;
      const after = horizontal ? col + 1 < mesh.columns : row + 1 < mesh.rows;
      const a = before ? mesh.points[index - stride] : p;
      const b = after ? mesh.points[index + stride] : p;
      const divisor = before && after ? 6 : 3;
      const tip = (sign: number): Vec2Tuple => [
        p[0] + (sign * (b[0] - a[0])) / divisor,
        p[1] + (sign * (b[1] - a[1])) / divisor,
      ];
      const edges = horizontal ? result.edgeHandles.horizontal : result.edgeHandles.vertical;
      if (before) edges[horizontal ? row : row - 1][horizontal ? col - 1 : col][1] = tip(-1);
      if (after) edges[row][col][0] = tip(1);
    }
  }
  return normalizeMeshGradientConfig(result);
}

/** Smooths only vertices whose handles are all still straight, so curves drawn by hand are kept. */
export function smoothStraightVertices(mesh: MeshGradientConfig) {
  const straight = defaultEdgeHandles(mesh.points, mesh.rows, mesh.columns);
  const edited = new Set<number>();
  for (const orientation of ['horizontal', 'vertical'] as const) {
    const stride = orientation === 'horizontal' ? 1 : mesh.columns;
    mesh.edgeHandles[orientation].forEach((row, r) => row.forEach((edge, c) => edge.forEach((tip, k) => {
      const line = straight[orientation][r][c][k];
      if (Math.hypot(tip[0] - line[0], tip[1] - line[1]) > 1e-4) edited.add(r * mesh.columns + c + k * stride);
    })));
  }
  return smoothMesh(mesh, mesh.points.map((_, i) => i).filter(i => !edited.has(i)));
}
