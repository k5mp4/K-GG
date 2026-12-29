import { renderSceneAtTime } from '../../lib/renderSceneAtTime';
import type { WebGLContext } from '../../lib/webgl';
import type { LatestState } from '../../types/latestState';
import type { DiffuseConfig } from '../../types/distortion';
import { useDiffuseCompareStore } from './diffuseCompareStore';

/** The Diffuse that existed before Grain Pattern, Color Pick, and Link Contrast. */
export function getDiffuseCompareReference(diffuse: DiffuseConfig): DiffuseConfig {
  return { ...diffuse, applyMode: 'noiseLinked', grainPattern: 'classic', colorPick: 'single', linkContrast: 0 };
}

/**
 * Why the split view cannot run. Datamosh and Flow Gradient carry the previous
 * frame over, so a second render would advance them twice.
 */
export function canCompareDiffuse(state: LatestState): boolean {
  return state.diffuse.enabled
    && (state.diffuse.mode === 'block' || state.diffuse.mode === 'smooth')
    && !state.effectPipeline.flowGradientEnabled
    && !state.effectPipeline.effectStack.some(layer => layer.kind === 'datamosh' && layer.enabled);
}

/** Preview entry point. Exports call renderSceneAtTime directly and never show the comparison. */
export function renderPreviewScene(ctx: WebGLContext, state: LatestState, normalizedTime: number): void {
  const { enabled, target } = useDiffuseCompareStore.getState();
  if (enabled && target) {
    const context = target.getContext('2d');
    const source = ctx.gl.canvas as HTMLCanvasElement;
    if (target.width !== source.width) target.width = source.width;
    if (target.height !== source.height) target.height = source.height;
    context?.clearRect(0, 0, target.width, target.height);
    if (context && canCompareDiffuse(state)) {
      const reference = { ...state, diffuse: getDiffuseCompareReference(state.diffuse) };
      renderSceneAtTime(ctx, reference, normalizedTime, { allowEffectStackTransition: false });
      // The drawing buffer is only readable until this task ends, so copy it now.
      context.drawImage(source, 0, 0);
    }
  }
  renderSceneAtTime(ctx, state, normalizedTime, {});
}
