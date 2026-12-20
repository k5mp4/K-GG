import { useRef, type PointerEvent } from 'react';
import { applicationCommands as commands } from '../application/commands';
import { useGradientStore } from '../store/gradientStore';
import { MAX_POINTS, normalizeFreeform, point, type FreePoint } from '../lib/freeform';
import { useLanguage } from '../i18n/LanguageProvider';

const rad = Math.PI / 180;

function usePoints() {
  const points = normalizeFreeform(useGradientStore((s) => s.gradient.freeform));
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
  return { points, selected, index, active, select, save, update, add, remove };
}

export function FreeformPanel() {
  const { points, selected, index, active, select, update, add, remove } = usePoints();
  const ja = useLanguage().language === 'ja';
  const fields = [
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
      <div className="flex justify-between">
        <strong>
          {ja ? '色点' : 'Color points'} · {points.length}/{MAX_POINTS}
        </strong>
        <button disabled={points.length >= MAX_POINTS} onClick={() => add(0.5, 0.5)}>
          {ja ? '＋ 追加' : '+ Add'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {points.map((p, i) => (
          <button
            key={i}
            aria-label={'Point ' + (i + 1)}
            aria-pressed={selected.includes(i)}
            className="size-5 rounded-full border border-white/50 aria-pressed:ring-2 ring-fire ring-offset-1"
            style={{ background: p.color }}
            onClick={() => select([i])}
          />
        ))}
      </div>
      {active && (
        <>
          <label className="flex items-center gap-2">
            #{index + 1}
            <input
              type="color"
              className="h-6 w-12"
              value={active.color}
              onChange={(e) => update({ color: e.target.value })}
            />
            {active.color}
          </label>
          {fields.map(([key, label, min, max, step]) => (
            <label key={key} className="flex items-center gap-2">
              <span className="w-16">{label}</span>
              <input
                className="min-w-0 flex-1 accent-fire"
                type="range"
                min={min}
                max={max}
                step={step}
                value={active[key]}
                onChange={(e) => update({ [key]: e.target.valueAsNumber })}
              />
              <input
                className="w-16 bg-k-bg px-1"
                type="number"
                min={min}
                max={max}
                step={step}
                key={active[key]}
                defaultValue={+active[key].toFixed(3)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  if (e.target.value) update({ [key]: e.target.valueAsNumber });
                }}
              />
            </label>
          ))}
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
      <p className="opacity-70">
        {ja
          ? '余白をダブルクリックして色点を追加。下のランプは色点に影響しません。'
          : 'Double-click empty space to add a point. The ramp below does not affect point colors.'}
      </p>
    </section>
  );
}

export function FreeformEditor({ width, height }: { width: number; height: number }) {
  const { points, selected, select, save, update, add, remove, active } = usePoints();
  const svg = useRef<SVGSVGElement>(null);
  const picker = useRef<HTMLInputElement>(null);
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
            arms: q.arms.map((a, k) =>
              k === arm ? { angle: (angle - q.rotation) % 360, length: length / q.radius } : a,
            ),
          };
        }),
      );
    };
    target.onlostpointercapture = () => {
      target.onpointermove = null;
    };
    if (copy) save(base);
  }
  return (
    <>
      <input
        hidden
        type="color"
        ref={picker}
        value={active?.color ?? '#ffffff'}
        onChange={(e) => update({ color: e.target.value })}
      />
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
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) select([]);
        }}
        onDoubleClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const [x, y] = local(e);
          add(x / width, 1 - y / height);
        }}
      >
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
                    strokeWidth="4"
                    strokeLinecap="round"
                    cursor="grab"
                    onPointerDown={(e) => drag(e, i, 'rotate')}
                  />
                  {p.arms.map((a, k) => (
                    <g key={k} transform={'rotate(' + a.angle + ')'}>
                      <line x2={r * a.length} strokeWidth="1.5" pointerEvents="none" />
                      <circle
                        cx={r * a.length}
                        r="5"
                        fill="white"
                        cursor="crosshair"
                        onPointerDown={(e) => drag(e, i, 'arm', k)}
                      />
                    </g>
                  ))}
                </g>
              )}
              <circle
                r={selected.includes(i) ? 9 : 6}
                fill={p.color}
                strokeWidth="2"
                cursor="move"
                style={{
                  filter: selected.includes(i)
                    ? 'drop-shadow(0 0 2px #6366ff)'
                    : 'drop-shadow(0 1px 2px #0006)',
                }}
                onPointerDown={(e) => drag(e, i, 'move')}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  picker.current?.click();
                }}
              />
            </g>
          );
        })}
      </svg>
    </>
  );
}
