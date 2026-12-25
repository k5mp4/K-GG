import { getActiveAeEffects } from '../types/aeEffects';
import { editMeshPoints } from './gradientLayout';
import { animateFreeform, hasFreeformMotion } from './freeform';
import { hasSurfacePatternMotion, isSurfacePatternType } from './surfacePatterns';
import type { LatestState } from '../types/latestState';
import type {
  DiffuseConfig,
  PostprocessConfig,
  SlitScanConfig,
  StretchConfig,
  NoiseDistortionConfig,
  NormalMapConfig,
} from '../types/distortion';
import { normalizeMeshGradientConfig, type GradientConfig, type Vec2Tuple } from '../types/gradient';
import { defaultBezierControlsForAnchors } from '../store/documentModel';
import type { PropertyTrack } from '../types/keyframe';
import { getTrackMode } from '../types/keyframe';
import { interpolateKeyframesWithLoop } from './loopKeyframes';
import { applyTimeRemap } from './timeRemap';
import { hexToRgb255, rgb255ToHex } from './gradientRampUtils';
import { withAnimatedDiffuseSeed } from './diffuseSeed';
import { isPostprocessTimeAnimationActive } from './postprocessAnimation';
import { isRemovedAnimationProperty } from './animationRegistry';

import type { ClothGradientConfig } from '../types/clothGradient';
import { normalizeClothGradientConfig } from '../types/clothGradient';
import { normalizeMaterialFieldConfig, type MaterialFieldConfig } from '../types/materialField';
import { isMaterialFieldAnimated, resolveMaterialPhase } from './materialField';
import { normalizeIceConfig, type IceConfig } from '../types/ice';
import { isIceLayerActive } from './ice';

export type EvaluatedScene = {
  gradient: GradientConfig;
  noiseDistortion: NoiseDistortionConfig;
  diffuse: DiffuseConfig;
  slitScan: SlitScanConfig;
  stretch: StretchConfig;
  normalMap: NormalMapConfig;
  clothGradient: ClothGradientConfig;
  postprocess: PostprocessConfig;
  /** Shared field after keyframes; Seed and cycles are never interpolated. */
  materialField: MaterialFieldConfig;
  /** Loop Timing-remapped clock for the shared field, 0 while animation is off. */
  materialTime: number;
  /** Field loop phase in turns, derived once from `materialTime`. */
  materialPhase: number;
  /** Ice optics after keyframes; light cycles are never interpolated. */
  ice: IceConfig;
  /** Ice light phase in turns, from the same clock as the field. */
  iceLightPhase: number;
  /** Ice surface-noise motion phase in turns. */
  iceSurfacePhase: number;
  renderTime: number;
  /** Cloth Gradient 専用の時間。アニメーション有効時のみ進む秒単位の値。 */
  clothTime: number;
  slitAnimationTime: number | null;
  stretchTime: number | null;
  noiseLoopPeriod: number;
  animationSpeed: number;
  autoTime: number;
};

function isKeysTrack(track: PropertyTrack): boolean {
  return getTrackMode(track) === 'keys' && track.keyframes.length > 0;
}

