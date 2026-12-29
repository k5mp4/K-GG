import { isSurfacePatternType } from '../lib/surfacePatterns';
import {
  DEFAULT_MESH_GRADIENT,
  MESH_GRID_MAX,
  MESH_GRID_MIN,
  cloneEdgeHandles,
  defaultEdgeHandles,
  legacyProjection,
  normalizeMeshGradientConfig,
  type Vec2Tuple,
} from '../types/gradient';
import { evaluateMeshPatch } from '../lib/meshGradientField';
import { editMeshPoints, smoothMesh } from '../lib/gradientLayout';
import { applyMirrorT, applyRampOffsetT, applyRampRepeatT, getColorAtPosition } from '../lib/gradientRampUtils';
import { stripSlitPhaseMotionFields, type NoiseDistortionConfig } from '../types/distortion';
import { DEFAULT_DIFFUSE_ASCII_CHARSET, DEFAULT_DIFFUSE_BACKGROUND_COLOR, normalizeDiffuseApplyMode, normalizeDiffuseColorPick, normalizeDiffuseGrainPattern } from '../types/distortion';
import { normalizeClothGradientConfig } from '../types/clothGradient';
import { normalizeConeViewConfig } from '../types/coneView';
import { normalizeSeamlessConfig } from '../types/seamless';
import { normalizeMaterialFieldConfig } from '../types/materialField';
import { normalizeTextureConfig } from '../types/texture';
import { normalizeDistortChromaConfig } from '../types/distortChroma';
import { normalizeIceConfig } from '../types/ice';
import { normalizeShapesConfig } from '../types/shapes';
import { normalizeAeEffectsConfig } from '../types/aeEffects';
import { normalizeImageGradientConfig } from '../types/imageGradient';
import {
  MAX_COLOR_REGIONS,
  cloneGradientConfig,
  normalizeColorRegion,
  normalizeColorRegionsConfig,
  type ColorRegionsConfig,
} from '../types/colorRegions';
import { normalizePropertyTrack, type AnimationMode, type Keyframe } from '../types/keyframe';
import { computeAutoHandles } from '../lib/autoBezier';
import { createAnimationTrack, getAnimationDefinition, isRemovedAnimationProperty } from '../lib/animationRegistry';
import { clampKeyframeTime } from '../lib/loopKeyframes';
import { isPostprocessTimeAnimationActive } from '../lib/postprocessAnimation';
import { normalizePostprocessEffectMode, normalizePostprocessEffectStack } from '../lib/postprocessStack';
import { normalizeGlassTileRenderParameters } from '../lib/glassTile';
import {
  getPostprocessEffectStackEnabledSignature,
  hasEnabledPostprocessEffectStack,
  normalizeEffectPipelineConfig,
  updateEffectStackLayer,
} from '../lib/effectPipeline';
import { normalizeDiffuseBezier, resolveDiffuseBezier } from '../lib/diffuseCurve';
import { clampParameter, getParameterDefault, getParameterLimit, normalizeEnumParameter, normalizeTrackValue } from '../lib/parameterLimits';
import { normalizeFlowGradientConfig } from '../types/flowGradient';
import { normalizeDatamoshConfig } from '../types/datamosh';
import {
  getBeatSyncDurationSeconds,
} from '../lib/animationConfig';
import type { DocumentActions, DocumentDefaults, DocumentStoreSet } from './documentSlice';
import {
  GRADIENT_ANCHOR_DEFAULTS,
  NOISE_TYPE_PRESETS,
  createEmptyManualDistortMap,
  createEmptyManualSmoothMask,
  defaultBezierControlsForAnchors,
  ensureAutoTrack,
  ensureDefaultAutoTracks,
  isGradientType,
  migratePropertyTracks,
  normalizeNoiseDistortionConfig,
  normalizeDiffuseBackgroundColor,
} from './documentModel';

