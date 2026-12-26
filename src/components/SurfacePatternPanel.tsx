import { applicationCommands } from '../application/commands';
import { useLanguage } from '../i18n/LanguageProvider';
import type { MessageKey } from '../i18n/messages';
import type { ParameterLimitKey } from '../lib/parameterLimits';
import type { ReactionPattern } from '../lib/reactionDiffusion';
import { getSurfacePatternPatch, type SurfacePatternType } from '../lib/surfacePatterns';
import { useGradientStore } from '../store/gradientStore';
import { CustomSelect } from './CustomSelect';
import { SliderField } from './SliderField';

const percent = (value: number) => `${Math.round(value * 100)}%`;
const oneDecimal = (value: number) => value.toFixed(1);
const twoDecimals = (value: number) => value.toFixed(2);
const whole = (value: number) => value.toFixed(0);
const times = (value: number) => `${value.toFixed(0)}×`;

type Field = { key: string; label: MessageKey; format?: (value: number) => string; angle?: true };

/** The controls that only one type has, in the order they are shown. */
const FIELDS: Record<SurfacePatternType, Field[]> = {
  flowLines: [
    { key: 'density', label: 'flowLines.density', format: oneDecimal },
    { key: 'scale', label: 'flowLines.scale', format: twoDecimals },
    { key: 'contrast', label: 'flowLines.contrast', format: percent },
  ],
  agate: [
    { key: 'bands', label: 'agate.bands', format: oneDecimal },
    { key: 'scale', label: 'agate.scale', format: twoDecimals },
    { key: 'contrast', label: 'agate.contrast', format: percent },
    { key: 'fine', label: 'agate.fine', format: percent },
    { key: 'warp', label: 'agate.warp', format: percent },
  ],
  strata: [
    { key: 'layers', label: 'strata.layers', format: whole },
    { key: 'scale', label: 'strata.scale', format: twoDecimals },
    { key: 'relief', label: 'strata.relief', format: percent },
    { key: 'blend', label: 'strata.blend', format: percent },
    { key: 'shadow', label: 'strata.shadow', format: percent },
    { key: 'shadowLength', label: 'strata.shadowLength', format: percent },
    { key: 'lightAngle', label: 'strata.lightAngle', angle: true },
  ],
  reactionDiffusion: [
    { key: 'cells', label: 'reactionDiffusion.cells', format: whole },
    { key: 'contrast', label: 'reactionDiffusion.contrast', format: percent },
    { key: 'growth', label: 'reactionDiffusion.growth', format: percent },
  ],
  interference: [
    { key: 'lines', label: 'interference.lines', format: oneDecimal },
    { key: 'bands', label: 'interference.bands', format: oneDecimal },
    { key: 'contrast', label: 'interference.contrast', format: percent },
    { key: 'fine', label: 'interference.fine', format: percent },
    { key: 'warp', label: 'interference.warp', format: percent },
  ],
  folds: [
    { key: 'density', label: 'folds.density', format: oneDecimal },
    { key: 'scale', label: 'folds.scale', format: twoDecimals },
    { key: 'contrast', label: 'folds.contrast', format: percent },
    { key: 'spread', label: 'folds.spread', format: percent },
    { key: 'shading', label: 'folds.shading', format: percent },
    { key: 'lightAngle', label: 'folds.lightAngle', angle: true },
  ],
  veil: [
    { key: 'scale', label: 'veil.scale', format: twoDecimals },
    { key: 'contrast', label: 'veil.contrast', format: percent },
    { key: 'fold', label: 'veil.fold', format: percent },
    { key: 'softness', label: 'veil.softness', format: percent },
    { key: 'angle', label: 'veil.angle', angle: true },
  ],
  scales: [
    { key: 'scale', label: 'scales.scale', format: twoDecimals },
    { key: 'contrast', label: 'scales.contrast', format: percent },
    { key: 'ribs', label: 'scales.ribs', format: percent },
    { key: 'shadow', label: 'scales.shadow', format: percent },
    { key: 'sway', label: 'scales.sway', format: percent },
    { key: 'variation', label: 'scales.variation', format: percent },
  ],
  quasicrystal: [
    { key: 'symmetry', label: 'quasicrystal.symmetry', format: whole },
    { key: 'scale', label: 'quasicrystal.scale', format: twoDecimals },
    { key: 'contrast', label: 'quasicrystal.contrast', format: percent },
    { key: 'bands', label: 'quasicrystal.bands', format: percent },
  ],
  misregistration: [
    { key: 'dots', label: 'misregistration.dots', format: oneDecimal },
    { key: 'contrast', label: 'misregistration.contrast', format: percent },
    { key: 'shift', label: 'misregistration.shift', format: percent },
    { key: 'unevenness', label: 'misregistration.unevenness', format: percent },
    { key: 'paper', label: 'misregistration.paper', format: percent },
    { key: 'grain', label: 'misregistration.grain', format: percent },
  ],
  thinFilm: [
    { key: 'scale', label: 'thinFilm.scale', format: twoDecimals },
    { key: 'contrast', label: 'thinFilm.contrast', format: percent },
    { key: 'thickness', label: 'thinFilm.thickness', format: whole },
    { key: 'range', label: 'thinFilm.range', format: whole },
    { key: 'iridescence', label: 'thinFilm.iridescence', format: percent },
    { key: 'gloss', label: 'thinFilm.gloss', format: percent },
  ],
};

