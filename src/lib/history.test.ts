import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HISTORY_DEBOUNCE_MS } from './constants';
import {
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
});
