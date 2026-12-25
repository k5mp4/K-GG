import type { RenderFrameRequest } from '../types/rendering';
import type { GradientConfig } from '../types/gradient';
import {
  beginColorRegionsPass,
  compositeColorRegionPass,
  presentColorRegionsPass,
  render,
  renderShapesPass,
  type WebGLContext,
} from './webgl';

function invokeBaseRender(
  ctx: WebGLContext,
  request: RenderFrameRequest,
  gradientOverride?: GradientConfig,
  disableSourceOverrides = false,
): void {
  render(
    ctx,
    gradientOverride ?? request.gradient,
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
    disableSourceOverrides ? null : request.sourceImageCanvas,
    disableSourceOverrides ? null : request.imageGradientSource,
    disableSourceOverrides ? { ...request.imageGradient, enabled: false } : request.imageGradient,
    request.noiseLoopPeriod ?? 1,
    request.animationSpeed ?? 1,
    disableSourceOverrides ? null : request.imageMaskSource,
    disableSourceOverrides ? false : (request.imageMaskEnabled ?? false),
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
    {
      time: request.patternTime ?? 0,
      shapes: request.shapes?.enabled ? request.shapes : null,
      mask: request.shapes?.enabled ? request.shapesMask ?? null : null,
      live: !request.tile && (request.flowSessionId ?? 'preview') === 'preview',
    },
  );
}

/**
 * Adapter from the named frame contract to the legacy renderer entry point.
 *
 * When Color Regions is active with a loaded image/SVG, each enabled region's
 * gradient runs through K-GG's full Effect Stack individually, and the
 * processed gradient is composited onto the crisp original image/SVG strictly
 * inside that color region's mask — keeping SVG outlines and image details
 * untouched by Diffuse, Noise, Slit, Glass, or other stack effects.
 */
export function renderFrame(ctx: WebGLContext, request: RenderFrameRequest): void {
  const colorRegions = request.colorRegions;
  const sourceCanvas = request.colorRegionsSource ?? null;

  if (colorRegions?.enabled && sourceCanvas) {
    const started = beginColorRegionsPass(ctx, {
      sourceCanvas,
      sourceVersion: request.colorRegionsSourceVersion ?? 0,
      fitMode: colorRegions.fitMode,
      width: request.width,
      height: request.height,
      tile: request.tile,
    });
    if (started) {
      if (!request.colorRegionsCompareOriginal) {
        const activeRegions = colorRegions.regions.filter(
          region => region.enabled && region.opacity > 0 && region.seedColors.length > 0,
        );
        for (const region of activeRegions) {
          invokeBaseRender(ctx, request, region.gradient, true);
          compositeColorRegionPass(ctx, {
            region,
            sourceVersion: request.colorRegionsSourceVersion ?? 0,
            sourceWidth: sourceCanvas.width,
            sourceHeight: sourceCanvas.height,
            fitMode: colorRegions.fitMode,
            analysis: request.colorRegionsAnalysis ?? null,
            width: request.width,
            height: request.height,
            tile: request.tile,
          });
        }
      }
      presentColorRegionsPass(ctx);
    } else {
      invokeBaseRender(ctx, request);
    }
  } else {
    invokeBaseRender(ctx, request);
  }

  // Tiles of one picture share their simulations, so only a whole frame ends their use.
  if (!request.tile) ctx.reactionDiffusion?.endFrame();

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
