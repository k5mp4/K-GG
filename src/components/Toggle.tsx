import { useState, useSyncExternalStore } from 'react';
import { useLanguage } from '../i18n/LanguageProvider';
import { getRiveControls, subscribeRiveUi } from '../lib/riveUi';
import { RiveSwitch } from './RiveSwitch';

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'checkbox' | 'switch';
  className?: string;
  ariaLabel?: string;
  tabIndex?: number;
}

export function Toggle({ checked, onChange, size = 'md', variant = 'checkbox', className = '', ariaLabel, tabIndex }: ToggleProps) {
  const { t } = useLanguage();
  const loadedRive = useSyncExternalStore(subscribeRiveUi, getRiveControls, getRiveControls);
  const [riveFailed, setRiveFailed] = useState(false);
  if (variant === 'switch') {
    // Drawn by Rive once it has loaded, with a CSS look like Tweeq's InputSwitch until
    // then. It stays a button so that rows can use role="switch", roving tabIndex and
    // Alt+click (solo).
    const rive = riveFailed ? null : loadedRive;
    const trackSize = size === 'md' ? 'h-6 w-12' : 'h-5 w-10';
    const knobSize = size === 'md' ? 'h-4 w-4' : 'h-3 w-3';
    const knobTranslate = size === 'md' ? 'translate-x-6' : 'translate-x-5';

    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel ?? (checked ? t('common.enabled') : t('common.disabled'))}
        tabIndex={tabIndex}
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 inline-flex items-center rounded-full border p-0 transition-colors duration-150 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge focus-visible:ring-offset-1 focus-visible:ring-offset-k-bg ${
          trackSize
        } ${
          rive
            ? 'border-transparent bg-transparent'
            : checked
              ? 'border-k-text bg-k-text shadow-[0_0_0_1px_var(--color-k-bg)]'
              : 'border-k-control bg-k-muted shadow-[0_0_0_1px_var(--color-k-bg)] hover:border-k-label'
        } ${className}`}
      >
        {rive ? (
          <RiveSwitch ui={rive} checked={checked} scale={size === 'md' ? 1 : 40 / 48} onError={() => setRiveFailed(true)} />
        ) : (
          <span
            aria-hidden="true"
            className={`absolute left-[3px] top-1/2 -translate-y-1/2 rounded-full transition-[translate,background-color] duration-150 ease-out motion-reduce:transition-none ${
              knobSize
            } ${checked ? `bg-k-bg ${knobTranslate}` : 'bg-k-label translate-x-0'}`}
          />
        )}
      </button>
    );
  }

  const box = size === 'sm' ? 16 : 20;
  const icon = size === 'sm' ? 9 : 11;

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel ?? (checked ? t('common.enabled') : t('common.disabled'))}
      onClick={() => onChange(!checked)}
      style={{ width: box, height: box, padding: 0, background: 'none' }}
      className={`shrink-0 inline-flex items-center justify-center cursor-pointer rounded-none border-2 transition-colors duration-150 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge focus-visible:ring-offset-1 focus-visible:ring-offset-black ${
        checked
          ? 'bg-k-blue border-k-control'
          : 'bg-transparent border-k-control hover:border-k-control'
      } ${className}`}
    >
      <svg
        width={icon}
        height={icon}
        viewBox="0 0 10 8"
        fill="none"
        style={{ opacity: checked ? 1 : 0, transition: 'opacity 0.1s ease' }}
      >
        <polyline
          points="1,4 3.5,6.5 9,1"
          stroke="var(--color-k-text)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
