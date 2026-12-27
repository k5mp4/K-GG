import { useRef, useState, type PointerEvent } from 'react';
import {
  boundaryNormal,
  boundaryPoint,
  boundaryWidth,
  defaultBoundaryCurve,
  MAX_BOUNDARY_CURVES,
  moveBoundary,
  setBoundaryWidth,
  type BoundaryCurve,
} from '../lib/boundaryCurve';
import { useLanguage } from '../i18n/LanguageProvider';
import { HandleLabel } from './HandleLabel';
import { SliderField } from './SliderField';

type Handle =
  | { kind: 'curve' }
  | { kind: 'point'; index: number }
  | { kind: 'width'; end: 0 | 1; side: -1 | 1 };

/** Where along the curve the width of each end is shown. Away from the end points. */
const WIDTH_AT = [0.18, 0.82] as const;
const SAMPLES = 48;
/** Pointer travel in screen pixels below which a press only selects. */
const CLICK_SLOP = 2;

type Props = {
  curves: BoundaryCurve[];
  selected: number | null;
  width: number;
  height: number;
  zoom?: number;
  onSelect: (index: number) => void;
  onChange: (curves: BoundaryCurve[]) => void;
  onDragging: (dragging: boolean) => void;
};

/** Curves that keep colors apart. Drawn inside the SVG of the Freeform editor. */
export function BoundaryCurveEditor({ curves, selected, width, height, zoom = 1, onSelect, onChange, onDragging }: Props) {
  const ja = useLanguage().language === 'ja';
  const group = useRef<SVGGElement>(null);
  const [hovered, setHovered] = useState<{ curve: number; handle: string } | null>(null);
  const [dragging, setDragging] = useState<Handle | null>(null);
  const px = 1 / zoom;
  const size = Math.min(width, height);
  const screen = ([x, y]: readonly [number, number]) => [x * width, (1 - y) * height] as const;

  function local(event: { clientX: number; clientY: number }): [number, number] {
    const matrix = group.current?.getScreenCTM();
    if (!matrix) return [0, 0];
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  }

  function press(event: PointerEvent<SVGElement>, index: number, handle: Handle) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const element = event.currentTarget;
    const curve = curves[index];
    const start = local(event);
    let moved = false;
    element.setPointerCapture(event.pointerId);
    element.ownerSVGElement?.focus({ preventScroll: true });
    onSelect(index);
    onDragging(true);
    setDragging(handle);
    const move = (next: globalThis.PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;
      const [x, y] = local(next);
      let dx = x - start[0];
      let dy = y - start[1];
      if (!moved && Math.hypot(dx, dy) < CLICK_SLOP * px) return;
      moved = true;
      let result: BoundaryCurve;
      if (handle.kind === 'width') {
        const t = WIDTH_AT[handle.end];
        const [nx, ny] = boundaryNormal(curve.points, t, width, height);
        const grow = (handle.side * (dx * nx + dy * ny)) / size;
        result = setBoundaryWidth(curve, handle.end, t, boundaryWidth(curve, t) + grow);
      } else {
        if (next.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0;
          else dx = 0;
        }
        // An end takes its tangent along, so the curve keeps its form there. Alt moves the end alone.
        const indices = handle.kind === 'curve' ? [0, 1, 2, 3]
          : next.altKey ? [handle.index]
          : handle.index === 0 ? [0, 1]
          : handle.index === 3 ? [2, 3]
          : [handle.index];
        result = moveBoundary(curve, indices, dx / width, -dy / height);
      }
      onChange(curves.map((c, i) => (i === index ? result : c)));
    };
    const end = () => {
      element.removeEventListener('pointermove', move);
      element.removeEventListener('lostpointercapture', end);
      setDragging(null);
      onDragging(false);
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('lostpointercapture', end);
  }

  function renderCurve(curve: BoundaryCurve, index: number) {
    const points = curve.points.map(screen);
    const [a, b, c, d] = points;
    const path = `M ${a.join(' ')} C ${b.join(' ')}, ${c.join(' ')}, ${d.join(' ')}`;
    const active = selected === index;
    const isHovered = (handle: Handle) => hovered?.curve === index && hovered.handle === JSON.stringify(handle);
    const events = (handle: Handle) => ({
      onPointerDown: (event: PointerEvent<SVGElement>) => press(event, index, handle),
      onPointerEnter: () => setHovered({ curve: index, handle: JSON.stringify(handle) }),
      onPointerLeave: () => setHovered(null),
    });
    const bold = active || isHovered({ kind: 'curve' });
    const band = (sign: number) => Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const t = i / SAMPLES;
      const [x, y] = screen(boundaryPoint(curve.points, t));
      const [nx, ny] = boundaryNormal(curve.points, t, width, height);
      const offset = sign * boundaryWidth(curve, t) * size;
      return `${x + nx * offset},${y + ny * offset}`;
    }).join(' ');
    return (
      <g key={index} data-curve={index}>
        <path d={path} fill="none" stroke="black" strokeOpacity=".35" strokeWidth={(bold ? 4 : 3) * px} pointerEvents="none" />
        <path d={path} fill="none" stroke="white" strokeOpacity={bold ? 1 : 0.6} strokeWidth={(bold ? 2 : 1.25) * px} strokeDasharray={bold ? undefined : `${5 * px} ${5 * px}`} pointerEvents="none" />
        <path data-hit="curve" d={path} fill="none" stroke="transparent" strokeWidth={22 * px} pointerEvents="stroke" cursor="move" {...events({ kind: 'curve' })}>
          <title>{ja ? '境界カーブ' : 'Boundary curve'}</title>
        </path>
        {active && (
          <>
            {[-1, 1].map(sign => (
              <polyline key={sign} points={band(sign)} fill="none" stroke="white" strokeOpacity={dragging && dragging.kind !== 'width' ? 0.15 : 0.55} strokeWidth={px} strokeDasharray={`${px} ${4 * px}`} strokeLinecap="round" pointerEvents="none" />
            ))}
            {[[a, b], [d, c]].map(([end, control], i) => (
              <line key={i} x1={end[0]} y1={end[1]} x2={control[0]} y2={control[1]} stroke="white" strokeOpacity=".8" strokeWidth={px} pointerEvents="none" />
            ))}
            {([0, 1] as const).map(end => {
              const t = WIDTH_AT[end];
              const [x, y] = screen(boundaryPoint(curve.points, t));
              const [nx, ny] = boundaryNormal(curve.points, t, width, height);
              const angle = (Math.atan2(ny, nx) * 180) / Math.PI;
              const held = dragging?.kind === 'width' && dragging.end === end;
              // Below this width the two grips would cover the curve and each other.
              const reach = Math.max(boundaryWidth(curve, t) * size, 14 * px);
              return (
                <g key={end} transform={`translate(${x} ${y}) rotate(${angle})`}>
                  <line x1={-reach} x2={reach} stroke="white" strokeOpacity=".8" strokeWidth={px} pointerEvents="none" />
                  {([-1, 1] as const).map(side => {
                    const handle: Handle = { kind: 'width', end, side };
                    const length = held || isHovered(handle) ? 18 : 14;
                    return (
                      <g key={side} transform={`translate(${side * reach} 0)`}>
                        <rect x={-2 * px} y={(-length / 2) * px} width={4 * px} height={length * px} rx={2 * px} fill="white" stroke="#0008" strokeWidth={px} pointerEvents="none" />
                        <circle data-width={`${end}:${side}`} r={13 * px} fill="transparent" cursor="ew-resize" {...events(handle)} />
                      </g>
                    );
                  })}
                  {held && (
                    <g transform={`rotate(${-angle})`}>
                      <HandleLabel x={0} y={-22 * px} zoom={zoom} text={`${ja ? 'ぼかし' : 'Blur'} ${curve.softness[end].toFixed(2)}`} />
                    </g>
                  )}
                </g>
              );
            })}
            {points.map(([x, y], i) => {
              const handle: Handle = { kind: 'point', index: i };
              const r = (isHovered(handle) ? 6.5 : 5) * px;
              return (
                <g key={i}>
                  {i === 0 || i === 3
                    ? <rect x={x - r} y={y - r} width={r * 2} height={r * 2} rx={1.5 * px} fill="white" stroke="#0008" strokeWidth={px} pointerEvents="none" />
                    : <circle cx={x} cy={y} r={r} fill="#6366ff" stroke="white" strokeWidth={1.5 * px} pointerEvents="none" />}
                  <circle data-control={i} cx={x} cy={y} r={14 * px} fill="transparent" cursor="move" {...events(handle)} />
                </g>
              );
            })}
          </>
        )}
      </g>
    );
  }

  return <g ref={group} data-boundary>{curves.map(renderCurve)}</g>;
}

