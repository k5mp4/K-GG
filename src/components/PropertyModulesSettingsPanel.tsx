import { useId } from 'react';
import { Toggle } from './Toggle';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { useLanguage } from '../i18n/LanguageProvider';
import { setUiStyle, UI_STYLES, useUiStyle } from '../lib/uiStyle';
import type { VjSettings } from '../features/vj/vjSettings';

type PropertyModulesSettingsPanelProps = {
  hoverSwitchEnabled: boolean;
  onHoverSwitchChange: (enabled: boolean) => void;
  histogramEnabled?: boolean;
  onHistogramEnabledChange?: (enabled: boolean) => void;
  onRefreshApp: () => void;
  onClose: () => void;
  layoutMode?: VjSettings['layoutMode'];
  onLayoutModeChange?: (mode: VjSettings['layoutMode']) => void;
};

export function PropertyModulesSettingsPanel({
  hoverSwitchEnabled,
  onHoverSwitchChange,
  histogramEnabled = false,
  onHistogramEnabledChange,
  onRefreshApp,
  onClose,
  layoutMode = 'editor',
  onLayoutModeChange,
}: PropertyModulesSettingsPanelProps) {
  const { language, setLanguage, t } = useLanguage();
  const uiStyle = useUiStyle();
  const titleId = useId();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-10">
      <div
        className="kgg-modal-backdrop-in absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="kgg-modal-panel-in relative flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden border border-k-control bg-k-surface shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-k-control bg-k-surface p-4">
          <h2 id={titleId} className="flex items-center gap-2 text-lg font-display font-bold text-k-text">
            <Icon name="settings" className="text-[20px] text-k-accent-text" />
            {t('settings.title')}
          </h2>
          <IconButton
            icon="close"
            label={t('common.close')}
            onClick={onClose}
            className="p-1.5"
            iconClassName="text-[20px]"
          />
        </div>

        <div className="space-y-5 overflow-y-auto p-6 scrollbar-thin">
          {onLayoutModeChange && <div className="border border-k-border bg-k-bg/55 p-4">
            <p className="text-sm font-display font-semibold text-k-text">{t('settings.layout')}</p>
            <p className="mt-1 text-xs leading-relaxed text-tab-inactive">{t('settings.vjDescription')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('settings.layout')}>
              {(['editor', 'vj'] as const).map(mode => <button key={mode} type="button" role="radio" aria-checked={layoutMode === mode}
                onClick={() => onLayoutModeChange(mode)}
                className={`border px-3 py-2 text-xs font-display font-bold focus-visible:ring-2 focus-visible:ring-k-edge ${layoutMode === mode ? 'k-accent-select text-k-strong border-k-select-edge' : 'border-k-border bg-k-surface text-tab-inactive'}`}>
                {t(mode === 'editor' ? 'settings.editorLayout' : 'settings.vjLayout')}
              </button>)}
            </div>
          </div>}
          <div className="border border-k-border bg-k-bg/55 p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-display font-semibold uppercase tracking-wider text-k-text">
                  {t('settings.hoverInteractions')}
                </p>
                <div className="mt-1 min-h-[58px] space-y-1 text-xs leading-relaxed text-tab-inactive">
                  <p>
                    {hoverSwitchEnabled ? t('settings.hoverEnabled') : t('settings.hoverDisabled')}
                  </p>
                </div>
              </div>
              <Toggle
                variant="switch"
                size="sm"
                checked={hoverSwitchEnabled}
                onChange={onHoverSwitchChange}
                className="mt-0.5"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-k-border pt-4">
            <span className="text-[10px] font-display font-semibold uppercase tracking-widest text-k-label">
              {t('settings.currentMode')}
            </span>
            <span className={`text-[10px] font-display font-bold uppercase tracking-widest ${hoverSwitchEnabled ? 'text-k-accent-text' : 'text-k-strong'}`}>
              {hoverSwitchEnabled ? t('settings.hover') : t('settings.clickOnly')}
            </span>
          </div>

          {onHistogramEnabledChange && <div className="border border-k-border bg-k-bg/55 p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-display font-semibold uppercase tracking-wider text-k-text">{t('settings.histogram')}</p>
                <p className="mt-1 text-xs leading-relaxed text-tab-inactive">{t('settings.histogramDescription')}</p>
              </div>
              <Toggle
                variant="switch"
                size="sm"
                checked={histogramEnabled}
                onChange={onHistogramEnabledChange}
                ariaLabel={t('settings.histogram')}
                className="mt-0.5"
              />
            </div>
          </div>}

          <div className="border border-k-border bg-k-bg/55 p-4">
            <p className="text-sm font-display font-semibold uppercase tracking-wider text-k-text">{t('settings.style')}</p>
            <p className="mt-1 text-xs leading-relaxed text-tab-inactive">{t('settings.styleDescription')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('settings.style')}>
              {UI_STYLES.map(option => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={uiStyle === option}
                  onClick={() => setUiStyle(option)}
                  className={`border px-3 py-2 text-xs font-display font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge ${uiStyle === option ? 'k-accent-select text-k-strong border-k-select-edge' : 'border-k-border bg-k-surface text-tab-inactive hover:text-k-text'}`}
                >
                  {t(option === 'kagaribi' ? 'settings.styleKagaribi' : 'settings.styleInk')}
                </button>
              ))}
            </div>
          </div>

          <div className="border border-k-border bg-k-bg/55 p-4">
            <p className="text-sm font-display font-semibold uppercase tracking-wider text-k-text">{t('settings.language')}</p>
            <p className="mt-1 text-xs leading-relaxed text-tab-inactive">{t('settings.languageDescription')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('settings.language')}>
              {(['ja', 'en'] as const).map(option => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={language === option}
                  onClick={() => setLanguage(option)}
                  className={`border px-3 py-2 text-xs font-display font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge ${language === option ? 'k-accent-select text-k-strong border-k-select-edge' : 'border-k-border bg-k-surface text-tab-inactive hover:text-k-text'}`}
                >
                  {t(option === 'ja' ? 'settings.japanese' : 'settings.english')}
                </button>
              ))}
            </div>
          </div>

          <div className="border border-amber-300/30 bg-amber-300/5 p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-display font-semibold uppercase tracking-wider text-k-text">
                  {t('settings.renderRecovery')}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-tab-inactive">
                  {t('settings.renderRecoveryDescription')}
                </p>
              </div>
              <button
                type="button"
                onClick={onRefreshApp}
                className="inline-flex shrink-0 items-center gap-1.5 border border-amber-300/50 bg-amber-300/10 px-3 py-2 text-[10px] font-display font-bold uppercase tracking-wider text-amber-200 transition-colors hover:bg-amber-300/20 hover:text-k-text focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge"
              >
                <Icon name="restart" className="text-[14px]" />
                {t('common.refreshApp')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
