import type { GradientConfig, GradientType, RampColorMode, RampInterpolation, Vec2Tuple } from './gradient';
import { normalizeMeshGradientConfig, omitRetiredGradientFields } from './gradient';
import { normalizeFreeform } from '../lib/freeform';
import { normalizeBoundaryCurves } from '../lib/boundaryCurve';

export const COLOR_REGION_BLEND_MODES = [
  'softLight',
  'normal',
  'overlay',
  'multiply',
  'screen',
  'hardLight',
  'linearLight',
  'color',
  'darken',
  'lighten',
] as const;

export type ColorRegionBlendMode = typeof COLOR_REGION_BLEND_MODES[number];

export const COLOR_REGION_BLEND_MODE_INDEX: Record<ColorRegionBlendMode, number> = {
  softLight: 0,
  normal: 1,
  overlay: 2,
  multiply: 3,
  screen: 4,
  hardLight: 5,
  linearLight: 6,
  color: 7,
  darken: 8,
  lighten: 9,
};

export const COLOR_REGION_FIT_MODES = ['contain', 'cover', 'fill'] as const;
export type ColorRegionFitMode = typeof COLOR_REGION_FIT_MODES[number];

export const COLOR_REGION_FIT_MODE_INDEX: Record<ColorRegionFitMode, number> = {
  contain: 0,
  cover: 1,
  fill: 2,
};

export const MAX_COLOR_REGIONS = 16;
export const MAX_REGION_SEEDS = 8;
export const MAX_REGION_EXCLUDES = 4;

export const COLOR_REGION_TOLERANCE_MIN = 0.01;
export const COLOR_REGION_TOLERANCE_MAX = 0.6;
export const COLOR_REGION_TOLERANCE_DEFAULT = 0.14;

export const COLOR_REGION_FEATHER_MIN = 0;
export const COLOR_REGION_FEATHER_MAX = 0.5;
export const COLOR_REGION_FEATHER_DEFAULT = 0.04;

export const COLOR_REGION_SMOOTH_MIN = 0;
export const COLOR_REGION_SMOOTH_MAX = 40;
export const COLOR_REGION_SMOOTH_DEFAULT = 0;

export type ColorRegion = {
  id: string;
  name: string;
  enabled: boolean;
  /** Primary & Shift+click union target colors as #RRGGBB. */
  seedColors: string[];
  /** Alt+click excluded colors as #RRGGBB. */
  excludedColors: string[];
  /** OKLab color distance threshold (0.01..0.60). */
  tolerance: number;
  /** Soft edge transition width in OKLab distance (0..0.50). */
  feather: number;
  /** Spatial Gaussian blur radius applied to the region mask in output pixels (0..40). */
  smooth: number;
  /** False = select all similar colors across image; true = flood-fill from seedPoint. */
  contiguous: boolean;
  /** Representative UV in image space (bottom-left origin [0..1, 0..1]) used for contiguous flood-fill. */
  seedPoint?: Vec2Tuple;
  blendMode: ColorRegionBlendMode;
  opacity: number;
  gradient: GradientConfig;
};

export type ColorRegionsConfig = {
  enabled: boolean;
  fitMode: ColorRegionFitMode;
  activeRegionId: string | null;
  regions: ColorRegion[];
};

export const DEFAULT_COLOR_REGIONS: ColorRegionsConfig = {
  enabled: false,
  fitMode: 'contain',
  activeRegionId: null,
  regions: [],
};

const VALID_GRADIENT_TYPES: ReadonlySet<string> = new Set([
  'linear', 'radial', 'fourcolor', 'diamond', 'angle', 'bezier', 'mesh', 'freeform',
]);

const VALID_COLOR_MODES: ReadonlySet<string> = new Set([
  'rgb', 'linearrgb', 'hsv', 'hsl', 'lab', 'lch', 'xyz', 'oklab', 'oklch',
]);

