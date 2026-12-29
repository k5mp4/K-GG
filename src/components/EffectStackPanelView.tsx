import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EffectStackKind } from '../types/distortion';
import './PostprocessStackPanel.css';
import {
  getEffectStackSettlingOffset,
  getEffectStackTargetIndex,
  type EffectStackDragState,
} from '../lib/effectStackDrag';
import { Toggle } from './Toggle';
import { Collapsible } from './Collapsible';
import { Icon } from './Icon';
import { EffectStackIcon } from './EffectStackIcon';
import { EffectStackRailFlyout, type RailFlyoutAnchor } from './EffectStackRailFlyout';
import { useLanguage } from '../i18n/LanguageProvider';
import { EFFECT_STACK_TRANSITION_DURATION_MS } from '../lib/effectStackTransition';
import type { EffectStackActions, EffectStackLayerView, EffectStackView } from '../features/effectStack/effectStackView';
import { EFFECT_STACK_LABELS, effectDescriptionKey } from '../features/effectStack/effectStackLabels';
import { EFFECT_STACK_GENRES, isBasicEffectStackKind } from '../features/effectStack/effectStackGenres';
import { setEffectStackGenreClosed, useClosedEffectStackGenres } from '../features/effectStack/effectStackGenreFolds';

const ROW_HEIGHT = 38;
const DRAG_SETTLE_MS = 150;
/** Rows slide to a keyboard-moved order (Alt+Up/Down) over this time. */
const KEYBOARD_MOVE_MS = 160;
/** How long a committed drag waits for the moved order before it gives up. */
const DRAG_COMMIT_TIMEOUT_MS = 1000;
/** Pointer travel that turns a press on a genre row into a drag. */
const PLACE_DRAG_THRESHOLD = 4;
/** How far into the genres a row is dragged before releasing it removes it. */
const REMOVE_MARGIN = 12;

type DragState = Omit<EffectStackDragState, 'kind' | 'phase'> & {
  kind: EffectStackKind;
  pointerId: number;
  /** `committed`: the move was requested and rows hold their settled positions until the new order arrives. */
  phase: EffectStackDragState['phase'] | 'committed';
  /** Over the genres: releasing the row returns it to its genre. */
  removing: boolean;
  x: number;
  y: number;
};

/** A layer dragged out of its genre. `targetIndex` is null while it is not over the apply order. */
type PlaceDrag = { kind: EffectStackKind; targetIndex: number | null; x: number; y: number };

type RowTransitionPhase = 'idle' | 'from' | 'animate';

type ViewProps = {
  view: EffectStackView;
  actions: EffectStackActions;
  /**
   * `column` fills the workspace Layers column, `rail` is its collapsed icon rail
   * and `window` fills a native Effect Stack window.
   */
  variant?: 'column' | 'rail' | 'window';
  /** Collapses the Layers column to its icon rail. */
  onCollapse?: () => void;
  /** Expands the icon rail back to the Layers column. */
  onExpand?: () => void;
  /** Shows the pop-out button when the stack can open in its own window. */
  onPopOut?: () => void;
  /** Select without opening an editor while reordering. */
  onDragSelect?: (kind: EffectStackKind) => void;
};

