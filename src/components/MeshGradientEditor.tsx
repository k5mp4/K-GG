import { stabilizeMesh } from '../lib/meshGradientField';
import { GradientMarquee } from './GradientMarquee';
import { handleTheme, pointStyle } from './gradientHandles';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { getKeyframeEditTime, interpolateKeyframesWithLoop } from '../lib/loopKeyframes';
import { getTrackMode } from '../types/keyframe';
import { cloneEdgeHandles, legacyProjection, MESH_GRID_MAX, MESH_GRID_MIN, normalizeMeshGradientConfig, type ColorStop, type GradientConfig, type MeshGradientConfig, type Vec2Tuple } from '../types/gradient';
import { useGradientStore } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import { applyMirrorT, applyRampRepeatT, getColorAtPosition } from '../lib/gradientRampUtils';
import {
  MESH_RAMP_GUIDE_REPEAT_LIMIT,
  edgesAroundPoints,
  evaluateMeshAt,
  nearestMeshUV,
  normalizedRampRepeat,
  rampGuideOccurrences,
  stopPositionFromGuideV,
  type MeshRampGuideOccurrence,
} from '../lib/meshCanvasEditing';
import { handlesAreLinked, moveMeshHandle } from '../lib/meshSurface';
import { smoothStraightVertices } from '../lib/gradientLayout';
import { useLanguage } from '../i18n/LanguageProvider';
import { ColorPicker } from './ColorPicker';

type Props = {
  width: number;
  height: number;
  visible?: boolean;
  /** Scale of the canvas on screen, so handles keep their size. */
  zoom?: number;
};

const MESH_RAMP_GUIDE_SAMPLES = 28;
/** Logical u where a ramp guide's color swatch sits (kept clear of the corner points). */
const GUIDE_SWATCH_U = 0.94;
/** Pointer travel (px) below which a press counts as a click instead of a drag. */
const CLICK_SLOP_PX = 3;
const ACCENT = 'var(--color-k-accent-line)';
const INK = 'var(--color-k-text)';

type PickerTarget = { kind: 'point'; index: number } | { kind: 'stop'; index: number };

function uvToCss(uv: Vec2Tuple, width: number, height: number): { x: number; y: number } {
  return { x: uv[0] * width, y: (1 - uv[1]) * height };
}

function isValidHex(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value);
}

function rampColorAtPosition(gradient: GradientConfig, position: number): string {
  const repeatedT = applyRampRepeatT(position, normalizedRampRepeat(gradient.rampRepeat));
  const sampledT = gradient.rampMirror ? applyMirrorT(repeatedT) : repeatedT;
  return getColorAtPosition(gradient.stops, sampledT, gradient.rampInterpolation, gradient.rampColorMode, gradient.rampVariable);
}

/**
 * Color of a mesh point.
 * - Direct mode: the point's own hex (`pointColors[index]`) is returned.
 * - Ramp mode: the shared gradient ramp is sampled at the point's grid
 *   vertical position `v`, so ramp edits update every point.
 */
function pointColorAt(gradient: GradientConfig, mesh: MeshGradientConfig, index: number): string {
  if (mesh.colorMode === 'direct') {
    const direct = mesh.pointColors?.[index];
    if (direct && isValidHex(direct)) return direct;
  }
  const row = Math.floor(index / mesh.columns);
  const v = mesh.rowPositions?.[row] ?? row / (mesh.rows - 1);
  return rampColorAtPosition(gradient, v);
}

function straightHandlesBetween(a: Vec2Tuple, b: Vec2Tuple): [Vec2Tuple, Vec2Tuple] {
  return [
    [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3],
    [a[0] + (b[0] - a[0]) * (2 / 3), a[1] + (b[1] - a[1]) * (2 / 3)],
  ];
}

function buildGuidePath(mesh: MeshGradientConfig, v: number, width: number, height: number): { d: string; swatch: { x: number; y: number } } {
  const points: Array<{ x: number; y: number }> = [];
  for (let sample = 0; sample <= MESH_RAMP_GUIDE_SAMPLES; sample += 1) {
    points.push(uvToCss(evaluateMeshAt(mesh, sample / MESH_RAMP_GUIDE_SAMPLES, v), width, height));
  }
  const swatch = uvToCss(evaluateMeshAt(mesh, GUIDE_SWATCH_U, v), width, height);
  return {
    d: points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' '),
    swatch: {
      x: Math.max(10, Math.min(width - 10, swatch.x)),
      y: Math.max(10, Math.min(height - 10, swatch.y)),
    },
  };
}

