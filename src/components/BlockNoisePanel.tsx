import { useEffect, useState } from 'react';
import { useGradientStore, STORE_DEFAULTS } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import { SliderField } from './SliderField';
import { Collapsible } from './Collapsible';
import { AnimatedButton } from './AnimatedButton';
import { Toggle } from './Toggle';
import { DIFFUSE_APPLY_MODES, normalizeDiffuseApplyMode, type DiffuseConfig } from '../types/distortion';
import { Icon } from './Icon';
import { DiffuseCurveEditor } from './DiffuseCurveEditor';
import { DiffuseScatterControls } from './DiffuseScatterControls';
import { IDENTITY_DIFFUSE_BEZIER } from '../lib/diffuseCurve';
import { fromTweeqAngle, toTweeqAngle } from '../lib/tweeqAngle';
import { useLanguage } from '../i18n/LanguageProvider';
import { InputAngle, InputColor, InputDropdown, InputDrum, InputRadio, InputString } from 'tweeq';
import type { ParameterLimitKey } from '../lib/parameterLimits';

const D = STORE_DEFAULTS.diffuse;
const isDiffuseDirty = (value: DiffuseConfig) =>
  Object.keys(D).some((key) => {
    if (key === 'enabled') return false;
    const typedKey = key as keyof typeof D;
    return JSON.stringify(value[typedKey as keyof DiffuseConfig]) !== JSON.stringify(D[typedKey]);
  });

const DIFFUSE_MODES: Array<{ value: DiffuseConfig['mode']; label: string }> = [
  { value: 'block', label: 'Block' },
  { value: 'smooth', label: 'Smooth' },
  { value: 'dither', label: 'Dither' },
  { value: 'halftone', label: 'Halftone' },
  { value: 'ascii', label: 'ASCII' },
  { value: 'legacy', label: 'Stipple' },
];
const DIFFUSE_MODE_VALUES = DIFFUSE_MODES.map(mode => mode.value);
const ADAPTIVE_CHANNELS = ['luminance', 'hue', 'saturation'] as const;
const ADAPTIVE_CHANNEL_LABELS = ['Luminance', 'Hue', 'Saturation'] as const;
const DIFFUSE_APPLY_MODE_LABELS = ['Noise Linked', 'Uniform'] as const;
const DIFFUSE_APPLY_MODE_HINTS: Record<(typeof DIFFUSE_APPLY_MODES)[number], string> = {
  noiseLinked: 'Composed with Noise; stack position after Noise does not matter',
  uniform: 'Uniform scatter at this stack position',
};
const HALFTONE_SHAPES = ['circle', 'square'] as const;
const HALFTONE_SHAPE_LABELS = ['Circle', 'Square'] as const;
const GENERIC_FONT_OPTIONS = ['monospace', 'serif', 'sans-serif', 'cursive', 'fantasy'];
const DIFFUSE_GRAIN_LIMIT_KEYS = {
  block: 'diffuse.grain',
  smooth: 'diffuse.grain',
  dither: 'diffuse.ditherGrain',
  halftone: 'diffuse.halftoneGrain',
  ascii: 'diffuse.asciiGrain',
  legacy: 'diffuse.grain',
} as const satisfies Record<DiffuseConfig['mode'], ParameterLimitKey>;

async function loadSystemFonts(): Promise<string[]> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const fonts = await invoke<string[]>('list_system_fonts');
    if (Array.isArray(fonts) && fonts.length > 0) {
      return [...GENERIC_FONT_OPTIONS, ...fonts];
    }
  } catch (error) {
    console.debug('System font enumeration unavailable:', error);
  }
  return GENERIC_FONT_OPTIONS;
}

