import { useGradientTransform } from './useGradientTransform';
import { armModes, blendModes, dragArm } from '../lib/freeform';
import { arrangePoints } from '../lib/gradientLayout';
import { PointLayoutControls } from './PointLayoutControls';
import { GradientMarquee } from './GradientMarquee';
import { buildRampTextureData } from '../lib/gradientRampUtils';
import { SliderField } from './SliderField';
import { handleTheme } from './gradientHandles';
import { useRef, useMemo, type PointerEvent } from 'react';
import { applicationCommands as commands } from '../application/commands';
import { useGradientStore } from '../store/gradientStore';
import { MAX_POINTS, sampleFreePoints, normalizeFreeform, point, type FreePoint } from '../lib/freeform';
import { useLanguage } from '../i18n/LanguageProvider';

const rad = Math.PI / 180;

function usePoints() {
  const g = useGradientStore((s) => s.gradient);
  const ramp = useMemo(
    () =>
      buildRampTextureData(
        g.stops,
        g.rampInterpolation,
        g.rampMirror,
        g.opacityStops,
        g.rampColorMode,
        g.rampVariable,
        g.rampRepeat,
        g.rampOffset,
      ),
    [
      g.stops,
      g.rampInterpolation,
      g.rampMirror,
      g.opacityStops,
      g.rampColorMode,
      g.rampVariable,
      g.rampRepeat,
      g.rampOffset,
    ],
  );
  const points = normalizeFreeform(g.freeform);
  const colors = sampleFreePoints(points, ramp);
  const selected = useGradientStore((s) => s.selectedGradientAnchors).filter((i) => !!points[i]);
  const index = selected.at(-1) ?? -1;
  const active = points[index];
  const select = commands.setSelectedGradientAnchors;
  const save = (next: FreePoint[]) => commands.setGradient({ freeform: normalizeFreeform(next) });
  const update = (patch: Partial<FreePoint>) =>
    save(points.map((p, i) => (selected.includes(i) ? { ...p, ...patch } : p)));
  function add(x: number, y: number, source?: FreePoint) {
    if (points.length >= MAX_POINTS) return;
    save([...points, source ? { ...source, x, y } : point(x, y, '#e5b891')]);
    select([points.length]);
  }
  function remove() {
    if (selected.length && selected.length < points.length) {
      save(points.filter((_, i) => !selected.includes(i)));
      select([]);
    }
  }
  return { colors, points, selected, index, active, select, save, update, add, remove };
}

