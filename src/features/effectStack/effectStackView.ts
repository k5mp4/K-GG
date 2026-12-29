import {
  EFFECT_STACK_KINDS,
  canRenderV2Direct,
  isEffectStackLayerTemporarilyHidden,
  normalizeEffectStack,
  type EffectStackEnabledState,
} from '../../lib/effectPipeline';
import type { GlassProgramKey } from '../../lib/webglShaderSources';
import type { MessageKey } from '../../i18n/messages';
import { withoutNoiseLayer } from '../../lib/surfacePatterns';
import { isBasicEffectStackKind } from './effectStackGenres';
import type { EffectPipelineConfig, EffectStackKind } from '../../types/distortion';

/**
 * Serializable Effect Stack state shown by the panel. The main window builds
 * it from the document and renderer state; a native Effect Stack window
 * receives it as-is and renders the same panel from it.
 */

export type LazyProgramKey = 'generator' | 'stackCore' | 'noiseStack' | GlassProgramKey | 'glassTile' | 'datamosh' | 'texture' | 'distortChroma' | 'ice' | 'threeD' | 'stretch' | 'prism' | 'prismComposite' | 'normalMap' | 'blur' | 'particles';
export type LazyProgramStatus = 'loading' | 'ready' | 'failed' | 'fallback';

/**
 * `notice` marks a state the row shows as a status word. Off and Applied are
 * already shown by the ON/OFF switch, so the row omits them; the rail and the
 * accessible names still use the label.
 */
export type EffectStackLayerStatus = { labelKey: MessageKey; className: string; notice: boolean };

export type EffectStackLayerView = {
  kind: EffectStackKind;
  enabled: boolean;
  /** Listed in the apply order; the others wait under their genre and are off. */
  placed: boolean;
  status: EffectStackLayerStatus;
};

export type EffectStackView = {
  layers: EffectStackLayerView[];
  selectedKind: EffectStackKind;
  imageGradientEnabled: boolean;
  /** True while a randomized order animates; `previousOrder` is the order it started from. */
  randomizing: boolean;
  previousOrder: EffectStackKind[];
};

export type EffectStackActions = {
  select: (kind: EffectStackKind, solo: boolean) => void;
  toggle: (kind: EffectStackKind, enabled: boolean) => void;
  /** `targetIndex` counts the placed layers. A layer that was not placed is added there and turned on. */
  move: (kind: EffectStackKind, targetIndex: number) => void;
  /** Turns a layer off and returns it to its genre. */
  remove: (kind: EffectStackKind) => void;
  randomize: () => void;
  prefetch: (kind: EffectStackKind) => void;
};

export type SoloSnapshot = {
  targetKind: EffectStackKind;
  enabledState: EffectStackEnabledState;
};

export type EffectStackViewInput = {
  effectPipeline: EffectPipelineConfig;
  /** The Noise type draws a surface pattern: the Generator draws it, and the stack runs without Noise. */
  noiseIsPattern?: boolean;
  /** The program that draws the selected Glass surface. */
  glassProgramKey?: GlassProgramKey;
  normalMapEnabled: boolean;
  imageGradientEnabled: boolean;
  programStatus: Partial<Record<LazyProgramKey, LazyProgramStatus>>;
  soloSnapshot: SoloSnapshot | null;
  /** Layers that stay in the apply order while they are off. */
  keptKinds?: readonly EffectStackKind[];
  randomizing: boolean;
  previousOrder: EffectStackKind[];
};

const CORE_EFFECTS = new Set<EffectStackKind>([
  'diffuse', 'noise', 'slit', 'distort', 'mirror', 'kaleidoscope', 'voronoi', 'cone',
]);
const IMAGE_GRADIENT_PROTECTED_EFFECTS = new Set<EffectStackKind>([
  'stretch', 'distort', 'mirror', 'kaleidoscope', 'voronoi', 'glass', 'glassTile', 'cone', 'distortChroma', 'ice',
]);

export function isEffectStackKind(value: unknown): value is EffectStackKind {
  return typeof value === 'string' && (EFFECT_STACK_KINDS as readonly string[]).includes(value);
}

