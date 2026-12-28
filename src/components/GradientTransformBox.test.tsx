import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { applicationCommands } from '../application/commands';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { editMeshPoints, selectionTransform } from '../lib/gradientLayout';
import { useGradientStore } from '../store/gradientStore';
import { CanvasAspect } from './canvasAspect';
import { GradientTransformBox } from './GradientTransformBox';

function renderBox(selected: number[]) {
  applicationCommands.setGradient({ gradientType: 'mesh' });
  applicationCommands.resetMeshGradient();
  const initial = useGradientStore.getInitialState();
  const { gradient, selectedGradientAnchors } = initial;
  initial.gradient = useGradientStore.getState().gradient;
  initial.selectedGradientAnchors = selected;
  try {
    return renderToStaticMarkup(
      <LanguageProvider>
        <CanvasAspect.Provider value={1}>
          <GradientTransformBox width={200} height={200} zoom={1} />
        </CanvasAspect.Provider>
      </LanguageProvider>,
    );
  } finally {
    initial.gradient = gradient;
    initial.selectedGradientAnchors = selectedGradientAnchors;
  }
}

describe('GradientTransformBox', () => {
  it('mounts the SVG container for a single selected point (enabling R/S/G modal shortcuts) without drawing the multi-select frame', () => {
    const html = renderBox([4]);
    expect(html).toContain('<svg');
    expect(html).not.toContain('gradient-rotation-grip');
  });

  it('renders move frame, scale corners, and rotate grip for multi-selection', () => {
    const html = renderBox([1, 4, 7]);
    expect(html).toContain('cursor="move"');
    expect(html).toContain('gradient-rotation-grip');
    expect(html.match(/cursor="nwse-resize"|cursor="nesw-resize"/g)).toHaveLength(4);
  });

  it('rotates and stretches a single selected mesh anchor handles around the point', () => {
    applicationCommands.setGradient({ gradientType: 'mesh' });
    applicationCommands.resetMeshGradient();
    const mesh = useGradientStore.getState().gradient.mesh!;
    const beforeHandle = mesh.edgeHandles.horizontal[1][1][0];
    const baseLen = Math.hypot(beforeHandle[0] - 0.5, beforeHandle[1] - 0.5);

    const rot = selectionTransform(mesh.points, [4], 1, 90, 1);
    const rotated = editMeshPoints(mesh, mesh.points.map(rot), [], (tip, i) => rot(tip, i));
    expect(rotated.points[4]).toEqual([0.5, 0.5]);
    expect(rotated.edgeHandles.horizontal[1][1][0][0]).toBeCloseTo(0.5, 4);
    expect(rotated.edgeHandles.horizontal[1][1][0][1]).toBeLessThan(0.5);

    const stretch = selectionTransform(mesh.points, [4], 1, 0, 2);
    const stretched = editMeshPoints(mesh, mesh.points.map(stretch), [], (tip, i) => stretch(tip, i));
    const stretchedHandle = stretched.edgeHandles.horizontal[1][1][0];
    expect(Math.hypot(stretchedHandle[0] - 0.5, stretchedHandle[1] - 0.5)).toBeCloseTo(baseLen * 2, 4);
  });
});
