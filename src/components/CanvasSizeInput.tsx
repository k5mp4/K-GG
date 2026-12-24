import { useEffect, useRef, useState } from 'react';
import { InputSize } from 'tweeq';
import { useLanguage } from '../i18n/LanguageProvider';
import { normalizeCanvasSize, type CanvasSize } from '../lib/canvasSize';

type Props = {
  width: number;
  height: number;
  lockAspect: boolean;
  onLockAspectChange: (locked: boolean) => void;
  onChange: (width: number, height: number) => void;
};

const RATIO_BUTTON = '[data-tq-part="ratio"]';

export function CanvasSizeInput({ width, height, lockAspect, onLockAspectChange, onChange }: Props) {
  const { t } = useLanguage();
  const rootRef = useRef<HTMLDivElement>(null);
  // Resizing reallocates every framebuffer, so edits stay here until they are confirmed.
  const [draft, setDraft] = useState<CanvasSize | null>(null);
  const draftRef = useRef<CanvasSize | null>(null);
  const updateDraft = (next: CanvasSize | null) => {
    draftRef.current = next;
    setDraft(next);
  };

  // InputSize owns its ratio lock and exposes no props for it or for names.
  useEffect(() => {
    const root = rootRef.current;
    const ratio = root?.querySelector<HTMLButtonElement>(RATIO_BUTTON);
    if (!root || !ratio) return;
    ratio.setAttribute('aria-label', t('canvas.lockAspect'));
    ratio.title = t('canvas.lockAspect');
    root.querySelectorAll('input').forEach((input, axis) => {
      input.setAttribute('aria-label', t(axis === 0 ? 'canvas.width' : 'canvas.height'));
    });
    if ((ratio.getAttribute('aria-pressed') === 'true') !== lockAspect) ratio.click();
  }, [lockAspect, t]);

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={t('canvas.size')}
      className="min-w-0 flex-1"
      onClick={event => {
        const ratio = (event.target as Element).closest(RATIO_BUTTON);
        if (ratio) onLockAspectChange(ratio.getAttribute('aria-pressed') !== 'true');
      }}
    >
      <InputSize
        value={draft ?? [width, height]}
        onChange={next => updateDraft(normalizeCanvasSize(next, draftRef.current ?? [width, height]))}
        onConfirm={() => {
          const next = draftRef.current;
          if (!next) return;
          updateDraft(null);
          if (next[0] !== width || next[1] !== height) onChange(next[0], next[1]);
        }}
      />
    </div>
  );
}
