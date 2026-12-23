import { useMemo } from 'react';
import { applicationCommands as commands } from '../application/commands';
import { MAX_POINTS, normalizeFreeform, point, sampleFreePoints, type FreePoint } from '../lib/freeform';
import { buildRampTextureData } from '../lib/gradientRampUtils';
import { useGradientStore } from '../store/gradientStore';

/** Freeform points, their ramp colors, and the shared selection. */
export function useFreeformPoints() {
  const g = useGradientStore((s) => s.gradient);
  const ramp = useMemo(
    () =>
      buildRampTextureData(
        g.stops,
        g.rampInterpolation,
        g.rampMirror,
        g.opacityStops,
        g.rampColorMode,
        g.rampVariable,
        g.rampRepeat,
        g.rampOffset,
      ),
    [
      g.stops,
      g.rampInterpolation,
      g.rampMirror,
      g.opacityStops,
      g.rampColorMode,
      g.rampVariable,
      g.rampRepeat,
      g.rampOffset,
    ],
  );
  const points = normalizeFreeform(g.freeform);
  const colors = sampleFreePoints(points, ramp);
  const selected = useGradientStore((s) => s.selectedGradientAnchors).filter((i) => !!points[i]);
  const index = selected.at(-1) ?? -1;
  const active = points[index];
  const select = commands.setSelectedGradientAnchors;
  const save = (next: FreePoint[]) => commands.setGradient({ freeform: normalizeFreeform(next) });
  const update = (patch: Partial<FreePoint>) =>
    save(points.map((p, i) => (selected.includes(i) ? { ...p, ...patch } : p)));
  function add(x: number, y: number, source?: FreePoint) {
    if (points.length >= MAX_POINTS) return;
    save([...points, source ? { ...source, x, y } : point(x, y, '#e5b891')]);
    select([points.length]);
  }
  function remove() {
    if (selected.length && selected.length < points.length) {
      save(points.filter((_, i) => !selected.includes(i)));
      select([]);
    }
  }
  return { colors, points, selected, index, active, select, save, update, add, remove };
}
