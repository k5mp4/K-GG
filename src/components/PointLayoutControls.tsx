import { useLanguage } from '../i18n/LanguageProvider';
import type { Axis, Layout } from '../lib/gradientLayout';

export function PointLayoutControls({
  count,
  onApply,
  disabled = false,
}: {
  count: number;
  onApply: (axis: Axis, mode: Layout) => void;
  disabled?: boolean;
}) {
  const ja = useLanguage().language === 'ja';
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
              className="bg-k-bg/60 py-1 hover:bg-k-muted disabled:opacity-30"
              onClick={() => onApply(axis, mode)}
            >
              {axis === 0 ? 'X' : 'Y'}
            </button>
          ))}
        </div>
      ))}
      {disabled && (
        <p className="text-tab-inactive">
          {ja ? 'キーのある点は個別に編集してください' : 'Edit keyed points individually'}
        </p>
      )}
    </div>
  );
}
