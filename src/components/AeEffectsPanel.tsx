import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AeEffectsCatalog, AeEffectStatus, AeParamDescription, AePlugin } from '../adapters/aeEffects';
import { applicationCommands } from '../application/commands';
import { useLanguage } from '../i18n/LanguageProvider';
import { aeEffectsRuntime, requestAeEffectsRedraw } from '../lib/aeEffectsRuntime';
import { applyPositionPatch } from '../lib/pointPositionInput';
import { useGradientStore } from '../store/gradientStore';
import { AE_EFFECTS_MAX, type AeEffect, type AeParamValue } from '../types/aeEffects';
import { ColorSwatch } from './ColorPicker';
import { Collapsible } from './Collapsible';
import { CustomSelect } from './CustomSelect';
import { PointPositionInput } from './PointPositionInput';
import { SliderField } from './SliderField';
import { Toggle } from './Toggle';

const buttonClass = 'bg-k-text/10 px-2 py-0.5 text-[10px] text-k-strong transition-all hover:bg-k-text/20 hover:text-k-text disabled:opacity-50';
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A step that divides the range into a few hundred round values. */
export function getAeSliderStep(min: number, max: number): number {
  const range = Math.abs(max - min);
  return range > 0 ? 10 ** Math.max(-4, Math.floor(Math.log10(range / 100))) : 0.01;
}

type ParamProps = {
  param: AeParamDescription;
  value: AeParamValue | undefined;
  onChange: (value: AeParamValue) => void;
};

function AeParamControl({ param, value, onChange }: ParamProps) {
  const { name, kind } = param;
  // Labels come from the plugin and stay as it wrote them.
  switch (kind) {
    case 'float':
    case 'integer':
    case 'angle': {
      const min = kind === 'angle' ? -3600 : param.min ?? 0;
      const max = kind === 'angle' ? 3600 : param.max ?? 100;
      const step = kind === 'float' ? getAeSliderStep(min, max) : 1;
      const current = typeof value === 'number' ? value : 0;
      return <SliderField label={name} value={current} min={min} max={max} step={step} onChange={onChange} />;
    }
    case 'checkbox':
      return (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-k-label">{name}</span>
          <Toggle variant="switch" size="xs" checked={value === true} ariaLabel={name} onChange={onChange} />
        </div>
      );
    case 'color':
      return (
        <div className="flex items-center justify-between gap-3" role="group" aria-label={name}>
          <span className="text-xs text-k-label">{name}</span>
          <ColorSwatch color={typeof value === 'string' ? value : '#000000'} onChange={onChange} />
        </div>
      );
    case 'popup':
      return (
        <CustomSelect
          label={name}
          localizeLabel={false}
          localizeOptions={false}
          value={String(value ?? 1)}
          // Popup values count from 1, and `(-` is a separator line.
          options={(param.choices ?? []).flatMap((label, index) => (label.startsWith('(-') ? [] : { value: String(index + 1), label }))}
          onChange={next => onChange(Number(next))}
        />
      );
    case 'point':
    case 'point3d': {
      const [x, y, z] = Array.isArray(value) ? value : [0.5, 0.5, 0];
      const rest = kind === 'point3d' ? [z ?? 0] : [];
      return (
        <>
          {/* The input counts Y from the bottom, After Effects from the top. */}
          <PointPositionInput
            label={name}
            value={[x, 1 - y]}
            min={-1}
            max={2}
            onChange={patch => {
              const [nextX, nextY] = applyPositionPatch([x, 1 - y], patch);
              onChange([nextX, 1 - nextY, ...rest]);
            }}
          />
          {kind === 'point3d' && (
            <SliderField label={`${name} Z`} value={z ?? 0} min={-2} max={2} step={0.001} onChange={next => onChange([x, y, next])} />
          )}
        </>
      );
    }
    default:
      return null;
  }
}

type EffectProps = {
  effect: AeEffect;
  index: number;
  count: number;
  status: AeEffectStatus | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (patch: Partial<AeEffect>) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
};

