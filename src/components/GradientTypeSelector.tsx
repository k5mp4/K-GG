import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { GradientType } from '../types/gradient';
import { useLanguage } from '../i18n/LanguageProvider';
import type { MessageKey } from '../i18n/messages';
import { RiveIcon } from './RiveIcon';
import { Collapsible } from './Collapsible';

const TYPES: Array<{ value: GradientType; label: MessageKey; description: MessageKey }> = [
  { value: 'linear', label: 'gradient.type.linear', description: 'gradient.type.linearDescription' },
  { value: 'radial', label: 'gradient.type.radial', description: 'gradient.type.radialDescription' },
  { value: 'mesh', label: 'gradient.type.mesh', description: 'gradient.type.meshDescription' },
  { value: 'freeform', label: 'gradient.type.freeform', description: 'gradient.type.freeformDescription' },
];

function Anchor({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r={3} fill="currentColor" stroke="currentColor" strokeWidth="1.4" />;
}

function TypeDiagram({ type, active }: { type: GradientType; active: boolean }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <span className="rive-icon h-9 w-full">
    <svg viewBox="0 0 56 38" className="h-full w-full" aria-hidden="true" focusable="false">
      <rect x=".7" y=".7" width="54.6" height="36.6" rx="1" stroke="currentColor" strokeOpacity=".18" fill="var(--color-k-bg)" fillOpacity=".32" />
      <g data-rive-fallback="">
      {type === 'linear' && <><path d="M28 7v24" {...common} /><Anchor x={28} y={7} /><Anchor x={28} y={31} /></>}
      {type === 'radial' && <><circle cx="25" cy="19" r="12" {...common} /><path d="M25 19h12" {...common} /><Anchor x={25} y={19} /><Anchor x={37} y={19} /></>}
      {type === 'freeform' && <><circle cx="25" cy="18" r="13" strokeDasharray="2 3" {...common}/><path d="M13 23L25 18L34 15M21 11L25 18L28 25" {...common}/><Anchor x={25} y={18}/><Anchor x={44} y={27}/></>}
      {type === 'mesh' && <><path d="M13 9h30v20H13z" {...common} strokeOpacity=".45" /><path d="M13 9c8 5 22 5 30 0M13 29c8-5 22-5 30 0M13 9c5 5 5 15 0 20M43 9c-5 5-5 15 0 20" {...common} /><Anchor x={13} y={9} /><Anchor x={43} y={9} /><Anchor x={13} y={29} /><Anchor x={43} y={29} /></>}
      </g>
    </svg>
    <RiveIcon artboard={`GradientType/${type}`} active={active} />
    </span>
  );
}

type GradientTypeSelectorProps = {
  value: GradientType;
  onChange: (value: GradientType) => void;
  disabled?: boolean;
  actions?: ReactNode;
};

export function GradientTypeSelector({ value, onChange, disabled = false, actions }: GradientTypeSelectorProps) {
  const { t } = useLanguage();
  const radial = value === 'radial' || value === 'diamond' || value === 'angle';
  const selectedType = radial ? 'radial' : value;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const choose = (index: number) => {
    const normalized = (index + TYPES.length) % TYPES.length;
    if (TYPES[normalized].value !== selectedType) onChange(TYPES[normalized].value);
    refs.current[normalized]?.focus();
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); choose(index + 1); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); choose(index - 1); }
    if (event.key === 'Home') { event.preventDefault(); choose(0); }
    if (event.key === 'End') { event.preventDefault(); choose(TYPES.length - 1); }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(index); }
  };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-xs font-display uppercase tracking-wider text-k-label">{t('gradient.type')}</p>
        {actions}
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t('gradient.type')}>
        {TYPES.map((type, index) => {
          const checked = selectedType === type.value;
          const label = t(type.label);
          const description = t(type.description);
          return (
            <button key={type.value} ref={element => { refs.current[index] = element; }} type="button" role="radio"
              aria-checked={checked} aria-label={`${label}: ${description}`} title={`${label} — ${description}`}
              tabIndex={checked || (value === 'bezier' && index === 0) ? 0 : -1} disabled={disabled} onClick={() => { if (!checked) onChange(type.value); }}
              onKeyDown={event => handleKeyDown(event, index)}
              className={`group min-w-0 border px-1.5 pb-1.5 pt-1 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge disabled:cursor-not-allowed disabled:opacity-35 ${checked ? 'k-accent-select text-k-on-select border-k-select-edge' : 'border-transparent bg-k-field/60 text-tab-inactive hover:bg-k-muted/60 hover:text-k-text'}`}>
              <TypeDiagram type={type.value} active={checked} />
              <span className="block text-center text-[8px] font-display font-semibold uppercase wrap-anywhere">{label}</span>
            </button>
          );
        })}
      </div>
      <Collapsible isOpen={radial} duration={0.22}>
        <label className="flex items-center justify-between gap-2 pt-2 text-xs text-k-label">
          {t('gradient.radialVariant')}
          <select
            className="min-w-0 bg-k-field px-2 py-1 text-k-text"
            value={radial ? value : 'radial'}
            disabled={disabled}
            onChange={event => onChange(event.target.value as GradientType)}
          >
            <option value="radial">{t('gradient.type.radial')}</option>
            <option value="diamond">{t('gradient.type.diamond')}</option>
            <option value="angle">{t('gradient.type.angle')}</option>
          </select>
        </label>
      </Collapsible>
    </div>
  );
}
