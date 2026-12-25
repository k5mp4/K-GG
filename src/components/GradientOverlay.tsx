import { useGradientStore } from '../store/gradientStore';
import { FreeformPanel } from './FreeformEditor';
import { useLanguage } from '../i18n/LanguageProvider';

export function GradientOverlay() {
  const { language } = useLanguage();
  const selected = useGradientStore(s => s.gradient.gradientType === 'freeform' &&
    s.selectedGradientAnchors.some(i => i >= 0 && i < (s.gradient.freeform?.length || 4)));
  // The panel overlaps the canvas; step back while a handle is being dragged below it.
  const dragging = useGradientStore(s => s.isGradientAnchorDragging);
  if (!selected) return null;
  return (
    <details
      open
      data-viewport-ui
      data-dragging={dragging}
      className="transition-opacity duration-150 data-[dragging=true]:pointer-events-none data-[dragging=true]:opacity-15 motion-reduce:transition-none absolute bottom-4 left-4 z-30 max-h-[65%] w-[248px] max-w-[calc(100%-32px)] overflow-y-auto border border-white/10 bg-k-bg/75 text-k-text backdrop-blur-md scrollbar-thin"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <summary className="sticky top-0 z-10 cursor-pointer select-none bg-k-bg/80 px-3 py-2 text-xs font-semibold">
        {language === 'ja' ? '選択ポイント' : 'Selected points'}
      </summary>
      <div className="space-y-3 px-3 pb-3">
        <FreeformPanel />
      </div>
    </details>
  );
}
