import { describe, expect, it, vi } from 'vitest';
import type { WebGLContext } from './webgl';
import {
  beginColorRegionsPass,
  compositeColorRegionPass,
  presentColorRegionsPass,
  render,
  renderShapesPass,
} from './webgl';
import type { RenderFrameRequest } from '../types/rendering';
import { renderFrame } from './renderFrame';
import { createColorRegion } from '../types/colorRegions';

vi.mock('./webgl', () => ({
  render: vi.fn(),
  renderShapesPass: vi.fn(),
  beginColorRegionsPass: vi.fn(() => true),
  compositeColorRegionPass: vi.fn(() => true),
  presentColorRegionsPass: vi.fn(() => true),
}));

describe('renderFrame compatibility adapter', () => {
  it('composites the live simulation before Shapes on full preview frames only', () => {
    const draw = vi.fn();
    const ctx = { simulation: { draw } } as unknown as WebGLContext;
    const frame = { flowSessionId: 'preview', shapes: { enabled: true } } as RenderFrameRequest;
    renderFrame(ctx, frame);
    expect(draw).toHaveBeenCalledAfter(vi.mocked(render));
    expect(draw).toHaveBeenCalledBefore(vi.mocked(renderShapesPass));
    renderFrame(ctx, { ...frame, flowSessionId: 'export' });
    renderFrame(ctx, { ...frame, tile: { viewport: [10, 10], offset: [0, 0] } } as RenderFrameRequest);
    expect(draw).toHaveBeenCalledTimes(1);
    vi.clearAllMocks();
  });
  it('preserves the legacy renderer argument order and optional defaults', () => {
    const request = {
      gradient: { gradientType: 'linear' },
      noiseDistortion: { type: 'simplex' },
      diffuse: { mode: 'none' },
      slitScan: { enabled: true },
      stretch: { enabled: true },
      normalMap: { enabled: true },
      manualDistort: { enabled: true },
      postprocess: { effectMode: 'none' },
      width: 101,
      height: 202,
      time: 0.3,
      animDirection: -1,
      slitAnimTimeOverride: 0.4,
      stretchScanOverride: 0.5,
      tile: { viewport: [11, 22], offset: [33, 44] },
      sourceImageCanvas: { id: 'source' },
      imageGradientSource: { id: 'image-gradient' },
      imageGradient: { enabled: true },
      noiseLoopPeriod: 7,
      animationSpeed: 8,
      imageMaskSource: { id: 'mask' },
      imageMaskEnabled: true,
      effectPipeline: { version: 'stack-v2' },
      clothGradient: { enabled: true },
      clothTime: 9,
      clothLoopPeriod: 10,
      seamless: { enabled: true },
      flowGradient: { enabled: true },
      flowNormalizedTime: 0.6,
      flowLoopEnabled: false,
      flowSessionId: 'test-session',
      coneView: { depth: 6, mappingMode: 'flow' },
      texture: { enabled: true },
      textureImageSource: { id: 'texture-image' },
      textureNormalizedTime: 0.7,
      distortChroma: { enabled: true },
      distortChromaImageSource: { id: 'lens-image' },
      materialField: { seed: 7 },
      materialPhase: 0.4,
      ice: { enabled: true, mix: 0.5 },
      iceLightPhase: 0.6,
      iceSurfacePhase: 0.3,
      patternTime: 0.2,
    } as unknown as RenderFrameRequest;

    renderFrame({} as WebGLContext, request);

    expect(vi.mocked(render)).toHaveBeenCalledWith(
      {},
      request.gradient,
      request.noiseDistortion,
      request.diffuse,
      request.slitScan,
      request.stretch,
      request.normalMap,
      request.manualDistort,
      request.postprocess,
      request.width,
      request.height,
      request.time,
      request.animDirection,
      request.slitAnimTimeOverride,
      request.stretchScanOverride,
      request.tile,
      request.sourceImageCanvas,
      request.imageGradientSource,
      request.imageGradient,
      request.noiseLoopPeriod,
      request.animationSpeed,
      request.imageMaskSource,
      request.imageMaskEnabled,
      request.effectPipeline,
      request.clothGradient,
      request.clothTime,
      request.clothLoopPeriod,
      request.seamless,
      request.flowGradient,
      request.flowNormalizedTime,
      request.flowLoopEnabled,
      request.flowSessionId,
      request.datamosh,
      request.coneView,
      request.texture,
      request.textureImageSource,
      request.textureNormalizedTime,
      request.distortChroma,
      request.distortChromaImageSource,
      request.materialField,
      request.materialPhase,
      request.ice,
      request.iceLightPhase,
      request.iceSurfacePhase,
      { time: 0.2, shapes: null, mask: null, live: false },
    );
    expect(vi.mocked(renderShapesPass)).not.toHaveBeenCalled();
  });

  it('runs the Effect Stack per enabled color region and composites onto the crisp source image', () => {
    vi.clearAllMocks();
    const callOrder: string[] = [];
    vi.mocked(beginColorRegionsPass).mockImplementationOnce(() => { callOrder.push('begin'); return true; });
    vi.mocked(render).mockImplementation(() => { callOrder.push('render-gradient-stack'); });
    vi.mocked(compositeColorRegionPass).mockImplementation(() => { callOrder.push('composite'); return true; });
    vi.mocked(presentColorRegionsPass).mockImplementationOnce(() => { callOrder.push('present'); return true; });

    const r1 = createColorRegion({ id: 'r1', seedColor: '#3B6FA8', blendMode: 'softLight' });
    const r2 = { ...createColorRegion({ id: 'r2', seedColor: '#E65C4F' }), enabled: false };
    const sourceCanvas = { width: 512, height: 512 } as HTMLCanvasElement;
    const request = {
      gradient: { gradientType: 'linear' },
      diffuse: { enabled: true, mode: 'smooth' },
      imageGradient: { enabled: true, channel: 'luminance', anchorInfluence: 0.5 },
      width: 800,
      height: 800,
      colorRegions: { enabled: true, fitMode: 'contain', activeRegionId: 'r1', regions: [r1, r2] },
      colorRegionsSource: sourceCanvas,
      colorRegionsSourceVersion: 1,
      colorRegionsCompareOriginal: false,
    } as unknown as RenderFrameRequest;

    renderFrame({} as WebGLContext, request);

    expect(callOrder).toEqual(['begin', 'render-gradient-stack', 'composite', 'present']);
    expect(vi.mocked(render)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(render).mock.calls[0][1]).toEqual(r1.gradient);
    expect(vi.mocked(compositeColorRegionPass)).toHaveBeenCalledTimes(1);

    // Compare-original bypasses all Effect Stack / gradient passes and presents the crisp source.
    vi.clearAllMocks();
    renderFrame({} as WebGLContext, { ...request, colorRegionsCompareOriginal: true });
    expect(vi.mocked(beginColorRegionsPass)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(render)).not.toHaveBeenCalled();
    expect(vi.mocked(compositeColorRegionPass)).not.toHaveBeenCalled();
    expect(vi.mocked(presentColorRegionsPass)).toHaveBeenCalledTimes(1);
  });

  it('runs the Shapes pass after the frame with the same size, tile, and loop phase', () => {
    const callOrder: string[] = [];
    vi.mocked(render).mockImplementationOnce(() => { callOrder.push('render'); });
    vi.mocked(renderShapesPass).mockImplementationOnce(() => { callOrder.push('shapes'); return true; });
    const mask = { key: 'builtin:star' };
    const request = {
      width: 640,
      height: 360,
      tile: { viewport: [64, 36], offset: [8, 16] },
      shapes: { enabled: true, source: 'star' },
      shapesMask: mask,
      shapesNormalizedTime: 0.25,
      shapesAnimated: true,
    } as unknown as RenderFrameRequest;

    renderFrame({} as WebGLContext, request);

    expect(callOrder).toEqual(['render', 'shapes']);
    expect(vi.mocked(renderShapesPass)).toHaveBeenCalledWith({}, {
      config: request.shapes,
      mask,
      normalizedTime: 0.25,
      animated: true,
      width: 640,
      height: 360,
      tile: request.tile,
    });
  });
});