/** Listen on window until the pointer is released; returns nothing, cleans up after itself. */
function trackPointer(onMove: (event: PointerEvent) => void, onEnd: (event: PointerEvent | null) => void): void {
  applicationCommands.setIsGradientAnchorDragging(true);
  const handleUp = (event: PointerEvent | FocusEvent) => {
    applicationCommands.setIsGradientAnchorDragging(false);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', handleUp);
    window.removeEventListener('pointercancel', handleUp);
    window.removeEventListener('blur', handleUp);
    onEnd(event instanceof PointerEvent && event.type === 'pointerup' ? event : null);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', handleUp);
  window.addEventListener('pointercancel', handleUp);
  window.addEventListener('blur', handleUp);
}

const toolbarButtonStyle: React.CSSProperties = {
  minWidth: 22,
  height: 22,
  padding: '0 7px',
  border: '1px solid transparent',
  borderRadius: 5,
  background: 'transparent',
  color: INK,
  fontSize: 10,
  fontWeight: 600,
  lineHeight: 1,
  cursor: 'pointer',
};

function ToolbarDivider() {
  return <span aria-hidden="true" style={{ width: 1, alignSelf: 'stretch', margin: '3px 2px', background: 'color-mix(in srgb, var(--color-k-text) 18%, transparent)' }} />;
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (next: number) => void }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
      <span style={{ padding: '0 3px 0 4px', fontSize: 9, color: 'color-mix(in srgb, var(--color-k-text) 62%, transparent)', letterSpacing: '.04em' }}>{label}</span>
      <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= MESH_GRID_MIN} onClick={() => onChange(value - 1)} style={{ ...toolbarButtonStyle, minWidth: 18, padding: 0, opacity: value <= MESH_GRID_MIN ? 0.35 : 1 }}>−</button>
      <span aria-label={`${label} ${value}`} style={{ minWidth: 12, textAlign: 'center', fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= MESH_GRID_MAX} onClick={() => onChange(value + 1)} style={{ ...toolbarButtonStyle, minWidth: 18, padding: 0, opacity: value >= MESH_GRID_MAX ? 0.35 : 1 }}>+</button>
    </span>
  );
}

