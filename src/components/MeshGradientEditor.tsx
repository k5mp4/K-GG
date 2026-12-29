import { stabilizeMesh } from '../lib/meshGradientField';
import { GradientMarquee } from './GradientMarquee';
import { handleTheme, pointStyle } from './gradientHandles';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { getKeyframeEditTime, interpolateKeyframesWithLoop } from '../lib/loopKeyframes';
import { getTrackMode } from '../types/keyframe';
import { cloneEdgeHandles, legacyProjection, MESH_GRID_MAX, MESH_GRID_MIN, normalizeMeshGradientConfig, type GradientConfig, type MeshGradientConfig, type Vec2Tuple } from '../types/gradient';
import { useGradientStore } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import { applyMirrorT, applyRampRepeatT, getColorAtPosition } from '../lib/gradientRampUtils';
import {
  edgesAroundPoints,
  normalizedRampRepeat,
} from '../lib/meshCanvasEditing';
import { handleOwner, handlesAreLinked, moveMeshHandle, type MeshHandleRef } from '../lib/meshSurface';
import { transformMeshHandlePoint, type HandleTransformMode } from '../lib/handleTransform';
import { editMeshPoints } from '../lib/gradientLayout';
import { ColorPicker } from './ColorPicker';

type Props = {
  width: number;
  height: number;
  visible?: boolean;
  /** Scale of the canvas on screen, so handles keep their size. */
  zoom?: number;
};

/** Pointer travel (px) below which a press counts as a click instead of a drag. */
const CLICK_SLOP_PX = 3;
const INK = 'var(--color-k-text)';

type PickerTarget = { kind: 'point'; index: number };
type HandleModalHud = {
  mode: HandleTransformMode;
  pivot: { x: number; y: number };
  cursor?: [number, number];
  text: string;
};

function handleKey(ref: MeshHandleRef): string {
  return `${ref.orientation}-${ref.row}-${ref.col}-${ref.handleIndex}`;
}

function sameHandleRef(a: MeshHandleRef | null, b: MeshHandleRef | null): boolean {
  return Boolean(
    a && b && a.orientation === b.orientation && a.row === b.row && a.col === b.col && a.handleIndex === b.handleIndex,
  );
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return type !== 'range' && type !== 'checkbox' && type !== 'radio' && type !== 'button';
  }
  return false;
}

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

