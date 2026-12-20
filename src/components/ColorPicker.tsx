import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { InputColor } from 'tweeq';
import { useLanguage } from '../i18n/LanguageProvider';

interface Props {
  color: string;
  onChange: (newColor: string) => void;
  onClose?: () => void;
}

export function ColorSwatch({ color, onChange }: Props) {
  const { t } = useLanguage();
  const native = useRef<HTMLInputElement>(null);
  const pressed = useRef<number | null>(null);
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);
  const hex = /^#[a-f0-9]{6}$/i.test(color) ? color : '#ffffff';
  return (
    <div className="flex items-center gap-2">
      <div className="k-color-anchor">
        <div
          className="k-color-swatch shrink-0"
          style={{ width: 'var(--tq-input-height, 26px)' }}
          onPointerDownCapture={e => {
            if (e.isPrimary && e.button === 0) pressed.current = e.pointerId;
          }}
          onPointerUpCapture={e => {
            if (pressed.current !== e.pointerId || e.button !== 0) return;
            pressed.current = null;
            // Tweeq owns drag and long press. Dispose its short-click listener
            // before pointerup bubbles to document so only one palette opens.
            if (e.currentTarget.querySelector('[data-tq-tweaking]')) return;
            flushSync(() => setRevision(n => n + 1));
            native.current?.click();
          }}
          onPointerCancelCapture={e => {
            if (pressed.current !== e.pointerId) return;
            pressed.current = null;
            if (!e.currentTarget.querySelector('[data-tq-tweaking]')) {
              flushSync(() => setRevision(n => n + 1));
            }
          }}
          onClick={e => {
            if (e.detail === 0) native.current?.click();
          }}
        >
          <InputColor key={revision} value={hex} onChange={onChange} alpha={false}
            aria-label={t('common.colorPicker')} />
        </div>
        <input
          ref={native}
          type="color"
          tabIndex={-1}
          className="k-color-native"
          value={hex}
          aria-label={t('common.colorPicker')}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <input
        type="text"
        aria-label="HEX"
        maxLength={7}
        spellCheck={false}
        className="w-20 bg-k-bg px-2 py-1 font-mono text-xs text-k-text"
        value={draft ?? hex.toUpperCase()}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') setDraft(null);
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        onBlur={() => {
          if (draft && /^#?[a-f0-9]{6}$/i.test(draft)) onChange('#' + draft.replace('#', ''));
          setDraft(null);
        }}
      />
    </div>
  );
}

export function ColorPicker({ color, onChange, onClose }: Props) {
  const { t } = useLanguage();
  return (
    <div className="k-color-picker relative flex flex-col gap-3 p-4 bg-[#1A1A1A]/95 backdrop-blur-md border border-white/10 shadow-2xl overflow-visible group">
      <div className="flex items-center justify-between mb-1">
        <span className="k-color-picker__title text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 select-none">
          {t('common.colorPicker')}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="k-color-picker__close w-8 h-8 p-0 flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-all duration-200 rounded-full z-10"
            title={t('common.close')}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              xmlns="http://www.w3.org/2000/svg"
              style={{ display: 'block', pointerEvents: 'none' }}
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      <ColorSwatch color={color} onChange={onChange} />
    </div>
  );
}
