import { applicationCommands } from '../application/commands';
import { useLanguage } from '../i18n/LanguageProvider';
import { useGradientStore } from '../store/gradientStore';
import type { PostprocessParticlePerlinMode } from '../types/distortion';
import { CustomSelect } from './CustomSelect';
import { SliderField } from './SliderField';

export function PerlinParticlesPanel() {
  const { t } = useLanguage();
  const settings = useGradientStore(state => state.postprocess);
  const mode: PostprocessParticlePerlinMode = settings.particlePerlinMode === 'persistent' ? 'persistent' : 'waves';
  const controls = [
    ['particleDirection', t('perlin.phase')],
    ['particleLifeCycle', t('perlin.cycle')],
    ['particleColorOverLife', mode === 'persistent' ? t('perlin.radialMix') : t('perlin.mix')],
    ['particleCount', 'Particle Count'],
    ['particleSize', 'Size'],
    ['particleOpacity', 'Opacity'],
    ['particleSpeed', 'Speed'],
    ['particleSpread', 'Spread'],
    ['particleDepth', 'Depth'],
    ['particleCurlScale', t('perlin.scale')],
    ['particleCurlStrength', 'Curl Strength'],
    ['particleCurlSpeed', 'Curl Speed'],
    ['particleTurbulence', 'Turbulence'],
    ['particleCurlEvolution', 'Curl Evolution'],
  ] as const;
  return (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-tab-inactive">{t('perlin.hint')}</p>
      <CustomSelect
        label={t('perlin.mode')}
        value={mode}
        localizeLabel={false}
        localizeOptions={false}
        options={[
          { value: 'waves', label: t('perlin.mode.waves') },
          { value: 'persistent', label: t('perlin.mode.persistent') },
        ]}
        onChange={value => applicationCommands.setPostprocess({
          particlePerlinMode: value === 'persistent' ? 'persistent' : 'waves',
        })}
      />
      {controls.map(([key, label]) => (
        <SliderField key={key} compact label={label} limitKey={`postprocess.${key}`}
          value={settings[key]} onChange={value => applicationCommands.setPostprocess({ [key]: value })} />
      ))}
    </div>
  );
}