function applyGradientTracks(
  gradient: GradientConfig,
  tracks: Record<string, PropertyTrack>,
  time: number,
  loopEnabled: boolean,
): GradientConfig {
  const stopOverrides = new Map<string, { position?: number; r?: number; g?: number; b?: number }>();
  const opacityOverrides = new Map<string, { position?: number; opacity?: number }>();
  const anchorOverrides = new Map<number, { x?: number; y?: number }>();
  const meshPointOverrides = new Map<number, { x?: number; y?: number; r?: number; g?: number; b?: number }>();
  const meshCornerOverrides = new Map<number, { x?: number; y?: number }>();
  const bezierControlOverrides = new Map<0 | 1, { x?: number; y?: number }>();

  for (const track of Object.values(tracks)) {
    if (!isKeysTrack(track)) continue;
    const value = interpolateKeyframesWithLoop(time, track.keyframes, loopEnabled);
    const parts = track.propertyId.split('.');

    // Grid point position tracks: mesh.point.{index}.{x|y}
    // Grid point color tracks (direct mode): mesh.point.{index}.{r|g|b}
    if (parts[0] === 'mesh' && parts[1] === 'point' && parts.length === 4) {
      const index = Number(parts[2]);
      if (!Number.isInteger(index) || index < 0) continue;
      const current = meshPointOverrides.get(index) ?? {};
      if (parts[3] === 'x') current.x = value;
      if (parts[3] === 'y') current.y = value;
      if (parts[3] === 'r') current.r = value;
      if (parts[3] === 'g') current.g = value;
      if (parts[3] === 'b') current.b = value;
      meshPointOverrides.set(index, current);
      continue;
    }

    // Legacy single-patch corner tracks: mesh.corner.{0..3}.{x|y}
    if (parts[0] === 'mesh' && parts[1] === 'corner' && parts.length === 4) {
      const index = Number(parts[2]);
      if (!Number.isInteger(index) || index < 0 || index > 3) continue;
      const current = meshCornerOverrides.get(index) ?? {};
      if (parts[3] === 'x') current.x = value;
      if (parts[3] === 'y') current.y = value;
      meshCornerOverrides.set(index, current);
      continue;
    }

    // Bezier control point tracks: bezierControl.{0|1}.{x|y}
    if (parts[0] === 'bezierControl' && parts.length === 3) {
      const index = Number(parts[1]);
      if (index !== 0 && index !== 1) continue;
      const current = bezierControlOverrides.get(index) ?? {};
      if (parts[2] === 'x') current.x = value;
      if (parts[2] === 'y') current.y = value;
      bezierControlOverrides.set(index, current);
      continue;
    }

    if (parts.length !== 3) continue;

    if (parts[0] === 'gradientStop') {
      const current = stopOverrides.get(parts[1]) ?? {};
      if (parts[2] === 'position') current.position = value;
      if (parts[2] === 'r') current.r = value;
      if (parts[2] === 'g') current.g = value;
      if (parts[2] === 'b') current.b = value;
      stopOverrides.set(parts[1], current);
    } else if (parts[0] === 'opacityStop') {
      const current = opacityOverrides.get(parts[1]) ?? {};
      if (parts[2] === 'position') current.position = value;
      if (parts[2] === 'opacity') current.opacity = value;
      opacityOverrides.set(parts[1], current);
    } else if (parts[0] === 'gradientAnchor') {
      const index = Number(parts[1]);
      if (!Number.isInteger(index)) continue;
      const current = anchorOverrides.get(index) ?? {};
      if (parts[2] === 'x') current.x = value;
      if (parts[2] === 'y') current.y = value;
      anchorOverrides.set(index, current);
    }
  }

  let result = gradient;
  if (stopOverrides.size > 0) {
    result = {
      ...result,
      stops: result.stops.map(stop => {
        if (!stop.stopId) return stop;
        const override = stopOverrides.get(stop.stopId);
        if (!override) return stop;
        const [r, g, b] = hexToRgb255(stop.color);
        return {
          ...stop,
          position: override.position === undefined
            ? stop.position
            : Math.max(0, Math.min(1, override.position)),
          color: override.r === undefined && override.g === undefined && override.b === undefined
            ? stop.color
            : rgb255ToHex(override.r ?? r, override.g ?? g, override.b ?? b),
        };
      }),
    };
  }
  if (opacityOverrides.size > 0 && result.opacityStops) {
    result = {
      ...result,
      opacityStops: result.opacityStops.map(stop => {
        if (!stop.stopId) return stop;
        const override = opacityOverrides.get(stop.stopId);
        if (!override) return stop;
        return {
          ...stop,
          position: override.position === undefined ? stop.position : Math.max(0, Math.min(1, override.position)),
          opacity: override.opacity === undefined ? stop.opacity : Math.max(0, Math.min(1, override.opacity)),
        };
      }),
    };
  }
  if (anchorOverrides.size > 0 && result.anchors) {
    result = {
      ...result,
      anchors: result.anchors.map((anchor, index) => {
        const override = anchorOverrides.get(index);
        if (!override) return anchor;
        return [
          override.x === undefined ? anchor[0] : Math.max(0, Math.min(1, override.x)),
          override.y === undefined ? anchor[1] : Math.max(0, Math.min(1, override.y)),
        ] as [number, number];
      }) as typeof result.anchors,
    };
  }
  if ((meshPointOverrides.size > 0 || meshCornerOverrides.size > 0) && result.mesh) {
    const mesh = normalizeMeshGradientConfig(result.mesh);
    const columns = mesh.columns;
    const rows = mesh.rows;
    const points = mesh.points.map((point, index) => {
      const pointOverride = meshPointOverrides.get(index);
      const cornerNumber = [0, columns - 1, (rows - 1) * columns, rows * columns - 1].indexOf(index);
      const cornerOverride = cornerNumber >= 0 ? meshCornerOverrides.get(cornerNumber) : undefined;
      const override = pointOverride ?? cornerOverride;
      if (!override) return point;
      return [
        override.x === undefined ? point[0] : override.x,
        override.y === undefined ? point[1] : override.y,
      ] as Vec2Tuple;
    }) as typeof mesh.points;

    // Direct-mode point color tracks (r/g/b are 0..1 keyframe values) update
    // the per-point hex colors. Ramp mode ignores color tracks because the
    // ramp drives every point.
    let updatedMesh: import('../types/gradient').MeshGradientConfig = mesh.surface === 'smooth'
      ? editMeshPoints(mesh, points)
      : { ...mesh, points };
    if (mesh.colorMode === 'direct' && mesh.pointColors) {
      const hasColorOverride = [...meshPointOverrides.values()].some(override => (
        override.r !== undefined || override.g !== undefined || override.b !== undefined
      ));
      if (hasColorOverride) {
        const pointColors = mesh.pointColors.map((hex, index) => {
          const override = meshPointOverrides.get(index);
          if (!override || (override.r === undefined && override.g === undefined && override.b === undefined)) return hex;
          const [r, g, b] = hexToRgb255(hex);
          return rgb255ToHex(
            Math.max(0, Math.min(255, Math.round((override.r ?? r / 255) * 255))),
            Math.max(0, Math.min(255, Math.round((override.g ?? g / 255) * 255))),
            Math.max(0, Math.min(255, Math.round((override.b ?? b / 255) * 255))),
          );
        });
        updatedMesh = { ...updatedMesh, pointColors };
      }
    }

    const normalized = normalizeMeshGradientConfig(updatedMesh);
    result = { ...result, mesh: normalized };
  }
  if (bezierControlOverrides.size > 0) {
    const current = result.bezierControls
      ?? (result.anchors
        ? defaultBezierControlsForAnchors(result.anchors)
        : [[0.5, 0], [0.5, 1]]);
    const bezierControls = current.map((control, index) => {
      const override = bezierControlOverrides.get(index as 0 | 1);
      if (!override) return control;
      return [
        override.x === undefined ? control[0] : override.x,
        override.y === undefined ? control[1] : override.y,
      ] as Vec2Tuple;
    }) as [[number, number], [number, number]];
    result = { ...result, bezierControls };
  }
  return result;
}

