import { useGradientTransform } from './useGradientTransform';
import { armModes, blendModes } from '../lib/freeform';
import { regularizeArms } from '../lib/colorSourceHandles';
import { ColorSourceHandles } from './ColorSourceHandles';
import { BoundaryCurveEditor, BoundaryCurveToolbar } from './BoundaryCurveEditor';
import { normalizeBoundaryCurves, type BoundaryCurve } from '../lib/boundaryCurve';
import { useGradientStore } from '../store/gradientStore';
import { arrangePoints } from '../lib/gradientLayout';
import { PointLayoutControls } from './PointLayoutControls';
import { Collapsible } from './Collapsible';
import { GradientMarquee } from './GradientMarquee';
import { useFreeformPoints } from './useFreeformPoints';
import { SliderField } from './SliderField';
import { PointPositionInput } from './PointPositionInput';
import { moveSelectedPoints } from '../lib/pointPositionInput';
import { handleTheme } from './gradientHandles';
import { useRef, useState, type PointerEvent } from 'react';
import { applicationCommands as commands } from '../application/commands';
import { MAX_POINTS, point } from '../lib/freeform';
import { useLanguage } from '../i18n/LanguageProvider';

const rad = Math.PI / 180;
/** Screen pixels around a point that catch it. */
const HIT_RADIUS = 14;
const setDragging = (active: boolean) => commands.setIsGradientAnchorDragging(active);

