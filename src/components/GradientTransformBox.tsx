import { useContext, useEffect, useRef, useState, type PointerEvent } from 'react';
import { applicationCommands } from '../application/commands';
import { useLanguage } from '../i18n/LanguageProvider';
import { CanvasAspect } from './canvasAspect';
import { useGradientTransform } from './useGradientTransform';

type Frame = { x: number; y: number; w: number; h: number; angle: number; scale: number; rotateY: number };

export function GradientTransformBox({
  width,
  height,
  zoom,
}: {
  width: number;
  height: number;
  zoom: number;
}) {
  const { points, selected, keyed, transformSelection } = useGradientTransform();
  const aspect = useContext(CanvasAspect);
  const ja = useLanguage().language === 'ja';
  const [preview, setPreview] = useState<Frame | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  if (selected.length < 2 || keyed || width <= 0 || height <= 0 || zoom <= 0) return null;

  const xs = selected.map((i) => points[i][0] * width);
  const ys = selected.map((i) => (1 - points[i][1]) * height);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const right = Math.max(...xs),
    bottom = Math.max(...ys);
  const pad = 15 / zoom;
  const base: Frame = {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    w: (right - left) / 2 + pad,
    h: (bottom - top) / 2 + pad,
    angle: 0,
    scale: 1,
    rotateY: top > 3 * pad ? -1 : bottom + 3 * pad < height ? 1 : 0,
  };
  const frame = preview ?? base;
  const { x, y, w, h, angle, scale, rotateY } = frame;
  const unit = 1 / zoom;
  const rx = w * scale,
    ry = h * scale;
  // When the selection spans the full height, keep the grip inside the frame
  // and offset it from a possible anchor at the top edge's midpoint.
  const gripX = rotateY === 0 ? Math.min(32 * unit, rx * 0.55) : 0;
  const stemY = (rotateY || -1) * ry;
  const gripY = stemY + (rotateY || 1) * 24 * unit;
  const rotateLabel = ja ? '回転' : 'Rotate';
  const scaleLabel = ja ? '拡大縮小' : 'Scale';

  function start(e: PointerEvent<SVGElement>, rotate: boolean) {
    if (e.button !== 0 || active.current) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    const bounds = target.ownerSVGElement!.getBoundingClientRect();
    const cx = bounds.left + (x * bounds.width) / width,
      cy = bounds.top + (y * bounds.height) / height;
    const dx = e.clientX - cx,
      dy = e.clientY - cy;
    const radius = Math.hypot(dx, dy);
    if (radius < 1) return;
    const controller = new AbortController();
    active.current = controller;
    const options = { signal: controller.signal };
    const id = e.pointerId;
    target.setPointerCapture(id);
    applicationCommands.setIsGradientAnchorDragging(true);
    controller.signal.onabort = () => {
      active.current = null;
      if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
      applicationCommands.setIsGradientAnchorDragging(false);
      setPreview(null);
    };
    const finish = () => controller.abort();
    target.addEventListener('lostpointercapture', finish, options);
    window.addEventListener('blur', finish, options);
    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key !== 'Escape') return;
        ev.stopImmediatePropagation();
        transformSelection(aspect, 0, 1);
        finish();
      },
      { ...options, capture: true },
    );
    window.addEventListener(
      'pointercancel',
      (ev) => {
        if (ev.pointerId !== id) return;
        transformSelection(aspect, 0, 1);
        finish();
      },
      options,
    );
    window.addEventListener(
      'pointerup',
      (ev) => {
        if (ev.pointerId === id) finish();
      },
      options,
    );
    window.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== id) return;
        const a = ev.clientX - cx,
          b = ev.clientY - cy;
        const raw = (Math.atan2(dx * b - dy * a, dx * a + dy * b) * 180) / Math.PI;
        const degrees = rotate ? (ev.shiftKey ? Math.round(raw / 15) * 15 : raw) : 0;
        const factor = rotate ? 1 : Math.max(0.01, Math.min(4, Math.hypot(a, b) / radius));
        if (transformSelection(aspect, degrees, factor))
          setPreview({ ...base, angle: degrees, scale: factor });
      },
      options,
    );
  }

  return (
    <svg
      width={width}
      height={height}
      style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 25 }}
    >
      <g transform={`translate(${x} ${y}) rotate(${angle})`} fill="none" strokeWidth={unit}>
        <rect x={-rx} y={-ry} width={2 * rx} height={2 * ry} stroke="#0007" strokeWidth={3 * unit} />
        <rect x={-rx} y={-ry} width={2 * rx} height={2 * ry} stroke="#eeeefa" />
        <path d={`M${gripX} ${stemY} V${gripY}`} stroke="white" />
        {[-1, 1].flatMap((i) =>
          [-1, 1].map((j) => (
            <g
              key={i + ',' + j}
              transform={`translate(${i * rx} ${j * ry}) scale(${unit})`}
              pointerEvents="all"
              cursor={i === j ? 'nwse-resize' : 'nesw-resize'}
              onPointerDown={(e) => start(e, false)}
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
          onPointerDown={(e) => start(e, true)}
        >
          <title>{rotateLabel}</title>
          <circle r="12" fill="transparent" />
          <circle className="gradient-control-point" r="6" fill="#6366ff" stroke="white" strokeWidth="2" />
        </g>
      </g>
      {preview && (
        <g transform={`translate(${x} ${y}) scale(${unit})`}>
          <rect x="-30" y="-11" width="60" height="22" rx="4" fill="#151522dd" />
          <text textAnchor="middle" y="4" fill="white" fontSize="12">
            {angle !== 0 ? angle.toFixed(1) + '°' : Math.round(scale * 100) + '%'}
          </text>
        </g>
      )}
    </svg>
  );
}