function applyObjectTracks<T extends object>(
  category: string,
  source: T,
  tracks: Record<string, PropertyTrack>,
  time: number,
  loopEnabled: boolean,
): T {
  let result = source;
  const sourceRecord = source as Record<string, unknown>;
  for (const track of Object.values(tracks)) {
    if (!isKeysTrack(track)) continue;
    if (isRemovedAnimationProperty(track.propertyId)) continue;
    const [trackCategory, field] = track.propertyId.split('.');
    if (trackCategory !== category || !(field in sourceRecord)) continue;
    result = {
      ...result,
      [field]: interpolateKeyframesWithLoop(time, track.keyframes, loopEnabled),
    } as T;
  }
  return result;
}

function trackMode(
  state: LatestState,
  propertyId: string,
  legacyAuto: boolean,
): 'static' | 'auto' | 'keys' {
  if (!propertyOwnerEnabled(state, propertyId)) return 'static';
  const track = state.keyframeTracks[propertyId];
  return track ? getTrackMode(track) : legacyAuto ? 'auto' : 'static';
}

function propertyOwnerEnabled(state: LatestState, propertyId: string): boolean {
  if (propertyId.startsWith('gradientStop.') || propertyId.startsWith('opacityStop.') || propertyId.startsWith('gradientAnchor.') || propertyId.startsWith('mesh.corner.') || propertyId.startsWith('mesh.point.') || propertyId.startsWith('bezierControl.')) return true;
  if (propertyId.startsWith('noiseDistortion.')) return hasDisplacementNoise(state);
  if (propertyId.startsWith('diffuse.')) return state.diffuse.enabled;
  if (propertyId.startsWith('slitScan.')) return state.slitScan.enabled;
  if (propertyId.startsWith('stretch.')) return state.stretch.enabled;
  if (propertyId === 'postprocess.__time') {
    return isPostprocessTimeAnimationActive(state.postprocess, state.effectPipeline);
  }
  if (propertyId.startsWith('postprocess.')) return state.postprocess.enabled;
  if (propertyId.startsWith('ice.') || propertyId.startsWith('materialField.')) {
    const imageGradientProtected = state.imageGradient.enabled && Boolean(state.imageGradientSource);
    return isIceLayerActive({ ice: state.ice, effectPipeline: state.effectPipeline, imageGradientProtected });
  }
  return true;
}

