import { useState } from 'react';
import { useGradientTransform } from './useGradientTransform';
import { canSubdivide, subdivideMesh } from '../lib/subdivideMesh';
import { Collapsible } from './Collapsible';
import { ColorSwatch } from './ColorPicker';
import { arrangePoints, editMeshPoints, smoothMesh, type Axis, type Layout } from '../lib/gradientLayout';
import { PointLayoutControls } from './PointLayoutControls';
import { applicationCommands } from '../application/commands';
import { useLanguage } from '../i18n/LanguageProvider';
import {
  useGradientStore,
  GRADIENT_ANCHOR_DEFAULTS,
  defaultBezierControlsForAnchors,
} from '../store/gradientStore';
import {
  MESH_GRID_MAX,
  MESH_COORDINATE_MIN,
  MESH_COORDINATE_MAX,
  normalizeMeshGradientConfig,
  type GradientConfig,
} from '../types/gradient';
import { applyPositionPatch, type PositionPatch } from '../lib/pointPositionInput';
import { PointPositionInput } from './PointPositionInput';
import { Collapsible } from './Collapsible';

function changeCoordinate(point: [number, number], axis: Axis, value: number): [number, number] {
  return axis === 0 ? [value, point[1]] : [point[0], value];
}

function updateAnchor(g: GradientConfig, index: number, patch: PositionPatch) {
  const anchors = [...(g.anchors ?? GRADIENT_ANCHOR_DEFAULTS[g.gradientType])] as NonNullable<
    GradientConfig['anchors']
  >;
  const controls =
    g.gradientType === 'bezier'
      ? ([...(g.bezierControls ?? defaultBezierControlsForAnchors(anchors))] as NonNullable<
          GradientConfig['bezierControls']
        >)
      : undefined;
  const previous = anchors[index];
  const next = applyPositionPatch(previous, patch);
  if (controls) {
    const [x, y] = controls[index];
    controls[index] = [x + next[0] - previous[0], y + next[1] - previous[1]];
  }
  anchors[index] = next;
  applicationCommands.setGradient(controls ? { anchors, bezierControls: controls } : { anchors });
}

