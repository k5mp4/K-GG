import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HISTORY_DEBOUNCE_MS } from './constants';
import {
  captureHistoryCheckpoint,
  canRedo,
  canUndo,
  getHistoryStatus,
  isDocumentDirty,
  markDocumentClean,
  recordHistoryCommand,
  redo,
  resetHistoryForTest,
  subscribeHistory,
  undo,
} from './history';
import { useGradientStore } from '../store/gradientStore';

const settle = async () => { await vi.advanceTimersByTimeAsync(0); };

describe('history commands', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useGradientStore.setState(useGradientStore.getInitialState(), true);
    resetHistoryForTest();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('groups paused mesh drags and separates consecutive handle edits', () => {
    const store = useGradientStore.getState();
    store.setGradient({ gradientType: 'mesh' });
    const tip = () => useGradientStore.getState().gradient.mesh!.edgeHandles.horizontal[1][0][0];
    const original = tip();
    store.setIsGradientAnchorDragging(true);
    store.setMeshEdgeHandle('h', 1, 0, 0, [0.2, 0.4]);
    vi.advanceTimersByTime(HISTORY_DEBOUNCE_MS * 2);
    store.setMeshEdgeHandle('h', 1, 0, 0, [0.2, 0.3]);
    store.setIsGradientAnchorDragging(false);
    store.setIsGradientAnchorDragging(true);
    store.setMeshEdgeHandle('h', 1, 0, 0, [0.2, 0.6]);
    store.setIsGradientAnchorDragging(false);
    undo();
    expect(tip()).toEqual([0.2, 0.3]);
    undo();
    expect(tip()).toEqual(original);
    redo();
    redo();
    expect(tip()).toEqual([0.2, 0.6]);
  });

  it('undoes and redoes a recorded command', async () => {
    const calls: string[] = [];
    recordHistoryCommand({ undo: () => { calls.push('undo'); }, redo: () => { calls.push('redo'); } });
    expect(canUndo()).toBe(true);

    undo();
    await settle();
    expect(canRedo()).toBe(true);
    redo();
    await settle();

    expect(calls).toEqual(['undo', 'redo']);
    expect(canRedo()).toBe(false);
  });

  it('keeps commands and state edits in the order they happened', async () => {
    const calls: string[] = [];
    const initialDuration = useGradientStore.getState().animation.duration;
    useGradientStore.getState().setAnimation({ ...useGradientStore.getState().animation, duration: initialDuration + 3 });
    recordHistoryCommand({ undo: () => { calls.push('undo'); }, redo: () => { calls.push('redo'); } });

    undo();
    await settle();
    expect(calls).toEqual(['undo']);
    expect(useGradientStore.getState().animation.duration).toBe(initialDuration + 3);

    undo();
    expect(useGradientStore.getState().animation.duration).toBe(initialDuration);

    redo();
    expect(useGradientStore.getState().animation.duration).toBe(initialDuration + 3);
    redo();
    await settle();
    expect(calls).toEqual(['undo', 'redo']);
  });

  it('clears redo entries when a new command is recorded', async () => {
    recordHistoryCommand({ undo: () => undefined, redo: () => undefined });
    undo();
    await settle();
    expect(canRedo()).toBe(true);

    recordHistoryCommand({ undo: () => undefined, redo: () => undefined });
    expect(canRedo()).toBe(false);
  });

  it('runs asynchronous commands one at a time in the order they were requested', async () => {
    const calls: string[] = [];
    const slow = (label: string, ms: number) => () => new Promise<void>(resolve => {
      setTimeout(() => { calls.push(label); resolve(); }, ms);
    });
    recordHistoryCommand({ undo: slow('first', 50), redo: () => undefined });
    recordHistoryCommand({ undo: slow('second', 10), redo: () => undefined });

    undo();
    undo();
    await vi.advanceTimersByTimeAsync(HISTORY_DEBOUNCE_MS);

    expect(calls).toEqual(['second', 'first']);
  });

  it('tracks dirty status and notifies subscribers across edits, undo/redo, and markDocumentClean', async () => {
    const notifications: Array<ReturnType<typeof getHistoryStatus>> = [];
    const unsubscribe = subscribeHistory(() => {
      notifications.push(getHistoryStatus());
    });

    try {
      expect(isDocumentDirty()).toBe(false);
      expect(getHistoryStatus()).toEqual({ canUndo: false, canRedo: false, isDirty: false });

      const initialDuration = useGradientStore.getState().animation.duration;
      useGradientStore.getState().setAnimation({ ...useGradientStore.getState().animation, duration: initialDuration + 2 });
      expect(isDocumentDirty()).toBe(true);
      expect(getHistoryStatus()).toEqual({ canUndo: true, canRedo: false, isDirty: true });

      undo();
      expect(isDocumentDirty()).toBe(false);
      expect(getHistoryStatus()).toEqual({ canUndo: false, canRedo: true, isDirty: false });

      redo();
      expect(isDocumentDirty()).toBe(true);
      expect(getHistoryStatus()).toEqual({ canUndo: true, canRedo: false, isDirty: true });

      markDocumentClean();
      expect(isDocumentDirty()).toBe(false);
      expect(getHistoryStatus()).toEqual({ canUndo: true, canRedo: false, isDirty: false });

      undo();
      expect(isDocumentDirty()).toBe(true);
      redo();
      expect(isDocumentDirty()).toBe(false);

      expect(notifications.length).toBeGreaterThanOrEqual(5);
    } finally {
      unsubscribe();
    }
  });
  it('stays dirty when a new edit replaces the redo branch that held the saved state', async () => {
    const base = useGradientStore.getState().animation.duration;
    const setDuration = (value: number) => useGradientStore.getState().setAnimation({ ...useGradientStore.getState().animation, duration: value });

    setDuration(base + 1);
    await vi.advanceTimersByTimeAsync(HISTORY_DEBOUNCE_MS);
    markDocumentClean();
    expect(isDocumentDirty()).toBe(false);

    undo();
    setDuration(base + 5);
    await vi.advanceTimersByTimeAsync(HISTORY_DEBOUNCE_MS);

    expect(isDocumentDirty()).toBe(true);
    expect(getHistoryStatus().isDirty).toBe(true);
  });

  it('drops the redo branch as soon as a new edit starts, before the debounce settles', async () => {
    const base = useGradientStore.getState().animation.duration;
    const setDuration = (value: number) => useGradientStore.getState().setAnimation({ ...useGradientStore.getState().animation, duration: value });

    setDuration(base + 1);
    await vi.advanceTimersByTimeAsync(HISTORY_DEBOUNCE_MS);
    undo();
    expect(canRedo()).toBe(true);

    setDuration(base + 2);
    expect(canRedo()).toBe(false);
    redo();
    expect(useGradientStore.getState().animation.duration).toBe(base + 2);

    undo();
    expect(useGradientStore.getState().animation.duration).toBe(base);
    redo();
    expect(useGradientStore.getState().animation.duration).toBe(base + 2);
    expect(canRedo()).toBe(false);

    await vi.advanceTimersByTimeAsync(HISTORY_DEBOUNCE_MS);
    undo();
    expect(useGradientStore.getState().animation.duration).toBe(base);
  });

  it('keeps edits made while saving as unsaved changes', async () => {
    const base = useGradientStore.getState().animation.duration;
    const setDuration = (value: number) => useGradientStore.getState().setAnimation({ ...useGradientStore.getState().animation, duration: value });

    setDuration(base + 1);
    const checkpoint = captureHistoryCheckpoint();
    setDuration(base + 2);
    markDocumentClean(checkpoint);
    expect(isDocumentDirty()).toBe(true);

    undo();
    expect(useGradientStore.getState().animation.duration).toBe(base + 1);
    expect(isDocumentDirty()).toBe(false);
  });

  it('does not mark the document dirty for preset library commands', async () => {
    recordHistoryCommand({ undo: () => undefined, redo: () => undefined });
    expect(isDocumentDirty()).toBe(false);
    undo();
    await settle();
    expect(isDocumentDirty()).toBe(false);
  });

  it('undoes Effect Stack order and SANDBOX module edits and marks them unsaved', () => {
    const initial = useGradientStore.getState();
    useGradientStore.setState({
      stretch: { ...initial.stretch },
      datamosh: { ...initial.datamosh },
      flowGradient: { ...initial.flowGradient },
      clothGradient: { ...initial.clothGradient },
      coneView: { ...initial.coneView },
      effectPipeline: { ...initial.effectPipeline },
    });
    expect(isDocumentDirty()).toBe(true);
    expect(canUndo()).toBe(true);

    undo();
    const restored = useGradientStore.getState();
    expect(restored.stretch).toBe(initial.stretch);
    expect(restored.datamosh).toBe(initial.datamosh);
    expect(restored.flowGradient).toBe(initial.flowGradient);
    expect(restored.clothGradient).toBe(initial.clothGradient);
    expect(restored.coneView).toBe(initial.coneView);
    expect(restored.effectPipeline).toBe(initial.effectPipeline);
    expect(isDocumentDirty()).toBe(false);
  });

  it('treats returning to the saved values as clean', async () => {
    const base = useGradientStore.getState().animation.duration;
    const setDuration = (value: number) => useGradientStore.getState().setAnimation({ ...useGradientStore.getState().animation, duration: value });

    setDuration(base + 1);
    await vi.advanceTimersByTimeAsync(HISTORY_DEBOUNCE_MS);
    setDuration(base);
    await vi.advanceTimersByTimeAsync(HISTORY_DEBOUNCE_MS);
    expect(isDocumentDirty()).toBe(false);
  });
});
