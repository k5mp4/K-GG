import { useRef, useState, type PointerEvent } from 'react';
import {
  arcHalfAngle,
  dragSourceHandle,
  HANDLE_LEAVE,
  polar,
  resolveSourceHandle,
  sameHandle,
  sourceSector,
  type SourceHandle,
  type SourceShape,
} from '../lib/colorSourceHandles';
import { HandleLabel } from './HandleLabel';
import './gradientHandles.css';

type Props = {
  /** Center in the coordinates of the surrounding SVG. */
  x: number;
  y: number;
  /** Pixel length of radius 1. */
  size: number;
  /** Zoom of the canvas. Handles and hit areas keep their size on screen. */
  zoom?: number;
  shape: SourceShape;
  labels: { radius: string; rotation: string; softness: string; spread: string };
  onChange: (patch: Partial<SourceShape>) => void;
  /** Called around a drag, so the caller can record it as one undo step. */
  onDragging: (dragging: boolean) => void;
};

const TOUCH_SCALE = 1.7;
const cursors = { arm: 'crosshair', ring: 'nwse-resize', arc: 'grab', arcEnd: 'ew-resize' } as const;

/**
 * Handles for the shape of one color source. At rest only the ring and the arms
 * are visible. Near the ring an arc appears: its body rotates the source and its
 * ends change the softness, while the rest of the ring changes the radius.
 *
 * Knows neither the store nor the renderer; the point itself belongs to the caller.
 */
export function ColorSourceHandles({ x, y, size, zoom = 1, shape, labels, onChange, onDragging }: Props) {
  const group = useRef<SVGGElement>(null);
  const [hovered, setHovered] = useState<SourceHandle | null>(null);
  const [dragging, setDragging] = useState(false);
  // Kept after the pointer leaves, so the arc fades out where it was.
  const [sector, setSector] = useState(0);
  const px = 1 / zoom;
  const ring = shape.radius * size;
  const kind = hovered?.kind;
  const arcShown = !!kind && kind !== 'arm';
  const { middle } = sourceSector(shape, sector);
  const half = arcHalfAngle(shape, sector);
  const from = polar(middle - half, ring);
  const to = polar(middle + half, ring);
  const arc = `M ${from.join(' ')} A ${ring} ${ring} 0 0 1 ${to.join(' ')}`;

  function local(event: { clientX: number; clientY: number }): [number, number] {
    // Includes the zoom of the canvas and the translation of this group.
    const matrix = group.current?.getScreenCTM();
    if (!matrix) return [0, 0];
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  }
  function find(event: PointerEvent<SVGGElement>, previous: SourceHandle | null) {
    return resolveSourceHandle(shape, size, local(event), previous, event.pointerType === 'touch' ? px * TOUCH_SCALE : px);
  }
  function show(handle: SourceHandle | null) {
    if (!sameHandle(handle, hovered)) setHovered(handle);
    if (handle && handle.kind !== 'arm' && handle.sector !== sector) setSector(handle.sector);
  }
  function press(event: PointerEvent<SVGGElement>) {
    if (event.button !== 0) return;
    const handle = find(event, hovered);
    if (!handle) return;
    event.stopPropagation();
    const element = event.currentTarget;
    const start = local(event);
    const initial = shape;
    element.setPointerCapture(event.pointerId);
    element.ownerSVGElement?.focus({ preventScroll: true });
    show(handle);
    setDragging(true);
    onDragging(true);
    const move = (next: globalThis.PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;
      onChange(dragSourceHandle(initial, handle, size, start, local(next), {
        independent: next.altKey,
        constrain: next.shiftKey,
      }));
    };
    const end = () => {
      element.removeEventListener('pointermove', move);
      element.removeEventListener('lostpointercapture', end);
      setDragging(false);
      setHovered(null);
      onDragging(false);
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('lostpointercapture', end);
  }

  const active = dragging ? kind : undefined;
  const dim = (visible: boolean) => (dragging && !visible ? 0.25 : 1);
  const label = !hovered ? null
    : hovered.kind === 'ring' ? `${labels.radius} ${shape.radius.toFixed(2)}`
    : hovered.kind === 'arc' ? `${labels.rotation} ${Math.round(shape.rotation)}°`
    : hovered.kind === 'arcEnd' ? `${labels.softness} ${shape.softness.toFixed(2)}`
    : `${labels.spread} ${shape.arms[hovered.index].length.toFixed(2)}`;
  const labelAt = hovered?.kind === 'arm'
    ? polar(shape.arms[hovered.index].angle + shape.rotation, ring * shape.arms[hovered.index].length + 24 * px)
    : polar(middle, ring + 24 * px);

  return (
    <g
      ref={group}
      className="color-source-handles"
      data-handle={kind ?? 'none'}
      data-dragging={dragging}
      transform={`translate(${x} ${y})`}
      style={{ cursor: active === 'arc' ? 'grabbing' : kind ? cursors[kind] : undefined }}
      onPointerMove={event => { if (!dragging) show(find(event, hovered)); }}
      onPointerLeave={() => { if (!dragging) setHovered(null); }}
      onPointerDown={press}
    >
      <circle data-hit="ring" r={ring} fill="none" stroke="transparent" strokeWidth={HANDLE_LEAVE * 2 * px} pointerEvents="stroke" />
      <g pointerEvents="none" fill="none" strokeLinecap="round">
        <g opacity={dim(active !== 'arm')}>
          <circle r={ring} stroke="black" strokeOpacity=".35" strokeWidth={3 * px} strokeDasharray={`${px} ${6 * px}`} />
          <circle
            r={ring}
            stroke="white"
            strokeWidth={(kind === 'ring' ? 2.5 : 1.5) * px}
            strokeDasharray={active === 'ring' ? undefined : `${px} ${6 * px}`}
          />
        </g>
        <g className="color-source-arc" opacity={arcShown ? (active === 'ring' ? 0.25 : 1) : 0}>
          <path d={arc} stroke="black" strokeOpacity=".35" strokeWidth={(kind === 'arc' ? 9 : 7) * px} />
          <path d={arc} stroke="white" strokeWidth={(kind === 'arc' ? 6 : 4) * px} />
          {[from, to].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r={(kind === 'arcEnd' ? 6 : 4.5) * px} fill="white" stroke="#0008" strokeWidth={px} />
          ))}
        </g>
      </g>
      {shape.arms.map((arm, index) => {
        const [tx, ty] = polar(arm.angle + shape.rotation, ring * arm.length);
        const on = hovered?.kind === 'arm' && hovered.index === index;
        const linked = active === 'arm' && (shape.armMode ?? 'free') !== 'free';
        return (
          <g key={index} opacity={dim(active === 'arc' || on || linked)}>
            <line x2={tx} y2={ty} stroke="black" strokeOpacity=".3" strokeWidth={3 * px} pointerEvents="none" />
            <line x2={tx} y2={ty} stroke="white" strokeWidth={1.5 * px} pointerEvents="none" />
            <circle data-hit={`arm-${index}`} cx={tx} cy={ty} r={HANDLE_LEAVE * px} fill="transparent" />
            <circle cx={tx} cy={ty} r={(on ? 6.5 : 5) * px} fill="white" stroke="#0008" strokeWidth={px} pointerEvents="none" />
          </g>
        );
      })}
      {dragging && label && <HandleLabel x={labelAt[0]} y={labelAt[1]} zoom={zoom} text={label} />}
    </g>
  );
}
