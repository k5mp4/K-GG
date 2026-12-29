import { useState } from 'react';
import { useGradientStore } from '../store/gradientStore';
import { Collapsible } from './Collapsible';
import { FreeformPanel } from './FreeformEditor';
import { useLanguage } from '../i18n/LanguageProvider';

export function GradientOverlay() {
  const { language } = useLanguage();
  const [open, setOpen] = useState(true);
  const selected = useGradientStore(s => s.gradient.gradientType === 'freeform' &&
    s.selectedGradientAnchors.some(i => i >= 0 && i < (s.gradient.freeform?.length || 4)));
  // The panel overlaps the canvas; step back while a handle is being dragged below it.
  const dragging = useGradientStore(s => s.isGradientAnchorDragging);
  if (!selected) return null;
  return (
    <section
      data-viewport-ui
      data-dragging={dragging}
      className="kgg-popover-in transition-opacity duration-150 data-[dragging=true]:pointer-events-none data-[dragging=true]:opacity-15 motion-reduce:transition-none absolute bottom-4 left-4 z-30 max-h-[65%] w-[248px] max-w-[calc(100%-32px)] overflow-y-auto border border-white/10 bg-k-bg/75 text-k-text backdrop-blur-md scrollbar-thin"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
        className="sticky top-0 z-10 flex w-full items-center gap-1.5 bg-k-bg/80 px-3 py-2 text-left text-xs font-semibold text-k-text select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-k-edge"
      >
        <svg
          className={`h-3 w-3 shrink-0 transition-transform duration-200 ${open ? 'rotate-180 text-k-accent-text' : 'text-tab-inactive'}`}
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
        <span>{language === 'ja' ? '選択ポイント' : 'Selected points'}</span>
      </button>
      <Collapsible isOpen={open} duration={0.2}>
        <div className="space-y-3 px-3 pb-3">
          <FreeformPanel />
        </div>
      </Collapsible>
    </section>
  );
}