const VALID_INTERPOLATIONS: ReadonlySet<string> = new Set([
  'ease', 'cardinal', 'linear', 'b-spline', 'constant', 'variable',
  'near', 'far', 'clockwise', 'counterclockwise',
  'srgb', 'linearrgb', 'hsl', 'hsv', 'lab', 'lch', 'xyz', 'oklab', 'oklch',
]);

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function normalizeHex(value: unknown, fallback = '#808080'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (!match) return fallback;
  const raw = match[1];
  const expanded = raw.length === 3
    ? raw.split('').map(c => `${c}${c}`).join('')
    : raw;
  return `#${expanded.toUpperCase()}`;
}

function normalizeColorList(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (result.length >= maxItems) break;
    if (typeof item !== 'string') continue;
    const hex = normalizeHex(item, '');
    if (!hex || seen.has(hex)) continue;
    seen.add(hex);
    result.push(hex);
  }
  return result;
}

function normalizeUvPoint(value: unknown): Vec2Tuple | undefined {
  if (!Array.isArray(value) || value.length < 2) return undefined;
  const x = value[0];
  const y = value[1];
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return undefined;
  }
  return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
}

function normalizeAnchors(
  value: unknown,
): [[number, number], [number, number], [number, number], [number, number]] {
  const fallback: [[number, number], [number, number], [number, number], [number, number]] = [
    [0.5, 0],
    [0.5, 1],
    [0.5, 0.5],
    [0.5, 0.5],
  ];
  if (!Array.isArray(value) || value.length < 2) return fallback;
  const out = fallback.map((def, idx) => {
    const pt = value[idx];
    if (!Array.isArray(pt) || pt.length < 2) return def;
    const x = typeof pt[0] === 'number' && Number.isFinite(pt[0]) ? Math.max(-4, Math.min(5, pt[0])) : def[0];
    const y = typeof pt[1] === 'number' && Number.isFinite(pt[1]) ? Math.max(-4, Math.min(5, pt[1])) : def[1];
    return [x, y] as [number, number];
  });
  return out as [[number, number], [number, number], [number, number], [number, number]];
}

function normalizeBezierControls(
  value: unknown,
  anchors: [[number, number], [number, number], [number, number], [number, number]],
): [[number, number], [number, number]] {
  const def: [[number, number], [number, number]] = [
    [anchors[0][0] + (anchors[1][0] - anchors[0][0]) / 3, anchors[0][1] + (anchors[1][1] - anchors[0][1]) / 3],
    [anchors[0][0] + (anchors[1][0] - anchors[0][0]) * (2 / 3), anchors[0][1] + (anchors[1][1] - anchors[0][1]) * (2 / 3)],
  ];
  if (!Array.isArray(value) || value.length < 2) return def;
  return [0, 1].map(idx => {
    const pt = value[idx];
    if (!Array.isArray(pt) || pt.length < 2) return def[idx];
    const x = typeof pt[0] === 'number' && Number.isFinite(pt[0]) ? Math.max(-4, Math.min(5, pt[0])) : def[idx][0];
    const y = typeof pt[1] === 'number' && Number.isFinite(pt[1]) ? Math.max(-4, Math.min(5, pt[1])) : def[idx][1];
    return [x, y] as [number, number];
  }) as [[number, number], [number, number]];
}

export function createDefaultRegionGradient(seedHex = '#808080'): GradientConfig {
  const base = normalizeHex(seedHex, '#808080');
  return {
    angle: 135,
    stops: [
      { position: 0, color: '#FFFFFF' },
      { position: 0.5, color: base },
      { position: 1, color: '#1E293B' },
    ],
    opacityStops: [
      { position: 0, opacity: 1 },
      { position: 1, opacity: 1 },
    ],
    rampColorMode: 'oklab',
    rampInterpolation: 'ease',
    rampVariable: 0,
    rampRepeat: 1,
    rampOffset: 0,
    gradientType: 'linear',
    anchors: [[0, 1], [1, 0], [0.5, 0.5], [0.5, 0.5]],
    bezierControls: [[1 / 3, 2 / 3], [2 / 3, 1 / 3]],
    rampMirror: false,
  };
}

