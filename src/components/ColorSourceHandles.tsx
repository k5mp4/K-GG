import { useEffect, useRef, useState, type PointerEvent } from 'react';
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
import { transformFreeformArm, type HandleTransformMode } from '../lib/handleTransform';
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

type ArmModalHud = {
  mode: HandleTransformMode;
  armIndex: number;
  cursor?: [number, number];
  text: string;
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return type !== 'range' && type !== 'checkbox' && type !== 'radio' && type !== 'button';
  }
  return false;
}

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
  const [selectedArm, setSelectedArm] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [armModalHud, setArmModalHud] = useState<ArmModalHud | null>(null);
  // Kept after the pointer leaves, so the arc fades out where it was.
  const [sector, setSector] = useState(0);
  const modalActiveRef = useRef<AbortController | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const latestRef = useRef({ shape, size, zoom, hovered, selectedArm, onChange, onDragging });

  useEffect(() => {
    latestRef.current = { shape, size, zoom, hovered, selectedArm, onChange, onDragging };
  });

  useEffect(() => () => modalActiveRef.current?.abort(), []);

  useEffect(() => {
    const onMove = (e: globalThis.PointerEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  // Single-arm modal shortcuts: G (move arm tip), R (rotate arm), S (stretch arm)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (modalActiveRef.current) return;
      if (isEditableElement(event.target)) return;
      if (event.key === 'Escape') {
        if (latestRef.current.selectedArm !== null) {
          event.preventDefault();
          event.stopImmediatePropagation();
          setSelectedArm(null);
        }
        return;
      }
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const mode: HandleTransformMode | null =
        event.code === 'KeyG' ? 'grab' : event.code === 'KeyR' ? 'rotate' : event.code === 'KeyS' ? 'scale' : null;
      if (!mode) return;

      const snap = latestRef.current;
      const armIndex = snap.selectedArm ?? (snap.hovered?.kind === 'arm' ? snap.hovered.index : null);
      if (armIndex === null || !snap.shape.arms[armIndex]) return;
      const matrix = group.current?.getScreenCTM();
      if (!matrix) return;
      const inverse = matrix.inverse();
      const toLocal = (clientX: number, clientY: number): [number, number] => {
        const pt = new DOMPoint(clientX, clientY).matrixTransform(inverse);
        return [pt.x, pt.y];
      };
      const pivotScreen = new DOMPoint(0, 0).matrixTransform(matrix);

      event.preventDefault();
      event.stopImmediatePropagation();

      const initialShape = snap.shape;
      let startLocal: [number, number] | null = lastPointerRef.current
        ? toLocal(lastPointerRef.current.x, lastPointerRef.current.y)
        : null;
      let startClient: { x: number; y: number } | null = lastPointerRef.current ? { ...lastPointerRef.current } : null;
      let axisLock: 'x' | 'y' | null = null;
      let pendingEv: globalThis.PointerEvent | null = null;
      let rafId = 0;

      const controller = new AbortController();
      modalActiveRef.current = controller;
      const options = { signal: controller.signal };
      snap.onDragging(true);
      setArmModalHud({
        mode,
        armIndex,
        text: mode === 'grab' ? '0, 0' : mode === 'rotate' ? '0.0°' : '100%',
      });

      const applyEvent = (ev: globalThis.PointerEvent) => {
        const curLocal = toLocal(ev.clientX, ev.clientY);
        if (!startLocal) startLocal = curLocal;
        if (!startClient) startClient = { x: ev.clientX, y: ev.clientY };
        const dragOpts = { independent: ev.altKey, constrain: ev.shiftKey && mode !== 'rotate' };
        if (mode === 'grab') {
          const dxPx = axisLock === 'y' ? 0 : curLocal[0] - startLocal[0];
          const dyPx = axisLock === 'x' ? 0 : curLocal[1] - startLocal[1];
          snap.onChange({
            arms: transformFreeformArm(initialShape, armIndex, snap.size, 'grab', { dxPx, dyPx }, dragOpts),
          });
          setArmModalHud({
            mode,
            armIndex,
            cursor: curLocal,
            text: `${axisLock ? `${axisLock.toUpperCase()} ` : ''}${Math.round(dxPx)}, ${Math.round(-dyPx)}`,
          });
          return;
        }
        const sdx = startClient.x - pivotScreen.x;
        const sdy = startClient.y - pivotScreen.y;
        const startRadius = Math.hypot(sdx, sdy);
        const cdx = ev.clientX - pivotScreen.x;
        const cdy = ev.clientY - pivotScreen.y;
        if (mode === 'rotate') {
          const raw =
            startRadius >= 12
              ? (Math.atan2(sdx * cdy - sdy * cdx, sdx * cdx + sdy * cdy) * 180) / Math.PI
              : (ev.clientX - startClient.x) * 0.5;
          const degrees = ev.shiftKey ? Math.round(raw / 15) * 15 : raw;
          snap.onChange({
            arms: transformFreeformArm(initialShape, armIndex, snap.size, 'rotate', { degrees }, dragOpts),
          });
          setArmModalHud({ mode, armIndex, cursor: curLocal, text: `${degrees.toFixed(1)}°` });
          return;
        }
        const rawFactor =
          startRadius >= 12 ? Math.hypot(cdx, cdy) / startRadius : Math.exp((ev.clientX - startClient.x) / 120);
        const factor = Math.max(0.05, Math.min(4, rawFactor));
        snap.onChange({
          arms: transformFreeformArm(initialShape, armIndex, snap.size, 'scale', { scale: factor }, dragOpts),
        });
        setArmModalHud({ mode, armIndex, cursor: curLocal, text: `${Math.round(factor * 100)}%` });
      };

      const flush = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (pendingEv) {
          const last = pendingEv;
          pendingEv = null;
          applyEvent(last);
        }
      };

      controller.signal.onabort = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        pendingEv = null;
        modalActiveRef.current = null;
        snap.onDragging(false);
        setArmModalHud(null);
      };

      const finish = (commit: boolean) => {
        if (commit) flush();
        else {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          pendingEv = null;
          snap.onChange({ arms: initialShape.arms });
        }
        controller.abort();
      };

      window.addEventListener(
        'pointermove',
        ev => {
          pendingEv = ev;
          if (!rafId) {
            rafId = window.requestAnimationFrame(() => {
              rafId = 0;
              const next = pendingEv;
              pendingEv = null;
              if (next) applyEvent(next);
            });
          }
        },
        options,
      );
      window.addEventListener(
        'pointerdown',
        ev => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          if (ev.button === 0) finish(true);
          else if (ev.button === 2) finish(false);
        },
        { ...options, capture: true },
      );
      window.addEventListener(
        'contextmenu',
        ev => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
        },
        { ...options, capture: true },
      );
      window.addEventListener(
        'keydown',
        ev => {
          const key = ev.key.toLowerCase();
          if (ev.key === 'Escape') {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            finish(false);
            return;
          }
          if (ev.key === 'Enter') {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            finish(true);
            return;
          }
          if (mode === 'grab' && (key === 'x' || key === 'y') && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            axisLock = axisLock === key ? null : key;
            if (lastPointerRef.current) {
              applyEvent({
                clientX: lastPointerRef.current.x,
                clientY: lastPointerRef.current.y,
                shiftKey: ev.shiftKey,
                altKey: ev.altKey,
              } as globalThis.PointerEvent);
            }
          }
        },
        { ...options, capture: true },
      );
      window.addEventListener('blur', () => finish(true), options);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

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
    setSelectedArm(handle.kind === 'arm' ? handle.index : null);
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
        const selected = selectedArm === index;
        const linked = active === 'arm' && (shape.armMode ?? 'free') !== 'free';
        return (
          <g key={index} opacity={dim(active === 'arc' || on || linked)}>
            <line x2={tx} y2={ty} stroke="black" strokeOpacity=".3" strokeWidth={3 * px} pointerEvents="none" />
            <line x2={tx} y2={ty} stroke={selected ? 'var(--color-k-accent-line)' : 'white'} strokeWidth={(selected ? 2 : 1.5) * px} pointerEvents="none" />
            <circle data-hit={`arm-${index}`} cx={tx} cy={ty} r={HANDLE_LEAVE * px} fill="transparent" />
            <circle
              data-selected-arm={selected}
              cx={tx}
              cy={ty}
              r={(on || selected ? 6.5 : 5) * px}
              fill="white"
              stroke={selected ? 'var(--color-k-accent-line)' : '#0008'}
              strokeWidth={(selected ? 2 : 1) * px}
              pointerEvents="none"
            />
          </g>
        );
      })}
      {armModalHud?.cursor && armModalHud.mode !== 'grab' && (
        <line
          x1={0}
          y1={0}
          x2={armModalHud.cursor[0]}
          y2={armModalHud.cursor[1]}
          stroke="rgba(255,255,255,.65)"
          strokeWidth={px}
          strokeDasharray={`${4 * px} ${4 * px}`}
          pointerEvents="none"
        />
      )}
      {armModalHud && <HandleLabel x={0} y={-24 * px} zoom={zoom} text={armModalHud.text} />}
      {dragging && label && <HandleLabel x={labelAt[0]} y={labelAt[1]} zoom={zoom} text={label} />}
    </g>
  );
}
