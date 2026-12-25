import { definePatternSettings } from './surfacePattern';

/**
 * Flow Lines Noise type: isolines of a smooth stream function, drawn as light
 * and dark bands along the Gradient Ramp. The field is a pure function of
 * position and loop phase, so tiles, seeking and loops always agree.
 *
 * Lengths of the pattern use half of the canvas' shorter side as the unit.
 */
export type FlowLinesConfig = {
  /** Lines per unit where the lines run closest together. */
  density: number;
  /** Size of the bends. */
  scale: number;
  /** 0 = the plain gradient, 1 = the lines use the whole Ramp. */
  contrast: number;
  /** Selects another part of the field. */
  seed: number;
  /** Whole travel cycles per animation loop; negative values travel backwards. */
  cycles: number;
  /** How strictly the lines run parallel to the Shapes outline near it. */
  contourFollow: number;
  /** Distance from the outline over which they do, relative to the shape's shorter side. */
  contourReach: number;
};

const settings = definePatternSettings<FlowLinesConfig>({
  density: 'noise.flowLines.density',
  scale: 'noise.flowLines.scale',
  contrast: 'noise.flowLines.contrast',
  seed: 'noise.flowLines.seed',
  cycles: 'noise.flowLines.cycles',
  contourFollow: 'noise.flowLines.contourFollow',
  contourReach: 'noise.flowLines.contourReach',
});

export const DEFAULT_FLOW_LINES = settings.defaults;
export const normalizeFlowLines = settings.normalize;
