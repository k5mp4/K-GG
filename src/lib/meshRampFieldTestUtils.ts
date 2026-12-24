import type { MeshGradientConfig } from '../types/gradient';
import { buildMeshGradientField, type MeshGradientFieldOptions } from './meshGradientField';

const RAMP_WIDTH = 256;
const GRAY_RAMP = new Uint8Array(RAMP_WIDTH * 4).map((_, index) => (index % 4 === 3 ? 255 : Math.floor(index / 4)));

/**
 * Ramp position (0-1) drawn at each pixel of a Ramp mode mesh. A gray ramp
 * exposes it through the real color field, within one 8-bit step.
 */
export function readMeshRampField(mesh: MeshGradientConfig, options: MeshGradientFieldOptions = {}): Float32Array {
  const colors = buildMeshGradientField({ ...mesh, colorMode: 'ramp' }, GRAY_RAMP, RAMP_WIDTH, options);
  return Float32Array.from({ length: colors.length / 4 }, (_, pixel) => colors[pixel * 4] / 255);
}
