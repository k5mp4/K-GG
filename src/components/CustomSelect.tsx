import { useState, useRef, useEffect, type ReactNode } from 'react';
import { useDisclosureAnimation } from '../hooks/useDisclosureAnimation';
import { useInteractionSettings } from './InteractionSettingsContext';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeUiLabel } from '../i18n/uiLabels';
import { TextDropdown } from './TextDropdown';
import { Collapsible } from './Collapsible';

export interface Option {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  label?: string;
  className?: string;
  optionPreview?: (option: Option) => ReactNode;
  alwaysShowPreviews?: boolean;
  previewOnly?: boolean;
  localizeLabel?: boolean;
  localizeOptions?: boolean;
}

/** A labelled select. Text-only options use Tweeq's dropdown; options with a color preview use the list below. */
export function CustomSelect(props: CustomSelectProps) {
  return props.optionPreview ? <PreviewSelect {...props} /> : <TextSelect {...props} />;
}

function TextSelect({ value, options, onChange, label, className = '', localizeLabel = true, localizeOptions = true }: CustomSelectProps) {
  const { language } = useLanguage();
  const shownLabel = label && localizeLabel ? localizeUiLabel(label, language) : label;
  return (
    <div className={className}>
      {shownLabel && <label className="block text-xs mb-1 text-k-label font-display uppercase tracking-wider">{shownLabel}</label>}
      <TextDropdown
        value={value}
        options={options.map(option => ({ value: option.value, label: localizeOptions ? localizeUiLabel(option.label, language) : option.label }))}
        onChange={onChange}
        ariaLabel={shownLabel}
      />
    </div>
  );
}

function PreviewSelect({
  value,
  options,
  onChange,
  label,
  className = '',
  optionPreview,
  alwaysShowPreviews = false,
  previewOnly = false,
  localizeLabel = true,
  localizeOptions = true,
}: CustomSelectProps) {
  const { language } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const { hoverInteractionsEnabled } = useInteractionSettings();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);


  const selectedOption = options.find(o => o.value === value) || options[0];
  const isPreviewOnly = previewOnly && alwaysShowPreviews && Boolean(optionPreview);
  const previews = new Map(options.map(option => [option.value, optionPreview?.(option)]));

  useDisclosureAnimation(dropdownRef, isOpen && !isPreviewOnly);

  useEffect(() => {
    if (isPreviewOnly) setIsOpen(false);
  }, [isPreviewOnly]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div 
      ref={containerRef}
      className={`relative ${className}`}
      onMouseEnter={() => {
        if (!isPreviewOnly && hoverInteractionsEnabled) setIsOpen(true);
      }}
      onMouseLeave={() => {
        if (!isPreviewOnly && hoverInteractionsEnabled) setIsOpen(false);
      }}
    >
      {label && <label className="block text-xs mb-1 text-k-label font-display uppercase tracking-wider">{localizeLabel ? localizeUiLabel(label, language) : label}</label>}
      <Collapsible isOpen={!isPreviewOnly} duration={0.22}>
        <button
            ref={triggerRef}
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-expanded={isOpen}
            title={localizeOptions ? localizeUiLabel(selectedOption.label, language) : selectedOption.label}
            className="relative w-full overflow-hidden bg-k-surface border border-panel-border border-panel rounded-none px-2 py-1 text-sm text-k-strong text-left flex justify-between items-center hover:border-k-accent-edge transition-colors focus:outline-none focus:ring-1 focus:ring-k-edge"
          >
            {optionPreview && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-0">
                {previews.get(selectedOption.value)}
              </span>
            )}
            {optionPreview && <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/45" />}
            <span className="relative z-10 min-w-0 mr-2 flex-1 truncate">
              {localizeOptions ? localizeUiLabel(selectedOption.label, language) : selectedOption.label}
            </span>
            <svg
              className={`relative z-10 w-3 h-3 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
              fill="none" stroke="var(--color-k-text)" viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
            </svg>
        </button>
      </Collapsible>

      <div
        ref={dropdownRef}
        inert={!isOpen || isPreviewOnly}
        style={{ display: 'none' }}
        className={`${isPreviewOnly ? 'hidden ' : ''}absolute z-50 w-full mt-0 bg-k-surface border border-panel-border border-panel rounded-none shadow-xl overflow-hidden`}
      >
            <div className="py-1 max-h-60 overflow-y-auto scrollbar-thin">
              {options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  title={localizeOptions ? localizeUiLabel(option.label, language) : option.label}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className={`relative w-full overflow-hidden text-left px-3 py-1.5 text-sm transition-all duration-150 hover:k-accent-face ${
                    option.value === value ? 'k-accent-select text-k-strong' : 'text-k-text hover:text-k-text'
                  }`}
                >
                  {optionPreview && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
                    {previews.get(option.value)}
                    </span>
                  )}
                  {optionPreview && <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/45" />}
                  <span className="relative z-10 block truncate text-k-strong">
                    {localizeOptions ? localizeUiLabel(option.label, language) : option.label}
                  </span>
                </button>
              ))}
            </div>
        </div>

      <Collapsible isOpen={alwaysShowPreviews && Boolean(optionPreview)} duration={0.22}>
        <div className="grid grid-cols-2 gap-px border border-panel-border/70 bg-panel-border/70 p-px" aria-label="Option previews">
          {options.map((option) => (
            <button
              key={`preview-${option.value}`}
              type="button"
              onClick={() => onChange(option.value)}
              className={`relative min-w-0 h-8 overflow-hidden text-left transition-colors hover:bg-k-accent-line/20 focus:outline-none focus:ring-1 focus:ring-k-edge ${option.value === value ? 'k-accent-select' : 'bg-k-surface'}`}
              title={localizeOptions ? localizeUiLabel(option.label, language) : option.label}
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-0">
                {previews.get(option.value)}
              </span>
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/45" />
              <span className="relative z-10 flex h-full items-center truncate px-1.5 text-[9px] text-k-strong [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
                {localizeOptions ? localizeUiLabel(option.label, language) : option.label}
              </span>
            </button>
          ))}
        </div>
      </Collapsible>
    </div>
  );
}
