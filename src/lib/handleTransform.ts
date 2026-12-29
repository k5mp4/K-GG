import type { Vec2Tuple } from '../types/gradient';
import {
  angleDelta,
  dragSourceArm,
  polar,
  type SourceDragOptions,
  type SourceShape,
} from './colorSourceHandles';

export type HandleTransformMode = 'grab' | 'rotate' | 'scale';

/**
 * Transforms one Mesh tangent handle position relative to its owner vertex.
 * UV has y-up; positive degrees rotate clockwise on screen.
 */
export function transformMeshHandlePoint(
  owner: Vec2Tuple,
  handle: Vec2Tuple,
  aspect: number,
  mode: HandleTransformMode,
  value: { dx?: number; dy?: number; degrees?: number; scale?: number },
): Vec2Tuple {
  if (mode === 'grab') {
    return [handle[0] + (value.dx ?? 0), handle[1] + (value.dy ?? 0)];
  }
  const safeAspect = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  const x = (handle[0] - owner[0]) * safeAspect;
  const y = handle[1] - owner[1];
  if (mode === 'scale') {
    const s = value.scale ?? 1;
    return [owner[0] + (x * s) / safeAspect, owner[1] + y * s];
  }
  const rad = ((value.degrees ?? 0) * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [owner[0] + (x * c + y * s) / safeAspect, owner[1] + y * c - x * s];
}

/**
 * Transforms one Freeform arm handle (`grab`, `rotate`, or `scale`) and applies
 * the point's `armMode` (or `independent` / `constrain` overrides).
 */
export function transformFreeformArm(
  shape: SourceShape,
  armIndex: number,
  size: number,
  mode: HandleTransformMode,
  value: { dxPx?: number; dyPx?: number; degrees?: number; scale?: number },
  { independent = false, constrain = false }: SourceDragOptions = {},
): SourceShape['arms'] {
  const arm = shape.arms[armIndex];
  if (!arm) return shape.arms;
  const armMode = independent ? 'free' : constrain ? 'uniform' : shape.armMode;
  if (mode === 'rotate') {
    return dragSourceArm({ ...shape, armMode }, armIndex, arm.angle + (value.degrees ?? 0), arm.length);
  }
  if (mode === 'scale') {
    const length = Math.max(0.08, Math.min(3, arm.length * (value.scale ?? 1)));
    return dragSourceArm({ ...shape, armMode }, armIndex, arm.angle, length);
  }
  const reach = Math.max(shape.radius * size, 1e-6);
  const [tx, ty] = polar(arm.angle + shape.rotation, reach * arm.length);
  const nx = tx + (value.dxPx ?? 0);
  const ny = ty + (value.dyPx ?? 0);
  const length = Math.max(0.08, Math.min(3, Math.hypot(nx, ny) / reach));
  const nextScreenAngle = (Math.atan2(ny, nx) * 180) / Math.PI;
  const angle = arm.angle + angleDelta(arm.angle, nextScreenAngle - shape.rotation);
  return dragSourceArm({ ...shape, armMode }, armIndex, angle, length);
}
