import { useEffect, useRef } from 'react';
import { InputPosition } from 'tweeq';
import { AnimationPropertyControls } from './AnimationPropertyControls';
import { useKeyframedValue, writeAutoKeyframe } from './keyframedValue';
import { positionFromInput, positionToInput, type PositionPatch } from '../lib/pointPositionInput';

type Props = {
  label: string;
  /** Normalized position with the origin at the bottom left. */
  value: readonly [number, number];
  min: number;
  max: number;
  trackIds?: readonly [string, string];
  /** Receives only the axes that changed and are not driven by keyframes. */
  onChange: (patch: PositionPatch) => void;
};

export function PointPositionInput({ label, value, min, max, trackIds, onChange }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const x = useKeyframedValue(trackIds?.[0], value[0]);
  const y = useKeyframedValue(trackIds?.[1], value[1]);
  const shown = positionToInput([x, y]);

  // Tweeq's InputPosition does not accept names for its parts.
  useEffect(() => {
    rootRef.current?.querySelector('[data-tq-component="input-translate"]')?.setAttribute('aria-label', label);
    rootRef.current?.querySelectorAll('input').forEach((input, axis) => {
      input.setAttribute('aria-label', `${label} ${axis === 0 ? 'X' : 'Y'}`);
    });
  }, [label]);

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-k-label">{label} (%)</span>
        {trackIds && (
          <div className="flex items-center gap-2 text-[10px] text-tab-inactive">
            {trackIds.map((trackId, axis) => (
              <span key={trackId} className="flex items-center gap-1">
                {axis === 0 ? 'X' : 'Y'}
                <AnimationPropertyControls trackId={trackId} label={axis === 0 ? 'X' : 'Y'} value={value[axis]} compact />
              </span>
            ))}
          </div>
        )}
      </div>
      <div ref={rootRef} role="group" aria-label={label}>
        <InputPosition
          value={shown}
          min={positionToInput([min, max])}
          max={positionToInput([max, min])}
          step={0.1}
          onChange={next => {
            const patch = positionFromInput(shown, next).map((axisValue, axis) => (
              axisValue === undefined || writeAutoKeyframe(trackIds?.[axis], axisValue) ? undefined : axisValue
            )) as [number | undefined, number | undefined];
            if (patch[0] !== undefined || patch[1] !== undefined) onChange(patch);
          }}
        />
      </div>
    </div>
  );
}