export function createDocumentActions(set: DocumentStoreSet, defaults: DocumentDefaults): DocumentActions {
  const withSyncedRegion = (
    s: { colorRegions: ColorRegionsConfig },
    gradient: import('../types/gradient').GradientConfig,
  ) => {
    if (!s.colorRegions.enabled || !s.colorRegions.activeRegionId) {
      return { gradient };
    }
    const idx = s.colorRegions.regions.findIndex(r => r.id === s.colorRegions.activeRegionId);
    if (idx < 0) return { gradient };
    const regions = s.colorRegions.regions.map((region, i) =>
      i === idx ? { ...region, gradient: cloneGradientConfig(gradient) } : region,
    );
    return {
      gradient,
      colorRegions: { ...s.colorRegions, regions },
    };
  };

  return {
  setGradient: (v) => set((s) => {
    const ensureStopIds = (stops: import('../types/gradient').ColorStop[]) =>
      stops.map(stop => stop.stopId ? stop : { ...stop, stopId: crypto.randomUUID() });
    const ensureOpacityStopIds = (stops: import('../types/gradient').OpacityStop[]) =>
      stops.map(stop => stop.stopId ? stop : { ...stop, stopId: crypto.randomUUID() });
    const next = {
      ...v,
      ...(v.stops ? { stops: ensureStopIds(v.stops) } : {}),
      ...(v.opacityStops ? { opacityStops: ensureOpacityStopIds(v.opacityStops) } : {}),
    };
    next.angle = clampParameter(next.angle, s.gradient.angle, getParameterLimit('gradient.angle'));
    const requestedType = next.gradientType;
    const nextType = isGradientType(requestedType)
      ? requestedType
      : s.gradient.gradientType;
    if (requestedType !== undefined && requestedType !== nextType) next.gradientType = nextType;
    const hasMeshValue = Object.prototype.hasOwnProperty.call(v, 'mesh');
    const currentMesh = s.gradient.mesh ?? { rows: 3, columns: 3, colorMode: 'ramp' as const, surface: 'smooth' as const };
    const mesh = nextType === 'mesh'
      ? normalizeMeshGradientConfig(hasMeshValue ? v.mesh : currentMesh)
      : undefined;
    const anchors = next.gradientType && next.gradientType !== s.gradient.gradientType
      ? GRADIENT_ANCHOR_DEFAULTS[next.gradientType]
      : s.gradient.anchors;
    const gradient = {
      ...s.gradient,
      ...next,
      ...(next.gradientType && next.gradientType !== s.gradient.gradientType ? { anchors } : {}),
      ...(nextType === 'bezier' && next.gradientType !== s.gradient.gradientType
        ? { bezierControls: defaultBezierControlsForAnchors(anchors ?? GRADIENT_ANCHOR_DEFAULTS.bezier) }
        : {}),
      mesh,
    };
    return withSyncedRegion(s, gradient);
  }),
  setMeshCorner: (index, position) => set((s) => {
    // Legacy corner edit: delegate to the matching grid point (BL, BR, TL, TR).
    if (!Number.isInteger(index) || index < 0 || index > 3) return {};
    const mesh = normalizeMeshGradientConfig(s.gradient.mesh);
    const rows = mesh.rows;
    const columns = mesh.columns;
    const cornerToPoint = (corner: number): number => {
      if (corner === 0) return 0;
      if (corner === 1) return columns - 1;
      if (corner === 2) return (rows - 1) * columns;
      return rows * columns - 1;
    };
    const pointIndex = cornerToPoint(index);
    const points = mesh.points.map((point, pointI) => (pointI === pointIndex ? position : point));
    if (mesh.surface === 'smooth') return withSyncedRegion(s, { ...s.gradient, mesh: editMeshPoints(mesh, points) });
    const edgeHandles = mesh.edgeHandles;
    const { corners, handles } = legacyProjection({ points, edgeHandles, rows, columns });
    return withSyncedRegion(s, { ...s.gradient, mesh: normalizeMeshGradientConfig({ ...mesh, points, corners, handles }) });
  }),
  setMeshHandle: (edge, index, position) => set((s) => {
    // Legacy single-patch handle edit. Only meaningful for the 2×2 grid.
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_MESH_GRADIENT.handles, edge)) return {};
    const mesh = normalizeMeshGradientConfig(s.gradient.mesh);
    if (mesh.rows !== 2 || mesh.columns !== 2) return {};
    const orientation = edge === 'bottom' || edge === 'top' ? 'h' : 'v';
    const row = edge === 'top' || edge === 'left' ? 1 : 0;
    const col = edge === 'right' ? 1 : 0;
    const edgeHandles = cloneEdgeHandles(mesh.edgeHandles);
    const table = orientation === 'h' ? edgeHandles.horizontal : edgeHandles.vertical;
    const tableRow = orientation === 'h' ? row : row;
    const edgeIndex = orientation === 'h' ? col : col;
    if (!table[tableRow]?.[edgeIndex]) return {};
    table[tableRow][edgeIndex][index] = position;
    const points = mesh.points;
    const { corners, handles } = legacyProjection({ points, edgeHandles, rows: mesh.rows, columns: mesh.columns });
    return withSyncedRegion(s, { ...s.gradient, mesh: normalizeMeshGradientConfig({ ...mesh, edgeHandles, corners, handles }) });
  }),
  setMeshColorMode: (mode) => set((s) => {
    const mesh = normalizeMeshGradientConfig(s.gradient.mesh);
    if (mode !== 'ramp' && mode !== 'direct') return {};
    if (mesh.colorMode === mode) return {};
    if (mode === 'ramp') {
      // Back to ramp: drop per-point colors; the ramp drives the mesh again.
      return withSyncedRegion(s, { ...s.gradient, mesh: normalizeMeshGradientConfig({ ...mesh, colorMode: 'ramp', pointColors: undefined }) });
    }
    // Switch to direct: bake the current ramp colors (sampled along v) into
    // per-point hex colors so the look is continuous before editing.
    const rampColorAt = (t: number): string => {
      const repeated = applyRampOffsetT(applyRampRepeatT(t, s.gradient.rampRepeat ?? 1), s.gradient.rampOffset ?? 0);
      const mapped = s.gradient.rampMirror ? applyMirrorT(repeated) : repeated;
      return getColorAtPosition(s.gradient.stops, mapped, s.gradient.rampInterpolation, s.gradient.rampColorMode, s.gradient.rampVariable ?? 0);
    };
    const pointColors = mesh.points.map((_, index) => {
      const row = Math.floor(index / mesh.columns);
      const v = mesh.rows <= 1 ? 0 : row / (mesh.rows - 1);
      return rampColorAt(v);
    });
    return withSyncedRegion(s, { ...s.gradient, mesh: normalizeMeshGradientConfig({ ...mesh, colorMode: 'direct', pointColors }) });
  }),
  setMeshPointColor: (index, color) => set((s) => {
    const mesh = normalizeMeshGradientConfig(s.gradient.mesh);
    const count = mesh.rows * mesh.columns;
    if (!Number.isInteger(index) || index < 0 || index >= count) return {};
    if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return {};
    const existing = mesh.colorMode === 'direct' && mesh.pointColors
      ? [...mesh.pointColors]
      : undefined;
    if (mesh.colorMode !== 'direct') return {};
    const pointColors = existing ?? mesh.points.map((_, pointIndex) => {
      const row = Math.floor(pointIndex / mesh.columns);
      const v = mesh.rows <= 1 ? 0 : row / (mesh.rows - 1);
      const repeated = applyRampOffsetT(applyRampRepeatT(v, s.gradient.rampRepeat ?? 1), s.gradient.rampOffset ?? 0);
      const mapped = s.gradient.rampMirror ? applyMirrorT(repeated) : repeated;
      return getColorAtPosition(s.gradient.stops, mapped, s.gradient.rampInterpolation, s.gradient.rampColorMode, s.gradient.rampVariable ?? 0);
    });
    pointColors[index] = color.toUpperCase();
    return withSyncedRegion(s, { ...s.gradient, mesh: normalizeMeshGradientConfig({ ...mesh, pointColors }) });
  }),
  setMeshGridPoint: (index, position) => set((s) => {
    const mesh = normalizeMeshGradientConfig(s.gradient.mesh);
    const count = mesh.rows * mesh.columns;
    if (!Number.isInteger(index) || index < 0 || index >= count) return {};
    const points = mesh.points.map((point, pointIndex) => pointIndex === index ? position : point);
    if (mesh.surface === 'smooth') return withSyncedRegion(s, { ...s.gradient, mesh: editMeshPoints(mesh, points) });
    const { corners, handles } = legacyProjection({ points, edgeHandles: mesh.edgeHandles, rows: mesh.rows, columns: mesh.columns });
    return withSyncedRegion(s, { ...s.gradient, mesh: normalizeMeshGradientConfig({ ...mesh, points, corners, handles }) });
  }),
  setMeshEdgeHandle: (orientation, row, col, handleIndex, position) => set((s) => {
    const mesh = normalizeMeshGradientConfig(s.gradient.mesh);
    const edgeHandles = cloneEdgeHandles(mesh.edgeHandles);
    const table = orientation === 'h' ? edgeHandles.horizontal : edgeHandles.vertical;
    const maxRow = orientation === 'h' ? mesh.rows : mesh.rows - 1;
    const maxCol = orientation === 'h' ? mesh.columns - 1 : mesh.columns;
    if (!Number.isInteger(row) || row < 0 || row >= maxRow) return {};
    if (!Number.isInteger(col) || col < 0 || col >= maxCol) return {};
    if (!table[row]?.[col]) return {};
    table[row][col][handleIndex] = position;
    const { corners, handles } = legacyProjection({ points: mesh.points, edgeHandles, rows: mesh.rows, columns: mesh.columns });
    return withSyncedRegion(s, { ...s.gradient, mesh: normalizeMeshGradientConfig({ ...mesh, edgeHandles, corners, handles }) });
  }),
  setMeshGridSize: (rows, columns) => set((s) => {
    const mesh = normalizeMeshGradientConfig(s.gradient.mesh);
    const nextRows = Math.max(MESH_GRID_MIN, Math.min(MESH_GRID_MAX, Math.round(rows)));
    const nextColumns = Math.max(MESH_GRID_MIN, Math.min(MESH_GRID_MAX, Math.round(columns)));
    if (nextRows === mesh.rows && nextColumns === mesh.columns) return {};
    // Resample point positions onto the new lattice by evaluating the current
    // Coons grid at each new lattice node. Colors stay ramp-driven: the
    // continuous mesh field samples the shared gradient ramp along logical v.
    const pointAt = (r: number, c: number): Vec2Tuple => {
      const u = nextColumns <= 1 ? 0 : c / (nextColumns - 1);
      const v = nextRows <= 1 ? 0 : r / (nextRows - 1);
      return evaluateMeshPatch(mesh, u, v);
    };
    const points: Vec2Tuple[] = [];
    for (let r = 0; r < nextRows; r += 1) {
      for (let c = 0; c < nextColumns; c += 1) {
        points.push(pointAt(r, c));
      }
    }
    const edgeHandles = defaultEdgeHandles(points, nextRows, nextColumns);
    const resized = normalizeMeshGradientConfig({ ...mesh, rows: nextRows, columns: nextColumns, points, edgeHandles });
    return withSyncedRegion(s, { ...s.gradient, mesh: mesh.surface === 'smooth' ? smoothMesh(resized, points.map((_, i) => i)) : resized });
  }),
  setBezierControl: (index, position) => set((s) => {
    if (index !== 0 && index !== 1) return {};
    const current = s.gradient.bezierControls ?? defaultBezierControlsForAnchors(s.gradient.anchors ?? GRADIENT_ANCHOR_DEFAULTS.bezier);
    const bezierControls = current.map((cp, cpIndex) => cpIndex === index ? position : cp) as [[number, number], [number, number]];
    return withSyncedRegion(s, { ...s.gradient, bezierControls });
  }),
  resetMeshGradient: () => set((s) => withSyncedRegion(s, { ...s.gradient, gradientType: 'mesh', mesh: normalizeMeshGradientConfig({ rows: 3, columns: 3, colorMode: 'ramp', surface: 'smooth' }), anchors: GRADIENT_ANCHOR_DEFAULTS.mesh })),
  straightenMeshHandles: () => set((s) => {
    const mesh = normalizeMeshGradientConfig(s.gradient.mesh);
    const edgeHandles = defaultEdgeHandles(mesh.points, mesh.rows, mesh.columns);
    const { corners, handles } = legacyProjection({ points: mesh.points, edgeHandles, rows: mesh.rows, columns: mesh.columns });
    return withSyncedRegion(s, { ...s.gradient, mesh: normalizeMeshGradientConfig({ ...mesh, edgeHandles, corners, handles }) });
  }),
  setNoiseDistortion: (v) => set((s) => {
    let nextNoiseDistortion: Partial<NoiseDistortionConfig>;
    if (v.type && v.type !== s.noiseDistortion.type) {
      nextNoiseDistortion = { ...s.noiseDistortion, ...NOISE_TYPE_PRESETS[v.type], ...v };
    } else {
      nextNoiseDistortion = { ...s.noiseDistortion, ...v };
    }
    const noiseDistortion = normalizeNoiseDistortionConfig(nextNoiseDistortion);
    const keyframeTracks = s.animation.enabled && noiseDistortion.enabled && !isSurfacePatternType(noiseDistortion.type)
      ? ensureAutoTrack(s.keyframeTracks, 'noiseDistortion.evolution')
      : s.keyframeTracks;
    const effectPipeline = v.enabled !== undefined && s.effectPipeline.version === 'stack-v2'
      ? { ...s.effectPipeline, effectStack: updateEffectStackLayer(s.effectPipeline.effectStack, 'noise', { enabled: v.enabled }) }
      : s.effectPipeline;
    return { noiseDistortion, keyframeTracks, effectPipeline };
  }),
  setDiffuse: (v) => set((s) => {
    const hasBezier = Object.prototype.hasOwnProperty.call(v, 'luminanceBezier');
    const hasLegacyCurve = Object.prototype.hasOwnProperty.call(v, 'luminanceCurve');
    const luminanceBezier = hasBezier
      ? normalizeDiffuseBezier(v.luminanceBezier)
      : hasLegacyCurve
        ? resolveDiffuseBezier(undefined, v.luminanceCurve)
        : normalizeDiffuseBezier(s.diffuse.luminanceBezier);
    const grainBezier = Object.prototype.hasOwnProperty.call(v, 'grainBezier')
      ? normalizeDiffuseBezier(v.grainBezier)
      : normalizeDiffuseBezier(s.diffuse.grainBezier);
    const diffuse = { ...s.diffuse, ...v, luminanceBezier, grainBezier };
    delete diffuse.luminanceCurve;
    diffuse.scatter = clampParameter(diffuse.scatter, s.diffuse.scatter, getParameterLimit('diffuse.scatter'));
    diffuse.grain = clampParameter(diffuse.grain, s.diffuse.grain, {
      ...getParameterLimit(
        diffuse.mode === 'dither'
          ? 'diffuse.ditherGrain'
          : diffuse.mode === 'halftone'
            ? 'diffuse.halftoneGrain'
            : diffuse.mode === 'ascii'
              ? 'diffuse.asciiGrain'
              : 'diffuse.grain',
      ),
    });
    diffuse.seed = clampParameter(diffuse.seed, s.diffuse.seed, getParameterLimit('diffuse.seed'));
    diffuse.ditherThreshold = clampParameter(diffuse.ditherThreshold, s.diffuse.ditherThreshold, getParameterLimit('diffuse.ditherThreshold'));
    diffuse.halftoneSize = clampParameter(diffuse.halftoneSize, s.diffuse.halftoneSize, getParameterLimit('diffuse.halftoneSize'));
    diffuse.grainAdaptiveAmount = clampParameter(diffuse.grainAdaptiveAmount, s.diffuse.grainAdaptiveAmount, getParameterLimit('diffuse.grainAdaptiveAmount'));
    diffuse.adaptiveChannel = diffuse.adaptiveChannel === 'hue' || diffuse.adaptiveChannel === 'saturation'
      ? diffuse.adaptiveChannel
      : 'luminance';
    diffuse.halftoneShape = diffuse.halftoneShape === 'square' ? 'square' : 'circle';
    diffuse.applyMode = normalizeDiffuseApplyMode(diffuse.applyMode);
    diffuse.grainPattern = normalizeDiffuseGrainPattern(diffuse.grainPattern);
    diffuse.colorPick = normalizeDiffuseColorPick(diffuse.colorPick);
    const linkContrastFallback = s.diffuse.linkContrast ?? getParameterDefault('diffuse.linkContrast');
    diffuse.linkContrast = clampParameter(diffuse.linkContrast ?? linkContrastFallback, linkContrastFallback, getParameterLimit('diffuse.linkContrast'));
    diffuse.asciiCharset = typeof diffuse.asciiCharset === 'string' && diffuse.asciiCharset.length > 0
      ? diffuse.asciiCharset.slice(0, 64)
      : DEFAULT_DIFFUSE_ASCII_CHARSET;
    diffuse.asciiFont = typeof diffuse.asciiFont === 'string' && diffuse.asciiFont.length > 0
      ? diffuse.asciiFont
      : 'monospace';
    diffuse.asciiFontSize = clampParameter(diffuse.asciiFontSize, s.diffuse.asciiFontSize, getParameterLimit('diffuse.asciiFontSize'));
    diffuse.asciiRotation = clampParameter(diffuse.asciiRotation, s.diffuse.asciiRotation, getParameterLimit('diffuse.asciiRotation'));
    diffuse.adaptiveEnabled = Boolean(diffuse.adaptiveEnabled);
    diffuse.grainAdaptiveEnabled = Boolean(diffuse.grainAdaptiveEnabled);
    diffuse.backgroundColor = normalizeDiffuseBackgroundColor(
      diffuse.backgroundColor,
      s.diffuse.backgroundColor ?? DEFAULT_DIFFUSE_BACKGROUND_COLOR,
    );
    const keyframeTracks = s.animation.enabled && diffuse.enabled && diffuse.seedAnimEnabled
      ? ensureAutoTrack(s.keyframeTracks, 'diffuse.seed')
      : s.keyframeTracks;
    const effectPipeline = v.enabled !== undefined && s.effectPipeline.version === 'stack-v2'
      ? { ...s.effectPipeline, effectStack: updateEffectStackLayer(s.effectPipeline.effectStack, 'diffuse', { enabled: v.enabled }) }
      : s.effectPipeline;
    return { diffuse, keyframeTracks, effectPipeline };
  }),
  setImageGradient: (v) => set((s) => ({ imageGradient: normalizeImageGradientConfig({ ...s.imageGradient, ...v }) })),
  setColorRegions: (v) => set((s) => {
    const colorRegions = normalizeColorRegionsConfig({ ...s.colorRegions, ...v });
    if (colorRegions.enabled && colorRegions.activeRegionId) {
      const active = colorRegions.regions.find(r => r.id === colorRegions.activeRegionId);
      if (active) {
        return { colorRegions, gradient: cloneGradientConfig(active.gradient) };
      }
    }
    return { colorRegions };
  }),
  selectColorRegion: (regionId) => set((s) => {
    if (regionId === null) {
      return { colorRegions: { ...s.colorRegions, activeRegionId: null } };
    }
    const target = s.colorRegions.regions.find(r => r.id === regionId);
    if (!target) return {};
    return {
      colorRegions: { ...s.colorRegions, activeRegionId: target.id },
      gradient: cloneGradientConfig(target.gradient),
    };
  }),
  upsertColorRegion: (region, select = true) => set((s) => {
    const normalized = normalizeColorRegion(region, s.colorRegions.regions.length);
    if (!normalized) return {};
    const existingIndex = s.colorRegions.regions.findIndex(r => r.id === normalized.id);
    let regions: typeof s.colorRegions.regions;
    if (existingIndex >= 0) {
      regions = s.colorRegions.regions.map((item, idx) => idx === existingIndex ? normalized : item);
    } else {
      if (s.colorRegions.regions.length >= MAX_COLOR_REGIONS) return {};
      regions = [...s.colorRegions.regions, normalized];
    }
    const colorRegions: ColorRegionsConfig = {
      ...s.colorRegions,
      enabled: true,
      regions,
      activeRegionId: select ? normalized.id : s.colorRegions.activeRegionId,
    };
    return select
      ? { colorRegions, gradient: cloneGradientConfig(normalized.gradient) }
      : { colorRegions };
  }),
  updateColorRegion: (regionId, patch) => set((s) => {
    const idx = s.colorRegions.regions.findIndex(r => r.id === regionId);
    if (idx < 0) return {};
    const merged = normalizeColorRegion({ ...s.colorRegions.regions[idx], ...patch, id: regionId }, idx);
    if (!merged) return {};
    const regions = s.colorRegions.regions.map((item, i) => i === idx ? merged : item);
    const colorRegions = { ...s.colorRegions, regions };
    if (patch.gradient && s.colorRegions.enabled && s.colorRegions.activeRegionId === regionId) {
      return { colorRegions, gradient: cloneGradientConfig(merged.gradient) };
    }
    return { colorRegions };
  }),
  removeColorRegion: (regionId) => set((s) => {
    const idx = s.colorRegions.regions.findIndex(r => r.id === regionId);
    if (idx < 0) return {};
    const regions = s.colorRegions.regions.filter(r => r.id !== regionId);
    let activeRegionId = s.colorRegions.activeRegionId;
    if (activeRegionId === regionId) {
      const nextActive = regions[Math.min(idx, regions.length - 1)] ?? null;
      activeRegionId = nextActive ? nextActive.id : null;
      const colorRegions = { ...s.colorRegions, regions, activeRegionId };
      return nextActive
        ? { colorRegions, gradient: cloneGradientConfig(nextActive.gradient) }
        : { colorRegions };
    }
    return { colorRegions: { ...s.colorRegions, regions } };
  }),
  setSlitScan: (v) => set((s) => {
    const slitScan = stripSlitPhaseMotionFields({ ...s.slitScan, ...v });
    slitScan.angle = clampParameter(slitScan.angle, s.slitScan.angle, getParameterLimit('slit.angle'));
    slitScan.offsetAngle = clampParameter(slitScan.offsetAngle, s.slitScan.offsetAngle ?? 0, getParameterLimit('slit.offsetAngle'));
    slitScan.offset = clampParameter(slitScan.offset, s.slitScan.offset, getParameterLimit('slit.offset'));
    slitScan.waveHeight = clampParameter(slitScan.waveHeight, s.slitScan.waveHeight, getParameterLimit('slit.waveHeight'));
    slitScan.polygonSides = clampParameter(slitScan.polygonSides, s.slitScan.polygonSides, getParameterLimit('slit.polygonSides'));
    slitScan.slitWidth = clampParameter(slitScan.slitWidth, s.slitScan.slitWidth, getParameterLimit('slit.slitWidth'));
    slitScan.offsetSpeed = clampParameter(slitScan.offsetSpeed, s.slitScan.offsetSpeed, getParameterLimit('slit.offsetSpeed'));
    slitScan.variance = clampParameter(slitScan.variance, s.slitScan.variance, getParameterLimit('slit.variance'));
    slitScan.seed = clampParameter(slitScan.seed, s.slitScan.seed, getParameterLimit('slit.seed'));
    slitScan.edgeSide = normalizeEnumParameter('slit.edgeSide', slitScan.edgeSide);
    slitScan.edgeShape = normalizeEnumParameter('slit.edgeShape', slitScan.edgeShape);
    slitScan.edgeSize = clampParameter(slitScan.edgeSize, s.slitScan.edgeSize ?? getParameterDefault('slit.edgeSize'), getParameterLimit('slit.edgeSize'));
    slitScan.edgeLength = clampParameter(slitScan.edgeLength, s.slitScan.edgeLength ?? getParameterDefault('slit.edgeLength'), getParameterLimit('slit.edgeLength'));
    slitScan.edgeLengthVariance = clampParameter(slitScan.edgeLengthVariance, s.slitScan.edgeLengthVariance ?? getParameterDefault('slit.edgeLengthVariance'), getParameterLimit('slit.edgeLengthVariance'));
    slitScan.edgeSpeedVariance = clampParameter(slitScan.edgeSpeedVariance, s.slitScan.edgeSpeedVariance ?? getParameterDefault('slit.edgeSpeedVariance'), getParameterLimit('slit.edgeSpeedVariance'));
    let keyframeTracks = s.keyframeTracks;
    if (s.animation.enabled && slitScan.enabled && s.animation.affectSlit) {
      keyframeTracks = ensureAutoTrack(keyframeTracks, 'slitScan.offset');
    }
    const effectPipeline = v.enabled !== undefined && s.effectPipeline.version === 'stack-v2'
      ? { ...s.effectPipeline, effectStack: updateEffectStackLayer(s.effectPipeline.effectStack, 'slit', { enabled: v.enabled }) }
      : s.effectPipeline;
    return { slitScan, keyframeTracks, effectPipeline };
  }),
  setStretch: (v) => set((s) => {
    const stretch = { ...s.stretch, ...v };
    stretch.bandHeight = clampParameter(stretch.bandHeight, s.stretch.bandHeight, getParameterLimit('stretch.bandHeight'));
    stretch.bandHeightVariance = clampParameter(stretch.bandHeightVariance, s.stretch.bandHeightVariance, getParameterLimit('stretch.bandHeightVariance'));
    stretch.variation = clampParameter(stretch.variation, s.stretch.variation, getParameterLimit('stretch.variation'));
    stretch.seed = clampParameter(stretch.seed, s.stretch.seed, getParameterLimit('stretch.seed'));
    stretch.glowIntensity = clampParameter(stretch.glowIntensity, s.stretch.glowIntensity, getParameterLimit('stretch.glowIntensity'));
    stretch.glowRadius = clampParameter(stretch.glowRadius, s.stretch.glowRadius, getParameterLimit('stretch.glowRadius'));
    stretch.glowThreshold = clampParameter(stretch.glowThreshold, s.stretch.glowThreshold, getParameterLimit('stretch.glowThreshold'));
    const keyframeTracks = s.animation.enabled && stretch.enabled
      ? ensureAutoTrack(s.keyframeTracks, 'stretch.__scan')
      : s.keyframeTracks;
    const effectPipeline = v.enabled !== undefined && s.effectPipeline.version === 'stack-v2'
      ? { ...s.effectPipeline, effectStack: updateEffectStackLayer(s.effectPipeline.effectStack, 'stretch', { enabled: v.enabled }) }
      : s.effectPipeline;
    const postprocessEnabledSignatureChanged = v.enabled !== undefined
      && getPostprocessEffectStackEnabledSignature(s.effectPipeline) !== getPostprocessEffectStackEnabledSignature(effectPipeline);
    return {
      stretch,
      keyframeTracks,
      effectPipeline,
      ...(postprocessEnabledSignatureChanged
        ? { postprocess: { ...s.postprocess, enabled: hasEnabledPostprocessEffectStack(effectPipeline) } }
        : {}),
    };
  }),
  setAnimation: (v) => set((s) => {
    const nextAnimation = { ...s.animation, ...v };
    const beatSync = nextAnimation.easing.beatSync;
    const beatSyncEnabled = beatSync?.enabled ?? false;
    const animation = {
      ...nextAnimation,
      previewLoop: nextAnimation.previewLoop ?? true,
      speed: clampParameter(nextAnimation.speed, s.animation.speed, getParameterLimit('animation.speed')),
      rampOffsetSpeed: clampParameter(nextAnimation.rampOffsetSpeed ?? 0, s.animation.rampOffsetSpeed ?? 0, getParameterLimit('animation.rampOffsetSpeed')),
      duration: beatSyncEnabled
        ? getBeatSyncDurationSeconds(beatSync?.bpm ?? 120, beatSync?.rate)
        : clampParameter(nextAnimation.duration, s.animation.duration, getParameterLimit('animation.duration')),
    };
    animation.intensity = clampParameter(animation.intensity, s.animation.intensity, getParameterLimit('animation.intensity'));
    animation.direction = clampParameter(animation.direction, s.animation.direction, getParameterLimit('animation.direction'));
    return {
      animation,
      keyframeTracks: animation.enabled
        ? ensureDefaultAutoTracks(s, s.keyframeTracks)
        : s.keyframeTracks,
    };
  }),
  setNormalMap: (v) => set((s) => {
    const normalMap = { ...s.normalMap, ...v };
    normalMap.strength = clampParameter(normalMap.strength, s.normalMap.strength, getParameterLimit('normalMap.strength'));
    normalMap.blur = clampParameter(normalMap.blur, s.normalMap.blur, getParameterLimit('normalMap.blur'));
    normalMap.angle = clampParameter(normalMap.angle, s.normalMap.angle, getParameterLimit('normalMap.angle'));
    normalMap.bevelSize = clampParameter(normalMap.bevelSize, s.normalMap.bevelSize, getParameterLimit('normalMap.bevelSize'));
    return { normalMap };
  }),
  setClothGradient: (v) => set((s) => ({ clothGradient: normalizeClothGradientConfig({ ...s.clothGradient, ...v }) })),
  setConeView: (v) => set((s) => ({ coneView: normalizeConeViewConfig({ ...s.coneView, ...v }) })),
  setSeamless: (v) => set((s) => ({ seamless: normalizeSeamlessConfig({ ...s.seamless, ...v }) })),
  setShapes: (v) => set((s) => ({ shapes: normalizeShapesConfig({ ...s.shapes, ...v }) })),
  setAeEffects: (v) => set((s) => ({ aeEffects: normalizeAeEffectsConfig({ ...s.aeEffects, ...v }) })),
  setMaterialField: (v) => set((s) => ({ materialField: normalizeMaterialFieldConfig({ ...s.materialField, ...v }) })),
  setTexture: (v) => set((s) => {
    const texture = normalizeTextureConfig({ ...s.texture, ...v });
    const effectPipeline = v.enabled !== undefined && s.effectPipeline.version === 'stack-v2'
      ? {
        ...s.effectPipeline,
        effectStack: updateEffectStackLayer(s.effectPipeline.effectStack, 'texture', { enabled: v.enabled }),
      }
      : s.effectPipeline;
    return { texture, effectPipeline };
  }),
  setDistortChroma: (v) => set((s) => {
    const distortChroma = normalizeDistortChromaConfig({ ...s.distortChroma, ...v });
    const effectPipeline = v.enabled !== undefined && s.effectPipeline.version === 'stack-v2'
      ? {
        ...s.effectPipeline,
        effectStack: updateEffectStackLayer(s.effectPipeline.effectStack, 'distortChroma', { enabled: v.enabled }),
      }
      : s.effectPipeline;
    return { distortChroma, effectPipeline };
  }),
  setIce: (v) => set((s) => {
    const ice = normalizeIceConfig({ ...s.ice, ...v });
    const effectPipeline = v.enabled !== undefined && s.effectPipeline.version === 'stack-v2'
      ? {
        ...s.effectPipeline,
        effectStack: updateEffectStackLayer(s.effectPipeline.effectStack, 'ice', { enabled: v.enabled }),
      }
      : s.effectPipeline;
    return { ice, effectPipeline };
  }),
  setFlowGradient: (v) => set((s) => ({
    flowGradient: normalizeFlowGradientConfig({ ...s.flowGradient, ...v }),
  })),
  setDatamosh: (v) => set((s) => {
    const datamosh = normalizeDatamoshConfig({ ...s.datamosh, ...v });
    const effectPipeline = v.enabled !== undefined && s.effectPipeline.version === 'stack-v2'
      ? {
        ...s.effectPipeline,
        effectStack: updateEffectStackLayer(s.effectPipeline.effectStack, 'datamosh', { enabled: v.enabled }),
      }
      : s.effectPipeline;
    return { datamosh, effectPipeline };
  }),
  setManualDistort: (v) => set((s) => {
    const resolution = v.mapResolution ?? s.manualDistort.mapResolution;
    const displacement = v.displacement
      ? [...v.displacement]
      : v.mapResolution && v.mapResolution !== s.manualDistort.mapResolution
        ? createEmptyManualDistortMap(resolution)
        : s.manualDistort.displacement;
    const smoothMask = v.smoothMask
      ? [...v.smoothMask]
      : v.mapResolution && v.mapResolution !== s.manualDistort.mapResolution
        ? createEmptyManualSmoothMask(resolution)
        : s.manualDistort.smoothMask ?? createEmptyManualSmoothMask(resolution);
    const manualDistort = { ...s.manualDistort, ...v, displacement, smoothMask };
    manualDistort.brushSize = clampParameter(manualDistort.brushSize, s.manualDistort.brushSize, getParameterLimit('manualDistort.brushSize'));
    manualDistort.strength = clampParameter(manualDistort.strength, s.manualDistort.strength, getParameterLimit('manualDistort.strength'));
    manualDistort.falloff = clampParameter(manualDistort.falloff, s.manualDistort.falloff, getParameterLimit('manualDistort.falloff'));
    manualDistort.maxDisplacement = clampParameter(manualDistort.maxDisplacement, s.manualDistort.maxDisplacement, getParameterLimit('manualDistort.maxDisplacement'));
    return { manualDistort };
  }),
  setPostprocess: (v) => set((s) => {
    const resolution = v.mapResolution ?? s.postprocess.mapResolution;
    const displacement = v.displacement
      ? [...v.displacement]
      : v.mapResolution && v.mapResolution !== s.postprocess.mapResolution
        ? createEmptyManualDistortMap(resolution)
        : s.postprocess.displacement;
    const smoothMask = v.smoothMask
      ? [...v.smoothMask]
      : v.mapResolution && v.mapResolution !== s.postprocess.mapResolution
        ? createEmptyManualSmoothMask(resolution)
        : s.postprocess.smoothMask ?? createEmptyManualSmoothMask(resolution);
    const effectMode = normalizePostprocessEffectMode(
      v.effectMode ?? s.postprocess.effectMode,
      s.postprocess.effectMode,
    );
    const effectStack = normalizePostprocessEffectStack(v.effectStack ?? s.postprocess.effectStack, effectMode);
    const next = { ...s.postprocess, ...v, effectMode, effectStack, displacement, smoothMask };
    next.diffuseBackgroundColor = normalizeDiffuseBackgroundColor(
      next.diffuseBackgroundColor,
      s.postprocess.diffuseBackgroundColor ?? DEFAULT_DIFFUSE_BACKGROUND_COLOR,
    );
    if (v.effectStack !== undefined && v.enabled === undefined) {
      next.enabled = effectStack.some(layer => layer.enabled);
    }
    next.kaleidoscopeRotation = clampParameter(next.kaleidoscopeRotation, s.postprocess.kaleidoscopeRotation, getParameterLimit('postprocess.kaleidoscopeRotation'));
    next.voronoiAngle = clampParameter(next.voronoiAngle, s.postprocess.voronoiAngle, getParameterLimit('postprocess.voronoiAngle'));
    next.glassRotation = clampParameter(next.glassRotation, s.postprocess.glassRotation, getParameterLimit('postprocess.glassRotation'));
    const glassTile = normalizeGlassTileRenderParameters(next);
    next.glassTilePattern = glassTile.pattern;
    next.glassTileFacetDensity = glassTile.facetDensity;
    next.glassTileFacetDepth = glassTile.facetDepth;
    next.glassTileSize = glassTile.tileSize;
    next.glassTileBevel = glassTile.bevel;
    next.glassTileSurfaceHeight = glassTile.surfaceHeight;
    next.glassTileCurvature = glassTile.curvature;
    next.glassTileRefraction = glassTile.refraction;
    next.glassTileDispersion = glassTile.dispersion;
    next.glassTileRoughness = glassTile.roughness;
    next.glassTileDetailScale = glassTile.detailScale;
    next.glassTileRotation = glassTile.rotationRadians * 180 / Math.PI;
    next.glassTileMix = glassTile.mix;
    next.glassTileEdgeMode = glassTile.edgeMode;
    next.glassTileSeed = glassTile.seed;
    next.particleDirection = clampParameter(next.particleDirection, s.postprocess.particleDirection, getParameterLimit('postprocess.particleDirection'));
    if ((next.particleEmitterType as string) === 'nexus') next.particleEmitterType = 'point';
    if (!next.particleEmitterPoint) next.particleEmitterPoint = [...defaults.postprocess.particleEmitterPoint] as [number, number];
    const keyframeTracks = s.animation.enabled && isPostprocessTimeAnimationActive(next, s.effectPipeline)
      ? ensureAutoTrack(s.keyframeTracks, 'postprocess.__time')
      : s.keyframeTracks;
    return { postprocess: next, keyframeTracks };
  }),
  setEffectPipeline: (v) => set((s) => {
    const rawEffectStack = v.effectStack ?? s.effectPipeline.effectStack;
    const rawHasDatamoshLayer = Array.isArray(rawEffectStack)
      && rawEffectStack.some(layer => {
        const kind = typeof layer === 'object' && layer !== null ? (layer as { kind?: unknown }).kind : undefined;
        return kind === 'datamosh' || kind === 'videoMotion';
      });
    const rawHasTextureLayer = Array.isArray(rawEffectStack)
      && rawEffectStack.some(layer => (
        typeof layer === 'object' && layer !== null && (layer as { kind?: unknown }).kind === 'texture'
      ));
    const effectPipeline = normalizeEffectPipelineConfig({
      ...s.effectPipeline,
      ...v,
      effectStack: rawEffectStack,
    });
    if (effectPipeline.version !== 'stack-v2') return { effectPipeline };
    // Documents written before Video Motion became a stack layer carry an
    // enabled standalone config but no layer; keep that source enabled.
    if (!rawHasDatamoshLayer && s.datamosh.enabled) {
      effectPipeline.effectStack = updateEffectStackLayer(effectPipeline.effectStack, 'datamosh', { enabled: true });
    }
    // Documents saved while Texture was a SANDBOX stage carry an enabled
    // config but no layer; keep that Texture enabled.
    if (!rawHasTextureLayer && s.texture.enabled) {
      effectPipeline.effectStack = updateEffectStackLayer(effectPipeline.effectStack, 'texture', { enabled: true });
    }
    const enabled = (kind: import('../types/distortion').EffectStackKind) => (
      effectPipeline.effectStack.some(layer => layer.kind === kind && layer.enabled)
    );
    const keyframeTracks = s.animation.enabled && isPostprocessTimeAnimationActive(s.postprocess, effectPipeline)
      ? ensureAutoTrack(s.keyframeTracks, 'postprocess.__time')
      : s.keyframeTracks;
    const postprocessEnabledSignatureChanged = v.effectStack !== undefined
      && getPostprocessEffectStackEnabledSignature(s.effectPipeline) !== getPostprocessEffectStackEnabledSignature(effectPipeline);
    return {
      effectPipeline,
      noiseDistortion: { ...s.noiseDistortion, enabled: enabled('noise') },
      diffuse: { ...s.diffuse, enabled: enabled('diffuse') },
      slitScan: { ...s.slitScan, enabled: enabled('slit') },
      stretch: { ...s.stretch, enabled: enabled('stretch') },
      datamosh: { ...s.datamosh, enabled: enabled('datamosh') },
      texture: { ...s.texture, enabled: enabled('texture') },
      distortChroma: { ...s.distortChroma, enabled: enabled('distortChroma') },
      ice: { ...s.ice, enabled: enabled('ice') },
      ...(postprocessEnabledSignatureChanged
        ? { postprocess: { ...s.postprocess, enabled: hasEnabledPostprocessEffectStack(effectPipeline) } }
        : {}),
      keyframeTracks,
    };
  }),
  setKeyframeTracks: (v) => set((s) => ({
    keyframeTracks: migratePropertyTracks(typeof v === 'function' ? v(s.keyframeTracks) : v),
  })),
  setTrackMode: (trackId, requestedMode, options) => set((s) => {
    if (isRemovedAnimationProperty(trackId)) return {};
    const definition = getAnimationDefinition(trackId);
    const mode: AnimationMode = requestedMode === 'auto' && !definition?.autoCapable
      ? 'static'
      : requestedMode;
    const existing = s.keyframeTracks[trackId];
    const track = existing
      ? normalizePropertyTrack(existing)
      : createAnimationTrack(trackId, options?.label ?? definition?.label ?? trackId, mode);
    let keyframes = track.keyframes;
    if (mode === 'keys' && keyframes.length === 0 && typeof options?.value === 'number' && Number.isFinite(options.value)) {
      keyframes = [{
        id: crypto.randomUUID(),
        time: clampKeyframeTime(options?.time ?? s.currentTime, s.animation.previewLoop ?? true),
        value: normalizeTrackValue(trackId, options?.value ?? 0),
        interpolation: 'linear',
      }];
    }
    return {
      keyframeTracks: {
        ...s.keyframeTracks,
        [trackId]: {
          ...track,
          label: options?.label ?? track.label,
          mode,
          enabled: mode === 'keys',
          keyframes,
        },
      },
    };
  }),
  setKeyframe: (trackId, kf) => set((s) => {
    const track = s.keyframeTracks[trackId];
    if (!track) return s;
    const nextKeyframes = track.keyframes.map(k => {
      if (k.id !== kf.id) return k;
      const next = { ...k, ...kf };
      return {
        ...next,
        value: normalizeTrackValue(trackId, kf.value ?? k.value),
        time: clampKeyframeTime(next.time, s.animation.previewLoop ?? true),
      };
    });
    return { keyframeTracks: { ...s.keyframeTracks, [trackId]: { ...track, mode: 'keys', enabled: true, keyframes: nextKeyframes } } };
  }),
  removeKeyframe: (trackId, kfId) => set((s) => {
    const track = s.keyframeTracks[trackId];
    if (!track) return s;
    let nextKeyframes = track.keyframes.filter(k => k.id !== kfId);
    // bezier キーフレームが含まれる場合はハンドルを再計算
    if (nextKeyframes.some(k => k.interpolation === 'bezier')) {
      nextKeyframes = computeAutoHandles(nextKeyframes);
    }
    return { keyframeTracks: { ...s.keyframeTracks, [trackId]: { ...track, keyframes: nextKeyframes } } };
  }),
  addKeyframe: (trackId, kf, options) => set((s) => {
    const track = s.keyframeTracks[trackId];
    if (!track) return s;
    const newKf: Keyframe = {
      ...kf,
      id: crypto.randomUUID(),
      value: normalizeTrackValue(trackId, kf.value),
      time: clampKeyframeTime(kf.time, s.animation.previewLoop ?? true),
    };
    let nextKeyframes = [...track.keyframes, newKf].sort((a, b) => a.time - b.time);

    // bezier キーフレームが含まれ、かつ preserveHandles が false の場合のみハンドルを自動計算
    if (!options?.preserveHandles && nextKeyframes.some(k => k.interpolation === 'bezier')) {
      nextKeyframes = computeAutoHandles(nextKeyframes);
    }
    return { keyframeTracks: { ...s.keyframeTracks, [trackId]: { ...track, mode: 'keys', enabled: true, keyframes: nextKeyframes } } };
  }),
  };
}