/** Adds, removes and adjusts boundary curves. Sits below the canvas like the Mesh tools. */
export function BoundaryCurveToolbar({ curves, selected, top, onSelect, onChange }: {
  curves: BoundaryCurve[];
  selected: number | null;
  top: number;
  onSelect: (index: number | null) => void;
  onChange: (curves: BoundaryCurve[]) => void;
}) {
  const ja = useLanguage().language === 'ja';
  const curve = selected === null ? undefined : curves[selected];
  const update = (patch: Partial<BoundaryCurve>) =>
    onChange(curves.map((c, i) => (i === selected ? { ...c, ...patch } : c)));
  const button = 'whitespace-nowrap px-2 py-1 hover:bg-k-muted aria-pressed:k-accent-select aria-pressed:text-k-on-select disabled:opacity-40';
  return (
    <div
      role="toolbar"
      data-viewport-ui
      aria-label={ja ? '境界カーブ' : 'Boundary curves'}
      onPointerDown={event => event.stopPropagation()}
      className="absolute left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 border border-white/10 bg-k-bg/90 p-1 text-xs text-k-text"
      style={{ top, pointerEvents: 'auto' }}
    >
      <button
        type="button"
        className={button}
        disabled={curves.length >= MAX_BOUNDARY_CURVES}
        title={ja ? '色の混ざりを区切るカーブを追加' : 'Add a curve that keeps colors apart'}
        onClick={() => {
          onChange([...curves, defaultBoundaryCurve(curves.length)]);
          onSelect(curves.length);
        }}
      >
        {ja ? '＋ 境界カーブ' : '+ Boundary'}
      </button>
      {curve && (
        <>
          <div className="w-44">
            <SliderField compact label={ja ? '分離' : 'Separation'} min={0} max={1} step={0.01} value={curve.strength} onChange={strength => update({ strength })} />
          </div>
          <button
            type="button"
            className={button}
            aria-pressed={curve.extend}
            title={ja ? '両端をまっすぐ延ばして画面全体を分ける' : 'Continue both ends straight across the canvas'}
            onClick={() => update({ extend: !curve.extend })}
          >
            {ja ? '端を延長' : 'Extend ends'}
          </button>
          <button
            type="button"
            className={button}
            onClick={() => {
              onChange(curves.filter((_, i) => i !== selected));
              onSelect(null);
            }}
          >
            {ja ? '削除' : 'Delete'}
          </button>
        </>
      )}
    </div>
  );
}