function keyedTrackValue(state: LatestState, propertyId: string, time: number): number | null {
  const track = state.keyframeTracks[propertyId];
  if (!track || getTrackMode(track) !== 'keys' || track.keyframes.length === 0) return null;
  return interpolateKeyframesWithLoop(time, track.keyframes, state.animation.previewLoop ?? true);
}

function hasSlitOwnAnimation(slit: SlitScanConfig): boolean {
  if (!slit.enabled) return false;
  const offsetAnimationActive = slit.animMode !== 'off' && Math.abs(slit.offsetSpeed) > 1e-6;
  return offsetAnimationActive;
}

/** Noise that moves with Evolution. Surface patterns move by their own cycles instead. */
function hasDisplacementNoise(state: LatestState): boolean {
  return state.noiseDistortion.enabled && !isSurfacePatternType(state.noiseDistortion.type);
}

export function hasActiveAnimation(state: LatestState): boolean {
  if (!state.animation.enabled) return false;
  if (Object.values(state.keyframeTracks).some(track => (
    propertyOwnerEnabled(state, track.propertyId)
      && !isRemovedAnimationProperty(track.propertyId)
      && getTrackMode(track) !== 'static'
  ))) return true;
  return (
    (state.animation.affectNoise && hasDisplacementNoise(state)) ||
    (state.slitScan.enabled && hasSlitOwnAnimation(state.slitScan)) ||
    (state.animation.affectSlit && state.slitScan.enabled) ||
    (state.animation.affectStretch && state.stretch.enabled) ||
    state.animation.affectRamp ||
    (state.gradient.gradientType === 'freeform' && hasFreeformMotion(state.gradient.freeform)) ||
    hasSurfacePatternMotion(state) ||
    Math.round(state.animation.rampOffsetSpeed ?? 0) !== 0 ||
    (state.diffuse.enabled && Boolean(state.diffuse.seedAnimEnabled)) ||
    isPostprocessTimeAnimationActive(state.postprocess, state.effectPipeline) ||
    (state.shapes?.enabled === true && (state.shapes.reveal !== 'none' || state.shapes.fillCycles !== 0)) ||
    // A plugin may change over time without telling K-GG.
    getActiveAeEffects(state.aeEffects).length > 0 ||
    isIceMotionActive(state)
  );
}

