import { applicationCommands } from '../application/commands';
import { normalizeFreeform } from '../lib/freeform';
import { editMeshPoints, selectionTransform } from '../lib/gradientLayout';
import {
  useGradientStore,
  GRADIENT_ANCHOR_DEFAULTS,
  defaultBezierControlsForAnchors,
} from '../store/gradientStore';
import {
  MESH_COORDINATE_MIN,
  MESH_COORDINATE_MAX,
  normalizeMeshGradientConfig,
  type Vec2Tuple,
} from '../types/gradient';
import { getTrackMode } from '../types/keyframe';

// A drag retains this render's transform so every move starts from the same geometry.
export function useGradientTransform() {
  const gradient = useGradientStore((s) => s.gradient);
  const selection = useGradientStore((s) => s.selectedGradientAnchors);
  const tracks = useGradientStore((s) => s.keyframeTracks);
  const type = gradient.gradientType ?? 'linear';
  const mesh = type === 'mesh' ? normalizeMeshGradientConfig(gradient.mesh) : null;
  const free = type === 'freeform' ? normalizeFreeform(gradient.freeform) : null;
  const anchors = gradient.anchors ?? GRADIENT_ANCHOR_DEFAULTS[type];
  const controls =
    type === 'bezier' ? (gradient.bezierControls ?? defaultBezierControlsForAnchors(anchors)) : null;
  const points: Vec2Tuple[] = mesh?.points ?? free?.map((p): Vec2Tuple => [p.x, p.y]) ?? anchors;
  const count = mesh || free || type === 'fourcolor' ? points.length : 2;
  const selected = selection.filter((i) => i >= 0 && i < count);
  const keyed =
    !free &&
    selected.some((i) =>
      [mesh ? 'mesh.point' : 'gradientAnchor', ...(controls ? ['bezierControl'] : [])].some((prefix) =>
        ['x', 'y'].some((axis) => getTrackMode(tracks[[prefix, i, axis].join('.')]) === 'keys'),
      ),
    );
  function transformSelection(aspect: number, degrees: number, scale: number) {
    const transform = selectionTransform(points, selected, aspect, degrees, scale);
    const next = points.map(transform);
    if (free) {
      const moved = free.map((p, i) =>
        selected.includes(i)
          ? {
              ...p,
              x: next[i][0],
              y: next[i][1],
              radius: p.radius * scale,
              rotation: (p.rotation + degrees) % 360,
            }
          : p,
      );
      if (
        moved.some(
          (p) =>
            p.x < -1e-10 ||
            p.x > 1 + 1e-10 ||
            p.y < -1e-10 ||
            p.y > 1 + 1e-10 ||
            p.radius < 0.04 ||
            p.radius > 2,
        )
      )
        return false;
      applicationCommands.setGradient({ freeform: normalizeFreeform(moved) });
    } else if (mesh) {
      const valid = (v: number) => v >= MESH_COORDINATE_MIN && v <= MESH_COORDINATE_MAX;
      if (!next.every((p) => p.every(valid))) return false;
      let validTips = true;
      const result = editMeshPoints(mesh, next, [], (tip, i) => {
        const moved = transform(tip, i);
        if (!moved.every(valid)) validTips = false;
        return moved;
      });
      if (!validTips) return false;
      applicationCommands.setGradient({ mesh: result });
    } else {
      const moved = controls?.map(transform) as typeof controls;
      if (![...next, ...(moved ?? [])].every((p) => p.every((v) => v >= -2 && v <= 3))) return false;
      applicationCommands.setGradient({
        anchors: next as typeof anchors,
        ...(moved ? { bezierControls: moved } : {}),
      });
    }
    return true;
  }

  function translateSelection(dx: number, dy: number) {
    const selectedSet = new Set(selected);
    const next: Vec2Tuple[] = points.map((p, i) => (selectedSet.has(i) ? [p[0] + dx, p[1] + dy] : p));
    if (free) {
      const moved = free.map((p, i) =>
        selectedSet.has(i) ? { ...p, x: next[i][0], y: next[i][1] } : p,
      );
      if (moved.some((p) => p.x < -1e-10 || p.x > 1 + 1e-10 || p.y < -1e-10 || p.y > 1 + 1e-10)) return false;
      applicationCommands.setGradient({ freeform: normalizeFreeform(moved) });
    } else if (mesh) {
      const valid = (v: number) => v >= MESH_COORDINATE_MIN && v <= MESH_COORDINATE_MAX;
      if (!next.every((p) => p.every(valid))) return false;
      let validTips = true;
      const result = editMeshPoints(mesh, next, [], (tip, i) => {
        const moved: Vec2Tuple = selectedSet.has(i) ? [tip[0] + dx, tip[1] + dy] : tip;
        if (!moved.every(valid)) validTips = false;
        return moved;
      });
      if (!validTips) return false;
      applicationCommands.setGradient({ mesh: result });
    } else {
      const moved = controls?.map(
        (cp, i): Vec2Tuple => (selectedSet.has(i) ? [cp[0] + dx, cp[1] + dy] : cp),
      ) as typeof controls;
      if (![...next, ...(moved ?? [])].every((p) => p.every((v) => v >= -2 && v <= 3))) return false;
      applicationCommands.setGradient({
        anchors: next as typeof anchors,
        ...(moved ? { bezierControls: moved } : {}),
      });
    }
    return true;
  }

  return { points, selected, keyed, transformSelection, translateSelection };
}
