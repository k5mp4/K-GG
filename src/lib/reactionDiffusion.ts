import type { ContourField } from './contourField';
import {
  clampParameter, getParameterDefault, getParameterLimit, normalizeEnumParameter, type ParameterLimitKey,
} from './parameterLimits';
import { mix, patternHash } from './surfacePattern';

export type ReactionPattern = 'maze' | 'coral' | 'spots' | 'holes';

/**
 * Reaction-Diffusion Noise type: a Gray-Scott simulation picks the Ramp position.
 * It always starts from step 0 with seeded state on a grid that does not depend
 * on the output size, so every frame, tile and export reads the same result.
 */
export type ReactionDiffusionConfig = {
  pattern: ReactionPattern;
  /** Cells across the shorter side of the canvas, or of the shape while the outline is followed. */
  cells: number;
  /** 0 = the plain gradient, 1 = the pattern chooses the whole Ramp. */
  contrast: number;
  /** How far the pattern has grown: 0 = nothing, 1 = settled. */
  growth: number;
  seed: number;
  /** Times the pattern shrinks and grows back per animation loop. */
  cycles: number;
  /** 0 = ignore the shape; otherwise the depth from the outline that only grows from the outline. */
  contourFollow: number;
};

const NUMBER_KEYS = {
  cells: 'noise.reactionDiffusion.cells',
  contrast: 'noise.reactionDiffusion.contrast',
  growth: 'noise.reactionDiffusion.growth',
  seed: 'noise.reactionDiffusion.seed',
  cycles: 'noise.reactionDiffusion.cycles',
  contourFollow: 'noise.reactionDiffusion.contourFollow',
} as const satisfies Record<Exclude<keyof ReactionDiffusionConfig, 'pattern'>, ParameterLimitKey>;

export function normalizeReactionDiffusion(value: unknown): ReactionDiffusionConfig {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof ReactionDiffusionConfig, unknown>>;
  const number = (key: keyof typeof NUMBER_KEYS) =>
    clampParameter(raw[key], getParameterDefault(NUMBER_KEYS[key]), getParameterLimit(NUMBER_KEYS[key]));
  return {
    pattern: normalizeEnumParameter('noise.reactionDiffusion.pattern', raw.pattern),
    cells: number('cells'),
    contrast: number('contrast'),
    growth: number('growth'),
    seed: number('seed'),
    cycles: number('cycles'),
    contourFollow: number('contourFollow'),
  };
}

export const DEFAULT_REACTION_DIFFUSION = normalizeReactionDiffusion(undefined);

/** The pattern is fully grown at both ends of the loop, so the loop closes. */
export function resolveReactionGrowth(config: ReactionDiffusionConfig, time: number): number {
  if (config.cycles === 0 || !Number.isFinite(time)) return config.growth;
  return config.growth * (0.5 + 0.5 * Math.cos(Math.PI * 2 * config.cycles * time));
}

/**
 * Feed and kill rates; the range of the substance once settled; how far the
 * growing front moves per step; the steps it then takes to even out; and whether an unbroken edge can start it
 * (Coral and Spots die out along a straight line, so theirs is dashed).
 */
export const REACTION_PATTERNS: Record<ReactionPattern, {
  feed: number; kill: number; low: number; high: number; speed: number; settle: number; solidEdge: boolean;
}> = {
  maze: { feed: 0.029, kill: 0.057, low: 0.02, high: 0.31, speed: 0.04, settle: 1500, solidEdge: true },
  coral: { feed: 0.0545, kill: 0.062, low: 0.01, high: 0.375, speed: 0.016, settle: 1500, solidEdge: false },
  spots: { feed: 0.03, kill: 0.0625, low: 0, high: 0.355, speed: 0.016, settle: 1500, solidEdge: false },
  holes: { feed: 0.039, kill: 0.058, low: 0.045, high: 0.3, speed: 0.04, settle: 5000, solidEdge: true },
};

/** Grid cells of one pattern cell; the wavelength of the simulation itself. */
const TEXELS_PER_CELL = 14;
const MAX_LONG_SIDE = 1536;
const SEED_SPACING = 45;
const SEED_RADIUS = 4;
/** Grid cells kept around the shape so its outline never touches the border. */
const MARGIN = 3;

export type ReactionGrid = {
  width: number;
  height: number;
  /** Size of the grid relative to the content box of the shape (1 without a shape). */
  overscan: [number, number];
};

