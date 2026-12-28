import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import helpContentJa from '../docs/help.md?raw';
import helpContentEn from '../docs/help.en.md?raw';
import type { UpdateStatus } from '../features/updater/types';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { useLanguage } from '../i18n/LanguageProvider';
import { ExternalLink } from './ExternalLink';

import ThirdPartyLicenses from './ThirdPartyLicenses';

const ONLINE_DOCS_URL = 'https://kagaribi15-grad.ke-goworks.com/docs/';

interface HelpPanelProps {
  onClose: () => void;
  appVersion: string | null;
  updateSupported: boolean;
  updateStatus: UpdateStatus;
  onCheckForUpdates: () => void;
}

export function HelpPanel({
  onClose,
  appVersion,
  updateSupported,
  updateStatus,
  onCheckForUpdates,
}: HelpPanelProps) {
  const [showLicenses, setShowLicenses] = useState(false);
  const checking = updateStatus === 'checking';
  const { language, t } = useLanguage();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-10">
      {/* 背景のぼかしとクリックで閉じる機能 */}
      <div 
        className="kgg-modal-backdrop-in absolute inset-0 bg-black/60 backdrop-blur-sm" 
        onClick={onClose}
      />
      
      {/* モーダル本体 */}
      <div className="kgg-modal-panel-in relative bg-k-surface w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-none shadow-2xl border border-k-control flex flex-col">
        {/* ヘッダー */}
        <div className="sticky top-0 bg-k-surface border-b border-k-control p-4 flex justify-between items-center z-10 shrink-0">
          <h2 className="text-xl font-display font-bold text-k-text flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-k-accent-text">
              <circle cx="12" cy="12" r="10"></circle>
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
            {t('help.title')}
          </h2>
          <div className="flex items-center gap-4">
            <ExternalLink
              href={ONLINE_DOCS_URL}
              className="text-sm text-k-accent-text hover:text-k-strong underline decoration-k-accent-text/30 underline-offset-4 transition-colors font-medium flex items-center gap-1"
            >
              <span>{t('common.onlineDocs')}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
            </ExternalLink>
            <IconButton
              icon="close"
              label={t('common.close')}
              onClick={onClose}
              className="p-1.5"
              iconClassName="text-[20px]"
            />
          </div>
        </div>

        <div className="flex gap-2 border-b border-panel-border px-5 py-2">
          <button type="button" aria-pressed={!showLicenses} onClick={() => setShowLicenses(false)} className="px-3 py-2 text-sm text-k-accent-text">{t('help.title')}</button>
          <button type="button" aria-pressed={showLicenses} onClick={() => setShowLicenses(true)} className="px-3 py-2 text-sm text-k-accent-text">{t('help.licenses')}</button>
        </div>
        {/* コンテンツエリア (スクロール可能) */}
        <div className="p-8 text-k-text overflow-y-auto scrollbar-thin">
          {showLicenses ? <ThirdPartyLicenses /> : <ReactMarkdown
            components={{
              a: ({ href, children }) => href ? (
                <ExternalLink href={href} className="text-k-accent-text hover:text-k-strong underline decoration-k-accent-text/30 underline-offset-4 transition-colors">
                  {children}
                </ExternalLink>
              ) : <span>{children}</span>,
              h1: ({ children }) => <h1 className="hidden">{children}</h1>,
              h2: ({ children }) => <h2 className="text-lg font-display font-bold mt-8 mb-4 text-k-text border-l-4 border-k-edge pl-3 bg-k-accent-line/5 py-1">{children}</h2>,
              h3: ({ children }) => <h3 className="text-md font-display font-semibold mt-6 mb-2 text-k-strong">{children}</h3>,
              p: ({ children }) => <p className="text-sm leading-relaxed mb-4 text-k-text/80">{children}</p>,
              ul: ({ children }) => <ul className="list-disc list-outside ml-5 space-y-2 mb-6">{children}</ul>,
              li: ({ children }) => <li className="text-sm text-k-text/80">{children}</li>,
              code: ({ children }) => <code className="bg-k-bg px-1.5 py-0.5 rounded-none text-xs text-k-strong border border-k-control font-display">{children}</code>,
              hr: () => <hr className="border-k-control my-8" />,
              strong: ({ children }) => <strong className="font-bold text-k-text">{children}</strong>,
            }}
          >
            {language === 'ja' ? helpContentJa : helpContentEn}
          </ReactMarkdown>}
        </div>
        <footer className="flex shrink-0 flex-col gap-3 border-t border-k-border bg-k-bg/65 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[9px] font-display font-semibold uppercase tracking-[0.22em] text-tab-inactive">
              {t('help.desktop')}
            </p>
            <p className="mt-1 font-display text-sm font-bold text-k-text">
              {appVersion ? t('common.version', { version: appVersion }) : t('common.webBuild')}
            </p>
          </div>
          {updateSupported && (
            <button
              type="button"
              onClick={onCheckForUpdates}
              disabled={checking}
              className="inline-flex items-center justify-center gap-2 border border-k-accent-edge bg-k-notice px-4 py-2 text-[10px] font-display font-bold uppercase tracking-wider text-k-accent-text transition-colors hover:k-accent-face hover:text-k-text disabled:cursor-wait disabled:opacity-60"
            >
              <Icon
                name={checking ? 'progress' : 'systemUpdate'}
                className={`text-[15px] ${checking ? 'animate-spin' : ''}`}
              />
              {checking ? t('common.checking') : t('common.checkUpdates')}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