function AeEffectRow({ effect, index, count, status, open, onOpenChange, onChange, onMove, onRemove }: EffectProps) {
  const { t } = useLanguage();
  const [params, setParams] = useState<AeParamDescription[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || params) return;
    let cancelled = false;
    aeEffectsRuntime.service.describe(effect.plugin).then(
      next => { if (!cancelled) setParams(next); },
      cause => { if (!cancelled) setError(errorText(cause)); },
    );
    return () => { cancelled = true; };
  }, [open, params, effect.plugin]);

  const visible = params?.filter(param => !param.hidden && param.kind !== 'groupEnd') ?? [];
  const unsupported = visible.filter(param => param.kind === 'unsupported').length;
  const failed = status && status.state !== 'ok';

  return (
    <li className="kgg-list-item-in border-t border-panel-border py-2 first:border-t-0" data-ae-effect={effect.plugin}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
          className={`group flex min-w-0 flex-1 items-center gap-1.5 bg-transparent text-left text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge ${effect.enabled ? 'text-k-text' : 'text-tab-inactive'}`}
          title={effect.name}
        >
          <svg
            className={`h-3 w-3 shrink-0 transition-transform duration-200 ${open ? 'rotate-180 text-k-accent-text' : 'text-tab-inactive group-hover:text-k-text'}`}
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
          <span className="min-w-0 truncate">{effect.name}</span>
        </button>
        <button type="button" className={buttonClass} disabled={index === 0} onClick={() => onMove(-1)} aria-label={`${t('aeEffects.moveUp')}: ${effect.name}`}>↑</button>
        <button type="button" className={buttonClass} disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`${t('aeEffects.moveDown')}: ${effect.name}`}>↓</button>
        <button type="button" className={buttonClass} onClick={onRemove} aria-label={`${t('aeEffects.remove')}: ${effect.name}`}>×</button>
        <Toggle variant="switch" size="xs" checked={effect.enabled} ariaLabel={effect.name} onChange={enabled => onChange({ enabled })} />
      </div>
      {failed && effect.enabled && (
        <p className="mt-1 break-words text-[10px] text-red-400" role="status">
          {t(`aeEffects.state.${status.state as 'missing' | 'failed' | 'crashed'}`)}{status.message ? ` ${status.message}` : ''}
        </p>
      )}
      <Collapsible isOpen={open} duration={0.2} unmountOnClose>
        <div className="space-y-3 pt-3">
          {!params && !error && <p className="text-[10px] text-k-label">{t('aeEffects.loading')}</p>}
          {error && <p className="break-words text-[10px] text-red-400">{error}</p>}
          {visible.map(param => (param.kind === 'groupStart' ? (
            <span key={param.index} className="block font-display text-[10px] font-semibold tracking-wide text-cyan-100">{param.name}</span>
          ) : (
            <AeParamControl
              key={param.index}
              param={param}
              value={effect.params[param.index] ?? param.default}
              onChange={value => onChange({ params: { ...effect.params, [param.index]: value } })}
            />
          )))}
          {unsupported > 0 && <p className="text-[10px] text-amber-300">{t('aeEffects.unsupportedParams', { count: unsupported })}</p>}
          {Object.keys(effect.params).length > 0 && (
            <button type="button" className={buttonClass} onClick={() => onChange({ params: {} })}>{t('aeEffects.reset')}</button>
          )}
        </div>
      </Collapsible>
    </li>
  );
}