export function MeshGradientEditor({ width, height, visible = true, zoom = 1 }: Props) {
  const {
    gradient,
    keyframeTracks,
    animation,
    currentTime,
    selectedGradientAnchors,
    selectedStops,
  } = useGradientStore(useShallow(state => ({
    gradient: state.gradient,
    keyframeTracks: state.keyframeTracks,
    animation: state.animation,
    currentTime: state.currentTime,
    selectedGradientAnchors: state.selectedGradientAnchors,
    selectedStops: state.selectedStops,
  })));
  const {
    setGradient,
    setMeshGridPoint,
    setMeshPointColor,
    setMeshColorMode,
    setMeshGridSize,
    straightenMeshHandles,
    resetMeshGradient,
    setKeyframe,
    addKeyframe,
    setSelectedGradientAnchors,
    setSelectedStops,
  } = applicationCommands;
  const ja = useLanguage().language === 'ja';
  const px = 1 / zoom;
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<number[]>(selectedGradientAnchors);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [hoveredGuide, setHoveredGuide] = useState<string | null>(null);
  const [draggingGuide, setDraggingGuide] = useState<string | null>(null);
  const [hoveredTangent, setHoveredTangent] = useState<string | null>(null);

  const pickerRef = useRef<PickerTarget | null>(picker);

  useEffect(() => {
    selectedRef.current = useGradientStore.getState().selectedGradientAnchors;
    pickerRef.current = picker;
  });

  const mesh = useMemo(() => {
    const normalized = normalizeMeshGradientConfig(gradient.mesh);
    return visible ? stabilizeMesh(normalized) : normalized;
  }, [gradient.mesh, visible]);
  const colorMode = mesh.colorMode;

  useEffect(() => {
    // A point picker only makes sense in direct mode; a stop picker only in ramp mode.
    setPicker(current => {
      if (!current) return current;
      if (current.kind === 'point' && colorMode !== 'direct') return null;
      if (current.kind === 'stop' && colorMode !== 'ramp') return null;
      return current;
    });
  }, [colorMode]);

  useEffect(() => {
    if (!visible) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (pickerRef.current) {
        setPicker(null);
        return;
      }
      if (useGradientStore.getState().selectedGradientAnchors.length > 0) setSelectedGradientAnchors([]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, setSelectedGradientAnchors]);

  if (!visible) return null;

  const rows = mesh.rows;
  const columns = mesh.columns;
  const smooth = mesh.surface === 'smooth';
  const pointCount = rows * columns;

  // Existing position keyframes (e.g. from older presets) still play back and
  // stay editable by dragging; recording new ones happens on the timeline.
  const effectivePoint = (index: number): Vec2Tuple => {
    const point = mesh.points[index] ?? [0, 0];
    const xTrack = keyframeTracks[`mesh.point.${index}.x`];
    const yTrack = keyframeTracks[`mesh.point.${index}.y`];
    const x = xTrack && getTrackMode(xTrack) === 'keys' && xTrack.keyframes.length > 0
      ? interpolateKeyframesWithLoop(currentTime, xTrack.keyframes, animation.previewLoop ?? true)
      : point[0];
    const y = yTrack && getTrackMode(yTrack) === 'keys' && yTrack.keyframes.length > 0
      ? interpolateKeyframesWithLoop(currentTime, yTrack.keyframes, animation.previewLoop ?? true)
      : point[1];
    return [x, y];
  };

  const effectivePoints = Array.from({ length: pointCount }, (_, index) => effectivePoint(index));
  const pointCss = effectivePoints.map(point => uvToCss(point, width, height));
  const displayMesh: MeshGradientConfig = { ...mesh, points: effectivePoints };

  const edgeHandleUV = (orientation: 'h' | 'v', row: number, col: number, handleIndex: 0 | 1): Vec2Tuple => {
    const a = mesh.points[row * columns + col];
    const b = orientation === 'h' ? mesh.points[row * columns + col + 1] : mesh.points[(row + 1) * columns + col];
    const fallback = straightHandlesBetween(a, b);
    const table = orientation === 'h' ? mesh.edgeHandles.horizontal : mesh.edgeHandles.vertical;
    const edge = table[row]?.[col];
    return edge ? edge[handleIndex] ?? fallback[handleIndex] : fallback[handleIndex];
  };

  const getPointerUV = (event: { clientX: number; clientY: number }, offset: Vec2Tuple = [0, 0]): Vec2Tuple => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return [0, 0];
    return [
      (event.clientX - rect.left - offset[0]) / rect.width,
      1 - (event.clientY - rect.top - offset[1]) / rect.height,
    ];
  };

  const offsetFromUV = (event: { clientX: number; clientY: number }, uv: Vec2Tuple): Vec2Tuple => {
    const rect = containerRef.current?.getBoundingClientRect();
    return rect
      ? [event.clientX - rect.left - uv[0] * rect.width, event.clientY - rect.top - (1 - uv[1]) * rect.height]
      : [0, 0];
  };

  const updatePointKeyframe = (index: number, field: 'x' | 'y', value: number): void => {
    const state = useGradientStore.getState();
    const trackId = `mesh.point.${index}.${field}`;
    const track = state.keyframeTracks[trackId];
    const time = getKeyframeEditTime(state.currentTime, state.animation.previewLoop ?? true);
    if (!track || getTrackMode(track) !== 'keys' || track.keyframes.length === 0) return;
    const existing = track.keyframes.find(keyframe => Math.abs(keyframe.time - time) < 1e-4);
    if (existing) setKeyframe(trackId, { id: existing.id, value });
    else addKeyframe(trackId, { time, value, interpolation: 'linear' });
  };

  const isTrackActive = (trackId: string): boolean => {
    const track = useGradientStore.getState().keyframeTracks[trackId];
    return Boolean(track && getTrackMode(track) === 'keys' && track.keyframes.length > 0);
  };

  const commitPointPosition = (index: number, position: Vec2Tuple): void => {
    const xActive = isTrackActive(`mesh.point.${index}.x`);
    const yActive = isTrackActive(`mesh.point.${index}.y`);
    if (xActive) updatePointKeyframe(index, 'x', position[0]);
    if (yActive) updatePointKeyframe(index, 'y', position[1]);
    if (!xActive || !yActive) {
      const currentMesh = normalizeMeshGradientConfig(useGradientStore.getState().gradient.mesh);
      const current = currentMesh.points[index] ?? [0, 0];
      setMeshGridPoint(index, [
        xActive ? current[0] : position[0],
        yActive ? current[1] : position[1],
      ]);
    }
  };

  const handlePointPointerDown = (index: number) => (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const offset = offsetFromUV(event, effectivePoints[index]);
    const wasSoleSelection = selectedRef.current.length === 1 && selectedRef.current[0] === index;

    let nextSelected: number[];
    if (event.shiftKey) {
      nextSelected = selectedRef.current.includes(index)
        ? selectedRef.current
        : [...selectedRef.current, index];
    } else if (selectedRef.current.includes(index) && selectedRef.current.length > 1) {
      nextSelected = selectedRef.current;
    } else {
      nextSelected = [index];
    }
    selectedRef.current = nextSelected;
    setSelectedGradientAnchors(nextSelected);

    const startPoints = new Map<number, Vec2Tuple>();
    for (const selected of nextSelected) startPoints.set(selected, effectivePoints[selected]);
    const primaryStart = effectivePoints[index];
    const startClient = { x: event.clientX, y: event.clientY };
    let moved = false;

    trackPointer(
      moveEvent => {
        if (!moved && Math.hypot(moveEvent.clientX - startClient.x, moveEvent.clientY - startClient.y) < CLICK_SLOP_PX) return;
        moved = true;
        const handleCenter = getPointerUV(moveEvent, offset);
        const dx = handleCenter[0] - primaryStart[0];
        const dy = handleCenter[1] - primaryStart[1];
        for (const [pointIndex, base] of startPoints) commitPointPosition(pointIndex, [base[0] + dx, base[1] + dy]);
      },
      upEvent => {
        // Clicking an already selected point toggles its color popover (direct mode).
        if (upEvent && !moved && !event.shiftKey && wasSoleSelection && colorMode === 'direct') {
          setPicker(current => (current?.kind === 'point' && current.index === index ? null : { kind: 'point', index }));
        }
      },
    );
  };

  const handlePointDoubleClick = (index: number) => (event: React.MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (colorMode !== 'direct') return;
    setSelectedGradientAnchors([index]);
    setPicker({ kind: 'point', index });
  };

  /** Drag an edge control point — from its diamond or from anywhere on its dotted tangent line. */
  const handleEdgeHandlePointerDown = (orientation: 'h' | 'v', row: number, col: number, handleIndex: 0 | 1) => (event: React.PointerEvent<Element>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const offset = offsetFromUV(event, edgeHandleUV(orientation, row, col, handleIndex));
    const ref = { orientation, row, col, handleIndex };
    const aspect = width / height;
    // A corner that was broken on purpose stays broken until Shift aligns it again.
    const linked = smooth && handlesAreLinked(mesh, ref, aspect);
    trackPointer(
      moveEvent => {
        if (smooth) {
          const link = moveEvent.altKey ? 'free' : moveEvent.shiftKey ? 'symmetric' : linked ? 'smooth' : 'free';
          const next = { ...mesh, edgeHandles: moveMeshHandle(mesh, ref, getPointerUV(moveEvent, offset), link, aspect) };
          setGradient({ mesh: { ...next, ...legacyProjection(next) } });
          return;
        }
        const edgeHandles = cloneEdgeHandles(mesh.edgeHandles);
        const table = orientation === 'h' ? edgeHandles.horizontal : edgeHandles.vertical;
        table[row][col][handleIndex] = getPointerUV(moveEvent, offset);
        const next = { ...mesh, edgeHandles };
        setGradient({ mesh: stabilizeMesh({ ...next, ...legacyProjection(next) }, mesh, { orientation, row, col }) });
      },
      () => {},
    );
  };

  const selectStop = (stopIndex: number, additive: boolean) => {
    const current = useGradientStore.getState().selectedStops;
    if (additive) {
      setSelectedStops(current.includes(stopIndex) ? current.filter(index => index !== stopIndex) : [...current, stopIndex]);
    } else if (!(current.length === 1 && current[0] === stopIndex)) {
      setSelectedStops([stopIndex]);
    }
  };

  /**
   * Drag a ramp guide (the dotted line of one color stop) along the mesh v-axis.
   * The pointer is projected back onto the mesh, and the v it lands on becomes
   * the stop's ramp position. A press without movement on the swatch opens the
   * stop's color popover.
   */
  const handleGuidePointerDown = (
    stopIndex: number,
    occurrence: MeshRampGuideOccurrence,
    guideKey: string,
    source: 'line' | 'swatch',
  ) => (event: React.PointerEvent<Element>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    selectStop(stopIndex, event.shiftKey);
    if (event.shiftKey) return;

    const inversionMesh = displayMesh;
    const rect = containerRef.current?.getBoundingClientRect();
    const aspect = rect && rect.height > 0 ? rect.width / rect.height : 1;
    const startClient = { x: event.clientX, y: event.clientY };
    let moved = false;

    trackPointer(
      moveEvent => {
        if (!moved && Math.hypot(moveEvent.clientX - startClient.x, moveEvent.clientY - startClient.y) < CLICK_SLOP_PX) return;
        if (!moved) setDraggingGuide(guideKey);
        moved = true;
        const [, v] = nearestMeshUV(inversionMesh, getPointerUV(moveEvent), aspect);
        const state = useGradientStore.getState();
        const position = stopPositionFromGuideV(v, occurrence, state.gradient.rampRepeat ?? 1, state.gradient.rampMirror ?? false);
        const stops = state.gradient.stops;
        if (!stops[stopIndex] || Math.abs(stops[stopIndex].position - position) < 1e-5) return;
        setGradient({ stops: stops.map((stop, index): ColorStop => (index === stopIndex ? { ...stop, position } : stop)) });
      },
      upEvent => {
        setDraggingGuide(null);
        if (upEvent && !moved && source === 'swatch') {
          setPicker(current => (current?.kind === 'stop' && current.index === stopIndex ? null : { kind: 'stop', index: stopIndex }));
        }
      },
    );
  };

  const selectedPoints = selectedGradientAnchors.filter(index => index < pointCount);
  const center = Math.floor(rows / 2) * columns + Math.floor(columns / 2);
  const selectedEdges = edgesAroundPoints(selectedPoints.length ? selectedPoints : [center], rows, columns);
  const tangentEntries = [
    ...selectedEdges.horizontal.map(edge => ({ orientation: 'h' as const, ...edge })),
    ...selectedEdges.vertical.map(edge => ({ orientation: 'v' as const, ...edge })),
  ].flatMap(({ orientation, row, col }) => {
    const start = row * columns + col;
    const end = orientation === 'h' ? start + 1 : start + columns;
    return ([0, 1] as const).map(handleIndex => ({
      key: `${orientation}-${row}-${col}-${handleIndex}`,
      orientation,
      row,
      col,
      handleIndex,
      owner: handleIndex === 0 ? start : end,
      anchor: pointCss[handleIndex === 0 ? start : end],
      handle: uvToCss(edgeHandleUV(orientation, row, col, handleIndex), width, height),
    }));
  });

  const edgePaths: string[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns - 1; col += 1) {
      const a = pointCss[row * columns + col];
      const b = pointCss[row * columns + col + 1];
      const h1 = uvToCss(edgeHandleUV('h', row, col, 0), width, height);
      const h2 = uvToCss(edgeHandleUV('h', row, col, 1), width, height);
      edgePaths.push(`M ${a.x} ${a.y} C ${h1.x} ${h1.y}, ${h2.x} ${h2.y}, ${b.x} ${b.y}`);
    }
  }
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const a = pointCss[row * columns + col];
      const b = pointCss[(row + 1) * columns + col];
      const h1 = uvToCss(edgeHandleUV('v', row, col, 0), width, height);
      const h2 = uvToCss(edgeHandleUV('v', row, col, 1), width, height);
      edgePaths.push(`M ${a.x} ${a.y} C ${h1.x} ${h1.y}, ${h2.x} ${h2.y}, ${b.x} ${b.y}`);
    }
  }

  const rampRepeat = normalizedRampRepeat(gradient.rampRepeat);
  const guideEntries = mesh.colorMode === 'ramp'
    ? gradient.stops.flatMap((stop: ColorStop, stopIndex: number) => rampGuideOccurrences(stop.position, rampRepeat, gradient.rampMirror ?? false)
      .map(occurrence => ({
        key: `${stop.stopId ?? stopIndex}-${occurrence.cycle}-${occurrence.mirrored ? 'm' : 'n'}`,
        stop,
        stopIndex,
        occurrence,
        ...buildGuidePath(displayMesh, occurrence.v, width, height),
      })))
    : [];
  const guideRepeatTruncated = rampRepeat > MESH_RAMP_GUIDE_REPEAT_LIMIT;

  const pickerAnchor = picker?.kind === 'point'
    ? pointCss[picker.index]
    : picker?.kind === 'stop'
      ? guideEntries.find(entry => entry.stopIndex === picker.index)?.swatch
      : undefined;
  const pickerColor = picker?.kind === 'point'
    ? pointColorAt(gradient, mesh, picker.index)
    : picker?.kind === 'stop'
      ? gradient.stops[picker.index]?.color
      : undefined;

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0, width, height, pointerEvents: 'none', overflow: 'visible' }}>
      <svg style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }} width={width} height={height}>
        <GradientMarquee width={width} height={height} targets={[
          ...pointCss.map((p,index)=>({...p,index})),
          ...tangentEntries.map(entry=>({...entry.handle,index:entry.owner})),
        ]}/>
        {/* Grid edges: display only, kept quiet so the gradient stays readable. */}
        <g aria-hidden="true">
          {edgePaths.map((d, index) => (
            <g key={`edge-${index}`}>
              <path d={d} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth={2.5 * px} />
              <path d={d} fill="none" stroke="rgba(255,255,255,.7)" strokeWidth={px} />
            </g>
          ))}
        </g>

        {/* Ramp guides: one dotted line per color stop; drag to move the stop along the mesh. */}
        {guideEntries.map(entry => {
          const selected = selectedStops.includes(entry.stopIndex);
          const active = selected || hoveredGuide === entry.key || draggingGuide === entry.key;
          return (
            <g key={`guide-${entry.key}`}>
              <path d={entry.d} fill="none" stroke="rgba(0,0,0,.7)" strokeWidth={active ? 4.5 : 3} strokeLinecap="round" strokeDasharray={active ? undefined : '2 6'} opacity={active ? 0.75 : 0.4} pointerEvents="none" />
              <path d={entry.d} fill="none" stroke={entry.stop.color} strokeWidth={active ? 2.2 : 1.2} strokeLinecap="round" strokeDasharray={active ? undefined : '2 6'} opacity={active ? 1 : 0.85} pointerEvents="none" />
              <path
                d={entry.d}
                fill="none"
                stroke="transparent"
                strokeWidth={14}
                pointerEvents="stroke"
                style={{ cursor: draggingGuide === entry.key ? 'grabbing' : 'ns-resize' }}
                onPointerDown={handleGuidePointerDown(entry.stopIndex, entry.occurrence, entry.key, 'line')}
                onDoubleClick={event => { event.stopPropagation(); setPicker({ kind: 'stop', index: entry.stopIndex }); }}
                onPointerEnter={() => setHoveredGuide(entry.key)}
                onPointerLeave={() => setHoveredGuide(current => (current === entry.key ? null : current))}
              >
                <title>{`Color stop ${entry.stopIndex + 1} — drag to move, double-click to edit color`}</title>
              </path>
            </g>
          );
        })}

        {/* Tangent lines of the selected points' edges; the whole dotted line can be dragged. */}
        {tangentEntries.map(entry => {
          const hovered = hoveredTangent === entry.key;
          return (
            <g key={`tangent-${entry.key}`}>
              <line x1={entry.anchor.x} y1={entry.anchor.y} x2={entry.handle.x} y2={entry.handle.y} stroke="rgba(0,0,0,.5)" strokeWidth={(hovered ? 3.5 : 3) * px} pointerEvents="none" />
              <line x1={entry.anchor.x} y1={entry.anchor.y} x2={entry.handle.x} y2={entry.handle.y} stroke="white" strokeWidth={(hovered ? 3 : handleTheme.armWidth) * px} pointerEvents="none" />
              <line
                x1={entry.anchor.x}
                y1={entry.anchor.y}
                x2={entry.handle.x}
                y2={entry.handle.y}
                stroke="transparent"
                strokeWidth={14 * px}
                pointerEvents="stroke"
                style={{ cursor: 'grab' }}
                onPointerDown={handleEdgeHandlePointerDown(entry.orientation, entry.row, entry.col, entry.handleIndex)}
                onPointerEnter={() => setHoveredTangent(entry.key)}
                onPointerLeave={() => setHoveredTangent(current => (current === entry.key ? null : current))}
              >
                <title>Edge curve handle — drag to bend</title>
              </line>
            </g>
          );
        })}
      </svg>

      {tangentEntries.map(entry => (
        <div key={`handle-${entry.key}`} style={{ position: 'absolute', left: entry.handle.x, top: entry.handle.y, transform: `translate(-50%, -50%) scale(${px})`, pointerEvents: 'auto', zIndex: 19 }}>
          <div
            title="Edge curve handle — drag to bend"
            onPointerDown={handleEdgeHandlePointerDown(entry.orientation, entry.row, entry.col, entry.handleIndex)}
            onPointerEnter={() => setHoveredTangent(entry.key)}
            onPointerLeave={() => setHoveredTangent(current => (current === entry.key ? null : current))}
            className="gradient-hit-area"
            style={handleTheme.tip}
          />
        </div>
      ))}

      {pointCss.map((position, index) => {
        const selected = selectedGradientAnchors.includes(index);
        const color = pointColorAt(gradient, mesh, index);

        return (
          <div key={`p-${index}`} style={{ position: 'absolute', left: position.x, top: position.y, transform: `translate(-50%, -50%) scale(${px})`, zIndex: selected ? 21 : 20 }}>
            <div
              className="gradient-control-point gradient-hit-area"
              data-selected={selected}
              role="button"
              tabIndex={-1}
              aria-label={`Mesh point ${index + 1}${colorMode === 'direct' ? ` ${color}` : ''}`}
              title={colorMode === 'direct' ? 'Drag to move · click again or double-click to edit color' : 'Drag to move'}
              onPointerDown={handlePointPointerDown(index)}
              onDoubleClick={handlePointDoubleClick(index)}
              style={{
                ...pointStyle(selected, color),
                cursor: 'move',
                pointerEvents: 'auto',
                userSelect: 'none',
              }}
            />
          </div>
        );
      })}

      {/* Ramp guide swatches: the stop's color chip on its guide. Click edits the color, drag moves the stop. */}
      {guideEntries.map(entry => {
        const selected = selectedStops.includes(entry.stopIndex);
        const active = selected || hoveredGuide === entry.key || draggingGuide === entry.key;
        const position = Math.round(entry.stop.position * 100);
        return (
          <div key={`swatch-${entry.key}`} style={{ position: 'absolute', left: entry.swatch.x, top: entry.swatch.y, transform: 'translate(-50%, -50%)', zIndex: 22, pointerEvents: 'auto' }}>
            <button
              type="button"
              aria-label={`Color stop ${entry.stopIndex + 1} ${entry.stop.color}, ${position} percent`}
              title="Click to edit color · drag to move the stop"
              onPointerDown={handleGuidePointerDown(entry.stopIndex, entry.occurrence, entry.key, 'swatch')}
              onPointerEnter={() => setHoveredGuide(entry.key)}
              onPointerLeave={() => setHoveredGuide(current => (current === entry.key ? null : current))}
              style={{
                display: 'block',
                width: active ? 16 : 12,
                height: active ? 16 : 12,
                padding: 0,
                borderRadius: 4,
                background: entry.stop.color,
                border: `2px solid ${selected ? '#fff' : 'rgba(255,255,255,.8)'}`,
                boxShadow: selected ? `0 0 0 1.5px rgba(0,0,0,.7), 0 0 0 3.5px ${ACCENT}` : '0 0 0 1px rgba(0,0,0,.65), 0 1px 4px rgba(0,0,0,.5)',
                cursor: draggingGuide === entry.key ? 'grabbing' : 'pointer',
                transition: 'width 80ms ease, height 80ms ease',
              }}
            />
            {active && (
              <span style={{ position: 'absolute', right: 'calc(100% + 6px)', top: '50%', transform: 'translateY(-50%)', padding: '2px 5px', borderRadius: 3, background: 'rgba(20,20,28,.9)', color: INK, fontSize: 9, fontFamily: 'var(--font-display)', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                {`S${entry.stopIndex + 1} · ${position}%`}
              </span>
            )}
          </div>
        );
      })}

      {/* Floating mesh toolbar: everything about the grid is edited on the canvas. */}
      <div
        role="toolbar"
        aria-label="Mesh tools"
        onPointerDown={event => event.stopPropagation()}
        style={{
          // Sits just below the canvas (like a design tool's tool dock) so it never covers the gradient.
          position: 'absolute',
          left: '50%',
          top: height + 10,
          transform: 'translateX(-50%)',
          zIndex: 30,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          whiteSpace: 'nowrap',
          padding: 3,
          border: '1px solid var(--color-k-border)',
          borderRadius: 8,
          background: 'rgba(20,20,28,.88)',
          boxShadow: '0 6px 18px rgba(0,0,0,.4)',
          color: INK,
          pointerEvents: 'auto',
          userSelect: 'none',
          backdropFilter: 'blur(6px)',
        }}
      >
        <span role="radiogroup" aria-label="Mesh color source" style={{ display: 'inline-flex', gap: 1, padding: 1, borderRadius: 6, background: 'rgba(0,0,0,.25)' }}>
          {(['ramp', 'direct'] as const).map(mode => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={colorMode === mode}
              title={mode === 'ramp' ? 'Colors follow the gradient ramp from bottom to top' : 'Each point has its own color'}
              onClick={() => setMeshColorMode(mode)}
              style={{
                ...toolbarButtonStyle,
                background: colorMode === mode ? 'color-mix(in srgb, var(--color-k-accent-line) 22%, transparent)' : 'transparent',
                borderColor: colorMode === mode ? ACCENT : 'transparent',
                color: colorMode === mode ? 'var(--color-k-text)' : 'color-mix(in srgb, var(--color-k-text) 75%, transparent)',
              }}
            >
              {mode === 'ramp' ? 'Ramp' : 'Direct'}
            </button>
          ))}
        </span>
        <ToolbarDivider />
        <button
          type="button"
          aria-pressed={smooth}
          title={ja ? 'セルの継ぎ目を滑らかにし、折り返しても色が破綻しない補間' : 'Smooth across cells and stable when the mesh folds'}
          onClick={() => setGradient({ mesh: smooth ? { ...mesh, surface: undefined } : smoothStraightVertices({ ...mesh, surface: 'smooth' }) })}
          style={{
            ...toolbarButtonStyle,
            background: smooth ? 'color-mix(in srgb, var(--color-k-accent-line) 22%, transparent)' : 'transparent',
            borderColor: smooth ? ACCENT : 'transparent',
            color: smooth ? 'var(--color-k-text)' : 'color-mix(in srgb, var(--color-k-text) 75%, transparent)',
          }}
        >
          Smooth
        </button>
        <ToolbarDivider />
        <Stepper label="Rows" value={rows} onChange={next => setMeshGridSize(next, columns)} />
        <Stepper label="Cols" value={columns} onChange={next => setMeshGridSize(rows, next)} />
        <ToolbarDivider />
        <button type="button" title="Make every edge straight" onClick={straightenMeshHandles} style={toolbarButtonStyle}>Straighten</button>
        <button type="button" title="Reset the mesh to its default shape" onClick={() => { setPicker(null); resetMeshGradient(); }} style={toolbarButtonStyle}>Reset</button>
        {guideRepeatTruncated && (
          <span style={{ padding: '0 6px', fontSize: 9, color: 'color-mix(in srgb, var(--color-k-text) 60%, transparent)' }}>{`Guides: 1st of ${rampRepeat} cycles`}</span>
        )}
      </div>

      {picker && pickerAnchor && pickerColor && (
        <div
          onPointerDown={event => event.stopPropagation()}
          style={{ position: 'absolute', left: Math.max(4, Math.min(pickerAnchor.x + 14, width - 264)), top: Math.max(4, Math.min(pickerAnchor.y - 80, height - 330)), zIndex: 50, pointerEvents: 'auto' }}
        >
          <ColorPicker
            color={pickerColor}
            onClose={() => setPicker(null)}
            onChange={nextColor => {
              if (picker.kind === 'point') {
                setMeshPointColor(picker.index, nextColor);
                return;
              }
              const stops = useGradientStore.getState().gradient.stops;
              if (!stops[picker.index]) return;
              setGradient({ stops: stops.map((stop, index): ColorStop => (index === picker.index ? { ...stop, color: nextColor } : stop)) });
            }}
          />
        </div>
      )}
    </div>
  );
}