export function FreeformPanel() {
  const { transformSelection } = useGradientTransform();
  const { points, selected, active, update, add, remove, save } = useFreeformPoints();
  const [motionOpen, setMotionOpen] = useState(false);
  const ja = useLanguage().language === 'ja';
  const fields = [
    ['rampPosition', ja ? 'ランプ位置' : 'Ramp position', 0, 1, 0.001],
    ['radius', ja ? '半径' : 'Radius', 0.04, 2, 0.01],
    ['rotation', ja ? '回転 °' : 'Rotation °', -360, 360, 1],
    ['strength', ja ? '強さ' : 'Strength', 0.01, 4, 0.01],
    ['softness', ja ? '柔らかさ' : 'Softness', 0, 1, 0.01],
    ['opacity', ja ? '不透明度' : 'Opacity', 0, 1, 0.01],
  ] as const;
  return (
    <section className="space-y-2 text-xs text-k-text">
      {active && (
        <>
          <div
            className="grid grid-cols-2 gap-1"
            role="group"
            aria-label={ja ? 'ハンドル連動' : 'Handle mode'}
          >
            {armModes.map((mode, i) => (
              <button
                type="button"
                key={mode}
                aria-pressed={selected.every((n) => (points[n].armMode ?? 'free') === mode)}
                className="bg-k-field/60 py-1 hover:bg-k-muted aria-pressed:k-accent-select aria-pressed:text-k-on-select"
                onClick={() =>
                  save(
                    points.map((p, n) =>
                      selected.includes(n) ? { ...p, armMode: mode, arms: regularizeArms(p, mode) } : p,
                    ),
                  )
                }
              >
                {(ja ? ['自由', '均等', '楕円', '非対称'] : ['Free', 'Uniform', 'Ellipse', 'Asymmetric'])[i]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1" role="group" aria-label={ja ? '混色' : 'Blending'}>
            {blendModes.map((blend, i) => (
              <button
                key={blend}
                type="button"
                className="bg-k-field/60 py-1 hover:bg-k-muted aria-pressed:k-accent-select aria-pressed:text-k-on-select"
                aria-pressed={selected.every((n) => (points[n].blend ?? 'smooth') === blend)}
                onClick={() => update({ blend })}
              >
                {(ja ? ['標準', 'ガウス', 'シャープ'] : ['Smooth', 'Gaussian', 'Sharp'])[i]}
              </button>
            ))}
          </div>
          <PointLayoutControls
            key={selected.join(',')}
            onTransform={transformSelection}
            count={selected.length}
            onApply={(axis, mode) => {
              const next = arrangePoints(
                points.map((p) => [p.x, p.y]),
                selected,
                axis,
                mode,
              );
              save(points.map((p, i) => ({ ...p, x: next[i][0], y: next[i][1] })));
            }}
          />
          <PointPositionInput
            label={ja ? '位置' : 'Position'}
            value={[active.x, active.y]}
            min={0}
            max={1}
            onChange={(patch) => save(moveSelectedPoints(points, selected, active, patch))}
          />
          {fields.map(([key, label, min, max, step]) => (
            <SliderField
              key={key}
              compact
              label={label}
              min={min}
              max={max}
              step={step}
              value={active[key]}
              onChange={(v) => update({ [key]: v })}
            />
          ))}
          <div>
            <button
              type="button"
              aria-expanded={motionOpen}
              onClick={() => setMotionOpen((v) => !v)}
              className="flex w-full items-center gap-1.5 bg-transparent px-0 py-1 text-left text-xs text-k-text focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge"
            >
              <svg
                className={`h-3 w-3 shrink-0 transition-transform duration-200 ${motionOpen ? 'rotate-180 text-k-accent-text' : 'text-tab-inactive'}`}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m4 6 4 4 4-4" />
              </svg>
              <span>{ja ? 'ループアニメーション' : 'Loop motion'}</span>
            </button>
            <Collapsible isOpen={motionOpen} duration={0.2} unmountOnClose>
              <div className="space-y-2 pt-1">
                {(['drift', 'pulse', 'morph', 'cycles'] as const).map((key, i) => (
                  <SliderField
                    compact
                    key={key}
                    label={
                      (ja ? ['移動', '脈動', '形状変化', '周期数'] : ['Drift', 'Pulse', 'Morph', 'Cycles'])[i]
                    }
                    value={active[key] ?? (key === 'cycles' ? 1 : 0)}
                    min={key === 'cycles' ? 1 : 0}
                    max={key === 'cycles' ? 8 : key === 'drift' ? 0.5 : 1}
                    step={key === 'cycles' ? 1 : 0.01}
                    onChange={(v) => update({ [key]: v })}
                  />
                ))}
                <p className="text-tab-inactive">
                  {ja
                    ? 'アニメーションをオンにして再生。点は編集前の基準位置を表示。'
                    : 'Enable animation and play. Handles show base positions.'}
                </p>
              </div>
            </Collapsible>
          </div>
          <div className="flex justify-between">
            <button onClick={() => update({ arms: point(0, 0, '').arms, rotation: 0, radius: 0.28 })}>
              {ja ? '形状リセット' : 'Reset shape'}
            </button>
            <button
              disabled={points.length >= MAX_POINTS}
              onClick={() => add(active.x > 0.9 ? active.x - 0.06 : active.x + 0.06, active.y, active)}
            >
              {ja ? '複製' : 'Duplicate'}
            </button>
            <button disabled={selected.length === points.length} onClick={remove}>
              {ja ? '削除' : 'Delete'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function FreeformEditor({ width, height, zoom = 1 }: { width: number; height: number; zoom?: number }) {
  const ja = useLanguage().language === 'ja';
  const { colors, points, selected, index: activeIndex, active, select, save, add, remove } = useFreeformPoints();
  const curves = normalizeBoundaryCurves(useGradientStore((s) => s.gradient.freeformEdges));
  const [curveChoice, setCurveChoice] = useState<number | null>(null);
  const curve = curveChoice !== null && curves[curveChoice] ? curveChoice : null;
  const [hovered, setHovered] = useState<number | null>(null);
  const px = 1 / zoom;
  // Without curves the field is absent, and the gradient takes the same path as before the feature.
  const saveCurves = (next: BoundaryCurve[]) =>
    commands.setGradient({ freeformEdges: next.length ? normalizeBoundaryCurves(next) : undefined });
  const selectCurve = (index: number | null) => {
    setCurveChoice(index);
    if (index !== null) select([]);
  };
  const svg = useRef<SVGSVGElement>(null);
  const size = Math.min(width, height);
  function drag(e: PointerEvent<SVGElement>, i: number) {
    if (e.button !== 0) return;
    e.stopPropagation();
    svg.current?.focus();
    if (e.shiftKey) {
      select(selected.includes(i) ? selected.filter((n) => n !== i) : [...selected, i]);
      return;
    }
    const p = points[i];
    const copy = e.altKey && points.length < MAX_POINTS;
    const base = copy ? [...points, p] : points;
    const ids = copy ? [points.length] : selected.includes(i) ? selected : [i];
    select(ids);
    const dragBounds = svg.current!.getBoundingClientRect();
    const toLocal = (ev: { clientX: number; clientY: number }): [number, number] => [
      ((ev.clientX - dragBounds.left) * width) / dragBounds.width,
      ((ev.clientY - dragBounds.top) * height) / dragBounds.height,
    ];
    const [sx, sy] = toLocal(e);
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    setDragging(true);
    let pending: globalThis.PointerEvent | null = null;
    let rafId = 0;
    const apply = (ev: globalThis.PointerEvent) => {
      const [x, y] = toLocal(ev);
      save(
        base.map((q, j) =>
          ids.includes(j) ? { ...q, x: q.x + (x - sx) / width, y: q.y - (y - sy) / height } : q,
        ),
      );
    };
    target.onpointermove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      pending = ev;
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          const next = pending;
          pending = null;
          if (next) apply(next);
        });
      }
    };
    target.onlostpointercapture = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (pending) {
        const last = pending;
        pending = null;
        apply(last);
      }
      setDragging(false);
      target.onpointermove = null;
      target.onlostpointercapture = null;
    };
    if (copy) save(base);
  }
  return (
    <>
      <svg
        ref={svg}
        width={width}
        height={height}
        tabIndex={0}
        aria-label="Freeform"
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'visible',
          touchAction: 'none',
          pointerEvents: 'auto',
          outline: 'none',
        }}
        onPointerDownCapture={(e) => {
          if (!(e.target as Element).closest('[data-boundary]')) setCurveChoice(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            select([]);
            setCurveChoice(null);
          }
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.stopPropagation();
            e.preventDefault();
            if (curve === null) remove();
            else {
              saveCurves(curves.filter((_, i) => i !== curve));
              setCurveChoice(null);
            }
          }
        }}
      >
        <GradientMarquee
          width={width}
          height={height}
          onAdd={add}
          targets={points.flatMap((p, index) => {
            const x = p.x * width,
              y = (1 - p.y) * height;
            const tips = index === activeIndex
              ? p.arms.map((a) => {
                  const theta = (a.angle + p.rotation) * rad;
                  const r = size * p.radius * a.length;
                  return { index, x: x + r * Math.cos(theta), y: y + r * Math.sin(theta) };
                })
              : [];
            return [{ x, y, index }, ...tips];
          })}
        />
        <BoundaryCurveEditor
          curves={curves}
          selected={curve}
          width={width}
          height={height}
          zoom={zoom}
          onSelect={selectCurve}
          onChange={saveCurves}
          onDragging={setDragging}
        />
        {/* At rest a point shows only itself, on hover its reach, and when active its handles. */}
        {points.map(
          (p, i) =>
            i !== activeIndex &&
            (selected.includes(i) || hovered === i) && (
              <circle
                key={i}
                cx={p.x * width}
                cy={(1 - p.y) * height}
                r={p.radius * size}
                fill="none"
                stroke="white"
                strokeOpacity=".55"
                strokeWidth={1.25 * px}
                strokeDasharray={`${px} ${6 * px}`}
                strokeLinecap="round"
                pointerEvents="none"
              />
            ),
        )}
        {active && (
          <ColorSourceHandles
            key={activeIndex}
            x={active.x * width}
            y={(1 - active.y) * height}
            size={size}
            zoom={zoom}
            shape={active}
            labels={
              ja
                ? { radius: '半径', rotation: '回転', softness: '柔らかさ', spread: '広がり' }
                : { radius: 'Radius', rotation: 'Rotation', softness: 'Softness', spread: 'Spread' }
            }
            onChange={(patch) => save(points.map((p, i) => (i === activeIndex ? { ...p, ...patch } : p)))}
            onDragging={setDragging}
          />
        )}
        {points.map((p, i) => (
          <g key={i} transform={`translate(${p.x * width} ${(1 - p.y) * height}) scale(${px})`}>
            <circle
              className="gradient-control-point"
              data-selected={selected.includes(i)}
              r={handleTheme.radius}
              fill={colors[i].color}
              stroke="white"
              strokeWidth="2"
              pointerEvents="none"
              style={{
                filter: selected.includes(i)
                  ? 'drop-shadow(0 0 2px #6366ff)'
                  : 'drop-shadow(0 1px 2px #0006)',
              }}
            />
            <circle
              data-point={i}
              // Leaves the arms of a small source and the handles of a selected curve reachable.
              r={
                curve !== null
                  ? 8
                  : i === activeIndex
                    ? Math.min(HIT_RADIUS, Math.max(8, (p.radius * size * zoom) / 3))
                    : HIT_RADIUS
              }
              fill="transparent"
              cursor="move"
              onPointerDown={(e) => drag(e, i)}
              onPointerEnter={() => setHovered(i)}
              onPointerLeave={() => setHovered(null)}
            />
          </g>
        ))}
      </svg>
      <BoundaryCurveToolbar
        curves={curves}
        selected={curve}
        top={height + 10}
        onSelect={selectCurve}
        onChange={saveCurves}
      />
    </>
  );
}