function isIceMotionActive(state: LatestState): boolean {
  const imageGradientProtected = state.imageGradient.enabled && Boolean(state.imageGradientSource);
  if (!isIceLayerActive({ ice: state.ice, effectPipeline: state.effectPipeline, imageGradientProtected })) return false;
  const ice = normalizeIceConfig(state.ice);
  // Ice moves its light, or its surface noise, even when the field is fixed.
  if (ice.lightCycles > 0) return true;
  if (ice.surfaceCycles > 0 && (ice.evolution > 0 || ice.flow > 0 || ice.growth > 0)) return true;
  return state.materialField !== undefined && isMaterialFieldAnimated(normalizeMaterialFieldConfig(state.materialField));
}

export function evaluateSceneAtTime(state: LatestState, normalizedTime: number): EvaluatedScene {
  const time = Math.max(0, Math.min(1, Number.isFinite(normalizedTime) ? normalizedTime : 0));
  const animation = state.animation;
  const autoTime = applyTimeRemap(time, animation.duration, animation.easing);
  const tracks = state.keyframeTracks;

  const noiseMode = trackMode(state, 'noiseDistortion.evolution', animation.affectNoise && hasDisplacementNoise(state));
  const rawSlitOffsetMode = trackMode(state, 'slitScan.offset', animation.affectSlit && state.slitScan.enabled);
  const slitTrackAnimationActive = rawSlitOffsetMode === 'auto';
  const slitOwnAnimationActive = animation.enabled && hasSlitOwnAnimation(state.slitScan);
  const slitAnimationActive = animation.enabled && (slitTrackAnimationActive || slitOwnAnimationActive);
  const stretchMode = trackMode(state, 'stretch.__scan', animation.affectStretch && state.stretch.enabled);
  const diffuseMode = trackMode(state, 'diffuse.seed', state.diffuse.enabled && Boolean(state.diffuse.seedAnimEnabled));
  const postprocessMode = trackMode(
    state,
    'postprocess.__time',
    isPostprocessTimeAnimationActive(state.postprocess, state.effectPipeline),
  );

  const anySharedAuto = (
    noiseMode === 'auto' ||
    postprocessMode === 'auto'
  );
  const postprocessKeyTime = keyedTrackValue(state, 'postprocess.__time', time);
  const renderTime = animation.enabled
    ? anySharedAuto
      ? autoTime * animation.speed * animation.duration
      : (postprocessKeyTime ?? 0) * animation.duration
    : 0;

  let noiseDistortion = applyObjectTracks(
    'noiseDistortion',
    { ...state.noiseDistortion },
    tracks,
    time,
    animation.previewLoop ?? true,
  );

  if (noiseDistortion.type === 'caustics') {
    // The shader receives the shared render time. Bake Caustics' per-type
    // speed into evolution so manual/keyed Evolution remains a phase offset,
    // while Speed=0 produces a static field in both Auto and keyed modes.
    const causticsSpeed = typeof noiseDistortion.speed === 'number' && Number.isFinite(noiseDistortion.speed)
      ? Math.min(4, Math.max(0, noiseDistortion.speed))
      : 0.5;
    noiseDistortion = {
      ...noiseDistortion,
      evolution: noiseDistortion.evolution - renderTime * (1 - causticsSpeed),
      curlSpeed: 0,
    };
  } else if (noiseMode !== 'auto') {
    noiseDistortion = {
      ...noiseDistortion,
      evolution: noiseDistortion.evolution - renderTime,
      curlSpeed: 0,
    };
  }

  let slitScan = applyObjectTracks(
    'slitScan',
    { ...state.slitScan },
    tracks,
    time,
    animation.previewLoop ?? true,
  );
  slitScan = {
    ...slitScan,
    animEnabled: slitAnimationActive,
  };
  const stretch = applyObjectTracks(
    'stretch',
    { ...state.stretch },
    tracks,
    time,
    animation.previewLoop ?? true,
  );
  const postprocess = applyObjectTracks(
    'postprocess',
    { ...state.postprocess },
    tracks,
    time,
    animation.previewLoop ?? true,
  );

  // Wrap the seed on a whole number of frames per loop so the last frame is followed by
  // seed 0 with the same cadence as every other step (time=1 also maps back to seed 0),
  // instead of overshooting to an extra seed or ending on a fractional-length step.
  const seedLoopFrames = Math.max(1, Math.round(animation.duration * animation.fps));
  const seedFrame = animation.enabled && diffuseMode === 'auto'
    ? Math.floor(autoTime * seedLoopFrames + 1e-9) % seedLoopFrames
    : 0;
  const diffuse = withAnimatedDiffuseSeed(
    { ...state.diffuse, seedAnimEnabled: diffuseMode === 'auto' },
    seedFrame,
  );

  const clothGradient = normalizeClothGradientConfig(
    applyObjectTracks(
      'clothGradient',
      { ...state.clothGradient },
      tracks,
      time,
      animation.previewLoop ?? true,
    ),
  );

  // Seed and loop count stay discrete: a stray key on either must not blend
  // two structures or break the integer-cycle loop.
  const baseMaterialField = normalizeMaterialFieldConfig(state.materialField);
  const materialField = normalizeMaterialFieldConfig({
    ...applyObjectTracks('materialField', { ...baseMaterialField }, tracks, time, animation.previewLoop ?? true),
    seed: baseMaterialField.seed,
    cycles: baseMaterialField.cycles,
  });
  const materialTime = animation.enabled ? autoTime : 0;
  const baseIce = normalizeIceConfig(state.ice);
  const ice = normalizeIceConfig({
    ...applyObjectTracks('ice', { ...baseIce }, tracks, time, animation.previewLoop ?? true),
    enabled: baseIce.enabled,
    lightCycles: baseIce.lightCycles,
    surfaceCycles: baseIce.surfaceCycles,
  });

  let gradient = applyGradientTracks(state.gradient, tracks, time, animation.previewLoop ?? true);
  if (animation.enabled && gradient.gradientType === 'freeform' && hasFreeformMotion(gradient.freeform)) {
    gradient = { ...gradient, freeform: animateFreeform(gradient.freeform, autoTime) };
  }
  const rampOffsetSpeed = Math.round(animation.rampOffsetSpeed ?? 0);
  if (animation.enabled && rampOffsetSpeed !== 0) {
    // Whole cycles per loop so the offset returns to its start exactly when the loop restarts (independent of Speed).
    gradient = { ...gradient, rampOffset: (gradient.rampOffset ?? 0) + autoTime * rampOffsetSpeed };
  }

  return {
    gradient,
    noiseDistortion,
    diffuse,
    slitScan,
    stretch,
    normalMap: state.normalMap,
    clothGradient,
    postprocess,
    materialField,
    materialTime,
    materialPhase: resolveMaterialPhase(materialTime, materialField.cycles, materialField.phase),
    ice,
    iceLightPhase: resolveMaterialPhase(materialTime, ice.lightCycles, ice.lightPhase),
    iceSurfacePhase: resolveMaterialPhase(materialTime, ice.surfaceCycles, 0),
    renderTime,
    clothTime: animation.enabled
      ? autoTime * animation.speed * animation.duration
      : 0,
    slitAnimationTime: slitAnimationActive
      // Slit shaders consume seconds. Use the same remapped, speed-adjusted
      // clock for preview and export so both paths advance identically.
      ? autoTime * animation.speed * animation.duration
      : null,
    stretchTime: animation.enabled
      ? stretchMode === 'auto'
        ? autoTime
        : stretchMode === 'keys'
          ? keyedTrackValue(state, 'stretch.__scan', time)
          : null
      : null,
    noiseLoopPeriod: Math.max(Math.abs(animation.speed * animation.duration), 0.0001),
    animationSpeed: postprocessMode === 'auto' ? Math.abs(animation.speed) : 0,
    autoTime,
  };
}