export function normalizeRegionGradient(value: unknown, fallbackSeed = '#808080'): GradientConfig {
  const fallback = createDefaultRegionGradient(fallbackSeed);
  if (!value || typeof value !== 'object') return fallback;
  const raw = omitRetiredGradientFields(value as Partial<GradientConfig>);
  const gradientType: GradientType = typeof raw.gradientType === 'string' && VALID_GRADIENT_TYPES.has(raw.gradientType)
    ? raw.gradientType as GradientType
    : fallback.gradientType;
  const stops = Array.isArray(raw.stops) && raw.stops.length >= 2
    ? raw.stops
      .filter((s): s is { position: number; color: string; stopId?: string } => Boolean(s && typeof s === 'object'))
      .map(s => ({
        ...(typeof s.stopId === 'string' && s.stopId ? { stopId: s.stopId } : {}),
        position: clampFinite(s.position, 0, 1, 0),
        color: normalizeHex(s.color, '#808080'),
      }))
    : fallback.stops;
  const safeStops = stops.length >= 2 ? stops : fallback.stops;
  const opacityStops = Array.isArray(raw.opacityStops) && raw.opacityStops.length >= 2
    ? raw.opacityStops
      .filter((s): s is { position: number; opacity: number; stopId?: string } => Boolean(s && typeof s === 'object'))
      .map(s => ({
        ...(typeof s.stopId === 'string' && s.stopId ? { stopId: s.stopId } : {}),
        position: clampFinite(s.position, 0, 1, 0),
        opacity: clampFinite(s.opacity, 0, 1, 1),
      }))
    : fallback.opacityStops;
  const anchors = normalizeAnchors(raw.anchors);
  const bezierControls = normalizeBezierControls(raw.bezierControls, anchors);
  const rampColorMode: RampColorMode = typeof raw.rampColorMode === 'string' && VALID_COLOR_MODES.has(raw.rampColorMode)
    ? raw.rampColorMode as RampColorMode
    : 'oklab';
  const rampInterpolation: RampInterpolation = typeof raw.rampInterpolation === 'string' && VALID_INTERPOLATIONS.has(raw.rampInterpolation)
    ? raw.rampInterpolation as RampInterpolation
    : 'ease';
  const freeform = gradientType === 'freeform' ? normalizeFreeform(raw.freeform) : raw.freeform ? normalizeFreeform(raw.freeform) : undefined;
  const freeformEdges = raw.freeformEdges ? normalizeBoundaryCurves(raw.freeformEdges) : undefined;
  const mesh = gradientType === 'mesh' ? normalizeMeshGradientConfig(raw.mesh) : undefined;

  return {
    angle: clampFinite(raw.angle, 0, 360, fallback.angle),
    stops: safeStops,
    opacityStops: opacityStops && opacityStops.length >= 2 ? opacityStops : fallback.opacityStops,
    rampColorMode,
    rampInterpolation,
    rampVariable: clampFinite(raw.rampVariable, -1, 1, 0),
    rampRepeat: clampFinite(raw.rampRepeat, 1, 20, 1),
    rampOffset: clampFinite(raw.rampOffset, -1, 1, 0),
    gradientType,
    anchors,
    bezierControls,
    ...(freeform ? { freeform } : {}),
    ...(freeformEdges && freeformEdges.length > 0 ? { freeformEdges } : {}),
    ...(mesh ? { mesh } : {}),
    rampMirror: typeof raw.rampMirror === 'boolean' ? raw.rampMirror : false,
  };
}

export function cloneGradientConfig(gradient: GradientConfig): GradientConfig {
  return structuredClone(gradient);
}

