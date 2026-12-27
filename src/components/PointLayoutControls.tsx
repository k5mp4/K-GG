import { useContext, useState } from 'react';
import { CanvasAspect } from './canvasAspect';
import { SliderField } from './SliderField';
import { useLanguage } from '../i18n/LanguageProvider';
import type { Axis, Layout } from '../lib/gradientLayout';

export function PointLayoutControls({
  count,
  onApply,
  onTransform,
  disabled = false,
}: {
  count: number;
  onApply: (axis: Axis, mode: Layout) => void;
  onTransform: (aspect: number, degrees: number, scale: number) => boolean;
  disabled?: boolean;
}) {
  const ja = useLanguage().language === 'ja';
  const aspect = useContext(CanvasAspect);
  const [degrees, setDegrees] = useState(0);
  const [scale, setScale] = useState(100);
  const [blocked, setBlocked] = useState(false);
  if (count < 2) return null;
  return (
    <div className="space-y-1">
      {(['align', 'space', 'flip'] as const).map((mode, i) => (
        <div key={mode} className="grid grid-cols-[1fr_3rem_3rem] items-center gap-1">
          <span>
            {
              (ja
                ? ['中央揃え', '均等配置', '位置を反転']
                : ['Align center', 'Distribute', 'Flip positions'])[i]
            }
          </span>
          {([0, 1] as const).map((axis) => (
            <button
              key={axis}
              type="button"
              disabled={disabled || (mode === 'space' && count < 3)}
              className="bg-k-field/60 py-1 hover:bg-k-muted disabled:opacity-30"
              onClick={() => onApply(axis, mode)}
            >
              {axis === 0 ? 'X' : 'Y'}
            </button>
          ))}
        </div>
      ))}
      <details>
        <summary className="cursor-pointer py-1">{ja ? '回転・拡大縮小' : 'Rotate & scale'}</summary>
        <SliderField
          compact
          label={ja ? '回転 °' : 'Angle °'}
          min={-180}
          max={180}
          step={1}
          value={degrees}
          onChange={setDegrees}
        />
        <SliderField
          compact
          label={ja ? '倍率 %' : 'Scale %'}
          min={1}
          max={400}
          step={1}
          value={scale}
          onChange={setScale}
        />
        <button
          type="button"
          disabled={disabled || (!degrees && scale === 100)}
          className="mt-1 w-full bg-k-muted py-1 hover:text-k-accent-text disabled:opacity-40"
          onClick={() => {
            const ok = onTransform(aspect, degrees, scale / 100);
            setBlocked(!ok);
            if (ok) {
              setDegrees(0);
              setScale(100);
            }
          }}
        >
          {ja ? '選択範囲に適用' : 'Apply to selection'}
        </button>
        {blocked && (
          <p role="alert">
            {ja ? '範囲を超えます。角度か倍率を調整してください。' : 'Out of bounds. Adjust angle or scale.'}
          </p>
        )}
      </details>
      {disabled && (
        <p className="text-tab-inactive">
          {ja ? 'キーのある点は個別に編集してください' : 'Edit keyed points individually'}
        </p>
      )}
    </div>
  );
}
