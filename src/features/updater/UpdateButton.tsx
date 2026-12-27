import type { UpdateStatus } from './types';
import { Icon } from '../../components/Icon';
import { useLanguage } from '../../i18n/LanguageProvider';

type UpdateButtonProps = {
  status: UpdateStatus;
  onClick: () => void;
};

export function UpdateButton({ status, onClick }: UpdateButtonProps) {
  const { t } = useLanguage();
  const available = status === 'available';
  const busy = status === 'checking' || status === 'downloading' || status === 'installing';
  const failed = status === 'error';

  return (
    <button
      type="button"
      onClick={(event) => {
        onClick();
        event.currentTarget.blur();
      }}
      className={`relative inline-flex min-w-10 items-center justify-center border px-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge ${
        available
          ? 'border-k-accent-edge bg-k-notice text-k-accent-text hover:bg-k-accent-line/25'
          : failed
            ? 'border-red-400/50 bg-red-400/10 text-red-300 hover:bg-red-400/20'
            : 'border-transparent bg-transparent text-tab-inactive hover:bg-k-surface hover:text-k-text'
      }`}
      title={available ? t('update.available') : t('common.checkUpdates')}
      aria-label={available ? t('update.available') : t('common.checkUpdates')}
    >
      <Icon
        name={busy ? 'progress' : 'systemUpdate'}
        className={`text-[18px] ${busy ? 'animate-spin' : ''}`}
      />
      {(available || failed) && (
        <span
          className={`absolute -right-1 -top-1 h-2.5 w-2.5 border-2 border-k-bg ${
            available ? 'bg-k-accent-line' : 'bg-red-400'
          }`}
          aria-hidden="true"
        />
      )}
    </button>
  );
}
