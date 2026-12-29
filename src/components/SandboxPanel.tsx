import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { gradientRampPresets } from '../lib/gradientRampUtils';
import { useGradientStore } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import { useLanguage } from '../i18n/LanguageProvider';
import { AeEffectsPanel } from './AeEffectsPanel';
import { aeEffectsRuntime } from '../lib/aeEffectsRuntime';
import { ControllerPanel } from './ControllerPanel';
import { useOscReceiverStatus } from '../features/native/controllerReceiver';
import { getControllerSettings, subscribeControllerSettings, updateControllerSettings } from '../lib/controllerSettings';
import { NormalMapPanel } from './NormalMapPanel';
import { SeamlessPanel } from './SeamlessPanel';
import { ShapesPanel } from './ShapesPanel';
import { PerlinParticlesPanel } from './PerlinParticlesPanel';
import { SimulationPanel } from './SimulationPanel';
import { setSimulationEnabled, useSimulationStore } from '../store/simulationStore';
import { Toggle } from './Toggle';
import { Collapsible } from './Collapsible';
import type { RenderViewMode } from '../types/renderView';

type SandboxProgramKey = 'particles' | 'normalMap' | 'seamless' | 'shapes';
type SandboxProgramStatus = 'loading' | 'ready' | 'failed' | 'fallback';
type SandboxModuleKey = 'perlin3d' | 'normal' | 'fluidParticles' | 'seamless' | 'shapes' | 'aeEffects' | 'controller';

type SandboxModuleProps = {
  id: SandboxModuleKey;
  label: string;
  description: string;
  enabled: boolean;
  status: { label: string; className: string; quiet?: boolean };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggleEnabled: (enabled: boolean) => void;
  badge?: ReactNode;
  children: ReactNode;
};

/**
 * One SANDBOX module as a borderless accordion row: the header carries the
 * name, an exceptional state (loading, unavailable, …) and the on/off switch;
 * only the open row renders its controls.
 */
function SandboxModule({
  id,
  label,
  description,
  enabled,
  status,
  open,
  onOpenChange,
  onToggleEnabled,
  badge,
  children,
}: SandboxModuleProps) {
  const contentId = `sandbox-module-${id}-content`;
  return (
    <section data-sandbox-module={id} data-open={open ? 'true' : 'false'} className="border-t border-panel-border first:border-t-0">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          aria-controls={contentId}
          title={description}
          className="group flex min-w-0 flex-1 items-center gap-2 bg-transparent px-0 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge"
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
          <span className={`flex min-w-0 items-center gap-2 font-display text-[11px] font-semibold uppercase tracking-[0.15em] ${enabled || open ? 'text-k-text' : 'text-tab-inactive group-hover:text-k-text'}`}>
            <span className="truncate">{label}</span>
            {badge}
          </span>
        </button>
        {!status.quiet && (
          <span className={`shrink-0 text-[8px] font-display font-bold uppercase tracking-wider ${status.className}`}>
            {status.label}
          </span>
        )}
        <Toggle
          variant="switch"
          size="xs"
          checked={enabled}
          ariaLabel={`${label} ${enabled ? 'on' : 'off'}`}
          onChange={onToggleEnabled}
        />
      </div>
      <Collapsible isOpen={open} duration={0.22} unmountOnClose>
        <div id={contentId} className="pb-4 pt-1">
          {children}
        </div>
      </Collapsible>
    </section>
  );
}

function moduleStatus(
  key: SandboxProgramKey,
  enabled: boolean,
  programStatus: Partial<Record<SandboxProgramKey, SandboxProgramStatus>>,
  t: (key: 'stack.status.off' | 'stack.status.loading' | 'stack.status.unavailable' | 'stack.status.fallback' | 'stack.status.applied' | 'stack.status.preparing') => string,
) {
  if (!enabled) return { label: t('stack.status.off'), className: 'text-k-strong/40', quiet: true };
  const status = programStatus[key];
  if (status === 'loading') return { label: t('stack.status.loading'), className: 'text-amber-300' };
  if (status === 'failed') return { label: t('stack.status.unavailable'), className: 'text-red-300' };
  if (status === 'fallback') return { label: t('stack.status.fallback'), className: 'text-cyan-300' };
  if (status === 'ready') return { label: t('stack.status.applied'), className: 'text-emerald-300', quiet: true };
  return { label: t('stack.status.preparing'), className: 'text-amber-300' };
}