/** The Effect Stack panel, rendered from a serializable view and driven by actions. */
export function EffectStackPanelView({
  view,
  actions,
  variant = 'column',
  onCollapse,
  onExpand,
  onPopOut,
  onDragSelect,
}: ViewProps) {
  const { t } = useLanguage();
  /** The layers in the apply order. The ones that are not placed are off, so they are left out of it. */
  const stack = useMemo(() => view.layers.filter(layer => layer.placed), [view.layers]);
  const genres = useMemo(() => EFFECT_STACK_GENRES.map(genre => ({
    ...genre,
    layers: genre.kinds.flatMap(kind => view.layers.filter(layer => layer.kind === kind && !layer.placed)),
  })), [view.layers]);
  const closedGenres = useClosedEffectStackGenres();
  // The rail has no headings to open a genre with, so it always shows every icon.
  const isGenreOpen = (id: (typeof genres)[number]['id']) => variant === 'rail' || !closedGenres.includes(id);
  /** The layers from top to bottom as listed, which the arrow keys follow. */
  const listed = [...stack, ...genres.flatMap(genre => isGenreOpen(genre.id) ? genre.layers : [])];
  const orderKey = useMemo(() => stack.map(layer => layer.kind).join(','), [stack]);
  const draggingRef = useRef<DragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState<DragState | null>(null);
  const [placing, setPlacing] = useState<PlaceDrag | null>(null);
  /** The click that ends a drag from a genre must not also select the row. */
  const suppressClickRef = useRef(false);
  const genresRef = useRef<HTMLDivElement | null>(null);
  const [rowTransitionPhase, setRowTransitionPhase] = useState<RowTransitionPhase>('idle');
  const [activeKind, setActiveKind] = useState<EffectStackKind | null>(null);
  /** The rail icon that is stretched into its detail card (hover or keyboard focus). */
  const [flyout, setFlyout] = useState<{ kind: EffectStackKind; element: HTMLElement } | null>(null);
  const selectButtonsRef = useRef(new Map<EffectStackKind, HTMLButtonElement>());
  /** A row moved from the keyboard keeps focus once the new order arrives. */
  const pendingFocusRef = useRef<EffectStackKind | null>(null);
  const rowsRef = useRef<HTMLDivElement | null>(null);
  /**
   * Where each row was drawn (px from the list top) when an Alt+Up/Down move started, so the rows
   * slide from there once the new order arrives. Measured rather than derived from the old order,
   * so a move pressed while the previous one is still sliding continues from the current positions.
   */
  const keyboardMoveFromRef = useRef<Map<EffectStackKind, number> | null>(null);
  const [keyboardMoveFrom, setKeyboardMoveFrom] = useState<Map<EffectStackKind, number> | null>(null);
  const keyboardMoveTimerRef = useRef<number | null>(null);
  /** Layers that just moved between the apply order and a genre play a short enter animation. */
  const prevPlacedRef = useRef<Map<EffectStackKind, boolean> | null>(null);
  const [enteringKinds, setEnteringKinds] = useState<ReadonlySet<EffectStackKind>>(() => new Set());
  const enteringTimerRef = useRef<number | null>(null);
  const placedKey = useMemo(() => view.layers.map(layer => `${layer.kind}:${layer.placed ? 1 : 0}`).join(','), [view.layers]);

  const clearSettleTimer = () => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  const actionsRef = useRef(actions);
  useLayoutEffect(() => {
    actionsRef.current = actions;
  });

  useEffect(() => () => {
    dragCleanupRef.current?.();
    clearSettleTimer();
    document.body.style.cursor = '';
    // Switching between the column and the rail remounts the panel. A drag that was released but
    // is still settling would otherwise be dropped, so its move is committed right away.
    const settling = draggingRef.current;
    if (settling?.phase === 'settling') actionsRef.current.move(settling.kind, settling.targetIndex);
  }, []);

  // A randomized order first renders at the previous positions ('from'),
  // then animates to the new ones on the next frame.
  useLayoutEffect(() => {
    setRowTransitionPhase(view.randomizing ? 'from' : 'idle');
  }, [view.randomizing]);

  useEffect(() => {
    if (rowTransitionPhase !== 'from') return;
    const frameId = window.requestAnimationFrame(() => setRowTransitionPhase('animate'));
    return () => window.cancelAnimationFrame(frameId);
  }, [rowTransitionPhase]);

  // A committed drag ends when the moved order arrives (before paint, so rows
  // never show the new order with the drag offsets still applied).
  useLayoutEffect(() => {
    if (draggingRef.current?.phase !== 'committed') return;
    clearSettleTimer();
    draggingRef.current = null;
    setDragging(null);
  }, [orderKey]);

  // A keyboard move renders the new order at the old positions ('from'), then slides
  // to the new ones like a drag that settles.
  useLayoutEffect(() => {
    const previous = keyboardMoveFromRef.current;
    if (!previous) return;
    keyboardMoveFromRef.current = null;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setKeyboardMoveFrom(previous);
    setRowTransitionPhase('from');
    if (keyboardMoveTimerRef.current !== null) window.clearTimeout(keyboardMoveTimerRef.current);
    keyboardMoveTimerRef.current = window.setTimeout(() => {
      keyboardMoveTimerRef.current = null;
      setKeyboardMoveFrom(null);
      setRowTransitionPhase(phase => (phase === 'animate' ? 'idle' : phase));
    }, KEYBOARD_MOVE_MS + 50);
  }, [orderKey]);

  useEffect(() => () => {
    if (keyboardMoveTimerRef.current !== null) window.clearTimeout(keyboardMoveTimerRef.current);
    if (enteringTimerRef.current !== null) window.clearTimeout(enteringTimerRef.current);
  }, []);

  useLayoutEffect(() => {
    const nextPlaced = new Map(view.layers.map(layer => [layer.kind, layer.placed]));
    const prevPlaced = prevPlacedRef.current;
    prevPlacedRef.current = nextPlaced;
    if (!prevPlaced) return;
    const changed = new Set<EffectStackKind>();
    for (const [kind, placed] of nextPlaced) {
      if (prevPlaced.get(kind) !== placed) changed.add(kind);
    }
    if (changed.size === 0) return;
    setEnteringKinds(changed);
    if (enteringTimerRef.current !== null) window.clearTimeout(enteringTimerRef.current);
    enteringTimerRef.current = window.setTimeout(() => {
      enteringTimerRef.current = null;
      setEnteringKinds(new Set());
    }, 240);
  }, [placedKey, view.layers]);

  useLayoutEffect(() => {
    const kind = pendingFocusRef.current;
    if (!kind) return;
    pendingFocusRef.current = null;
    // A layer removed into a closed genre has no row to focus.
    const button = selectButtonsRef.current.get(kind) ?? selectButtonsRef.current.values().next().value;
    if (button && document.activeElement !== button) button.focus();
  }, [orderKey]);

  const cancelDrag = () => {
    dragCleanupRef.current?.();
    dragCleanupRef.current = null;
    clearSettleTimer();
    draggingRef.current = null;
    setDragging(null);
    document.body.style.cursor = '';
  };

  const commitDrag = (drag: DragState) => {
    const committed: DragState = { ...drag, phase: 'committed' };
    draggingRef.current = committed;
    setDragging(committed);
    document.body.style.cursor = '';
    actions.move(drag.kind, drag.targetIndex);
    // The order normally arrives synchronously (inline) or within a frame
    // (native window); release the rows if it never does.
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      if (draggingRef.current?.phase === 'committed') {
        draggingRef.current = null;
        setDragging(null);
      }
    }, DRAG_COMMIT_TIMEOUT_MS);
  };

  const finishDrag = () => {
    const current = draggingRef.current;
    if (!current || current.phase !== 'dragging') return;
    dragCleanupRef.current?.();
    dragCleanupRef.current = null;

    if (current.removing) {
      cancelDrag();
      actions.remove(current.kind);
      return;
    }
    if (current.targetIndex === current.fromIndex) {
      cancelDrag();
      return;
    }

    const settling: DragState = {
      ...current,
      phase: 'settling',
      deltaY: getEffectStackSettlingOffset(current.fromIndex, current.targetIndex, ROW_HEIGHT),
    };
    draggingRef.current = settling;
    setDragging(settling);
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      const settled = draggingRef.current;
      if (!settled || settled.phase !== 'settling') return;
      commitDrag(settled);
    }, DRAG_SETTLE_MS);
  };

  const startDrag = (e: React.PointerEvent, kind: EffectStackKind, fromIndex: number) => {
    if (e.button !== 0) return;
    cancelDrag();
    e.preventDefault();
    e.stopPropagation();
    if (onDragSelect) onDragSelect(kind);
    else actions.select(kind, false);
    const startY = e.clientY;
    const captureTarget = e.currentTarget as HTMLElement;
    document.body.style.cursor = 'grabbing';
    const initialDrag: DragState = { kind, fromIndex, targetIndex: fromIndex, deltaY: 0, phase: 'dragging', pointerId: e.pointerId, removing: false, x: e.clientX, y: e.clientY };
    setDragging(initialDrag);
    draggingRef.current = initialDrag;
    e.currentTarget.setPointerCapture?.(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId || draggingRef.current?.phase !== 'dragging') return;
      const deltaY = ev.clientY - startY;
      const targetIndex = getEffectStackTargetIndex(fromIndex, deltaY, ROW_HEIGHT, stack.length);
      const genresTop = genresRef.current?.getBoundingClientRect().top ?? Infinity;
      const removing = !isBasicEffectStackKind(kind) && ev.clientY > genresTop + REMOVE_MARGIN;
      const nextDrag: DragState = { kind, fromIndex, targetIndex, deltaY, phase: 'dragging', pointerId: e.pointerId, removing, x: ev.clientX, y: ev.clientY };
      draggingRef.current = nextDrag;
      setDragging(nextDrag);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      finishDrag();
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      cancelDrag();
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if (captureTarget.hasPointerCapture?.(e.pointerId)) {
        captureTarget.releasePointerCapture?.(e.pointerId);
      }
    };
    dragCleanupRef.current = cleanup;

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const addLayer = (kind: EffectStackKind, targetIndex: number) => {
    if (onDragSelect) onDragSelect(kind);
    else actions.select(kind, false);
    actions.move(kind, targetIndex);
  };

  /** Drags a layer out of its genre; dropping it on the apply order adds it there. */
  const startPlaceDrag = (e: React.PointerEvent, kind: EffectStackKind) => {
    if (e.button !== 0 || e.altKey || view.randomizing) return;
    cancelDrag();
    const { pointerId, clientX: startX, clientY: startY } = e;
    let current: PlaceDrag | null = null;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!current) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < PLACE_DRAG_THRESHOLD) return;
        document.body.style.cursor = 'grabbing';
        setFlyout(null);
        actions.prefetch(kind);
      }
      const genresBox = genresRef.current?.getBoundingClientRect();
      const listTop = rowsRef.current?.getBoundingClientRect().top;
      const overOrder = genresBox && listTop !== undefined
        && ev.clientY < genresBox.top && ev.clientX >= genresBox.left && ev.clientX <= genresBox.right;
      current = {
        kind,
        targetIndex: overOrder ? Math.max(0, Math.min(stack.length, Math.floor((ev.clientY - listTop) / ROW_HEIGHT))) : null,
        x: ev.clientX,
        y: ev.clientY,
      };
      setPlacing(current);
    };
    const end = () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      document.body.style.cursor = '';
      setPlacing(null);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dropped = current;
      end();
      if (!dropped) return;
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
      if (dropped.targetIndex !== null) addLayer(kind, dropped.targetIndex);
    };
    const onCancel = (ev: PointerEvent) => { if (ev.pointerId === pointerId) end(); };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !current) return;
      ev.stopPropagation();
      end();
    };
    dragCleanupRef.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKeyDown, true);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKeyDown, true);
  };

  const previousPlacedOrder = view.previousOrder.filter(kind => stack.some(layer => layer.kind === kind));

  const rowTransform = (kind: EffectStackKind, index: number) => {
    if (placing) return `translate3d(0, ${placing.targetIndex !== null && index >= placing.targetIndex ? ROW_HEIGHT : 0}px, 0)`;
    if (kind === dragging?.kind) {
      // Over the genres the row waits in the last place, while a label follows the pointer.
      const lastPlace = (stack.length - 1 - dragging.fromIndex) * ROW_HEIGHT;
      return `translate3d(0, ${dragging.removing ? lastPlace : dragging.deltaY}px, 0)`;
    }
    if (dragging && dragging.targetIndex > dragging.fromIndex && index > dragging.fromIndex && index <= dragging.targetIndex) {
      return `translate3d(0, -${ROW_HEIGHT}px, 0)`;
    }
    if (dragging && dragging.targetIndex < dragging.fromIndex && index < dragging.fromIndex && index >= dragging.targetIndex) {
      return `translate3d(0, ${ROW_HEIGHT}px, 0)`;
    }
    if (!dragging && rowTransitionPhase === 'from') {
      const drawnTop = keyboardMoveFrom?.get(kind);
      if (drawnTop !== undefined) return `translate3d(0, ${drawnTop - index * ROW_HEIGHT}px, 0)`;
      const previousIndex = keyboardMoveFrom ? -1 : previousPlacedOrder.indexOf(kind);
      if (previousIndex >= 0) return `translate3d(0, ${(previousIndex - index) * ROW_HEIGHT}px, 0)`;
    }
    return 'translate3d(0, 0, 0)';
  };

  const rowTransitionDuration = (isDragging: boolean) => {
    if (placing) return `${DRAG_SETTLE_MS}ms`;
    if (rowTransitionPhase === 'from') return '0ms';
    if (view.randomizing) return `${EFFECT_STACK_TRANSITION_DURATION_MS}ms`;
    if (keyboardMoveFrom) return `${KEYBOARD_MOVE_MS}ms`;
    if (!dragging || dragging.phase === 'committed') return '0ms';
    return dragging.phase === 'dragging' && isDragging ? '0ms' : `${DRAG_SETTLE_MS}ms`;
  };

  const measureDrawnRowTops = () => {
    const list = rowsRef.current;
    const tops = new Map<EffectStackKind, number>();
    if (!list) return tops;
    const listTop = list.getBoundingClientRect().top;
    for (const [kind, button] of selectButtonsRef.current) {
      const row = button.closest<HTMLElement>('.effect-stack-row');
      if (row) tops.set(kind, row.getBoundingClientRect().top - listTop);
    }
    return tops;
  };

  // Roving focus: one row is in the Tab order, the arrow keys move between rows.
  const rovingKind = (activeKind && listed.some(layer => layer.kind === activeKind))
    ? activeKind
    : (listed.some(layer => layer.kind === view.selectedKind) ? view.selectedKind : listed[0]?.kind) ?? null;

  const handleRowKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, kind: EffectStackKind) => {
    const index = listed.findIndex(layer => layer.kind === kind);
    const last = listed.length - 1;
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      if (index >= stack.length) return;
      const targetIndex = event.key === 'ArrowUp' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= stack.length || view.randomizing) return;
      pendingFocusRef.current = kind;
      keyboardMoveFromRef.current = measureDrawnRowTops();
      actions.move(kind, targetIndex);
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Delete' && index < stack.length && !isBasicEffectStackKind(kind)) {
      event.preventDefault();
      event.stopPropagation();
      pendingFocusRef.current = kind;
      actions.remove(kind);
      return;
    }
    const targetIndex = event.key === 'ArrowUp' ? index - 1
      : event.key === 'ArrowDown' ? index + 1
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : null;
    if (targetIndex === null) return;
    event.preventDefault();
    const target = listed[Math.max(0, Math.min(last, targetIndex))];
    if (!target || target.kind === kind) return;
    setActiveKind(target.kind);
    // Moving through the list selects without leaving it, like a drag selection.
    if (onDragSelect) onDragSelect(target.kind);
    else actions.select(target.kind, false);
    selectButtonsRef.current.get(target.kind)?.focus();
  };

  const handleLayerToggleClickCapture = (event: React.MouseEvent<HTMLDivElement>, kind: EffectStackKind) => {
    if (!event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    actions.select(kind, true);
  };

  const flyoutLayer = variant === 'rail' && flyout && !dragging && !placing && flyout.element.isConnected
    ? view.layers.find(layer => layer.kind === flyout.kind)
    : undefined;
  let railFlyoutAnchor: RailFlyoutAnchor | null = null;
  if (flyout && flyoutLayer) {
    const box = flyout.element.getBoundingClientRect();
    railFlyoutAnchor = {
      kind: flyoutLayer.kind,
      enabled: flyoutLayer.enabled,
      selected: view.selectedKind === flyoutLayer.kind,
      statusKey: flyoutLayer.status.labelKey,
      statusClassName: flyoutLayer.status.className,
      rect: { left: box.left, top: box.top, width: box.width, height: box.height },
    };
  }

  /** One layer, at `index` of the apply order or, when it is not placed, of its genre. */
  const renderRow = (layer: EffectStackLayerView, index: number) => {
    const { placed } = layer;
    const top = index * ROW_HEIGHT;
    const transform = placed ? rowTransform(layer.kind, index) : undefined;
    const selected = view.selectedKind === layer.kind;
    const isDragging = dragging?.kind === layer.kind || placing?.kind === layer.kind;
    if (variant === 'rail') {
      const name = EFFECT_STACK_LABELS[layer.kind];
      const status = t(layer.status.labelKey);
      return (
        <button
          key={layer.kind}
          type="button"
          className="effect-stack-rail-row"
          data-selected={selected ? 'true' : 'false'}
          data-enabled={layer.enabled ? 'true' : 'false'}
          data-dragging={isDragging ? 'true' : 'false'}
          data-placed={placed ? 'true' : 'false'}
          data-entering={enteringKinds.has(layer.kind) ? 'true' : undefined}
          style={{
            top,
            transform,
            transitionDuration: rowTransitionDuration(isDragging),
          }}
          aria-current={selected ? 'true' : undefined}
          aria-label={`${name}: ${status}`}
          aria-description={`${t(effectDescriptionKey(layer.kind))} ${t(placed ? 'stack.railHint' : 'stack.railGenreHint')}`}
          // Press selects and starts a drag; a press without movement is a plain selection.
          onPointerDown={(event) => {
            setFlyout(null);
            if (!placed) startPlaceDrag(event, layer.kind);
            else if (!event.altKey) startDrag(event, layer.kind, index);
          }}
          // Keyboard activation (detail 0) and Alt-click solo arrive as clicks.
          onClick={(event) => { if (!placed || event.detail === 0 || event.altKey) actions.select(layer.kind, event.altKey); }}
          onPointerEnter={(event) => {
            if (!layer.enabled) actions.prefetch(layer.kind);
            if (!draggingRef.current && !placing) setFlyout({ kind: layer.kind, element: event.currentTarget });
          }}
          onPointerLeave={() => setFlyout(current => (current?.kind === layer.kind ? null : current))}
          onFocus={(event) => {
            if (!layer.enabled) actions.prefetch(layer.kind);
            if (event.currentTarget.matches(':focus-visible')) setFlyout({ kind: layer.kind, element: event.currentTarget });
          }}
          onBlur={() => setFlyout(current => (current?.kind === layer.kind ? null : current))}
        >
          <EffectStackIcon kind={layer.kind} active={layer.enabled} />
          <span aria-hidden="true" className="effect-stack-rail-row__dot" />
        </button>
      );
    }
    const name = EFFECT_STACK_LABELS[layer.kind];
    const focusable = rovingKind === layer.kind;
    return (
      <div
        key={layer.kind}
        role="listitem"
        data-icon-host=""
        className="effect-stack-row"
        data-selected={selected ? 'true' : 'false'}
        data-enabled={layer.enabled ? 'true' : 'false'}
        data-dragging={isDragging ? 'true' : 'false'}
        data-placed={placed ? 'true' : 'false'}
        data-entering={enteringKinds.has(layer.kind) ? 'true' : undefined}
        style={{
          top,
          transform,
          transitionDuration: rowTransitionDuration(isDragging),
        }}
        onPointerDown={placed ? undefined : event => startPlaceDrag(event, layer.kind)}
        onClick={(event) => actions.select(layer.kind, event.altKey)}
        onPointerEnter={() => {
          // Start a cold shader compile before the toggle click lands.
          if (!layer.enabled) actions.prefetch(layer.kind);
        }}
        onFocusCapture={() => {
          setActiveKind(layer.kind);
          if (!layer.enabled) actions.prefetch(layer.kind);
        }}
      >
        {!placed ? (
          <span className="effect-stack-row__icon">
            <EffectStackIcon kind={layer.kind} active={layer.enabled} />
          </span>
        ) : (
          <button
            type="button"
            // Pointer-only; the keyboard reorders with Alt+Up/Down on the layer name.
            tabIndex={-1}
            className="effect-stack-row__drag-handle"
            aria-label={t('stack.drag', { effect: name })}
            title={t('stack.drag', { effect: name })}
            onPointerDown={(e) => startDrag(e, layer.kind, index)}
            onClick={onDragSelect ? event => event.stopPropagation() : undefined}
          >
            <EffectStackIcon kind={layer.kind} active={layer.enabled} />
            <span aria-hidden="true" className="effect-stack-row__grip">
              <Icon name="gripVertical" className="text-[14px]" animated={false} />
            </span>
          </button>
        )}
        <button
          type="button"
          ref={element => {
            if (element) selectButtonsRef.current.set(layer.kind, element);
            else selectButtonsRef.current.delete(layer.kind);
          }}
          className="effect-stack-row__select"
          tabIndex={focusable ? 0 : -1}
          aria-current={selected ? 'true' : undefined}
          aria-keyshortcuts={`ArrowUp ArrowDown Home End${placed ? ' Alt+ArrowUp Alt+ArrowDown' : ''}${placed && !isBasicEffectStackKind(layer.kind) ? ' Delete' : ''}`}
          title={t(placed ? 'stack.rowHint' : 'stack.genreRowHint')}
          onKeyDown={(event) => handleRowKeyDown(event, layer.kind)}
        >
          <span className="effect-stack-row__title">{name}</span>
          {/* Off and Applied are shown by the switch; only other states get a status word, beside the name. */}
          {layer.status.notice && (
            <span className={`effect-stack-row__status ${layer.status.className}`} title={t(layer.status.labelKey)}>{t(layer.status.labelKey)}</span>
          )}
        </button>
        {placed ? (
          <>
            <div className="effect-stack-row__actions" onPointerDown={(event) => event.stopPropagation()}>
              <button
                type="button"
                className="effect-stack-row__action"
                tabIndex={focusable ? 0 : -1}
                aria-label={t('stack.soloLayer', { effect: name })}
                title={t('stack.soloLayer', { effect: name })}
                onClick={(event) => {
                  event.stopPropagation();
                  actions.select(layer.kind, true);
                }}
              >
                {t('stack.solo')}
              </button>
              {!isBasicEffectStackKind(layer.kind) && (
                <button
                  type="button"
                  className="effect-stack-row__action"
                  tabIndex={focusable ? 0 : -1}
                  aria-label={t('stack.remove', { effect: name })}
                  title={t('stack.remove', { effect: name })}
                  onClick={(event) => {
                    event.stopPropagation();
                    pendingFocusRef.current = layer.kind;
                    actions.remove(layer.kind);
                  }}
                >
                  <Icon name="close" animated={false} />
                </button>
              )}
            </div>
            <div
              className="shrink-0"
              onClick={(event) => event.stopPropagation()}
              onClickCapture={(event) => handleLayerToggleClickCapture(event, layer.kind)}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <Toggle
                variant="switch"
                size="xs"
                tabIndex={focusable ? 0 : -1}
                ariaLabel={t('stack.enableLayer', { effect: name })}
                checked={layer.enabled}
                onChange={(enabled) => actions.toggle(layer.kind, enabled)}
              />
            </div>
          </>
        ) : (
          <button
            type="button"
            className="effect-stack-row__add"
            tabIndex={focusable ? 0 : -1}
            aria-label={t('stack.add', { effect: name })}
            title={t('stack.add', { effect: name })}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              pendingFocusRef.current = layer.kind;
              addLayer(layer.kind, stack.length);
            }}
          >
            <Icon name="add" animated={false} />
          </button>
        )}
      </div>
    );
  };

  const ghost = placing ?? (dragging?.removing ? dragging : null);

  const headerButtonClass ='rounded px-1 text-[12px] leading-none text-k-strong/55 transition-colors hover:bg-k-text/10 hover:text-k-accent-text focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge';

  return (
    <div
      data-effect-stack-panel
      data-variant={variant}
      // The header stays fixed and the rows scroll inside the column or window.
      className={`flex w-full min-w-0 flex-col bg-k-bg ${variant === 'window' ? 'h-screen' : 'h-full'}`}
    >
      {variant === 'rail' ? (
      <div className="flex h-8 shrink-0 items-center justify-center border-b border-k-border">
        {onExpand && (
          <button
            type="button"
            className="flex h-7 w-8 items-center justify-center p-0 text-k-strong/70 transition-colors hover:bg-k-text/10 hover:text-k-accent-text focus:outline-none focus-visible:ring-2 focus-visible:ring-k-edge"
            title={t('stack.expandColumn')}
            aria-label={t('stack.expandColumn')}
            onClick={onExpand}
          >
            <Icon name="chevronRight" className="text-[14px]" />
          </button>
        )}
      </div>
      ) : (
      <div className="flex h-8 shrink-0 items-center justify-between gap-1.5 border-b border-k-border px-2">
        <span className="min-w-0 truncate font-display text-[11px] font-bold uppercase tracking-wider text-k-strong/90">{t('effect.stack')}</span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            className={`${headerButtonClass} disabled:cursor-wait disabled:opacity-35`}
            title={t('stack.shuffleOrderHint')}
            aria-label={t('stack.shuffleOrder')}
            disabled={view.randomizing}
            onClick={actions.randomize}
          >
            <Icon name="shuffle" className="text-[12px]" />
          </button>
          {onPopOut && (
            <button
              type="button"
              className={headerButtonClass}
              title={t('stack.popOut')}
              aria-label={t('stack.popOut')}
              onClick={onPopOut}
            >
              <Icon name="window" className="text-[12px]" />
            </button>
          )}
          {onCollapse && (
            <button
              type="button"
              className={headerButtonClass}
              title={t('stack.collapseToRail')}
              aria-label={t('stack.collapseToRail')}
              onClick={onCollapse}
            >
              <Icon name="chevronLeft" className="text-[12px]" />
            </button>
          )}
        </div>
      </div>
      )}
      <div
        id="kgg-effect-stack-content"
        data-drop-target={placing && placing.targetIndex !== null ? 'true' : undefined}
        className="effect-stack-order scrollbar-thin"
        // The rail's detail card is placed from the icon's box, so scrolling closes it.
        onScroll={flyout ? () => setFlyout(null) : undefined}
      >
        {variant !== 'rail' && <h3 className="effect-stack-heading" aria-hidden="true">{t('stack.order')}</h3>}
        <div
          ref={rowsRef}
          className="effect-stack-list relative"
          style={{ height: (stack.length + (placing && placing.targetIndex !== null ? 1 : 0)) * ROW_HEIGHT }}
          // The rail rows are plain buttons, so only the column exposes a list.
          role={variant === 'rail' ? undefined : 'list'}
          aria-label={variant === 'rail' ? undefined : t('stack.listLabel')}
        >
          {stack.map(renderRow)}
        </div>
      </div>
      <div
        ref={genresRef}
        data-effect-stack-genres
        data-drop-target={dragging?.removing ? 'true' : undefined}
        role="group"
        aria-label={t('stack.genres')}
        className="effect-stack-genres scrollbar-thin"
        onScroll={flyout ? () => setFlyout(null) : undefined}
        onClickCapture={(event) => { if (suppressClickRef.current) event.stopPropagation(); }}
      >
        {genres.map(genre => {
          const open = isGenreOpen(genre.id);
          if (variant === 'rail' && genre.layers.length === 0) return null;
          return (
            <section key={genre.id} data-effect-stack-genre={genre.id} className="effect-stack-genre">
              {variant !== 'rail' && (
                <h3>
                  <button
                    type="button"
                    className="effect-stack-heading effect-stack-genre__toggle"
                    aria-expanded={open}
                    onClick={() => setEffectStackGenreClosed(genre.id, open)}
                  >
                    <Icon name="chevronRight" className={`text-[12px] transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} animated={false} />
                    <span className="min-w-0 flex-1 truncate">{t(genre.labelKey)}</span>
                    <span aria-hidden="true" className="tabular-nums">{genre.layers.length}</span>
                  </button>
                </h3>
              )}
              <Collapsible isOpen={open && genre.layers.length > 0} duration={0.22} unmountOnClose>
                <div
                  className="effect-stack-list relative"
                  style={{ height: genre.layers.length * ROW_HEIGHT }}
                  role={variant === 'rail' ? 'group' : 'list'}
                  aria-label={t(genre.labelKey)}
                >
                  {genre.layers.map(renderRow)}
                </div>
              </Collapsible>
            </section>
          );
        })}
      </div>
      {view.imageGradientEnabled && variant !== 'rail' && (
        <div className="shrink-0 border-t border-k-border px-2 py-1.5 text-[11px] text-amber-300">
          Image Gradient: geometry-resampling layers are protected
        </div>
      )}
      {ghost && createPortal(
        <div aria-hidden="true" data-effect-stack-ghost={ghost.kind} className="effect-stack-ghost" style={{ left: ghost.x, top: ghost.y }}>
          <EffectStackIcon kind={ghost.kind} />
          {EFFECT_STACK_LABELS[ghost.kind]}
        </div>,
        document.body,
      )}
      {railFlyoutAnchor && <EffectStackRailFlyout key={railFlyoutAnchor.kind} anchor={railFlyoutAnchor} />}
    </div>
  );
}