export function createColorRegion(params: {
  id?: string;
  name?: string;
  seedColor: string;
  seedPoint?: Vec2Tuple;
  gradient?: GradientConfig;
  blendMode?: ColorRegionBlendMode;
  opacity?: number;
  tolerance?: number;
  feather?: number;
  smooth?: number;
  contiguous?: boolean;
}): ColorRegion {
  const seed = normalizeHex(params.seedColor, '#808080');
  return {
    id: params.id?.trim() || (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `region-${crypto.randomUUID().slice(0, 8)}`
      : `region-${Math.random().toString(36).slice(2, 10)}`),
    name: params.name?.trim() || seed,
    enabled: true,
    seedColors: [seed],
    excludedColors: [],
    tolerance: clampFinite(params.tolerance, COLOR_REGION_TOLERANCE_MIN, COLOR_REGION_TOLERANCE_MAX, COLOR_REGION_TOLERANCE_DEFAULT),
    feather: clampFinite(params.feather, COLOR_REGION_FEATHER_MIN, COLOR_REGION_FEATHER_MAX, COLOR_REGION_FEATHER_DEFAULT),
    smooth: clampFinite(params.smooth, COLOR_REGION_SMOOTH_MIN, COLOR_REGION_SMOOTH_MAX, COLOR_REGION_SMOOTH_DEFAULT),
    contiguous: Boolean(params.contiguous),
    ...(params.seedPoint ? { seedPoint: normalizeUvPoint(params.seedPoint) } : {}),
    blendMode: COLOR_REGION_BLEND_MODES.includes(params.blendMode as ColorRegionBlendMode)
      ? params.blendMode!
      : 'softLight',
    opacity: clampFinite(params.opacity, 0, 1, 1),
    gradient: normalizeRegionGradient(params.gradient ?? createDefaultRegionGradient(seed), seed),
  };
}

export function normalizeColorRegion(value: unknown, index = 0): ColorRegion | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<ColorRegion>;
  const seedColors = normalizeColorList(raw.seedColors, MAX_REGION_SEEDS);
  if (seedColors.length === 0) return null;
  const excludedColors = normalizeColorList(raw.excludedColors, MAX_REGION_EXCLUDES);
  const id = typeof raw.id === 'string' && raw.id.trim().length > 0
    ? raw.id.trim().slice(0, 64)
    : `region-${index + 1}`;
  const name = typeof raw.name === 'string' && raw.name.trim().length > 0
    ? raw.name.trim().slice(0, 64)
    : seedColors[0];
  const blendMode: ColorRegionBlendMode = COLOR_REGION_BLEND_MODES.includes(raw.blendMode as ColorRegionBlendMode)
    ? raw.blendMode!
    : 'softLight';
  const seedPoint = normalizeUvPoint(raw.seedPoint);
  return {
    id,
    name,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    seedColors,
    excludedColors,
    tolerance: clampFinite(raw.tolerance, COLOR_REGION_TOLERANCE_MIN, COLOR_REGION_TOLERANCE_MAX, COLOR_REGION_TOLERANCE_DEFAULT),
    feather: clampFinite(raw.feather, COLOR_REGION_FEATHER_MIN, COLOR_REGION_FEATHER_MAX, COLOR_REGION_FEATHER_DEFAULT),
    smooth: clampFinite(raw.smooth, COLOR_REGION_SMOOTH_MIN, COLOR_REGION_SMOOTH_MAX, COLOR_REGION_SMOOTH_DEFAULT),
    contiguous: typeof raw.contiguous === 'boolean' ? raw.contiguous : false,
    ...(seedPoint ? { seedPoint } : {}),
    blendMode,
    opacity: clampFinite(raw.opacity, 0, 1, 1),
    gradient: normalizeRegionGradient(raw.gradient, seedColors[0]),
  };
}

export function normalizeColorRegionsConfig(value: Partial<ColorRegionsConfig> | undefined | null): ColorRegionsConfig {
  if (!value || typeof value !== 'object') {
    return { ...DEFAULT_COLOR_REGIONS, regions: [] };
  }
  const seenIds = new Set<string>();
  const regions: ColorRegion[] = [];
  if (Array.isArray(value.regions)) {
    for (let i = 0; i < value.regions.length && regions.length < MAX_COLOR_REGIONS; i += 1) {
      const region = normalizeColorRegion(value.regions[i], i);
      if (!region) continue;
      if (seenIds.has(region.id)) {
        region.id = `${region.id}-${i + 1}`;
      }
      seenIds.add(region.id);
      regions.push(region);
    }
  }
  const activeRegionId = typeof value.activeRegionId === 'string' && regions.some(r => r.id === value.activeRegionId)
    ? value.activeRegionId
    : null;
  const fitMode: ColorRegionFitMode = COLOR_REGION_FIT_MODES.includes(value.fitMode as ColorRegionFitMode)
    ? value.fitMode!
    : DEFAULT_COLOR_REGIONS.fitMode;
  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : DEFAULT_COLOR_REGIONS.enabled,
    fitMode,
    activeRegionId,
    regions,
  };
}