const REACTION_PATTERN_LABELS: Record<ReactionPattern, MessageKey> = {
  maze: 'reactionDiffusion.maze',
  coral: 'reactionDiffusion.coral',
  spots: 'reactionDiffusion.spots',
  holes: 'reactionDiffusion.holes',
};

/** Settings shown in the Noise panel while a surface pattern type is active. */
export function SurfacePatternPanel({ type }: { type: SurfacePatternType }) {
  const { t } = useLanguage();
  const noiseDistortion = useGradientStore(state => state.noiseDistortion);
  const shapesEnabled = useGradientStore(state => state.shapes.enabled);
  const recoloured = useGradientStore(state => state.shapes.colorMode === 'ramp');
  const config = getSurfacePatternPatch(type, noiseDistortion)[type] as unknown as Record<string, number>;

  const field = ({ key, label, format, angle }: Field, disabled = false) => (
    <SliderField
      key={key}
      label={t(label)}
      value={config[key]}
      limitKey={`noise.${type}.${key}` as ParameterLimitKey}
      format={format}
      disabled={disabled}
      {...(angle ? { control: 'angle' as const, angleUnit: 'degrees' as const } : {})}
      onChange={value => applicationCommands.setNoiseDistortion({ [type]: { ...config, [key]: value } })}
    />
  );

  return (
    <div className="space-y-3" data-surface-pattern-panel={type}>
      {type === 'reactionDiffusion' && (
        <CustomSelect
          label={t('reactionDiffusion.pattern')}
          value={String(config.pattern)}
          localizeOptions={false}
          options={Object.entries(REACTION_PATTERN_LABELS).map(([value, label]) => ({ value, label: t(label) }))}
          onChange={value => applicationCommands.setNoiseDistortion({
            reactionDiffusion: { ...getSurfacePatternPatch(type, noiseDistortion).reactionDiffusion!, pattern: value as ReactionPattern },
          })}
        />
      )}
      {FIELDS[type].map(entry => field(entry))}
      {field({ key: 'seed', label: 'pattern.seed', format: oneDecimal })}
      {field({ key: 'cycles', label: 'pattern.cycles', format: times })}
      {field({ key: 'contourFollow', label: 'pattern.follow', format: percent }, !shapesEnabled)}
      {'contourReach' in config && field({ key: 'contourReach', label: 'pattern.reach', format: percent }, !shapesEnabled || config.contourFollow === 0)}
      {(!shapesEnabled || recoloured) && (
        <div className="space-y-1.5">
          <p className="text-[10px] leading-relaxed text-k-label">{t(shapesEnabled ? 'pattern.recoloured' : 'pattern.needsShape')}</p>
          <button
            type="button"
            className="w-full rounded border border-current/20 py-1 text-xs text-k-label hover:bg-current/5"
            onClick={() => applicationCommands.setShapes({ enabled: true, colorMode: 'original' })}
          >
            {t('pattern.showOnShape')}
          </button>
        </div>
      )}
    </div>
  );
}