export function DiffusePanel() {
  const { t } = useLanguage();
  const diffuse = useGradientStore(state => state.diffuse);
  const { setDiffuse } = applicationCommands;
  const grainLimitKey = DIFFUSE_GRAIN_LIMIT_KEYS[diffuse.mode];
  const canReset = isDiffuseDirty(diffuse);
  const [systemFonts, setSystemFonts] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadSystemFonts().then((fonts) => {
      if (!cancelled) setSystemFonts(fonts);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const asciiFontOptions = systemFonts ?? GENERIC_FONT_OPTIONS;

  return (
    <div className="space-y-4">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm">{t('effect.diffuse')}</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDiffuse({ ...D, enabled: diffuse.enabled })}
              disabled={!canReset}
              className={`w-6 h-6 inline-flex items-center justify-center bg-transparent hover:bg-k-muted text-tab-inactive hover:text-k-text rounded-none transition-all ${
                canReset ? 'opacity-100 cursor-pointer' : 'opacity-0 pointer-events-none'
              }`}
              title={t('common.reset')}
            >
              <Icon name="restart" className="text-[14px]" />
            </button>
            <Toggle variant="switch" checked={diffuse.enabled} onChange={(v) => setDiffuse({ enabled: v })} />
          </div>
        </div>

        <Collapsible isOpen={diffuse.enabled}>
          <div className="space-y-4 pt-2">
            <div>
              <p className="text-xs text-k-label mb-1">Mode</p>
              <InputDrum
                value={diffuse.mode}
                options={DIFFUSE_MODE_VALUES}
                labels={DIFFUSE_MODES.map((mode) => mode.label)}
                onChange={(mode) => mode !== undefined && setDiffuse({ mode })}
                aria-label="Diffuse mode"
                className="w-full"
              />
            </div>

            {(diffuse.mode === 'block' || diffuse.mode === 'smooth') && (
              <div>
                <p className="mb-1 text-xs text-k-label">Apply</p>
                <InputRadio
                  value={normalizeDiffuseApplyMode(diffuse.applyMode)}
                  options={DIFFUSE_APPLY_MODES}
                  labels={DIFFUSE_APPLY_MODE_LABELS}
                  onChange={(applyMode) => applyMode !== undefined && setDiffuse({ applyMode })}
                  aria-label="Diffuse apply mode"
                  className="w-full"
                />
                <p className="mt-1 text-[9px] text-tab-inactive">
                  {DIFFUSE_APPLY_MODE_HINTS[normalizeDiffuseApplyMode(diffuse.applyMode)]}
                </p>
              </div>
            )}

            {(diffuse.mode === 'block' || diffuse.mode === 'smooth') && <DiffuseScatterControls diffuse={diffuse} />}

            {diffuse.mode !== 'dither' && diffuse.mode !== 'halftone' && diffuse.mode !== 'ascii' && (
              <SliderField
                label="Scatter"
                value={diffuse.scatter}
                onChange={(v) => setDiffuse({ scatter: v })}
                format={(v) => v + 'px'}
                limitKey="diffuse.scatter"
              />
            )}

            <SliderField
              label={diffuse.mode === 'dither' ? 'Dot Size' : diffuse.mode === 'halftone' || diffuse.mode === 'ascii' ? 'Cell Size' : 'Grain'}
              value={diffuse.grain}
              onChange={(v) => setDiffuse({ grain: v })}
              format={(v) => (diffuse.mode === 'halftone' || diffuse.mode === 'ascii' ? `${Math.round(v)}px` : v.toFixed(2) + 'px')}
              limitKey={grainLimitKey}
            />

            {diffuse.mode === 'halftone' && (
              <>
                <div>
                  <p className="mb-1 text-xs text-k-label">Shape</p>
                  <InputRadio
                    value={diffuse.halftoneShape}
                    options={HALFTONE_SHAPES}
                    labels={HALFTONE_SHAPE_LABELS}
                    onChange={(halftoneShape) => halftoneShape !== undefined && setDiffuse({ halftoneShape })}
                    aria-label="Halftone shape"
                    className="w-full"
                  />
                </div>
                <SliderField
                  label="Shape Size"
                  value={diffuse.halftoneSize}
                  onChange={(v) => setDiffuse({ halftoneSize: v })}
                  format={(v) => `${Math.round(v * 100)}%`}
                  limitKey="diffuse.halftoneSize"
                />
              </>
            )}

            {diffuse.mode === 'ascii' && (
              <div className="space-y-1">
                <p className="text-xs text-k-label">ASCII Characters</p>
                <InputString
                  value={diffuse.asciiCharset}
                  onChange={(asciiCharset) => setDiffuse({ asciiCharset })}
                  aria-label="ASCII character set"
                  title="ASCII character set"
                  className="w-full"
                />
                <p className="text-[9px] text-tab-inactive">Dark to light, left to right</p>
                <div>
                  <p className="mb-1 text-xs text-k-label">Font</p>
                  <InputDropdown
                    value={diffuse.asciiFont}
                    options={asciiFontOptions}
                    labels={asciiFontOptions}
                    onChange={(asciiFont) => asciiFont !== undefined && setDiffuse({ asciiFont })}
                    aria-label="ASCII font"
                    className="w-full"
                  />
                </div>
                <SliderField
                  label="Font Size"
                  value={diffuse.asciiFontSize}
                  onChange={(v) => setDiffuse({ asciiFontSize: v })}
                  format={(v) => `${Math.round(v)}px`}
                  limitKey="diffuse.asciiFontSize"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-k-label">Rotation</span>
                  <div className="tq-input-angle w-[112px]">
                    <InputAngle
                      value={toTweeqAngle(diffuse.asciiRotation)}
                      snap={45}
                      angleOffset={-90}
                      onChange={(v) => v !== undefined && setDiffuse({ asciiRotation: fromTweeqAngle(v) })}
                      aria-label="ASCII rotation"
                      title="ASCII rotation"
                    />
                  </div>
                </div>
              </div>
            )}

            {(diffuse.mode === 'halftone' || diffuse.mode === 'ascii') && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-k-label">Background Color</span>
                <div className="tq-color-input w-[180px]">
                  <InputColor
                    value={diffuse.backgroundColor}
                    onChange={(backgroundColor) => setDiffuse({ backgroundColor })}
                    alpha={false}
                    aria-label="Diffuse background color"
                  />
                </div>
              </div>
            )}

            {diffuse.mode === 'dither' && (
              <SliderField
                label="Threshold"
                value={diffuse.ditherThreshold ?? D.ditherThreshold}
                onChange={(v) => setDiffuse({ ditherThreshold: v })}
                format={(v) => Math.round(v * 100) + '%'}
                limitKey="diffuse.ditherThreshold"
              />
            )}

            {diffuse.mode !== 'legacy' && (
              <>
                <div className="flex items-center justify-between border-t border-k-border pt-3">
                  <div>
                    <p className="text-xs text-k-label">Adaptive Diffuse</p>
                    <p className="text-[10px] text-tab-inactive">Amount responds to color properties</p>
                  </div>
                  <Toggle checked={diffuse.adaptiveEnabled ?? false} onChange={(v) => setDiffuse({ adaptiveEnabled: v })} />
                </div>
                <div>
                  <p className="mb-1 text-xs text-k-label">Adaptive Source</p>
                  <InputDrum
                    value={diffuse.adaptiveChannel}
                    options={ADAPTIVE_CHANNELS}
                    labels={ADAPTIVE_CHANNEL_LABELS}
                    onChange={(adaptiveChannel) => adaptiveChannel !== undefined && setDiffuse({ adaptiveChannel })}
                    aria-label="Diffuse adaptive source"
                    className="w-full"
                  />
                </div>
                <DiffuseCurveEditor
                  value={diffuse.luminanceBezier}
                  onChange={(luminanceBezier) => setDiffuse({ luminanceBezier })}
                  disabled={!diffuse.adaptiveEnabled}
                  label="Amount Curve"
                  description="Maps the selected source to scatter"
                />
                <button
                  type="button"
                  className="w-full border border-k-border bg-k-surface px-2 py-1 text-[10px] text-tab-inactive hover:border-k-control hover:text-k-text"
                  onClick={() => setDiffuse({
                    luminanceBezier: [...IDENTITY_DIFFUSE_BEZIER] as DiffuseConfig['luminanceBezier'],
                    grainBezier: [...IDENTITY_DIFFUSE_BEZIER] as DiffuseConfig['grainBezier'],
                  })}
                >
                  {t('diffuse.resetCurve')}
                </button>

                <div className="flex items-center justify-between border-t border-k-border pt-3">
                  <p className="hint-label text-xs text-k-label" title="Change cell size with the same source">Adaptive Grain</p>
                  <Toggle checked={diffuse.grainAdaptiveEnabled ?? false} onChange={(v) => setDiffuse({ grainAdaptiveEnabled: v })} />
                </div>
                <SliderField
                  label="Grain Curve Amount"
                  value={diffuse.grainAdaptiveAmount}
                  onChange={(v) => setDiffuse({ grainAdaptiveAmount: v })}
                  format={(v) => `${Math.round(v * 100)}%`}
                  limitKey="diffuse.grainAdaptiveAmount"
                />
                <DiffuseCurveEditor
                  value={diffuse.grainBezier}
                  onChange={(grainBezier) => setDiffuse({ grainBezier })}
                  disabled={!diffuse.grainAdaptiveEnabled}
                  label="Grain Curve"
                  description="Maps the selected source to cell size"
                />
              </>
            )}

            <SliderField
              label="Seed"
              value={diffuse.seed}
              onChange={(v) => setDiffuse({ seed: v })}
              trackId="diffuse.seed"
              limitKey="diffuse.seed"
            />
            {diffuse.mode === 'legacy' && (
              <AnimatedButton
                onClick={() => setDiffuse({ seedAnimEnabled: !(diffuse.seedAnimEnabled ?? false) })}
                isActive={diffuse.seedAnimEnabled ?? false}
                className="w-full"
                title="Change the Stipple seed every frame"
              >
                Seed Per Frame
              </AnimatedButton>
            )}
          </div>
        </Collapsible>
      </div>
    </div>
  );
}
