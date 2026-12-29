import { describe, expect, it } from 'vitest';
import diffuseScatterShader from '../shaders/diffuse-scatter.glsl?raw';
import { BLUE_NOISE_SIZE, createGaussianBlueNoise, measureLatticeCorrelation } from './blueNoise';

const shaderConstant = (name: string) => Number(new RegExp(`${name} = (-?[\\d.]+)`).exec(diffuseScatterShader)?.[1]);

function blockAverageVariance(values: Float32Array, block: number): number {
  let sum = 0;
  for (let top = 0; top < BLUE_NOISE_SIZE; top += block) for (let left = 0; left < BLUE_NOISE_SIZE; left += block) {
    let total = 0;
    for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) total += values[(top + y) * BLUE_NOISE_SIZE + left + x];
    sum += (total / (block * block)) ** 2;
  }
  return sum / (BLUE_NOISE_SIZE / block) ** 2;
}

describe('Diffuse blue noise', () => {
  const noise = createGaussianBlueNoise(11);

  it('is deterministic and follows a normal distribution', () => {
    expect(createGaussianBlueNoise(11)).toEqual(noise);
    expect(noise.reduce((sum, value) => sum + value, 0) / noise.length).toBeCloseTo(0, 5);
    expect(measureLatticeCorrelation(noise, 0, 0)).toBeCloseTo(1, 2);
    const withinOneDeviation = noise.filter(value => Math.abs(value) < 1).length / noise.length;
    expect(withinOneDeviation).toBeCloseTo(0.683, 2);
  });

  it('avoids clumps: 8x8 averages vary far less than white noise', () => {
    expect(blockAverageVariance(noise, 8)).toBeLessThan(0.2 / 64);
  });

  it('matches the constants the shader uses to even out Smooth grain', () => {
    expect(shaderConstant('DIFFUSE_BLUE_SIZE')).toBe(BLUE_NOISE_SIZE);
    for (const seed of [11, 977]) {
      const values = createGaussianBlueNoise(seed);
      expect(Math.abs(measureLatticeCorrelation(values, 1, 0) - shaderConstant('DIFFUSE_BLUE_ADJACENT'))).toBeLessThan(0.01);
      expect(Math.abs(measureLatticeCorrelation(values, 1, 1) - shaderConstant('DIFFUSE_BLUE_DIAGONAL'))).toBeLessThan(0.01);
    }
  });
});