/** Listen on window until the pointer is released; coalesces moves to one update per frame. */
function trackPointer(onMove: (event: PointerEvent) => void, onEnd: (event: PointerEvent | null) => void): void {
  applicationCommands.setIsGradientAnchorDragging(true);
  let pending: PointerEvent | null = null;
  let rafId = 0;
  const flush = () => {
    rafId = 0;
    const next = pending;
    pending = null;
    if (next) onMove(next);
  };
  const handleMove = (event: PointerEvent) => {
    pending = event;
    if (!rafId) rafId = window.requestAnimationFrame(flush);
  };
  const handleUp = (event: PointerEvent | FocusEvent) => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (pending) {
      const last = pending;
      pending = null;
      onMove(last);
    }
    applicationCommands.setIsGradientAnchorDragging(false);
    window.removeEventListener('pointermove', handleMove);
    window.removeEventListener('pointerup', handleUp);
    window.removeEventListener('pointercancel', handleUp);
    window.removeEventListener('blur', handleUp);
    onEnd(event instanceof PointerEvent && event.type === 'pointerup' ? event : null);
  };
  window.addEventListener('pointermove', handleMove);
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
  } = useGradientStore(useShallow(state => ({
    gradient: state.gradient,
    keyframeTracks: state.keyframeTracks,
    animation: state.animation,
    currentTime: state.currentTime,
    selectedGradientAnchors: state.selectedGradientAnchors,
  })));
  const {
    setGradient,
    setMeshGridPoint,
    setMeshPointColor,
    setMeshGridSize,
    straightenMeshHandles,
    resetMeshGradient,
    setKeyframe,
    addKeyframe,
    setSelectedGradientAnchors,
  } = applicationCommands;
  const px = 1 / zoom;
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<number[]>(selectedGradientAnchors);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [hoveredTangent, setHoveredTangent] = useState<string | null>(null);
  const [selectedHandle, setSelectedHandle] = useState<MeshHandleRef | null>(null);
  const [handleModalHud, setHandleModalHud] = useState<HandleModalHud | null>(null);

  const pickerRef = useRef<PickerTarget | null>(picker);
  const selectedHandleRef = useRef<MeshHandleRef | null>(selectedHandle);
  const hoveredTangentRef = useRef<string | null>(hoveredTangent);
  const handleModalActiveRef = useRef<AbortController | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const mesh = useMemo(() => {
    const normalized = normalizeMeshGradientConfig(gradient.mesh);
    return visible ? stabilizeMesh(normalized) : normalized;
  }, [gradient.mesh, visible]);
  const colorMode = mesh.colorMode;

  const latestMeshRef = useRef({ mesh, width, height, visible });
  useEffect(() => {
    selectedRef.current = useGradientStore.getState().selectedGradientAnchors;
    pickerRef.current = picker;
    selectedHandleRef.current = selectedHandle;
    hoveredTangentRef.current = hoveredTangent;
    latestMeshRef.current = { mesh, width, height, visible };
  });

  useEffect(() => () => handleModalActiveRef.current?.abort(), []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    // A point picker only makes sense in direct mode (legacy presets).
    setPicker(current => {
      if (!current) return current;
      if (current.kind === 'point' && colorMode !== 'direct') return null;
      return current;
    });
  }, [colorMode]);

  useEffect(() => {
    if (!visible) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (handleModalActiveRef.current) return;
      if (isEditableElement(event.target)) return;
      if (event.key === 'Escape') {
        if (pickerRef.current) {
          setPicker(null);
          return;
        }
        if (selectedHandleRef.current) {
          setSelectedHandle(null);
          return;
        }
        if (useGradientStore.getState().selectedGradientAnchors.length > 0) setSelectedGradientAnchors([]);
        return;
      }
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const mode: HandleTransformMode | null =
        event.code === 'KeyG' ? 'grab' : event.code === 'KeyR' ? 'rotate' : event.code === 'KeyS' ? 'scale' : null;
      if (!mode) return;

      // Resolve target handle: explicitly selected handle, or hovered handle.
      let targetRef = selectedHandleRef.current;
      if (!targetRef && hoveredTangentRef.current) {
        const parts = hoveredTangentRef.current.split('-');
        if (parts.length === 4) {
          targetRef = {
            orientation: parts[0] as 'h' | 'v',
            row: Number(parts[1]),
            col: Number(parts[2]),
            handleIndex: Number(parts[3]) as 0 | 1,
          };
        }
      }
      if (!targetRef) return;

      const { mesh: baseMesh, width: w, height: h } = latestMeshRef.current;
      const table = targetRef.orientation === 'h' ? baseMesh.edgeHandles.horizontal : baseMesh.edgeHandles.vertical;
      const baseHandle = table[targetRef.row]?.[targetRef.col]?.[targetRef.handleIndex];
      if (!baseHandle) return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0 || w <= 0 || h <= 0) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      const { owner } = handleOwner(baseMesh, targetRef);
      const ownerUV = baseMesh.points[owner] ?? [0.5, 0.5];
      const aspect = w / h;
      const isSmooth = baseMesh.surface === 'smooth';
      const linked = isSmooth && handlesAreLinked(baseMesh, targetRef, aspect);
      const pivotCss = uvToCss(ownerUV, w, h);
      const pivotClientX = rect.left + ownerUV[0] * rect.width;
      const pivotClientY = rect.top + (1 - ownerUV[1]) * rect.height;

      let startClient: { x: number; y: number } | null = lastPointerRef.current ? { ...lastPointerRef.current } : null;
      let axisLock: 'x' | 'y' | null = null;
      let pendingEv: PointerEvent | null = null;
      let rafId = 0;

      const controller = new AbortController();
      handleModalActiveRef.current = controller;
      const options = { signal: controller.signal };
      applicationCommands.setIsGradientAnchorDragging(true);
      setHandleModalHud({
        mode,
        pivot: pivotCss,
        text: mode === 'grab' ? '0, 0' : mode === 'rotate' ? '0.0°' : '100%',
      });

      const applyHandlePosition = (pos: Vec2Tuple, ev: { altKey?: boolean; shiftKey?: boolean }) => {
        if (isSmooth) {
          const link = ev.altKey ? 'free' : ev.shiftKey && mode !== 'rotate' ? 'symmetric' : linked ? 'smooth' : 'free';
          const next = { ...baseMesh, edgeHandles: moveMeshHandle(baseMesh, targetRef, pos, link, aspect) };
          setGradient({ mesh: { ...next, ...legacyProjection(next) } });
        } else {
          const edgeHandles = cloneEdgeHandles(baseMesh.edgeHandles);
          const nextTable = targetRef.orientation === 'h' ? edgeHandles.horizontal : edgeHandles.vertical;
          nextTable[targetRef.row][targetRef.col][targetRef.handleIndex] = pos;
          const next = { ...baseMesh, edgeHandles };
          setGradient({
            mesh: stabilizeMesh({ ...next, ...legacyProjection(next) }, baseMesh, {
              orientation: targetRef.orientation,
              row: targetRef.row,
              col: targetRef.col,
            }),
          });
        }
      };

      const applyEvent = (ev: PointerEvent) => {
        if (!startClient) startClient = { x: ev.clientX, y: ev.clientY };
        const cursorSvg: [number, number] = [
          ((ev.clientX - rect.left) * w) / rect.width,
          ((ev.clientY - rect.top) * h) / rect.height,
        ];
        if (mode === 'grab') {
          const rawDx = (ev.clientX - startClient.x) / rect.width;
          const rawDy = -(ev.clientY - startClient.y) / rect.height;
          const dx = axisLock === 'y' ? 0 : rawDx;
          const dy = axisLock === 'x' ? 0 : rawDy;
          applyHandlePosition(transformMeshHandlePoint(ownerUV, baseHandle, aspect, 'grab', { dx, dy }), ev);
          setHandleModalHud({
            mode,
            pivot: pivotCss,
            cursor: cursorSvg,
            text: `${axisLock ? `${axisLock.toUpperCase()} ` : ''}${Math.round(dx * w)}, ${Math.round(dy * h)}`,
          });
          return;
        }
        const sdx = startClient.x - pivotClientX;
        const sdy = startClient.y - pivotClientY;
        const startRadius = Math.hypot(sdx, sdy);
        const cdx = ev.clientX - pivotClientX;
        const cdy = ev.clientY - pivotClientY;
        if (mode === 'rotate') {
          const raw =
            startRadius >= 12
              ? (Math.atan2(sdx * cdy - sdy * cdx, sdx * cdx + sdy * cdy) * 180) / Math.PI
              : (ev.clientX - startClient.x) * 0.5;
          const degrees = ev.shiftKey ? Math.round(raw / 15) * 15 : raw;
          applyHandlePosition(transformMeshHandlePoint(ownerUV, baseHandle, aspect, 'rotate', { degrees }), ev);
          setHandleModalHud({ mode, pivot: pivotCss, cursor: cursorSvg, text: `${degrees.toFixed(1)}°` });
          return;
        }
        const rawFactor =
          startRadius >= 12 ? Math.hypot(cdx, cdy) / startRadius : Math.exp((ev.clientX - startClient.x) / 120);
        const factor = Math.max(0.05, Math.min(4, rawFactor));
        applyHandlePosition(transformMeshHandlePoint(ownerUV, baseHandle, aspect, 'scale', { scale: factor }), ev);
        setHandleModalHud({ mode, pivot: pivotCss, cursor: cursorSvg, text: `${Math.round(factor * 100)}%` });
      };

      const flush = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (pendingEv) {
          const last = pendingEv;
          pendingEv = null;
          applyEvent(last);
        }
      };

      controller.signal.onabort = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        pendingEv = null;
        handleModalActiveRef.current = null;
        applicationCommands.setIsGradientAnchorDragging(false);
        setHandleModalHud(null);
      };

      const finish = (commit: boolean) => {
        if (commit) flush();
        else {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          pendingEv = null;
          setGradient({ mesh: baseMesh });
        }
        controller.abort();
      };

      window.addEventListener(
        'pointermove',
        ev => {
          pendingEv = ev;
          if (!rafId) {
            rafId = window.requestAnimationFrame(() => {
              rafId = 0;
              const next = pendingEv;
              pendingEv = null;
              if (next) applyEvent(next);
            });
          }
        },
        options,
      );
      window.addEventListener(
        'pointerdown',
        ev => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          if (ev.button === 0) finish(true);
          else if (ev.button === 2) finish(false);
        },
        { ...options, capture: true },
      );
      window.addEventListener(
        'contextmenu',
        ev => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
        },
        { ...options, capture: true },
      );
      window.addEventListener(
        'keydown',
        ev => {
          const key = ev.key.toLowerCase();
          if (ev.key === 'Escape') {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            finish(false);
            return;
          }
          if (ev.key === 'Enter') {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            finish(true);
            return;
          }
          if (mode === 'grab' && (key === 'x' || key === 'y') && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            axisLock = axisLock === key ? null : key;
            if (lastPointerRef.current) {
              applyEvent({
                clientX: lastPointerRef.current.x,
                clientY: lastPointerRef.current.y,
                shiftKey: ev.shiftKey,
                altKey: ev.altKey,
              } as PointerEvent);
            }
          }
        },
        { ...options, capture: true },
      );
      window.addEventListener('blur', () => finish(true), options);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [visible, setGradient, setSelectedGradientAnchors]);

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

  const edgeHandleUV = (orientation: 'h' | 'v', row: number, col: number, handleIndex: 0 | 1): Vec2Tuple => {
    const a = mesh.points[row * columns + col];
    const b = orientation === 'h' ? mesh.points[row * columns + col + 1] : mesh.points[(row + 1) * columns + col];
    const fallback = straightHandlesBetween(a, b);
    const table = orientation === 'h' ? mesh.edgeHandles.horizontal : mesh.edgeHandles.vertical;
    const edge = table[row]?.[col];
    return edge ? edge[handleIndex] ?? fallback[handleIndex] : fallback[handleIndex];
  };

  const getPointerUV = (
    event: { clientX: number; clientY: number },
    offset: Vec2Tuple = [0, 0],
    cachedRect?: DOMRect | null,
  ): Vec2Tuple => {
    const rect = cachedRect ?? containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return [0, 0];
    return [
      (event.clientX - rect.left - offset[0]) / rect.width,
      1 - (event.clientY - rect.top - offset[1]) / rect.height,
    ];
  };

  const offsetFromUV = (event: { clientX: number; clientY: number }, uv: Vec2Tuple, cachedRect?: DOMRect | null): Vec2Tuple => {
    const rect = cachedRect ?? containerRef.current?.getBoundingClientRect();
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
    setSelectedHandle(null);

    const dragRect = containerRef.current?.getBoundingClientRect() ?? null;
    const offset = offsetFromUV(event, effectivePoints[index], dragRect);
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
    const baseMesh = mesh;
    const anyKeyed = nextSelected.some(
      pointIndex => isTrackActive(`mesh.point.${pointIndex}.x`) || isTrackActive(`mesh.point.${pointIndex}.y`),
    );
    const primaryStart = effectivePoints[index];
    const startClient = { x: event.clientX, y: event.clientY };
    let moved = false;

    trackPointer(
      moveEvent => {
        if (!moved && Math.hypot(moveEvent.clientX - startClient.x, moveEvent.clientY - startClient.y) < CLICK_SLOP_PX) return;
        moved = true;
        const handleCenter = getPointerUV(moveEvent, offset, dragRect);
        const dx = handleCenter[0] - primaryStart[0];
        const dy = handleCenter[1] - primaryStart[1];
        if (!anyKeyed) {
          // Batch all selected points into a single store update per frame.
          const nextPoints = baseMesh.points.map((point, pointIndex): Vec2Tuple => {
            const start = startPoints.get(pointIndex);
            return start ? [start[0] + dx, start[1] + dy] : point;
          });
          if (baseMesh.surface === 'smooth') {
            setGradient({ mesh: editMeshPoints(baseMesh, nextPoints) });
          } else {
            const { corners, handles } = legacyProjection({
              points: nextPoints,
              edgeHandles: baseMesh.edgeHandles,
              rows: baseMesh.rows,
              columns: baseMesh.columns,
            });
            setGradient({ mesh: normalizeMeshGradientConfig({ ...baseMesh, points: nextPoints, corners, handles }) });
          }
          return;
        }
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

  /** Drag an edge control point — from its circle or from anywhere on its tangent line. */
  const handleEdgeHandlePointerDown = (orientation: 'h' | 'v', row: number, col: number, handleIndex: 0 | 1) => (event: React.PointerEvent<Element>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const dragRect = containerRef.current?.getBoundingClientRect() ?? null;
    const offset = offsetFromUV(event, edgeHandleUV(orientation, row, col, handleIndex), dragRect);
    const ref: MeshHandleRef = { orientation, row, col, handleIndex };
    setSelectedHandle(ref);
    const { owner } = handleOwner(mesh, ref);
    if (!selectedRef.current.includes(owner)) {
      selectedRef.current = [owner];
      setSelectedGradientAnchors([owner]);
    }
    const aspect = width / height;
    // A corner that was broken on purpose stays broken until Shift aligns it again.
    const linked = smooth && handlesAreLinked(mesh, ref, aspect);
    trackPointer(
      moveEvent => {
        if (smooth) {
          const link = moveEvent.altKey ? 'free' : moveEvent.shiftKey ? 'symmetric' : linked ? 'smooth' : 'free';
          const next = { ...mesh, edgeHandles: moveMeshHandle(mesh, ref, getPointerUV(moveEvent, offset, dragRect), link, aspect) };
          setGradient({ mesh: { ...next, ...legacyProjection(next) } });
          return;
        }
        const edgeHandles = cloneEdgeHandles(mesh.edgeHandles);
        const table = orientation === 'h' ? edgeHandles.horizontal : edgeHandles.vertical;
        table[row][col][handleIndex] = getPointerUV(moveEvent, offset, dragRect);
        const next = { ...mesh, edgeHandles };
        setGradient({ mesh: stabilizeMesh({ ...next, ...legacyProjection(next) }, mesh, { orientation, row, col }) });
      },
      () => {},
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

  const pickerAnchor = picker?.kind === 'point' ? pointCss[picker.index] : undefined;
  const pickerColor = picker?.kind === 'point' ? pointColorAt(gradient, mesh, picker.index) : undefined;

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0, width, height, pointerEvents: 'none', overflow: 'visible' }}>
      <svg style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }} width={width} height={height}>
        <GradientMarquee width={width} height={height} targets={[
          ...pointCss.map((p,index)=>({...p,index})),
          ...tangentEntries.map(entry=>({...entry.handle,index:entry.owner})),
        ]}/>
        {/* Grid edges: thin and subtle so the mesh structure stays legible without crowding the gradient. */}
        <g aria-hidden="true" data-mesh-grid>
          {edgePaths.map((d, index) => (
            <g key={`edge-${index}`}>
              <path d={d} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth={1.5 * px} />
              <path d={d} fill="none" stroke="rgba(255,255,255,.36)" strokeWidth={0.75 * px} />
            </g>
          ))}
        </g>

        {/* Tangent lines of the selected points' edges; the whole line can be dragged. */}
        {tangentEntries.map(entry => {
          const hovered = hoveredTangent === entry.key;
          const isSelectedHandle = sameHandleRef(selectedHandle, entry);
          return (
            <g key={`tangent-${entry.key}`}>
              <line x1={entry.anchor.x} y1={entry.anchor.y} x2={entry.handle.x} y2={entry.handle.y} stroke="rgba(0,0,0,.5)" strokeWidth={(hovered || isSelectedHandle ? 3.5 : 3) * px} pointerEvents="none" />
              <line x1={entry.anchor.x} y1={entry.anchor.y} x2={entry.handle.x} y2={entry.handle.y} stroke={isSelectedHandle ? 'var(--color-k-accent-line)' : 'white'} strokeWidth={(hovered || isSelectedHandle ? 2.5 : handleTheme.armWidth) * px} pointerEvents="none" />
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
                <title>Edge curve handle — drag to bend, or press G / R / S</title>
              </line>
            </g>
          );
        })}
        {handleModalHud?.cursor && handleModalHud.mode !== 'grab' && (
          <line
            x1={handleModalHud.pivot.x}
            y1={handleModalHud.pivot.y}
            x2={handleModalHud.cursor[0]}
            y2={handleModalHud.cursor[1]}
            stroke="rgba(255,255,255,.65)"
            strokeWidth={px}
            strokeDasharray={`${4 * px} ${4 * px}`}
            pointerEvents="none"
          />
        )}
        {handleModalHud && (
          <g transform={`translate(${handleModalHud.pivot.x} ${handleModalHud.pivot.y - 24 * px}) scale(${px})`}>
            <rect x="-38" y="-11" width="76" height="22" rx="4" fill="#151522dd" />
            <text textAnchor="middle" y="4" fill="white" fontSize="11">
              {handleModalHud.text}
            </text>
          </g>
        )}
      </svg>

      {tangentEntries.map(entry => {
        const isSelectedHandle = sameHandleRef(selectedHandle, entry);
        return (
          <div key={`handle-${entry.key}`} style={{ position: 'absolute', left: entry.handle.x, top: entry.handle.y, transform: `translate(-50%, -50%) scale(${px})`, pointerEvents: 'auto', zIndex: isSelectedHandle ? 22 : 19 }}>
            <div
              data-handle-key={handleKey(entry)}
              data-selected-handle={isSelectedHandle}
              title="Edge curve handle — drag to bend, or press G / R / S"
              onPointerDown={handleEdgeHandlePointerDown(entry.orientation, entry.row, entry.col, entry.handleIndex)}
              onPointerEnter={() => setHoveredTangent(entry.key)}
              onPointerLeave={() => setHoveredTangent(current => (current === entry.key ? null : current))}
              className="gradient-hit-area"
              style={isSelectedHandle ? { ...handleTheme.tip, boxShadow: '0 0 0 2px var(--color-k-accent-line)' } : handleTheme.tip}
            />
          </div>
        );
      })}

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
        <Stepper label="Rows" value={rows} onChange={next => setMeshGridSize(next, columns)} />
        <Stepper label="Cols" value={columns} onChange={next => setMeshGridSize(rows, next)} />
        <ToolbarDivider />
        <button type="button" title="Make every edge straight" onClick={straightenMeshHandles} style={toolbarButtonStyle}>Straighten</button>
        <button type="button" title="Reset the mesh to its default shape" onClick={() => { setPicker(null); resetMeshGradient(); }} style={toolbarButtonStyle}>Reset</button>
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
              setMeshPointColor(picker.index, nextColor);
            }}
          />
        </div>
      )}
    </div>
  );
}