type SandboxPanelProps = {
  onRenderViewModeChange: (mode: Exclude<RenderViewMode, 'cone'>) => void;
};

export function SandboxPanel({ onRenderViewModeChange }: SandboxPanelProps) {
  const { t } = useLanguage();
  const {
    stackV2,
    perlinEnabled,
    normalMap,
    seamless,
    shapes,
    aeEffects,
  } = useGradientStore(useShallow(state => ({
    stackV2: state.effectPipeline.version === 'stack-v2',
    perlinEnabled: state.effectPipeline.particlesEnabled && state.postprocess.particleEmitterType === 'perlin3d',
    normalMap: state.normalMap,
    seamless: state.seamless,
    shapes: state.shapes,
    aeEffects: state.aeEffects,
  })));
  const { setNormalMap, setGradient, setSeamless, setShapes, setAeEffects } = applicationCommands;
  const controllerSettings = useSyncExternalStore(subscribeControllerSettings, getControllerSettings, getControllerSettings);
  const oscReceiver = useOscReceiverStatus();
  const [openModule, setOpenModule] = useState<SandboxModuleKey | null>(null);
  const simulation = useSimulationStore();
  const moduleOpenProps = (key: SandboxModuleKey) => ({
    open: openModule === key,
    onOpenChange: (open: boolean) => setOpenModule(open ? key : null),
  });
  const [programStatus, setProgramStatus] = useState<Partial<Record<SandboxProgramKey, SandboxProgramStatus>>>({});

  useEffect(() => {
    const handleProgramState = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: SandboxProgramKey; state?: SandboxProgramStatus }>).detail;
      if (!detail?.key || !detail.state) return;
      const key = detail.key;
      setProgramStatus(current => ({ ...current, [key]: detail.state }));
    };
    window.addEventListener('kgg:webgl-lazy-program-state', handleProgramState);
    return () => window.removeEventListener('kgg:webgl-lazy-program-state', handleProgramState);
  }, []);

  const normalStatus = moduleStatus('normalMap', normalMap.enabled, programStatus, t);
  const seamlessStatus = moduleStatus('seamless', seamless.enabled, programStatus, t);
  const shapesStatus = moduleStatus('shapes', shapes.enabled, programStatus, t);

  const aeReport = useSyncExternalStore(aeEffectsRuntime.subscribe, aeEffectsRuntime.getReport, aeEffectsRuntime.getReport);
  const aeEffectsUnavailable = !aeEffectsRuntime.service.supported || aeReport.error !== null || aeReport.statuses.some(status => status.state !== 'ok');
  const aeEffectsStatus: SandboxModuleProps['status'] = !aeEffects.enabled
    ? { label: t('stack.status.off'), className: 'text-k-strong/40', quiet: true }
    : aeEffectsUnavailable
      ? { label: t('stack.status.unavailable'), className: 'text-red-300' }
      : { label: t('stack.status.applied'), className: 'text-emerald-300', quiet: true };

  const controllerStatus: SandboxModuleProps['status'] = !oscReceiver.supported
    ? { label: t('stack.status.unavailable'), className: 'text-k-strong/40' }
    : !controllerSettings.enabled
      ? { label: t('stack.status.off'), className: 'text-k-strong/40', quiet: true }
      : oscReceiver.error
        ? { label: t('stack.status.unavailable'), className: 'text-red-300' }
        : oscReceiver.listening
          ? { label: t('stack.status.applied'), className: 'text-emerald-300', quiet: true }
          : { label: t('stack.status.preparing'), className: 'text-amber-300' };

  const setNormalEnabled = (enabled: boolean) => {
    setNormalMap({ enabled });
    if (enabled) setGradient({ stops: [...gradientRampPresets.mono] });
  };

  const betaBadge = <span className="text-[8px] font-medium tracking-normal text-amber-300/80" title={t('beta.experimental')}>Beta</span>;

  return (
    <div className="space-y-4" data-sandbox-panel>
      <h2 className="w-fit font-display text-sm font-bold uppercase tracking-[0.2em] text-k-text hint-label" title={t('sandbox.description')}>{t('effect.sandbox')}</h2>

      <div>
        <SandboxModule
          id="normal"
          label={t('effect.normal')}
          {...moduleOpenProps('normal')}
          description={t('sandbox.normalDescription')}
          enabled={normalMap.enabled}
          status={normalStatus}
          onToggleEnabled={setNormalEnabled}
          badge={betaBadge}
        >
          <NormalMapPanel embedded />
        </SandboxModule>
        <SandboxModule
          id="fluidParticles"
          label="Fluid & Particles"
          {...moduleOpenProps('fluidParticles')}
          description={t('simulation.hint')}
          enabled={simulation.enabled}
          status={simulation.failed
            ? { label: t('stack.status.unavailable'), className: 'text-red-300' }
            : { label: t('stack.status.loading'), className: 'text-amber-300', quiet: !simulation.enabled || !!simulation.session }}
          onToggleEnabled={enabled => {
            if (enabled) {
              setOpenModule('fluidParticles');
              onRenderViewModeChange('canvas');
            }
            setSimulationEnabled(enabled);
          }}
          badge={betaBadge}
        >
          <SimulationPanel />
        </SandboxModule>
        {stackV2 && (
          <SandboxModule
            id="perlin3d"
            label="Perlin Particles 3D"
            {...moduleOpenProps('perlin3d')}
            description={t('perlin.hint')}
            enabled={perlinEnabled}
            status={moduleStatus('particles', perlinEnabled, programStatus, t)}
            onToggleEnabled={enabled => {
              if (enabled) {
                setOpenModule('perlin3d');
                onRenderViewModeChange('canvas');
              }
              applicationCommands.setEffectPipeline({ particlesEnabled: enabled });
              if (enabled) {
                const { postprocess } = useGradientStore.getState();
                applicationCommands.setPostprocess(postprocess.particleEmitterType === 'perlin3d'
                  ? { particleEmitterType: 'perlin3d' }
                  : {
                      particleEmitterType: 'perlin3d', particleDirection: 80, particleLifeCycle: 5,
                      particleColorOverLife: 0, particleCount: 480000, particleSize: 2.6,
                    });
              }
            }}
            badge={betaBadge}
          >
            <PerlinParticlesPanel />
          </SandboxModule>
        )}
        <SandboxModule
          id="seamless"
          label="Seamless"
          {...moduleOpenProps('seamless')}
          description={t('sandbox.seamlessDescription')}
          enabled={seamless.enabled}
          status={seamlessStatus}
          onToggleEnabled={(enabled) => setSeamless({ enabled })}
        >
          <SeamlessPanel />
        </SandboxModule>
        <SandboxModule
          id="shapes"
          label="Shapes"
          {...moduleOpenProps('shapes')}
          description={t('sandbox.shapesDescription')}
          enabled={shapes.enabled}
          status={shapesStatus}
          onToggleEnabled={(enabled) => setShapes({ enabled })}
          badge={betaBadge}
        >
          <ShapesPanel />
        </SandboxModule>
        <SandboxModule
          id="aeEffects"
          label="AE Effects"
          {...moduleOpenProps('aeEffects')}
          description={t('sandbox.aeEffectsDescription')}
          enabled={aeEffects.enabled}
          status={aeEffectsStatus}
          onToggleEnabled={(enabled) => {
            setAeEffects({ enabled });
            if (enabled) setOpenModule('aeEffects');
          }}
          badge={betaBadge}
        >
          <AeEffectsPanel />
        </SandboxModule>
        <SandboxModule
          id="controller"
          label="Controller"
          {...moduleOpenProps('controller')}
          description={t('sandbox.controllerDescription')}
          enabled={controllerSettings.enabled}
          status={controllerStatus}
          onToggleEnabled={(enabled) => updateControllerSettings({ enabled })}
        >
          <ControllerPanel />
        </SandboxModule>

      </div>
    </div>
  );
}
