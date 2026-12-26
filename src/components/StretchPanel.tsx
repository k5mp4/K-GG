import { useGradientStore, STORE_DEFAULTS } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import type { StretchConfig } from '../types/distortion';
import { SliderField } from './SliderField';
import { Collapsible } from './Collapsible';
import { Toggle } from './Toggle';
import { AnimationPropertyControls } from './AnimationPropertyControls';
import { Icon } from './Icon';
import { InputColor, fromNumber } from 'tweeq';
import { ShuffleButton } from './ShuffleButton';
import { useLanguage } from '../i18n/LanguageProvider';

const D = STORE_DEFAULTS.stretch;
const isStretchDirty = (value: StretchConfig) =>
  Object.keys(D).some((key) => {
    if (key === 'enabled') return false;
    const typedKey = key as keyof typeof D;
    return JSON.stringify(value[typedKey as keyof StretchConfig]) !== JSON.stringify(D[typedKey]);
  });

type StretchPanelProps = {
  /** Hidden inside the Postprocess module, where the Effect Stack owns the layer's ON/OFF state. */
  showEnabledToggle?: boolean;
};

export function StretchPanel({ showEnabledToggle = true }: StretchPanelProps = {}) {
  const { t } = useLanguage();
  const stretch = useGradientStore(state => state.stretch);
  const { setStretch } = applicationCommands;
  const canReset = isStretchDirty(stretch);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-sm text-k-text">{t('effect.stretch')}</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setStretch({ ...D, enabled: stretch.enabled })}
            disabled={!canReset}
            className={`w-6 h-6 inline-flex items-center justify-center bg-transparent hover:bg-k-muted text-tab-inactive hover:text-k-text rounded-none transition-all ${
              canReset ? 'opacity-100 cursor-pointer' : 'opacity-0 pointer-events-none'
            }`}
            title={t('common.reset')}
          >
            <Icon name="restart" className="text-[14px]" />
          </button>
          {showEnabledToggle && (
            <Toggle variant="switch" checked={stretch.enabled} onChange={(v) => setStretch({ enabled: v })} />
          )}
        </div>
      </div>

      <Collapsible isOpen={!showEnabledToggle || stretch.enabled}>
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between border-b border-panel-border/30 pb-3">
            <div>
              <p className="text-xs text-k-label">Scan Position</p>
              <p className="text-[9px] text-tab-inactive">Auto loops across the composition</p>
            </div>
            <AnimationPropertyControls trackId="stretch.__scan" label="Scan Position" value={0} />
          </div>
          <SliderField
            label="Band Height"
            value={stretch.bandHeight}
            onChange={(v) => setStretch({ bandHeight: v })}
            format={(v) => `${v}px`}
            trackId="stretch.bandHeight"
            limitKey="stretch.bandHeight"
          />
          <SliderField
            label="Height Variance"
            value={stretch.bandHeightVariance ?? D.bandHeightVariance}
            onChange={(v) => setStretch({ bandHeightVariance: v })}
            format={(v) => v.toFixed(2)}
            trackId="stretch.bandHeightVariance"
            limitKey="stretch.bandHeightVariance"
          />
          <SliderField
            label="Variation"
            value={stretch.variation}
            onChange={(v) => setStretch({ variation: v })}
            format={(v) => v.toFixed(2)}
            trackId="stretch.variation"
            limitKey="stretch.variation"
          />
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <SliderField
                label="Seed"
                value={stretch.seed}
                onChange={(v) => setStretch({ seed: v })}
                trackId="stretch.seed"
                limitKey="stretch.seed"
              />
            </div>
            <ShuffleButton
              value={stretch.seed}
              onChange={(seed) => setStretch({ seed })}
              generate={fromNumber(0, 100, 1)}
              className="shrink-0"
              aria-label={t('common.shuffle')}
              title={t('common.shuffle')}
            />
          </div>
          <div className="border-t border-k-control pt-3 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-k-label font-display uppercase tracking-wider">Glow</span>
              <Toggle variant="switch" size="xs" checked={stretch.glowEnabled ?? false} onChange={(v) => setStretch({ glowEnabled: v })} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-k-label font-display uppercase tracking-wider">Glow Tint</span>
              <div className="tq-color-input w-[180px]">
                <InputColor
                  value={stretch.glowTint ?? D.glowTint}
                  onChange={(glowTint) => setStretch({ glowTint })}
                  alpha={false}
                  aria-label="Glow tint"
                />
              </div>
            </div>
            <SliderField
              label="Glow Intensity"
              value={stretch.glowIntensity ?? D.glowIntensity}
              onChange={(v) => setStretch({ glowIntensity: v })}
              format={(v) => v.toFixed(2)}
              trackId="stretch.glowIntensity"
              limitKey="stretch.glowIntensity"
            />
            <SliderField
              label="Glow Radius"
              value={stretch.glowRadius ?? D.glowRadius}
              onChange={(v) => setStretch({ glowRadius: v })}
              format={(v) => `${Math.round(v)}px`}
              trackId="stretch.glowRadius"
              limitKey="stretch.glowRadius"
            />
            <SliderField
              label="Glow Threshold"
              value={stretch.glowThreshold ?? D.glowThreshold}
              onChange={(v) => setStretch({ glowThreshold: v })}
              format={(v) => v.toFixed(2)}
              trackId="stretch.glowThreshold"
              limitKey="stretch.glowThreshold"
            />
          </div>
        </div>
      </Collapsible>
    </div>
  );
}