export function FreeformPanel() {
  const { transformSelection } = useGradientTransform();
  const { points, selected, active, update, add, remove, save } = usePoints();
  const ja = useLanguage().language === 'ja';
  const fields = [
    ['rampPosition', ja ? 'ランプ位置' : 'Ramp position', 0, 1, 0.001],
    ['x', 'X', 0, 1, 0.001],
    ['y', 'Y', 0, 1, 0.001],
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
                className="bg-k-bg/60 py-1 hover:bg-k-muted aria-pressed:bg-fire/20 aria-pressed:text-fire"
                onClick={() => update({ armMode: mode })}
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
                className="bg-k-bg/60 py-1 hover:bg-k-muted aria-pressed:bg-fire/20 aria-pressed:text-fire"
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
          <details>
            <summary className="cursor-pointer py-1">{ja ? 'ループアニメーション' : 'Loop motion'}</summary>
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
          </details>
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

export function FreeformEditor({ width, height }: { width: number; height: number }) {
  const { colors, points, selected, select, save, add, remove } = usePoints();
  const svg = useRef<SVGSVGElement>(null);
  const size = Math.min(width, height);
  function local(e: { clientX: number; clientY: number }) {
    const b = svg.current!.getBoundingClientRect();
    return [((e.clientX - b.left) * width) / b.width, ((e.clientY - b.top) * height) / b.height];
  }
  function drag(e: PointerEvent<SVGElement>, i: number, mode: 'move' | 'rotate' | 'scale' | 'arm', arm = 0) {
    if (e.button !== 0) return;
    e.stopPropagation();
    svg.current?.focus();
    if (e.shiftKey && mode === 'move') {
      select(selected.includes(i) ? selected.filter((n) => n !== i) : [...selected, i]);
      return;
    }
    const p = points[i];
    const copy = e.altKey && mode === 'move' && points.length < MAX_POINTS;
    const base = copy ? [...points, p] : points;
    const ids = copy ? [points.length] : mode === 'move' && selected.includes(i) ? selected : [i];
    select(ids);
    const [sx, sy] = local(e);
    const cx = p.x * width,
      cy = (1 - p.y) * height;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    commands.setIsGradientAnchorDragging(true);
    target.onpointermove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const [x, y] = local(ev);
      const angle = Math.atan2(y - cy, x - cx) / rad;
      const length = Math.hypot(x - cx, y - cy) / size;
      save(
        base.map((q, j) => {
          if (!ids.includes(j)) return q;
          if (mode === 'move') return { ...q, x: q.x + (x - sx) / width, y: q.y - (y - sy) / height };
          if (mode === 'scale') return { ...q, radius: length };
          if (mode === 'rotate')
            return { ...q, rotation: (q.rotation + angle - Math.atan2(sy - cy, sx - cx) / rad) % 360 };
          return {
            ...q,
            arms: dragArm(q, arm, (angle - q.rotation) % 360, length / q.radius),
          };
        }),
      );
    };
    target.onlostpointercapture = () => {
      commands.setIsGradientAnchorDragging(false);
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
        onKeyDown={(e) => {
          if (e.key === 'Escape') select([]);
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.stopPropagation();
            e.preventDefault();
            remove();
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
            const tips = selected.includes(index)
              ? p.arms.map((a) => {
                  const theta = (a.angle + p.rotation) * rad;
                  const r = size * p.radius * a.length;
                  return { index, x: x + r * Math.cos(theta), y: y + r * Math.sin(theta) };
                })
              : [];
            return [{ x, y, index }, ...tips];
          })}
        />
        {points.map((p, i) => {
          const r = p.radius * size;
          return (
            <g key={i} transform={'translate(' + p.x * width + ' ' + (1 - p.y) * height + ')'} stroke="white">
              {selected.includes(i) && (
                <g transform={'rotate(' + p.rotation + ')'}>
                  <circle r={r} fill="none" strokeDasharray="3 4" strokeOpacity=".75" pointerEvents="none" />
                  <circle
                    r={r}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="12"
                    cursor="nwse-resize"
                    onPointerDown={(e) => drag(e, i, 'scale')}
                  />
                  <path
                    d={
                      'M ' +
                      r * 0.5 +
                      ' ' +
                      -r * 0.866 +
                      ' A ' +
                      r +
                      ' ' +
                      r +
                      ' 0 0 1 ' +
                      r * 0.866 +
                      ' ' +
                      -r * 0.5
                    }
                    fill="none"
                    strokeWidth="5"
                    strokeLinecap="round"
                    cursor="grab"
                    onPointerDown={(e) => drag(e, i, 'rotate')}
                  />
                  {p.arms.map((a, k) => (
                    <g key={k} transform={'rotate(' + a.angle + ')'}>
                      <line x2={r * a.length} strokeWidth={handleTheme.armWidth} pointerEvents="none" />
                      <circle
                        cx={r * a.length}
                        r="6"
                        fill="white"
                        cursor="crosshair"
                        onPointerDown={(e) => drag(e, i, 'arm', k)}
                      />
                    </g>
                  ))}
                </g>
              )}
              <circle
                className="gradient-control-point"
                data-selected={selected.includes(i)}
                r={handleTheme.radius}
                vectorEffect="non-scaling-stroke"
                fill={colors[i].color}
                strokeWidth="2"
                cursor="move"
                style={{
                  filter: selected.includes(i)
                    ? 'drop-shadow(0 0 2px #6366ff)'
                    : 'drop-shadow(0 1px 2px #0006)',
                }}
                onPointerDown={(e) => drag(e, i, 'move')}
              />
            </g>
          );
        })}
      </svg>
    </>
  );
}