export function GradientPointInspector() {
  const [open, setOpen] = useState(false);
  const gradient = useGradientStore((s) => s.gradient);
  const selection = useGradientStore((s) => s.selectedGradientAnchors);
  const ja = useLanguage().language === 'ja';
  const type = gradient.gradientType ?? 'linear';
  const tracks = useGradientStore((s) => s.keyframeTracks);
  const { transformSelection, keyed } = useGradientTransform();

  const mesh = type === 'mesh' ? normalizeMeshGradientConfig(gradient.mesh) : null;
  const anchors = gradient.anchors ?? GRADIENT_ANCHOR_DEFAULTS[type];
  const count = mesh ? mesh.points.length : type === 'fourcolor' ? 4 : 2;
  const selected = selection.filter((i) => i >= 0 && i < count);
  const index = selected.length === 1 ? selected[0] : undefined;
  const label = mesh ? (ja ? 'メッシュ頂点' : 'Mesh points') : ja ? 'アンカー' : 'Anchors';
  const controls =
    type === 'bezier' ? (gradient.bezierControls ?? defaultBezierControlsForAnchors(anchors)) : null;

  const hasMeshTracks = mesh && Object.keys(tracks).some((id) => id.startsWith('mesh.'));
  function arrange(axis: Axis, mode: Layout) {
    const next = arrangePoints(mesh?.points ?? anchors, selected, axis, mode);
    if (mesh) {
      applicationCommands.setGradient({ mesh: editMeshPoints(mesh, next) });
      return;
    }
    const moved = controls?.map((p, i) =>
      changeCoordinate(p, axis, p[axis] + next[i][axis] - anchors[i][axis]),
    ) as typeof controls;
    applicationCommands.setGradient({
      anchors: next as typeof anchors,
      ...(moved ? { bezierControls: moved } : {}),
    });
  }

  function fields(i: number, control: boolean) {
    const prefix = control ? 'bezierControl' : mesh ? 'mesh.point' : 'gradientAnchor';
    const position = control && controls ? controls[i] : mesh ? mesh.points[i] : anchors[i];
    return (
      <PointPositionInput
        key={prefix + i}
        label={control ? (ja ? '制御点の位置' : 'Control position') : ja ? '位置' : 'Position'}
        value={position}
        min={mesh ? MESH_COORDINATE_MIN : -2}
        max={mesh ? MESH_COORDINATE_MAX : 3}
        trackIds={[prefix + '.' + i + '.x', prefix + '.' + i + '.y']}
        onChange={(patch) => {
          const g = useGradientStore.getState().gradient;
          if (mesh) {
            const current = normalizeMeshGradientConfig(g.mesh).points[i];
            applicationCommands.setMeshGridPoint(i, applyPositionPatch(current, patch));
          } else if (control) {
            const current =
              g.bezierControls ??
              defaultBezierControlsForAnchors(g.anchors ?? GRADIENT_ANCHOR_DEFAULTS.bezier);
            applicationCommands.setBezierControl(i as 0 | 1, applyPositionPatch(current[i], patch));
          } else {
            updateAnchor(g, i, patch);
          }
        }}
      />
    );
  }

  const inspector = (
    <div className="pt-4 text-xs text-k-text">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 bg-transparent px-0 py-1 text-left text-xs text-tab-inactive hover:text-k-text focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge"
      >
        <svg
          className={`h-3 w-3 shrink-0 transition-transform duration-200 ${open ? 'rotate-180 text-k-accent-text' : 'text-tab-inactive'}`}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
        <span>{label} {mesh && ' · ' + mesh.columns + ' × ' + mesh.rows}</span>
      </button>
      <Collapsible isOpen={open} duration={0.22}>
      <div className="mt-2 space-y-2">
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: 'repeat(' + (mesh?.columns ?? count) + ', minmax(0, 1fr))' }}
        >
          {Array.from({ length: count }, (_, slot) => {
            const i = mesh
              ? (mesh.rows - 1 - Math.floor(slot / mesh.columns)) * mesh.columns + (slot % mesh.columns)
              : slot;
            const name = mesh ? String(i + 1) : 'ABCD'[i];
            return (
              <button
                key={i}
                type="button"
                aria-pressed={selected.includes(i)}
                aria-label={label + ' ' + name}
                className="h-6 bg-k-field/60 text-[10px] hover:bg-k-muted aria-pressed:k-accent-select aria-pressed:text-k-on-select"
                onClick={(e) =>
                  applicationCommands.setSelectedGradientAnchors(
                    !e.shiftKey
                      ? [i]
                      : selected.includes(i)
                        ? selected.filter((n) => n !== i)
                        : [...selected, i],
                  )
                }
              >
                {name}
              </button>
            );
          })}
        </div>
        {mesh && (
          <div className="flex flex-wrap gap-2 text-[11px]">
            <button
              type="button"
              disabled={!!hasMeshTracks || !canSubdivide(mesh)}
              title={
                hasMeshTracks
                  ? ja
                    ? 'メッシュのトラックがあるため分割できません'
                    : 'Mesh tracks prevent subdivision'
                  : !canSubdivide(mesh)
                    ? ja
                      ? 'グリッドの上限を超えます'
                      : 'Grid limit exceeded'
                    : undefined
              }
              className="hover:text-k-accent-text disabled:opacity-30"
              onClick={() => {
                const next = subdivideMesh(mesh);
                applicationCommands.setGradient({ mesh: next });
                applicationCommands.setSelectedGradientAnchors(
                  selected.map(
                    (i) => 2 * Math.floor(i / mesh.columns) * next.columns + 2 * (i % mesh.columns),
                  ),
                );
              }}
            >
              {ja ? '全セルを4分割' : 'Subdivide all'}
            </button>
            {index !== undefined &&
              (['row', 'column'] as const).map((axis) => {
                const vertical = axis === 'row';
                const count = vertical ? mesh.rows : mesh.columns;
                const pos = vertical ? Math.floor(index / mesh.columns) : index % mesh.columns;
                const interval = Math.min(pos, count - 2);
                const direction = vertical
                  ? pos === interval
                    ? ja
                      ? '上'
                      : 'above'
                    : ja
                      ? '下'
                      : 'below'
                  : pos === interval
                    ? ja
                      ? '右'
                      : 'right'
                    : ja
                      ? '左'
                      : 'left';
                return (
                  <button
                    key={axis}
                    type="button"
                    disabled={!!hasMeshTracks || count >= MESH_GRID_MAX}
                    className="hover:text-k-accent-text disabled:opacity-30"
                    onClick={() => {
                      const next = subdivideMesh(mesh, { axis, interval });
                      applicationCommands.setGradient({ mesh: next });
                      const r = Math.floor(index / mesh.columns),
                        c = index % mesh.columns;
                      applicationCommands.setSelectedGradientAnchors([
                        (vertical ? interval + 1 : r) * next.columns + (vertical ? c : interval + 1),
                      ]);
                    }}
                  >
                    {ja
                      ? direction + 'に' + (vertical ? '行' : '列') + 'を追加'
                      : 'Insert ' + axis + ' ' + direction}
                  </button>
                );
              })}
            {(['row', 'column'] as const).map((kind, k) => (
              <button
                type="button"
                key={kind}
                disabled={!selected.length}
                className="hover:text-k-accent-text disabled:opacity-30"
                onClick={() => {
                  const group = (n: number) => (k === 0 ? Math.floor(n / mesh.columns) : n % mesh.columns);
                  const groups = new Set(selected.map(group));
                  applicationCommands.setSelectedGradientAnchors(
                    mesh.points.flatMap((_, i) => (groups.has(group(i)) ? [i] : [])),
                  );
                }}
              >
                {(ja ? ['行を選択', '列を選択'] : ['Select row', 'Select column'])[k]}
              </button>
            ))}
            <button
              type="button"
              disabled={!selected.length || keyed}
              className="hover:text-k-accent-text disabled:opacity-30"
              onClick={() =>
                applicationCommands.setGradient({ mesh: editMeshPoints(mesh, mesh.points, selected) })
              }
            >
              {ja ? '直線化' : 'Straighten'}
            </button>
            <button
              type="button"
              disabled={!selected.length || keyed}
              className="hover:text-k-accent-text disabled:opacity-30"
              onClick={() => applicationCommands.setGradient({ mesh: smoothMesh(mesh, selected) })}
            >
              {ja ? '平滑化' : 'Smooth'}
            </button>
          </div>
        )}
        {mesh?.colorMode === 'direct' && mesh.pointColors && selected.length > 0 && (
          <div className="space-y-1">
            <span>{ja ? '選択点の色' : 'Selected point color'}</span>
            <ColorSwatch
              key={selected.join(',')}
              color={mesh.pointColors[selected[0]]}
              onChange={(color) =>
                applicationCommands.setGradient({
                  mesh: {
                    ...mesh,
                    pointColors: mesh.pointColors?.map((old, i) => (selected.includes(i) ? color : old)),
                  },
                })
              }
            />
          </div>
        )}
        <PointLayoutControls
          key={type + selected.join(',')}
          onTransform={transformSelection}
          count={selected.length}
          disabled={keyed}
          onApply={arrange}
        />
        {index === undefined ? (
          <p className="text-tab-inactive">
            {selected.length
              ? ja
                ? selected.length + '点を選択中'
                : selected.length + ' selected'
              : ja
                ? '点を選択 · Shiftで複数選択'
                : 'Select points · Shift for multiple'}
          </p>
        ) : (
          <>
            {fields(index, false)}
            {controls && fields(index, true)}
          </>
        )}
      </div>
      </Collapsible>
    </div>
  );

  return <Collapsible isOpen={type !== 'freeform'} duration={0.22}>{inspector}</Collapsible>;
}
