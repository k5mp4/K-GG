import { describe, expect, it } from 'vitest';
import { buildSignedDistanceField } from './contourField';
import {
  buildReactionStart, DEFAULT_REACTION_DIFFUSION, getReactionGrid, normalizeReactionDiffusion,
  resolveReactionGrowth,
} from './reactionDiffusion';

/** A disc of radius 0.4 in a square mask without padding. */
function discOutline() {
  const size = 200;
  const alpha = Array.from({ length: size * size }, (_, i) => (
    Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2) < size * 0.4 ? 255 : 0
  ));
  return { field: { data: buildSignedDistanceField(alpha, size, size)!, width: size, height: size }, contentScale: [1, 1] as const };
}

describe('reaction-diffusion settings', () => {
  it('fills missing values and clamps invalid ones', () => {
    expect(normalizeReactionDiffusion(undefined)).toEqual(DEFAULT_REACTION_DIFFUSION);
    expect(normalizeReactionDiffusion({ pattern: 'nope', cells: 999, growth: -1, cycles: 1.6, seed: NaN }))
      .toEqual({ ...DEFAULT_REACTION_DIFFUSION, cells: 40, growth: 0, cycles: 2 });
  });

  it('is fully grown at both ends of the loop and empty in the middle', () => {
    const config = { ...DEFAULT_REACTION_DIFFUSION, growth: 0.8, cycles: 1 };
    expect(resolveReactionGrowth(config, 0)).toBeCloseTo(0.8, 10);
    expect(resolveReactionGrowth(config, 0.5)).toBeCloseTo(0, 10);
    expect(resolveReactionGrowth(config, 1)).toBeCloseTo(0.8, 10);
    expect(resolveReactionGrowth({ ...config, cycles: 0 }, 0.5)).toBe(0.8);
  });
});

describe('reaction-diffusion start', () => {
  it('sizes the grid by cells and keeps long shapes inside the limit', () => {
    expect(getReactionGrid(20, 2, false)).toEqual({ width: 560, height: 280, overscan: [1, 1] });
    expect(getReactionGrid(20, 1, true)).toMatchObject({ width: 286, height: 286 });
    const long = getReactionGrid(40, 10, false);
    expect(long.width).toBe(1536);
    expect(long.width / long.height).toBeCloseTo(10, 0);
    expect(getReactionGrid(20, NaN, false).width).toBe(280);
  });

  it('repeats exactly for one seed and differs for another', () => {
    const grid = getReactionGrid(8, 1, false);
    const start = buildReactionStart(DEFAULT_REACTION_DIFFUSION, grid, null);
    expect(start.inside).toBeNull();
    expect(buildReactionStart(DEFAULT_REACTION_DIFFUSION, grid, null).state).toEqual(start.state);
    expect(buildReactionStart({ ...DEFAULT_REACTION_DIFFUSION, seed: 1 }, grid, null).state).not.toEqual(start.state);
  });

  it('starts only at the outline within the followed depth, and never outside the shape', () => {
    const grid = getReactionGrid(20, 1, true);
    const seeded = (contourFollow: number) => {
      const { state, inside } = buildReactionStart({ ...DEFAULT_REACTION_DIFFUSION, contourFollow }, grid, discOutline());
      const radii: number[] = [];
      for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) {
        if (state[(y * grid.width + x) * 2 + 1] === 0) continue;
        expect(inside![y * grid.width + x]).toBe(255);
        radii.push(Math.hypot(x + 0.5 - grid.width / 2, y + 0.5 - grid.height / 2) / 280);
      }
      return radii;
    };
    expect(Math.min(...seeded(1))).toBeGreaterThan(0.37);
    const partly = seeded(0.4);
    // A depth of 0.4 half sides ends at radius 0.2.
    expect(partly.some(radius => radius < 0.22)).toBe(true);
    expect(partly.some(radius => radius > 0.24 && radius < 0.37)).toBe(false);
  });
});
