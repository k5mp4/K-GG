import { expect, it } from 'vitest';
import { applicationCommands } from '../application/commands';
import { useGradientStore } from './gradientStore';

it('starts and resets Mesh with an editable center and keeps explicit 2x2 grids', () => {
  applicationCommands.setGradient({ gradientType: 'mesh' });
  const mesh = () => useGradientStore.getState().gradient.mesh!;
  expect(mesh().points[4]).toEqual([0.5, 0.5]);
  expect(mesh().edgeHandles.horizontal[1]).toHaveLength(2);
  applicationCommands.setMeshGridSize(2, 2);
  expect(mesh().points).toHaveLength(4);
  applicationCommands.resetMeshGradient();
  expect(mesh().points).toHaveLength(9);
});
