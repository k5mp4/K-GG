import type { RenderFrameRequest } from '../types/rendering';
import { render, renderShapesPass, type WebGLContext } from './webgl';

/**
 * Adapter from the named frame contract to the legacy renderer entry point.
 * Keeping this translation in one place makes the positional API a
 * compatibility detail while preserving its argument order exactly.
 */
export function renderFrame(ctx: WebGLContext, request: RenderFrameRequest): void {
  render(
    ctx,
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
    request.time ?? 0,
    request.animDirection ?? 0,
    request.slitAnimTimeOverride,
    request.stretchScanOverride,
    request.tile,
    request.sourceImageCanvas,
    request.imageGradientSource,
    request.imageGradient,
    request.noiseLoopPeriod ?? 1,
    request.animationSpeed ?? 1,
    request.imageMaskSource,
    request.imageMaskEnabled ?? false,
    request.effectPipeline,
    request.clothGradient,
    request.clothTime ?? 0,
    request.clothLoopPeriod ?? 1,
    request.seamless,
    request.flowGradient,
    request.flowNormalizedTime ?? 0,
    request.flowLoopEnabled ?? true,
    request.flowSessionId ?? 'preview',
    request.datamosh,
    request.coneView,
    request.texture,
    request.textureImageSource,
    request.textureNormalizedTime ?? 0,
    request.distortChroma,
    request.distortChromaImageSource,
    request.materialField,
    request.materialPhase ?? 0,
    request.ice,
    request.iceLightPhase ?? 0,
    request.iceSurfacePhase ?? 0,
  );
  if (!request.tile && request.flowSessionId === 'preview') ctx.simulation?.draw();
  // Shapes consumes the finished frame, so it runs after every other stage.
  if (request.shapes?.enabled) {
    renderShapesPass(ctx, {
      config: request.shapes,
      mask: request.shapesMask ?? null,
      normalizedTime: request.shapesNormalizedTime ?? 0,
      animated: request.shapesAnimated ?? false,
      width: request.width,
      height: request.height,
      tile: request.tile,
    });
  }
}