/** `aspect` is that of the canvas, or of the shape's content box when it is followed. */
export function getReactionGrid(cells: number, aspect: number, followsShape: boolean): ReactionGrid {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const ratio = Math.max(safeAspect, 1 / safeAspect);
  const short = Math.max(16, Math.round(Math.min(cells * TEXELS_PER_CELL, MAX_LONG_SIDE / ratio)));
  const long = Math.min(MAX_LONG_SIDE, Math.round(short * ratio));
  const [width, height] = safeAspect >= 1 ? [long, short] : [short, long];
  const margin = followsShape ? MARGIN * 2 : 0;
  return { width: width + margin, height: height + margin, overscan: [(width + margin) / width, (height + margin) / height] };
}

export type ReactionStart = {
  /** Interleaved u, v for every grid cell, bottom row first. */
  state: Float32Array;
  /** 255 where the substance may exist, or null when it may exist everywhere. */
  inside: Uint8Array | null;
  /** Steps until the pattern is settled. */
  steps: number;
};

export type ReactionOutline = {
  field: ContourField;
  /** Fraction of the mask covered by the shape's content box. */
  contentScale: readonly [number, number];
};

/** Distance to the outline in grid cells, positive outside, for every grid cell. */
function sampleOutline(grid: ReactionGrid, { field, contentScale }: ReactionOutline): Float32Array {
  const { width, height, overscan } = grid;
  const distance = new Float32Array(width * height);
  const cellsPerMask = width / (overscan[0] * contentScale[0]);
  for (let y = 0; y < height; y += 1) {
    // The mask stores its top row first.
    const my = 0.5 - ((y + 0.5) / height - 0.5) * overscan[1] * contentScale[1];
    const fy = Math.min(field.height - 1, Math.max(0, my * field.height - 0.5));
    const y0 = Math.floor(fy);
    const row0 = y0 * field.width;
    const row1 = Math.min(field.height - 1, y0 + 1) * field.width;
    for (let x = 0; x < width; x += 1) {
      const mx = 0.5 + ((x + 0.5) / width - 0.5) * overscan[0] * contentScale[0];
      const fx = Math.min(field.width - 1, Math.max(0, mx * field.width - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(field.width - 1, x0 + 1);
      distance[y * width + x] = cellsPerMask * mix(
        mix(field.data[row0 + x0], field.data[row0 + x1], fx - x0),
        mix(field.data[row1 + x0], field.data[row1 + x1], fx - x0),
        fy - y0,
      );
    }
  }
  return distance;
}

/** Initial state: scattered discs and, along an outline, a band just inside it. */
export function buildReactionStart(config: ReactionDiffusionConfig, grid: ReactionGrid, outline: ReactionOutline | null): ReactionStart {
  const { width, height } = grid;
  const preset = REACTION_PATTERNS[config.pattern];
  const state = new Float32Array(width * height * 2);
  for (let i = 0; i < state.length; i += 2) state[i] = 1;
  const offset = config.seed * 17.3;
  const put = (x: number, y: number) => {
    const i = (y * width + x) * 2;
    state[i] = 0.5;
    state[i + 1] = 0.2 + 0.2 * patternHash(x + offset, y + 7.7);
  };

  let steps = SEED_SPACING / preset.speed + preset.settle;
  let inside: Uint8Array | null = null;
  let distance: Float32Array | null = null;
  let zone = 0;
  if (outline) {
    distance = sampleOutline(grid, outline);
    inside = new Uint8Array(width * height);
    let deepest = 0;
    for (let i = 0; i < distance.length; i += 1) {
      if (distance[i] < 0) inside[i] = 255;
      deepest = Math.max(deepest, -distance[i]);
    }
    zone = Math.min(deepest, config.contourFollow * Math.min(width, height) / 2);
    steps = Math.max(steps, zone / preset.speed + preset.settle);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const depth = -distance[y * width + x];
        if (depth <= 0 || depth > 5) continue;
        if (preset.solidEdge || patternHash(Math.floor(x / 7) + offset, Math.floor(y / 7)) < 0.45) put(x, y);
      }
    }
  }

  const columns = Math.max(1, Math.round(width / SEED_SPACING));
  const rows = Math.max(1, Math.round(height / SEED_SPACING));
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const cx = Math.floor((column + 0.15 + 0.7 * patternHash(column + offset, row)) / columns * width);
      const cy = Math.floor((row + 0.15 + 0.7 * patternHash(column + offset, row + 91.7)) / rows * height);
      // Inside the zone the pattern may only grow from the outline.
      if (distance && -distance[cy * width + cx] <= zone) continue;
      for (let y = Math.max(0, cy - SEED_RADIUS); y <= Math.min(height - 1, cy + SEED_RADIUS); y += 1) {
        for (let x = Math.max(0, cx - SEED_RADIUS); x <= Math.min(width - 1, cx + SEED_RADIUS); x += 1) {
          if ((x - cx) ** 2 + (y - cy) ** 2 < SEED_RADIUS ** 2) put(x, y);
        }
      }
    }
  }
  return { state, inside, steps: Math.ceil(steps) };
}