function programKeyForEffect(kind: EffectStackKind): LazyProgramKey {
  if (kind === 'noise') return 'noiseStack';
  if (CORE_EFFECTS.has(kind)) return 'stackCore';
  if (kind === 'glass') return 'glassV2';
  if (kind === 'glassTile') return 'glassTile';
  if (kind === 'datamosh') return 'datamosh';
  if (kind === 'texture') return 'texture';
  if (kind === 'distortChroma') return 'distortChroma';
  if (kind === 'ice') return 'ice';
  return 'stretch';
}

function programStatusLabel(status: LazyProgramStatus | undefined, enabled: boolean): EffectStackLayerStatus {
  if (!enabled) return { labelKey: 'stack.status.off', className: 'text-k-strong/40', notice: false };
  if (status === 'loading') return { labelKey: 'stack.status.loading', className: 'text-amber-300', notice: true };
  if (status === 'failed') return { labelKey: 'stack.status.unavailable', className: 'text-red-300', notice: true };
  if (status === 'fallback') return { labelKey: 'stack.status.fallback', className: 'text-cyan-300', notice: true };
  if (status === 'ready') return { labelKey: 'stack.status.applied', className: 'text-emerald-300', notice: false };
  return { labelKey: 'stack.status.preparing', className: 'text-amber-300', notice: true };
}

function layerStatus(kind: EffectStackKind, enabled: boolean, input: EffectStackViewInput): EffectStackLayerStatus {
  const { soloSnapshot } = input;
  if (soloSnapshot && isEffectStackLayerTemporarilyHidden(kind, enabled, soloSnapshot.targetKind, soloSnapshot.enabledState)) {
    return { labelKey: 'stack.status.stay', className: 'text-amber-300', notice: true };
  }
  if (input.imageGradientEnabled && IMAGE_GRADIENT_PROTECTED_EFFECTS.has(kind)) {
    return { labelKey: 'stack.status.protected', className: 'text-amber-300', notice: true };
  }
  // Diffuse-only V2 is drawn directly by the Bootstrap generator and never
  // requests stackCore, so it is genuinely applied without a lazy-program
  // ready event.
  const stackPipeline = input.noiseIsPattern ? withoutNoiseLayer(input.effectPipeline) : input.effectPipeline;
  if (enabled && kind === 'diffuse' && canRenderV2Direct(stackPipeline, input.normalMapEnabled)) {
    return { labelKey: 'stack.status.applied', className: 'text-emerald-300', notice: false };
  }
  const programKey = kind === 'noise' && input.noiseIsPattern ? 'generator'
    : kind === 'glass' && input.glassProgramKey ? input.glassProgramKey
      : programKeyForEffect(kind);
  return programStatusLabel(input.programStatus[programKey], enabled);
}

export function isEffectStackLayerPlaced(
  layer: { kind: EffectStackKind; enabled: boolean },
  keptKinds: readonly EffectStackKind[] = [],
): boolean {
  return layer.enabled || isBasicEffectStackKind(layer.kind) || keptKinds.includes(layer.kind);
}

/** Converts a position among the placed layers into one in the whole stack without `kind`. */
export function getEffectStackIndexForPlaced(
  stack: readonly { kind: EffectStackKind; enabled: boolean }[],
  kind: EffectStackKind,
  placedIndex: number,
  keptKinds: readonly EffectStackKind[] = [],
): number {
  const others = stack.filter(layer => layer.kind !== kind);
  const placed = others.flatMap((layer, index) => isEffectStackLayerPlaced(layer, keptKinds) ? [index] : []);
  return placedIndex < placed.length ? placed[Math.max(0, placedIndex)] : (placed.at(-1) ?? -1) + 1;
}

export function buildEffectStackView(input: EffectStackViewInput): EffectStackView {
  return {
    layers: normalizeEffectStack(input.effectPipeline.effectStack).map(layer => ({
      kind: layer.kind,
      enabled: layer.enabled,
      placed: isEffectStackLayerPlaced(layer, input.keptKinds),
      status: layerStatus(layer.kind, layer.enabled, input),
    })),
    selectedKind: input.effectPipeline.selectedKind,
    imageGradientEnabled: input.imageGradientEnabled,
    randomizing: input.randomizing,
    previousOrder: input.previousOrder,
  };
}
