import { useEffect } from 'react';
import { useLanguage } from '../i18n/LanguageProvider';
import { useSimulationStore, updateSimulation as update } from '../store/simulationStore';
import { SliderField } from './SliderField';
import { Toggle } from './Toggle';

const parameters = [
  ['opacity', 0, 1, 0.01], ['grid', 64, 512, 64], ['viscosity', 0, 1, 0.01], ['diffusion', 0, 1, 0.01],
  ['retention', 0, 1, 0.001], ['speed', 0, 4, 0.05], ['vorticity', 0, 0.5, 0.01],
  ['iterations', 1, 60, 1], ['radius', 0.01, 0.2, 0.005],
] as const;
const particleParameters = [
  ['lifetime', 2, 1800, 1],
  ['count', 1000, 150000, 1000], ['size', 0.5, 5, 0.05],
  ['inertia', 0, 0.99, 0.01], ['coupling', 0, 1, 0.01],
] as const;

export function SimulationPanel() {
  const { t } = useLanguage();
  const { enabled, failed, values, session } = useSimulationStore();
  useEffect(() => {
    if (!session || values?.paused) return;
    useSimulationStore.setState({ editing: true });
    return () => useSimulationStore.setState({ editing: false });
  }, [session, values?.paused]);
  const button = 'border border-panel-border px-2 py-2 text-xs hover:border-k-accent-edge focus-visible:outline-k-edge';
  if (failed) return <p role="status" className="text-xs text-red-300">{t('simulation.failed')}</p>;
  if (!enabled || !values) return <p className="text-xs text-tab-inactive">{t(enabled ? 'stack.status.loading' : 'simulation.launch')}</p>;
  return (
    <div className="space-y-2" data-simulation-panel>
      <p className="text-xs leading-relaxed text-tab-inactive">{t('simulation.hint')}</p>
      <div className="grid grid-cols-3">
        {(['fluid', 'dots', 'both'] as const).map((mode, i) =>
          <button key={mode} type="button" className={button + ' aria-pressed:k-accent-select aria-pressed:text-k-on-select'} aria-pressed={values.mode === i} onClick={() => update('mode', i)}>{t(`simulation.${mode}`)}</button>)}
      </div>
      <div className="flex items-center justify-between text-xs">
        {t('simulation.auto')}
        <Toggle variant="switch" size="xs" ariaLabel={t('simulation.auto')} checked={values.auto} onChange={value => update('auto', value)} />
      </div>
      {values.mode !== 0 && (
        <fieldset className="space-y-1">
          <legend className="text-xs text-k-text">{t('simulation.particleColor')}</legend>
          <div className="grid grid-cols-2">
            {(['position', 'random', 'age', 'randomAge'] as const).map((key, index) => (
              <button key={key} type="button" className={button + ' aria-pressed:k-accent-select aria-pressed:text-k-on-select'}
                aria-pressed={values.colorMode === index} onClick={() => update('colorMode', index)}>
                {t(`simulation.${key}`)}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {[...(values.mode === 0 ? [] : particleParameters), ...parameters].map(([key, min, max, step]) =>
        <SliderField key={key} compact className="justify-between" labelClassName="text-xs text-k-text"
          label={t(`simulation.${key}`)} min={min} max={max} step={step} value={values[key]}
          onChange={value => {
            if (Number.isFinite(value)) update(key, Math.min(max, Math.max(min, Math.round(value / step) * step)));
          }} />)}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={button} onClick={() => update('paused', !values.paused)}>{t(values.paused ? 'animation.play' : 'animation.pause')}</button>
        <button type="button" className={button} onClick={() => session?.reset()}>{t('common.reset')}</button>
      </div>
    </div>
  );
}
