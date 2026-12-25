import { describe, expect, it } from 'vitest';
import {
  COLOR_REGIONS_SVG_MAX_BYTES,
  buildColorRegionAnalysisFromImageData,
  canvasUvToImageUv,
  computeColorRegionMask,
  computeRegionBoundingBox,
  fitGradientToBounds,
  findRegionAtCanvasUv,
  generateHarmonyGradientsForRegions,
  imageUvToCanvasUv,
  isUnsafeSvgHref,
  prepareColorRegionSvg,
  sampleSourceColorAtCanvasUv,
} from './colorRegions';
import { createColorRegion } from '../types/colorRegions';

/**
 * Creates a synthetic 20x20 RGBA image:
 * - Left square (x: 1..6, y: 2..7): red (#E03030)
 * - Right square (x: 13..18, y: 2..7): same red (#E03030)
 * - Bottom bar (x: 2..17, y: 13..18): blue (#2060D0)
 * - Background: transparent (alpha = 0)
 */
function createSyntheticArtwork() {
  const w = 20;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const paint = (x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number, a = 255) => {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const i = (y * w + x) * 4;
        rgba[i] = r;
        rgba[i + 1] = g;
        rgba[i + 2] = b;
        rgba[i + 3] = a;
      }
    }
  };
  paint(1, 2, 6, 7, 224, 48, 48);
  paint(13, 2, 18, 7, 224, 48, 48);
  paint(2, 13, 17, 18, 32, 96, 208);
  return buildColorRegionAnalysisFromImageData(rgba, w, h, 200, 200);
}

