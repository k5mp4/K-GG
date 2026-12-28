import { useContext, useEffect, useRef, useState, type PointerEvent } from 'react';
import { applicationCommands } from '../application/commands';
import { useLanguage } from '../i18n/LanguageProvider';
import { CanvasAspect } from './canvasAspect';
import { useGradientTransform } from './useGradientTransform';

type TransformMode = 'grab' | 'rotate' | 'scale';
type AxisLock = 'x' | 'y' | null;

type Frame = {
  mode: TransformMode;
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
  angle: number;
  scale: number;
  rotateY: number;
  axisLock: AxisLock;
  cursor?: [number, number];
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return type !== 'range' && type !== 'checkbox' && type !== 'radio' && type !== 'button';
  }
  return false;
}

export function GradientTransformBox({
  width,
  height,
  zoom,
}: {
  width: number;
  height: number;
  zoom: number;
}) {
  const { points, selected, keyed, transformSelection, translateSelection } = useGradientTransform();
  const aspect = useContext(CanvasAspect);
  const ja = useLanguage().language === 'ja';
  const [preview, setPreview] = useState<Frame | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const active = useRef<AbortController | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const latestRef = useRef({
    points,
    selected,
    keyed,
    aspect,
    width,
    height,
    zoom,
    transformSelection,
    translateSelection,
  });
  useEffect(() => {
    latestRef.current = {
      points,
      selected,
      keyed,
      aspect,
      width,
      height,
      zoom,
      transformSelection,
      translateSelection,
    };
  });

  useEffect(() => () => active.current?.abort(), []);

  // Track pointer passively so pressing R / S / G immediately knows the cursor position.
  useEffect(() => {
    const onPointerMove = (e: globalThis.PointerEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, []);

  // Blender-style modal shortcuts: G (move), R (rotate), S (scale/stretch)
  useEffect(() => {
    const startModal = (mode: TransformMode) => {
      const snap = latestRef.current;
      if (snap.selected.length < 1 || snap.keyed || snap.width <= 0 || snap.height <= 0 || snap.zoom <= 0) return;
      const svg = svgRef.current;
      if (!svg) return;
      const bounds = svg.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;

      const xs = snap.selected.map((i) => snap.points[i][0] * snap.width);
      const ys = snap.selected.map((i) => (1 - snap.points[i][1]) * snap.height);
      const left = Math.min(...xs);
      const top = Math.min(...ys);
      const right = Math.max(...xs);
      const bottom = Math.max(...ys);
      const pad = 15 / snap.zoom;
      const base: Frame = {
        mode,
        x: (left + right) / 2,
        y: (top + bottom) / 2,
        w: (right - left) / 2 + pad,
        h: (bottom - top) / 2 + pad,
        dx: 0,
        dy: 0,
        angle: 0,
        scale: 1,
        rotateY: top > 3 * pad ? -1 : bottom + 3 * pad < snap.height ? 1 : 0,
        axisLock: null,
      };
      const pivotClientX = bounds.left + (base.x * bounds.width) / snap.width;
      const pivotClientY = bounds.top + (base.y * bounds.height) / snap.height;

      let startClient: { x: number; y: number } | null = lastPointerRef.current ? { ...lastPointerRef.current } : null;
      let axisLock: AxisLock = null;
      let pendingEv: globalThis.PointerEvent | null = null;
      let rafId = 0;

      const controller = new AbortController();
      active.current = controller;
      const options = { signal: controller.signal };
      applicationCommands.setIsGradientAnchorDragging(true);
      setPreview(base);

      const revert = () => {
        if (mode === 'grab') snap.translateSelection(0, 0);
        else snap.transformSelection(snap.aspect, 0, 1);
      };

      const applyEvent = (ev: globalThis.PointerEvent) => {
        if (!startClient) startClient = { x: ev.clientX, y: ev.clientY };
        const cursorSvg: [number, number] = [
          ((ev.clientX - bounds.left) * snap.width) / bounds.width,
          ((ev.clientY - bounds.top) * snap.height) / bounds.height,
        ];
        if (mode === 'grab') {
          const rawDx = (ev.clientX - startClient.x) / bounds.width;
          const rawDy = -(ev.clientY - startClient.y) / bounds.height;
          const dx = axisLock === 'y' ? 0 : rawDx;
          const dy = axisLock === 'x' ? 0 : rawDy;
          if (snap.translateSelection(dx, dy)) {
            setPreview({
              ...base,
              dx: dx * snap.width,
              dy: -dy * snap.height,
              axisLock,
              cursor: cursorSvg,
            });
          }
          return;
        }
        const sdx = startClient.x - pivotClientX;
        const sdy = startClient.y - pivotClientY;
        const startRadius = Math.hypot(sdx, sdy);
        const cdx = ev.clientX - pivotClientX;
        const cdy = ev.clientY - pivotClientY;

        if (mode === 'rotate') {
          const raw =
            startRadius >= 12
              ? (Math.atan2(sdx * cdy - sdy * cdx, sdx * cdx + sdy * cdy) * 180) / Math.PI
              : (ev.clientX - startClient.x) * 0.5;
          const degrees = ev.shiftKey ? Math.round(raw / 15) * 15 : raw;
          if (snap.transformSelection(snap.aspect, degrees, 1)) {
            setPreview({ ...base, angle: degrees, axisLock, cursor: cursorSvg });
          }
          return;
        }
        const rawFactor =
          startRadius >= 12
            ? Math.hypot(cdx, cdy) / startRadius
            : Math.exp((ev.clientX - startClient.x) / 120);
        const factor = Math.max(0.01, Math.min(4, rawFactor));
        if (snap.transformSelection(snap.aspect, 0, factor)) {
          setPreview({ ...base, scale: factor, axisLock, cursor: cursorSvg });
        }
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
        active.current = null;
        applicationCommands.setIsGradientAnchorDragging(false);
        setPreview(null);
      };

      const finish = (commit: boolean) => {
        if (commit) flush();
        else {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          pendingEv = null;
          revert();
        }
        controller.abort();
      };

      window.addEventListener(
        'pointermove',
        (ev) => {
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
        (ev) => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          if (ev.button === 0) finish(true);
          else if (ev.button === 2) finish(false);
        },
        { ...options, capture: true },
      );

      window.addEventListener(
        'contextmenu',
        (ev) => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
        },
        { ...options, capture: true },
      );

      window.addEventListener(
        'keydown',
        (ev) => {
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
              } as globalThis.PointerEvent);
            } else {
              setPreview((curr) => (curr ? { ...curr, axisLock } : curr));
            }
          }
        },
        { ...options, capture: true },
      );

      window.addEventListener('blur', () => finish(true), options);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (active.current || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (isEditableTarget(ev.target)) return;
      const snap = latestRef.current;
      if (snap.selected.length < 1 || snap.keyed) return;
      const code = ev.code;
      const mode: TransformMode | null =
        code === 'KeyG' ? 'grab' : code === 'KeyR' ? 'rotate' : code === 'KeyS' ? 'scale' : null;
      if (!mode) return;
      ev.preventDefault();
      ev.stopPropagation();
      startModal(mode);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (selected.length < 1 || keyed || width <= 0 || height <= 0 || zoom <= 0) return null;

  const xs = selected.map((i) => points[i][0] * width);
  const ys = selected.map((i) => (1 - points[i][1]) * height);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const right = Math.max(...xs);
  const bottom = Math.max(...ys);
  const pad = 15 / zoom;
  const base: Frame = {
    mode: 'scale',
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    w: (right - left) / 2 + pad,
    h: (bottom - top) / 2 + pad,
    dx: 0,
    dy: 0,
    angle: 0,
    scale: 1,
    rotateY: top > 3 * pad ? -1 : bottom + 3 * pad < height ? 1 : 0,
    axisLock: null,
  };
  const frame = preview ?? base;
  const { x, y, w, h, dx, dy, angle, scale, rotateY } = frame;
  const unit = 1 / zoom;
  const rx = w * scale;
  const ry = h * scale;
  // When the selection spans the full height, keep the grip inside the frame
  // and offset it from a possible anchor at the top edge's midpoint.
  const gripX = rotateY === 0 ? Math.min(32 * unit, rx * 0.55) : 0;
  const stemY = (rotateY || -1) * ry;
  const gripY = stemY + (rotateY || 1) * 24 * unit;
  const rotateLabel = ja ? '回転 (R)' : 'Rotate (R)';
  const scaleLabel = ja ? '拡大縮小 (S)' : 'Scale (S)';
  const moveLabel = ja ? '移動 (G)' : 'Move (G)';

  function start(e: PointerEvent<SVGElement>, mode: TransformMode) {
    if (e.button !== 0 || active.current) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    const bounds = target.ownerSVGElement!.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    const cx = bounds.left + (x * bounds.width) / width;
    const cy = bounds.top + (y * bounds.height) / height;
    const sdx = e.clientX - cx;
    const sdy = e.clientY - cy;
    const radius = Math.hypot(sdx, sdy);
    if (mode !== 'grab' && radius < 1) return;
    const startX = e.clientX;
    const startY = e.clientY;

    const controller = new AbortController();
    active.current = controller;
    const options = { signal: controller.signal };
    const id = e.pointerId;
    let pendingEv: globalThis.PointerEvent | null = null;
    let rafId = 0;

    target.setPointerCapture(id);
    applicationCommands.setIsGradientAnchorDragging(true);

    const applyEvent = (ev: globalThis.PointerEvent) => {
      if (mode === 'grab') {
        const uvDx = (ev.clientX - startX) / bounds.width;
        const uvDy = -(ev.clientY - startY) / bounds.height;
        if (translateSelection(uvDx, uvDy)) {
          setPreview({ ...base, mode, dx: uvDx * width, dy: -uvDy * height });
        }
        return;
      }
      const a = ev.clientX - cx;
      const b = ev.clientY - cy;
      const raw = (Math.atan2(sdx * b - sdy * a, sdx * a + sdy * b) * 180) / Math.PI;
      const degrees = mode === 'rotate' ? (ev.shiftKey ? Math.round(raw / 15) * 15 : raw) : 0;
      const factor = mode === 'rotate' ? 1 : Math.max(0.01, Math.min(4, Math.hypot(a, b) / radius));
      if (transformSelection(aspect, degrees, factor)) {
        setPreview({ ...base, mode, angle: degrees, scale: factor });
      }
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
      active.current = null;
      if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
      applicationCommands.setIsGradientAnchorDragging(false);
      setPreview(null);
    };

    const finish = (commit: boolean) => {
      if (commit) flush();
      else {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        pendingEv = null;
        if (mode === 'grab') translateSelection(0, 0);
        else transformSelection(aspect, 0, 1);
      }
      controller.abort();
    };

    target.addEventListener('lostpointercapture', () => finish(true), options);
    window.addEventListener('blur', () => finish(true), options);
    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key !== 'Escape') return;
        ev.stopImmediatePropagation();
        finish(false);
      },
      { ...options, capture: true },
    );
    window.addEventListener(
      'pointercancel',
      (ev) => {
        if (ev.pointerId !== id) return;
        finish(false);
      },
      options,
    );
    window.addEventListener(
      'pointerup',
      (ev) => {
        if (ev.pointerId === id) finish(true);
      },
      options,
    );
    window.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== id) return;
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
  }

  const showBox = selected.length >= 2;
  const hudText = preview
    ? preview.mode === 'grab'
      ? `${preview.axisLock ? `${preview.axisLock.toUpperCase()} ` : ''}${Math.round(dx)}, ${Math.round(-dy)}`
      : preview.mode === 'rotate'
        ? `${angle.toFixed(1)}°`
        : `${Math.round(scale * 100)}%`
    : null;

  return (
    <svg
      ref={svgRef}
      width={width}
      height={height}
      style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 25 }}
    >
      {showBox && (
        <g transform={`translate(${x + dx} ${y + dy}) rotate(${angle})`} fill="none" strokeWidth={unit}>
          <rect x={-rx} y={-ry} width={2 * rx} height={2 * ry} stroke="#0007" strokeWidth={3 * unit} />
          <rect x={-rx} y={-ry} width={2 * rx} height={2 * ry} stroke="#eeeefa" />
          {/* Draggable frame edge for moving the entire selection without clearing it. */}
          <rect
            x={-rx}
            y={-ry}
            width={2 * rx}
            height={2 * ry}
            fill="none"
            stroke="transparent"
            strokeWidth={12 * unit}
            pointerEvents="stroke"
            cursor="move"
            onPointerDown={(e) => start(e, 'grab')}
          >
            <title>{moveLabel}</title>
          </rect>
          <path d={`M${gripX} ${stemY} V${gripY}`} stroke="white" />
          {[-1, 1].flatMap((i) =>
            [-1, 1].map((j) => (
              <g
                key={i + ',' + j}
                transform={`translate(${i * rx} ${j * ry}) scale(${unit})`}
                pointerEvents="all"
                cursor={i === j ? 'nwse-resize' : 'nesw-resize'}
                onPointerDown={(e) => start(e, 'scale')}
              >
                <title>{scaleLabel}</title>
                <rect x="-10" y="-10" width="20" height="20" fill="transparent" />
                <rect x="-4.5" y="-4.5" width="9" height="9" fill="white" stroke="#414460" strokeWidth="1.5" />
              </g>
            )),
          )}
          <g
            transform={`translate(${gripX} ${gripY}) scale(${unit})`}
            pointerEvents="all"
            className="gradient-rotation-grip"
            cursor="grab"
            onPointerDown={(e) => start(e, 'rotate')}
          >
            <title>{rotateLabel}</title>
            <circle r="12" fill="transparent" />
            <circle className="gradient-control-point" r="6" fill="#6366ff" stroke="white" strokeWidth="2" />
          </g>
        </g>
      )}
      {preview?.cursor && preview.mode !== 'grab' && (
        <line
          x1={x}
          y1={y}
          x2={preview.cursor[0]}
          y2={preview.cursor[1]}
          stroke="rgba(255,255,255,.65)"
          strokeWidth={unit}
          strokeDasharray={`${4 * unit} ${4 * unit}`}
          pointerEvents="none"
        />
      )}
      {preview && hudText && (
        <g transform={`translate(${x + dx} ${y + dy - (showBox ? 0 : 24 * unit)}) scale(${unit})`}>
          <rect x="-38" y="-11" width="76" height="22" rx="4" fill="#151522dd" />
          <text textAnchor="middle" y="4" fill="white" fontSize="11">
            {hudText}
          </text>
        </g>
      )}
    </svg>
  );
}