/** SANDBOX AE Effects: the After Effects plugins that run on the finished frame. */
export function AeEffectsPanel() {
  const { t } = useLanguage();
  const { effects } = useGradientStore(state => state.aeEffects);
  const { setAeEffects } = applicationCommands;
  const report = useSyncExternalStore(aeEffectsRuntime.subscribe, aeEffectsRuntime.getReport, aeEffectsRuntime.getReport);
  const { service } = aeEffectsRuntime;
  const [catalog, setCatalog] = useState<AeEffectsCatalog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  async function load(request: Promise<AeEffectsCatalog>): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      setCatalog(await request);
      requestAeEffectsRedraw();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!service.supported) return;
    let cancelled = false;
    service.getCatalog().then(
      next => { if (!cancelled) setCatalog(next); },
      cause => { if (!cancelled) setError(errorText(cause)); },
    );
    return () => { cancelled = true; };
  }, [service]);

  const update = (id: string, patch: Partial<AeEffect>) => (
    setAeEffects({ effects: effects.map(effect => (effect.id === id ? { ...effect, ...patch } : effect)) })
  );
  const move = (index: number, offset: -1 | 1) => {
    const next = [...effects];
    next.splice(index + offset, 0, ...next.splice(index, 1));
    setAeEffects({ effects: next });
  };
  const add = (plugin: AePlugin) => {
    const id = crypto.randomUUID();
    setAeEffects({ enabled: true, effects: [...effects, { id, plugin: plugin.key, name: plugin.name, enabled: true, params: {} }] });
    setOpenId(id);
    setQuery('');
  };

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (catalog?.plugins ?? []).filter(plugin => {
    const text = `${plugin.category} ${plugin.name}`.toLowerCase();
    return words.every(word => text.includes(word));
  });
  const full = effects.length >= AE_EFFECTS_MAX;
  const needsRetry = report.error !== null || report.statuses.some(status => status.state === 'crashed' || status.state === 'failed');

  return (
    <div className="space-y-3 text-[11px]" data-ae-effects-panel>
      <p className="text-[10px] text-k-label">{t('aeEffects.hint')}</p>
      {!service.supported && <p className="text-[10px] text-amber-300">{t('aeEffects.unsupported')}</p>}
      {effects.length > 0 && (
        <ul>
          {effects.map((effect, index) => (
            <AeEffectRow
              key={effect.id}
              effect={effect}
              index={index}
              count={effects.length}
              status={report.statuses.find(status => status.id === effect.id)}
              open={openId === effect.id && service.supported}
              onOpenChange={open => setOpenId(open ? effect.id : null)}
              onChange={patch => update(effect.id, patch)}
              onMove={offset => move(index, offset)}
              onRemove={() => setAeEffects({ effects: effects.filter(other => other.id !== effect.id) })}
            />
          ))}
        </ul>
      )}
      {report.error && <p className="break-words text-[10px] text-red-400" role="status">{report.error}</p>}
      {needsRetry && (
        <button
          type="button"
          className={buttonClass}
          onClick={() => { service.retry().then(requestAeEffectsRedraw, cause => setError(errorText(cause))); }}
        >
          {t('common.retry')}
        </button>
      )}
      {service.supported && (
        <>
          <div className="space-y-2">
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => event.stopPropagation()}
              placeholder={t('aeEffects.search')}
              aria-label={t('aeEffects.search')}
              className="w-full bg-k-bg px-2 py-1 text-xs text-k-text"
            />
            <ul className="max-h-48 overflow-y-auto" aria-label={t('aeEffects.available')}>
              {matches.map(plugin => (
                <li key={plugin.key}>
                  <button
                    type="button"
                    disabled={full}
                    onClick={() => add(plugin)}
                    className="flex w-full items-baseline justify-between gap-2 bg-transparent px-1 py-1 text-left text-xs text-k-text hover:bg-k-muted disabled:opacity-50"
                  >
                    <span className="truncate">{plugin.name}</span>
                    <span className="shrink-0 text-[9px] text-tab-inactive">{plugin.category}</span>
                  </button>
                </li>
              ))}
            </ul>
            {catalog && matches.length === 0 && <p className="text-[10px] text-k-label">{t('aeEffects.none')}</p>}
            {!catalog && !error && <p className="text-[10px] text-k-label">{t('aeEffects.loading')}</p>}
            {full && <p className="text-[10px] text-amber-300">{t('aeEffects.full', { count: AE_EFFECTS_MAX })}</p>}
          </div>
          <div className="space-y-1">
            {catalog?.sharedFolder && <p className="truncate text-[10px] text-k-label" title={catalog.sharedFolder}>{catalog.sharedFolder}</p>}
            {catalog?.folders.map(folder => (
              <div key={folder} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[10px] text-k-label" title={folder}>{folder}</span>
                <button type="button" className={buttonClass} disabled={busy} onClick={() => void load(service.removeFolder(folder))} aria-label={`${t('aeEffects.remove')}: ${folder}`}>×</button>
              </div>
            ))}
            <div className="flex justify-end gap-2">
              <button type="button" className={buttonClass} disabled={busy} onClick={() => void load(service.getCatalog(true))}>{t('aeEffects.rescan')}</button>
              <button type="button" className={buttonClass} disabled={busy} onClick={() => void load(service.addFolder())}>{t('aeEffects.addFolder')}</button>
            </div>
          </div>
        </>
      )}
      {error && <p className="break-words text-[10px] text-red-400">{error}</p>}
      <p className="text-[10px] text-k-label">{t('aeEffects.legal')}</p>
    </div>
  );
}
