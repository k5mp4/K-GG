import { useEffect, useState } from 'react';
import type { UpdateState } from './types';
import { updateProgressPercent } from './updateState';
import { Icon } from '../../components/Icon';
import { IconButton } from '../../components/IconButton';
import { useLanguage } from '../../i18n/LanguageProvider';
import type { UiLanguage } from '../../i18n/language';

type UpdateDialogProps = {
  open: boolean;
  state: UpdateState;
  appVersion: string | null;
  onClose: () => void;
  onRetry: () => void;
  onInstall: () => void;
};

function formatDate(value: string | undefined, language: UiLanguage): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language === 'ja' ? 'ja-JP' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function UpdateDialog({
  open,
  state,
  appVersion,
  onClose,
  onRetry,
  onInstall,
}: UpdateDialogProps) {
  const { language, t } = useLanguage();
  const [confirmingInstall, setConfirmingInstall] = useState(false);
  const busy = state.status === 'downloading' || state.status === 'installing';
  const progress = updateProgressPercent(state);
  const releaseDate = formatDate(state.info?.date, language);
  const closeDialog = () => {
    setConfirmingInstall(false);
    onClose();
  };

  useEffect(() => {
    if (!open || busy) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConfirmingInstall(false);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-10">
      <button
        type="button"
        className="kgg-modal-backdrop-in absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm"
        onClick={closeDialog}
        disabled={busy}
        aria-label={t('common.close')}
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-dialog-title"
        className="kgg-modal-panel-in relative flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden border border-k-control bg-k-surface shadow-[0_28px_90px_rgba(0,0,0,0.65)]"
      >
        <div className="absolute inset-x-0 top-0 h-px bg-k-border" />
        <header className="flex shrink-0 items-center justify-between border-b border-k-border bg-k-bg/80 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center border border-k-accent-edge bg-k-notice text-k-accent-text">
              <Icon name="systemUpdate" className="text-[20px]" />
            </span>
            <div>
              <p className="text-[9px] font-display font-semibold uppercase tracking-[0.24em] text-k-accent-text">
                K-GG Desktop
              </p>
              <h2 id="update-dialog-title" className="font-display text-lg font-bold uppercase tracking-wider text-k-text">
                {t('update.title')}
              </h2>
            </div>
          </div>
          <IconButton
            icon="close"
            label={t('common.close')}
            onClick={closeDialog}
            disabled={busy}
            className="flex h-9 w-9 items-center justify-center text-tab-inactive transition-colors hover:bg-k-border hover:text-k-text disabled:cursor-not-allowed disabled:opacity-30"
            iconClassName="text-[20px]"
          />
        </header>

        <div className="min-h-0 overflow-y-auto p-6 scrollbar-thin">
          {state.status === 'checking' && (
            <div className="flex min-h-44 flex-col items-center justify-center gap-4 text-center">
              <Icon name="progress" className="animate-spin text-3xl text-k-accent-text" />
              <div>
                <p className="font-display text-sm font-semibold uppercase tracking-wider text-k-text">{t('update.checkingTitle')}</p>
                <p className="mt-2 text-xs text-tab-inactive">{t('update.checkingDescription')}</p>
              </div>
            </div>
          )}

          {state.status === 'upToDate' && (
            <div className="flex min-h-44 flex-col items-center justify-center gap-4 text-center">
              <Icon name="verified" className="text-4xl text-emerald-400" />
              <div>
                <p className="font-display text-base font-bold uppercase tracking-wider text-k-text">{t('update.upToDate')}</p>
                <p className="mt-2 text-sm text-k-text/75">
                  {t('update.upToDate')} {appVersion ? `v${appVersion}` : ''}
                </p>
              </div>
            </div>
          )}

          {state.status === 'available' && state.info && (
            <div className="space-y-5">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-y border-k-border py-4">
                <div>
                  <p className="text-[9px] font-display uppercase tracking-[0.2em] text-tab-inactive">{t('update.installed')}</p>
                  <p className="mt-1 font-display text-xl font-bold text-k-text">v{state.info.currentVersion}</p>
                </div>
                <Icon name="arrowForward" className="text-k-accent-text" />
                <div className="text-right">
                  <p className="text-[9px] font-display uppercase tracking-[0.2em] text-k-accent-text">{t('update.available')}</p>
                  <p className="mt-1 font-display text-xl font-bold text-k-accent-text">v{state.info.version}</p>
                </div>
              </div>

              {releaseDate && (
                <p className="text-[10px] font-display uppercase tracking-wider text-tab-inactive">
                  {t('update.published', { date: releaseDate })}
                </p>
              )}

              <div>
                <p className="mb-2 text-[10px] font-display font-semibold uppercase tracking-[0.18em] text-k-text">
                  {t('update.releaseNotes')}
                </p>
                <div className="max-h-48 overflow-y-auto border border-k-border bg-k-bg/55 p-4 text-sm leading-relaxed text-k-text/80 scrollbar-thin">
                  <p className="whitespace-pre-wrap">{state.info.notes?.trim() || t('update.noNotes')}</p>
                </div>
              </div>

              {confirmingInstall ? (
                <div className="border border-k-accent-edge bg-k-accent-line/10 p-4">
                  <div className="flex gap-3">
                    <Icon name="warning" className="mt-0.5 text-k-accent-text" />
                    <div>
                      <p className="text-sm font-semibold text-k-text">{t('update.confirmTitle')}</p>
                      <p className="mt-1 text-xs leading-relaxed text-k-text/70">
                        {t('update.confirmDescription')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingInstall(false)}
                      className="border border-k-border px-4 py-2 text-xs font-display font-semibold uppercase tracking-wider text-tab-inactive hover:border-k-control hover:text-k-text"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={onInstall}
                      className="border border-k-select-edge k-accent-face px-4 py-2 text-xs font-display font-bold uppercase tracking-wider text-k-text hover:bg-k-text hover:text-k-bg hover:border-k-control"
                    >
                      {t('update.start')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeDialog}
                    className="border border-k-border px-5 py-2.5 text-xs font-display font-semibold uppercase tracking-wider text-tab-inactive hover:border-k-control hover:text-k-text"
                  >
                    {t('common.later')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingInstall(true)}
                    className="border border-k-accent-edge bg-k-notice px-5 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-k-accent-text hover:k-accent-face hover:text-k-text"
                  >
                    {t('update.downloadInstall')}
                  </button>
                </div>
              )}
            </div>
          )}

          {(state.status === 'downloading' || state.status === 'installing') && (
            <div className="flex min-h-52 flex-col justify-center">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-[9px] font-display font-semibold uppercase tracking-[0.22em] text-k-accent-text">
                    {state.status === 'downloading' ? t('update.downloading') : t('update.installing')}
                  </p>
                  <p className="mt-2 text-sm text-k-text">
                    {state.status === 'downloading'
                      ? t('update.downloadingDescription')
                      : t('update.installingDescription')}
                  </p>
                </div>
                <span className="font-display text-2xl font-bold text-k-text">
                  {state.status === 'installing' ? '100%' : progress === null ? '—' : `${progress}%`}
                </span>
              </div>
              <div className="mt-6 h-2 overflow-hidden border border-k-border bg-k-bg">
                <div
                  className={`h-full bg-k-accent-line transition-[width] duration-200 ${
                    progress === null && state.status === 'downloading' ? 'w-1/3 animate-pulse' : ''
                  }`}
                  style={progress === null ? undefined : { width: `${state.status === 'installing' ? 100 : progress}%` }}
                />
              </div>
              <p className="mt-4 text-[10px] leading-relaxed text-tab-inactive">
                {t('update.keepOpen')}
              </p>
            </div>
          )}

          {state.status === 'error' && (
            <div className="space-y-5">
              <div className="flex gap-4 border border-red-400/45 bg-red-400/10 p-4">
                <Icon name="error" className="text-red-300" />
                <div>
                  <p className="font-display text-sm font-bold uppercase tracking-wider text-k-text">{t('update.failed')}</p>
                  <p className="mt-2 break-words text-xs leading-relaxed text-k-text/75">{state.error}</p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-tab-inactive">
                {t('update.failedDescription')}
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeDialog}
                  className="border border-k-border px-4 py-2 text-xs font-display font-semibold uppercase tracking-wider text-tab-inactive hover:text-k-text"
                >
                  {t('common.close')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingInstall(false);
                    onRetry();
                  }}
                  className="border border-k-accent-edge bg-k-notice px-4 py-2 text-xs font-display font-bold uppercase tracking-wider text-k-accent-text hover:k-accent-face hover:text-k-text"
                >
                  {t('common.retry')}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