describe('colorRegions analysis and geometry', () => {
  it('extracts dominant opaque colors ignoring transparent pixels', () => {
    const analysis = createSyntheticArtwork();
    expect(analysis.dominantColors.length).toBe(2);
    const hexes = analysis.dominantColors.map(d => d.hex);
    expect(hexes).toContain('#E03030');
    expect(hexes).toContain('#2060D0');
    const totalShare = analysis.dominantColors.reduce((sum, d) => sum + d.share, 0);
    expect(totalShare).toBeCloseTo(1, 2);
  });

  it('selects all similar color regions when contiguous is false, and only connected area when contiguous is true', () => {
    const analysis = createSyntheticArtwork();
    const globalRed = createColorRegion({
      seedColor: '#E03030',
      seedPoint: [3.5 / 20, 1 - 4.5 / 20],
      contiguous: false,
    });
    const globalMask = computeColorRegionMask(analysis, globalRed);
    // Both left (x=3,y=4) and right (x=15,y=4) red squares are selected; blue bar (x=10,y=15) & transparent (x=0,y=0) are 0
    expect(globalMask[4 * 20 + 3]).toBeGreaterThan(240);
    expect(globalMask[4 * 20 + 15]).toBeGreaterThan(240);
    expect(globalMask[15 * 20 + 10]).toBe(0);
    expect(globalMask[0]).toBe(0);

    const contiguousRed = { ...globalRed, contiguous: true };
    const localMask = computeColorRegionMask(analysis, contiguousRed);
    expect(localMask[4 * 20 + 3]).toBeGreaterThan(240);
    expect(localMask[4 * 20 + 15]).toBe(0);
  });

  it('computes region bounding box and auto-fits linear/radial/freeform gradients inside it', () => {
    const analysis = createSyntheticArtwork();
    const blueRegion = createColorRegion({ seedColor: '#2060D0' });
    const bounds = computeRegionBoundingBox(analysis, blueRegion, 200, 200, 'contain');
    expect(bounds).not.toBeNull();
    expect(bounds!.minX).toBeCloseTo(2 / 20, 2);
    expect(bounds!.maxX).toBeCloseTo(18 / 20, 2);
    // Bottom-left UV: y=13..18 top-down => v = 1 - 19/20 = 0.05 .. 1 - 13/20 = 0.35
    expect(bounds!.minY).toBeCloseTo(0.05, 2);
    expect(bounds!.maxY).toBeCloseTo(0.35, 2);

    const fittedLinear = fitGradientToBounds(blueRegion.gradient, bounds!);
    expect(fittedLinear.anchors![0][0]).toBeCloseTo(bounds!.minX, 4);
    expect(fittedLinear.anchors![0][1]).toBeCloseTo(bounds!.maxY, 4);
    expect(fittedLinear.anchors![1][0]).toBeCloseTo(bounds!.maxX, 4);
    expect(fittedLinear.anchors![1][1]).toBeCloseTo(bounds!.minY, 4);

    const radialBase = { ...blueRegion.gradient, gradientType: 'radial' as const };
    const fittedRadial = fitGradientToBounds(radialBase, bounds!);
    expect(fittedRadial.anchors![0][0]).toBeCloseTo((bounds!.minX + bounds!.maxX) / 2, 4);
    expect(fittedRadial.anchors![0][1]).toBeCloseTo((bounds!.minY + bounds!.maxY) / 2, 4);
  });

  it('round-trips canvasUvToImageUv and imageUvToCanvasUv across contain, cover, and fill', () => {
    for (const fitMode of ['contain', 'cover', 'fill'] as const) {
      const uv: [number, number] = [0.6, 0.4];
      const imgUv = canvasUvToImageUv(uv, 1600, 900, 500, 500, fitMode);
      expect(imgUv).not.toBeNull();
      const back = imageUvToCanvasUv(imgUv!, 1600, 900, 500, 500, fitMode);
      expect(back[0]).toBeCloseTo(uv[0], 5);
      expect(back[1]).toBeCloseTo(uv[1], 5);
    }
    // Outside letterbox in contain returns null
    expect(canvasUvToImageUv([0.05, 0.5], 1600, 800, 400, 400, 'contain')).toBeNull();
  });

  it('samples source pixel and finds matching region at canvas UV', () => {
    const analysis = createSyntheticArtwork();
    const red = createColorRegion({ id: 'red', seedColor: '#E03030' });
    const blue = createColorRegion({ id: 'blue', seedColor: '#2060D0' });
    // Center of blue bar: x=10/20=0.5, y=15/20 => v = 1 - 0.75 = 0.25
    const sample = sampleSourceColorAtCanvasUv(analysis, [0.5, 0.25], 200, 200, 'contain');
    expect(sample?.hex).toBe('#2060D0');
    expect(findRegionAtCanvasUv(analysis, [red, blue], [0.5, 0.25], 200, 200, 'contain')?.id).toBe('blue');
    // Transparent center returns null
    expect(sampleSourceColorAtCanvasUv(analysis, [0.5, 0.5], 200, 200, 'contain')).toBeNull();
  });

  it('generates distinct harmony gradients for multiple regions', () => {
    const regions = [
      createColorRegion({ id: 'a', seedColor: '#E03030' }),
      createColorRegion({ id: 'b', seedColor: '#2060D0' }),
    ];
    const harmony = generateHarmonyGradientsForRegions(regions, 2);
    expect(harmony.size).toBe(2);
    expect(harmony.get('a')!.stops.length).toBeGreaterThanOrEqual(3);
    expect(harmony.get('b')!.stops[0].color).not.toBe(harmony.get('a')!.stops[0].color);
  });

  it('rejects oversized SVGs and flags external href references', () => {
    expect(() => prepareColorRegionSvg('x'.repeat(COLOR_REGIONS_SVG_MAX_BYTES + 1))).toThrow();
    expect(isUnsafeSvgHref('#grad1')).toBe(false);
    expect(isUnsafeSvgHref('')).toBe(false);
    expect(isUnsafeSvgHref('https://evil.example/a.png')).toBe(true);
    expect(isUnsafeSvgHref('javascript:alert(1)')).toBe(true);
    expect(isUnsafeSvgHref('data:image/png;base64,abc')).toBe(true);
  });
});
