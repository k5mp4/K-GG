const FEEDBACK_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSePMMNDY7CyVlqA84fr6TEpiSUmbCBPk8gmcooUmD7S8qtMjg/viewform?usp=publish-editor';
import { IconButton } from './IconButton';
import { useLanguage } from '../i18n/LanguageProvider';
import { ExternalLink } from './ExternalLink';

type FeedbackPanelProps = {
  onClose: () => void;
};

export function FeedbackPanel({ onClose }: FeedbackPanelProps) {
  const { t } = useLanguage();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-10">
      <div
        className="kgg-modal-backdrop-in absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="kgg-modal-panel-in relative bg-k-surface w-full max-w-lg max-h-[85vh] overflow-hidden rounded-none shadow-2xl border border-k-control flex flex-col">
        <div className="sticky top-0 bg-k-surface border-b border-k-control p-4 flex justify-between items-center z-10 shrink-0">
          <h2 className="text-xl font-display font-bold text-k-text flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-k-accent-text">
              <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
              <path d="M8 9h8" />
              <path d="M8 13h5" />
            </svg>
            {t('common.feedback')}
          </h2>
          <IconButton
            icon="close"
            label={t('common.close')}
            onClick={onClose}
            className="text-tab-inactive hover:text-k-text p-1.5 rounded-none hover:bg-k-border transition-colors"
            iconClassName="text-[20px]"
          />
        </div>

        <div className="p-8 space-y-6 text-k-text overflow-y-auto scrollbar-thin">
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-k-text/85">{t('feedback.description')}</p>
          </div>

          <ExternalLink
            href={FEEDBACK_FORM_URL}
            className="flex items-center justify-between gap-3 border border-k-accent-edge bg-k-accent-line/10 px-4 py-3 text-sm text-k-text hover:bg-k-accent-line/20 hover:border-k-accent-edge transition-colors"
          >
            <span className="min-w-0 truncate">{t('feedback.openForm')}</span>
            <svg className="shrink-0 text-k-accent-text" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          </ExternalLink>

          <p className="break-all text-xs leading-relaxed text-tab-inactive">
            {FEEDBACK_FORM_URL}
          </p>
        </div>
      </div>
    </div>
  );
}
