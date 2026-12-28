import { describe, expect, it } from 'vitest';
import { transformFreeformArm, transformMeshHandlePoint } from './handleTransform';
import type { SourceShape } from './colorSourceHandles';

describe('transformMeshHandlePoint', () => {
  it('translates, rotates, and stretches a single mesh handle around its owner vertex', () => {
    const owner: [number, number] = [0.5, 0.5];
    const handle: [number, number] = [0.7, 0.5];

    const moved = transformMeshHandlePoint(owner, handle, 1, 'grab', { dx: -0.05, dy: 0.1 });
    expect(moved[0]).toBeCloseTo(0.65, 5);
    expect(moved[1]).toBeCloseTo(0.6, 5);

    const rotated = transformMeshHandlePoint(owner, handle, 1, 'rotate', { degrees: 90 });
    expect(rotated[0]).toBeCloseTo(0.5, 5);
    expect(rotated[1]).toBeCloseTo(0.3, 5);

    const stretched = transformMeshHandlePoint(owner, handle, 1, 'scale', { scale: 1.5 });
    expect(stretched[0]).toBeCloseTo(0.8, 5);
    expect(stretched[1]).toBeCloseTo(0.5, 5);
  });

  it('preserves visual circle when rotating on a non-square canvas', () => {
    const owner: [number, number] = [0.5, 0.5];
    const handle: [number, number] = [0.6, 0.5]; // 0.1 * aspect(2) = 0.2 in isotropic units
    const rotated = transformMeshHandlePoint(owner, handle, 2, 'rotate', { degrees: 90 });
    expect(rotated[0]).toBeCloseTo(0.5, 5);
    expect(rotated[1]).toBeCloseTo(0.3, 5);
  });
});

describe('transformFreeformArm', () => {
  const baseShape: SourceShape = {
    radius: 0.5,
    rotation: 0,
    softness: 0.5,
    armMode: 'free',
    arms: [0, 90, 180, 270].map((angle) => ({ angle, length: 0.45 })),
  };

  it('rotates, stretches, and grabs a single arm independently in free mode', () => {
    const rotated = transformFreeformArm(baseShape, 0, 200, 'rotate', { degrees: 45 });
    expect(rotated[0].angle).toBeCloseTo(45, 5);
    expect(rotated[0].length).toBeCloseTo(0.45, 5);
    expect(rotated[1].angle).toBe(90);

    const stretched = transformFreeformArm(baseShape, 0, 200, 'scale', { scale: 2 });
    expect(stretched[0].length).toBeCloseTo(0.9, 5);
    expect(stretched[1].length).toBeCloseTo(0.45, 5);

    // ring = 0.5 * 200 = 100px; arm 0 tip is at (45, 0); moving (+45, 0) doubles length to 0.9
    const grabbed = transformFreeformArm(baseShape, 0, 200, 'grab', { dxPx: 45, dyPx: 0 });
    expect(grabbed[0].angle).toBeCloseTo(0, 5);
    expect(grabbed[0].length).toBeCloseTo(0.9, 5);
  });
});
