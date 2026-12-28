import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { applicationCommands as commands } from '../application/commands';
import { useLanguage } from '../i18n/LanguageProvider';
import { MAX_POINTS, emptiestSpot, point, rampLanes, shiftRampPositions, widestRampGap } from '../lib/freeform';
import { pointStyle } from './gradientHandles';
import { SliderField } from './SliderField';
import { Collapsible } from './Collapsible';
import { useFreeformPoints } from './useFreeformPoints';

const LANES = 2;
const LANE_HEIGHT = 18;

/** Shows where each Freeform point reads the ramp above it. `inset` is the ramp's own side margin in px. */
export function FreeformRampTrack({ inset }: { inset: number }) {
  const ja = useLanguage().language === 'ja';
  const { colors, points, selected, active, select, save, add, remove } = useFreeformPoints();
  const full = points.length >= MAX_POINTS;
  const lanes = rampLanes(points.map((p) => p.rampPosition), LANES);

  const addAt = (rampPosition: number) => {
    const [x, y] = emptiestSpot(points);
    add(x, y, point(x, y, '#e5b891', rampPosition));
  };
  const positionAt = (track: HTMLElement, clientX: number) => {
    const box = track.getBoundingClientRect();
    const position = (clientX - box.left - inset) / Math.max(1, box.width - inset * 2);
    return Math.max(0, Math.min(1, position));
  };

  function startDrag(e: PointerEvent<HTMLDivElement>, index: number) {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (e.shiftKey) {
      select(selected.includes(index) ? selected.filter((n) => n !== index) : [...selected, index]);
      return;
    }
    const ids = selected.includes(index) ? selected : [index];
    select(ids);
    const target = e.currentTarget;
    const track = target.parentElement!;
    const { pointerId } = e;
    const start = positionAt(track, e.clientX);
    const base = points;
    target.setPointerCapture(pointerId);
    commands.setIsGradientAnchorDragging(true);
    target.onpointermove = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const next = base[index].rampPosition + positionAt(track, ev.clientX) - start;
      save(shiftRampPositions(base, ids, index, next));
    };
    target.onlostpointercapture = () => {
      commands.setIsGradientAnchorDragging(false);
      target.onpointermove = null;
      target.onlostpointercapture = null;
    };
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>, index: number) {
    const ids = selected.includes(index) ? selected : [index];
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selected.includes(index)) remove();
    } else if (e.key === 'Enter' || e.key === ' ') {
      select([index]);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const step = (e.shiftKey ? 0.01 : 0.001) * (e.key === 'ArrowLeft' ? -1 : 1);
      select(ids);
      save(shiftRampPositions(points, ids, index, points[index].rampPosition + step));
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <div className="text-xs text-k-text">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-k-label">
          {ja ? '点' : 'Points'}{' '}
          <span className="tabular-nums text-tab-inactive">{points.length} / {MAX_POINTS}</span>
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            disabled={full}
            className="bg-k-field/60 shrink-0 whitespace-nowrap !px-1.5 !py-1 hover:bg-k-muted disabled:opacity-30"
            onClick={() => addAt(widestRampGap(points.map((p) => p.rampPosition)))}
          >
            {ja ? '点を追加' : 'Add point'}
          </button>
          <button
            type="button"
            disabled={!selected.length || selected.length === points.length}
            className="bg-k-field/60 shrink-0 whitespace-nowrap !px-1.5 !py-1 hover:bg-k-muted disabled:opacity-30"
            onClick={remove}
          >
            {ja ? '削除' : 'Delete'}
          </button>
        </div>
      </div>
      <div
        role="group"
        aria-label={ja ? 'Freeformのランプ位置' : 'Freeform ramp positions'}
        title={
          ja
            ? 'ドラッグで参照位置を調整、余白のクリックで点を追加、矢印キーで0.1%（Shiftで1%）移動'
            : 'Drag to move, click an empty area to add a point, arrow keys move by 0.1% (Shift 1%)'
        }
        className={`relative touch-none bg-k-field/60 ${full ? '' : 'cursor-crosshair'}`}
        style={{ height: LANES * LANE_HEIGHT + 4 }}
        onClick={(e: MouseEvent<HTMLDivElement>) => {
          if (e.target === e.currentTarget && !full && e.detail < 2) {
            addAt(Number(positionAt(e.currentTarget, e.clientX).toFixed(3)));
          }
        }}
      >
        {points.map((p, i) => {
          const isSelected = selected.includes(i);
          const percent = (p.rampPosition * 100).toFixed(1) + '%';
          return (
            <div
              key={i}
              role="slider"
              tabIndex={0}
              aria-label={(ja ? '点 ' : 'Point ') + (i + 1)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Number((p.rampPosition * 100).toFixed(1))}
              aria-valuetext={percent}
              data-selected={isSelected}
              title={(ja ? '点 ' : 'Point ') + (i + 1) + ' · ' + percent}
              className="absolute -translate-x-1/2 cursor-ew-resize touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge"
              style={{
                ...pointStyle(isSelected, colors[i].color),
                boxSizing: 'content-box',
                left: `calc(${inset}px + (100% - ${inset * 2}px) * ${p.rampPosition})`,
                top: 3 + lanes[i] * LANE_HEIGHT,
                zIndex: isSelected ? 1 : 0,
              }}
              onPointerDown={(e) => startDrag(e, i)}
              onKeyDown={(e) => onKeyDown(e, i)}
            />
          );
        })}
      </div>
      <Collapsible isOpen={Boolean(active)} duration={0.22}>
        <div className="pt-1.5">
          <SliderField
            compact
            disabled={!active}
            label={ja ? 'ランプ位置' : 'Ramp position'}
            value={active?.rampPosition ?? 0}
            min={0}
            max={1}
            step={0.001}
            format={(v) => (v * 100).toFixed(1) + '%'}
            onChange={(v) => {
              if (active) save(shiftRampPositions(points, selected, selected[selected.length - 1], v));
            }}
          />
        </div>
      </Collapsible>
    </div>
  );
}
