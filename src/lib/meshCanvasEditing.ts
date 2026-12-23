import type { MeshGradientConfig, Vec2Tuple } from '../types/gradient';
import { evaluateMeshCell, meshRowCoordinate } from './meshGradientField';

/** Guides are drawn for every ramp cycle up to this repeat count, otherwise only the first cycle. */
export const MESH_RAMP_GUIDE_REPEAT_LIMIT = 4;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function normalizedRampRepeat(value: number | undefined): number {
  return Math.max(1, Math.min(20, Math.round(value ?? 1)));
}

/**
 * One place on the mesh v-axis where a color stop is sampled.
 * `cycle` and `mirrored` identify which copy of the ramp the guide belongs to,
 * so a drag on that guide can be converted back into a stop position.
 */
export type MeshRampGuideOccurrence = {
  v: number;
  cycle: number;
  mirrored: boolean;
};

/**
 * Positions on the mesh v-axis where one color stop is sampled. Mesh ramp
 * colors are baked from the logical v coordinate, so repeat/mirror produce
 * several guides for the same stop.
 */
export function rampGuideOccurrences(position: number, repeat: number, mirror: boolean): MeshRampGuideOccurrence[] {
  const safeRepeat = normalizedRampRepeat(repeat);
  const safePosition = clamp01(position);
  const cyclesToShow = safeRepeat <= MESH_RAMP_GUIDE_REPEAT_LIMIT ? safeRepeat : 1;
  const occurrences: MeshRampGuideOccurrence[] = [];
  const add = (v: number, cycle: number, mirrored: boolean) => {
    const next = clamp01(v);
    if (!occurrences.some(existing => Math.abs(existing.v - next) < 1e-4)) occurrences.push({ v: next, cycle, mirrored });
  };
  for (let cycle = 0; cycle < cyclesToShow; cycle += 1) {
    add((cycle + safePosition) / safeRepeat, cycle, false);
    if (mirror) add((cycle + (1 - safePosition)) / safeRepeat, cycle, true);
  }
  return occurrences.sort((a, b) => a.v - b.v);
}

/**
 * Inverse of {@link rampGuideOccurrences}: the stop position that places the
 * dragged guide at mesh v. The result stays inside the editable ramp range
 * (0–0.5 while Mirror is on, 0–1 otherwise), like the sidebar ramp.
 */
export function stopPositionFromGuideV(
  v: number,
  occurrence: Pick<MeshRampGuideOccurrence, 'cycle' | 'mirrored'>,
  repeat: number,
  mirror: boolean,
): number {
  const safeRepeat = normalizedRampRepeat(repeat);
  const local = clamp01(v) * safeRepeat - occurrence.cycle;
  const position = occurrence.mirrored ? 1 - local : local;
  const maxPosition = mirror ? 0.5 : 1;
  return Number(Math.max(0, Math.min(maxPosition, position)).toFixed(4));
}

/** Evaluate the whole mesh at a global logical (u, v) in 0..1. */
export function evaluateMeshAt(mesh: MeshGradientConfig, u: number, v: number): Vec2Tuple {
  const columns = Math.max(2, mesh.columns);
  const rows = Math.max(2, mesh.rows);
  const domainU = clamp01(u) * (columns - 1);
  const domainV = meshRowCoordinate(mesh, v);
  const cellCol = Math.max(0, Math.min(columns - 2, Math.floor(domainU)));
  const cellRow = Math.max(0, Math.min(rows - 2, Math.floor(domainV)));
  return evaluateMeshCell(mesh, cellRow, cellCol, domainU - cellCol, domainV - cellRow);
}

/**
 * Find the logical (u, v) whose mesh position is closest to `target` (UV).
 * `aspect` is the canvas width / height so distances are measured on screen.
 * A coarse grid search is refined by a shrinking local search; it is meant for
 * pointer interaction, not for exact inversion.
 */
export function nearestMeshUV(mesh: MeshGradientConfig, target: Vec2Tuple, aspect = 1): Vec2Tuple {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const distance = (u: number, v: number): number => {
    const point = evaluateMeshAt(mesh, u, v);
    const dx = (point[0] - target[0]) * safeAspect;
    const dy = point[1] - target[1];
    return dx * dx + dy * dy;
  };

  const uSteps = Math.max(8, (mesh.columns - 1) * 8);
  const vSteps = Math.max(8, (mesh.rows - 1) * 8);
  let bestU = 0;
  let bestV = 0;
  let best = Infinity;
  for (let i = 0; i <= uSteps; i += 1) {
    for (let j = 0; j <= vSteps; j += 1) {
      const u = i / uSteps;
      const v = j / vSteps;
      const d = distance(u, v);
      if (d < best) { best = d; bestU = u; bestV = v; }
    }
  }

  let stepU = 1 / uSteps;
  let stepV = 1 / vSteps;
  for (let iteration = 0; iteration < 18; iteration += 1) {
    let improved = false;
    for (const [du, dv] of [[stepU, 0], [-stepU, 0], [0, stepV], [0, -stepV]] as const) {
      const u = clamp01(bestU + du);
      const v = clamp01(bestV + dv);
      const d = distance(u, v);
      if (d < best) { best = d; bestU = u; bestV = v; improved = true; }
    }
    if (!improved) { stepU /= 2; stepV /= 2; }
  }
  return [bestU, bestV];
}

/** Grid edges touching any of the selected points; their handles are shown on the canvas. */
export function edgesAroundPoints(
  selected: readonly number[],
  rows: number,
  columns: number,
): { horizontal: Array<{ row: number; col: number }>; vertical: Array<{ row: number; col: number }> } {
  const selectedSet = new Set(selected);
  const horizontal: Array<{ row: number; col: number }> = [];
  const vertical: Array<{ row: number; col: number }> = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns - 1; col += 1) {
      const a = row * columns + col;
      if (selectedSet.has(a) || selectedSet.has(a + 1)) horizontal.push({ row, col });
    }
  }
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const a = row * columns + col;
      if (selectedSet.has(a) || selectedSet.has(a + columns)) vertical.push({ row, col });
    }
  }
  return { horizontal, vertical };
}
