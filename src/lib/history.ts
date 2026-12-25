import { normalizeNoiseDistortionConfig } from '../store/documentModel';
import { useGradientStore } from '../store/gradientStore';
import type { StoreSnapshot as PresetStoreSnapshot } from './presets';
import { MAX_HISTORY, HISTORY_DEBOUNCE_MS } from './constants';
import { debounce } from './debounce';

type StoreState = ReturnType<typeof useGradientStore.getState>;
type HistorySnapshot = Omit<
  PresetStoreSnapshot,
  'manualDistort' | 'postprocess' | 'keyframeTracks' | 'selectedStops' | 'effectPipeline'
> & {
  manualDistort: StoreState['manualDistort'];
  postprocess: StoreState['postprocess'];
  effectPipeline: StoreState['effectPipeline'];
  keyframeTracks: StoreState['keyframeTracks'];
  selectedStops: StoreState['selectedStops'];
};

/**
 * Undo/Redoと未保存判定の対象にする文書の項目。Presetへ保存する項目と揃える。
 * `selectedStops`は選択状態なので履歴には残すが、未保存判定には使わない。
 */
const DOCUMENT_KEYS = [
  'gradient',
  'noiseDistortion',
  'diffuse',
  'imageGradient',
  'colorRegions',
  'slitScan',
  'stretch',
  'animation',
  'normalMap',
  'clothGradient',
  'coneView',
  'seamless',
  'materialField',
  'texture',
  'distortChroma',
  'ice',
  'shapes',
  'aeEffects',
  'flowGradient',
  'datamosh',
  'manualDistort',
  'postprocess',
  'effectPipeline',
  'keyframeTracks',
] as const satisfies readonly (keyof HistorySnapshot & keyof StoreState)[];

type DocumentKey = typeof DOCUMENT_KEYS[number];

function extractSnapshot(s: StoreState): HistorySnapshot {
  const snapshot = { selectedStops: s.selectedStops } as HistorySnapshot;
  for (const key of DOCUMENT_KEYS) {
    (snapshot as Record<DocumentKey, unknown>)[key] = s[key];
  }
  return snapshot;
}

function hasDocumentChanged(state: StoreState, prev: StoreState): boolean {
  return DOCUMENT_KEYS.some(key => state[key] !== prev[key]) || state.selectedStops !== prev.selectedStops;
}

function isPlainObject(value: object): boolean {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * storeの値は不変更新なので通常は参照比較で足りる。Undo時の正規化で作り直された値だけ中身を比べる。
 * 正規化（角度の折り返しなど）で浮動小数の誤差が出るため、数値はごく小さな差を同じとみなす。
 */
function isSameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => isSameValue(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const aRecord = a as Record<string, unknown>;
  const bRecord = b as Record<string, unknown>;
  const aKeys = Object.keys(aRecord).filter(key => aRecord[key] !== undefined);
  const bKeys = Object.keys(bRecord).filter(key => bRecord[key] !== undefined);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(key => isSameValue(aRecord[key], bRecord[key]));
}

function isSameDocument(a: HistorySnapshot, b: HistorySnapshot): boolean {
  return DOCUMENT_KEYS.every(key => isSameValue(a[key], b[key]));
}

/** 状態スナップショットでは戻せない操作（Presetライブラリの削除・移動など）を、同じ履歴に積むための取り消し単位。 */
export type HistoryCommand = {
  undo: () => void | Promise<void>;
  redo: () => void | Promise<void>;
};

type HistoryEntry =
  | { kind: 'state'; snapshot: HistorySnapshot }
  | { kind: 'command'; command: HistoryCommand };

export type HistoryCheckpoint = { readonly snapshot: HistorySnapshot };

export type HistoryStatus = {
  canUndo: boolean;
  canRedo: boolean;
  isDirty: boolean;
};

class HistoryManager {
  private historyStack: HistoryEntry[] = [];
  private futureStack: HistoryEntry[] = [];
  /** 非同期のコマンドが入れ替わって実行されないよう、順番に実行する。 */
  private commandQueue: Promise<void> = Promise.resolve();
  private applyingSnapshot = false;
  private pendingPrev: HistorySnapshot | null = null;
  private schedulePush: ReturnType<typeof debounce>;
  /** 保存済み（またはPreset読込直後）の文書。未保存判定は、履歴の位置ではなく現在の文書との比較で行う。 */
  private cleanSnapshot: HistorySnapshot = extractSnapshot(useGradientStore.getState());
  private listeners = new Set<() => void>();
  private statusCache: HistoryStatus = { canUndo: false, canRedo: false, isDirty: false };

  constructor() {
    this.schedulePush = debounce(() => {
      this.flushPending();
      this.notify();
    }, HISTORY_DEBOUNCE_MS);

    // モジュールロード時にサブスクライブ
    useGradientStore.subscribe((state, prev) => {
      if (this.applyingSnapshot) return;

      // Separate consecutive canvas gestures, even with no pause between them.
      if (state.isGradientAnchorDragging !== prev.isGradientAnchorDragging) {
        this.flushPending();
        this.notify();
      }
      if (!hasDocumentChanged(state, prev)) return;

      // バッチ先頭の「変更前」スナップショットを保持する。新しい編集が始まった時点で
      // Redoの分岐は無効になるので、デバウンスを待たずに消す。
      if (!this.pendingPrev) {
        this.pendingPrev = extractSnapshot(prev);
        this.futureStack.length = 0;
        this.notify();
      }

      if (!state.isGradientAnchorDragging) this.schedulePush();
    });
  }

  /** デバウンス待ちの変更を1つの履歴として確定する。Redoの分岐は編集開始時に消してある。 */
  private flushPending(): void {
    if (!this.pendingPrev) return;
    this.schedulePush.cancel();
    this.pushHistory({ kind: 'state', snapshot: this.pendingPrev });
    this.pendingPrev = null;
  }

  private notify(): void {
    const nextCanUndo = this.canUndo();
    const nextCanRedo = this.canRedo();
    const nextIsDirty = this.isDirty();
    if (
      this.statusCache.canUndo === nextCanUndo &&
      this.statusCache.canRedo === nextCanRedo &&
      this.statusCache.isDirty === nextIsDirty
    ) {
      return;
    }
    this.statusCache = { canUndo: nextCanUndo, canRedo: nextCanRedo, isDirty: nextIsDirty };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private pushHistory(entry: HistoryEntry): void {
    this.historyStack.push(entry);
    if (this.historyStack.length > MAX_HISTORY) {
      this.historyStack.shift();
    }
  }

  private runCommand(task: () => void | Promise<void>): void {
    this.commandQueue = this.commandQueue.then(task).catch(error => {
      console.error('Failed to apply an undo/redo command:', error);
    });
  }

  /** 実行済みの操作を履歴へ積む。デバウンス待ちの状態変更は、この操作より前の履歴として先に確定する。 */
  record(command: HistoryCommand): void {
    this.flushPending();
    this.futureStack.length = 0;
    this.pushHistory({ kind: 'command', command });
    this.notify();
  }

  /** 保存処理の開始時に、保存する文書を記録する。保存時点へUndoで戻れるよう、確定前の編集をここで区切る。 */
  captureCheckpoint(): HistoryCheckpoint {
    this.flushPending();
    this.notify();
    return { snapshot: extractSnapshot(useGradientStore.getState()) };
  }

  /**
   * 文書を「保存済み / プリセット読み込み直後」としてマークする。
   * `checkpoint`を渡すと、その時点の文書を保存済みとする（保存中に加えた編集は未保存のまま残る）。
   */
  markClean(checkpoint?: HistoryCheckpoint): void {
    this.flushPending();
    this.cleanSnapshot = checkpoint?.snapshot ?? extractSnapshot(useGradientStore.getState());
    this.notify();
  }

  /** テスト用。履歴を空にする。 */
  reset(): void {
    this.schedulePush.cancel();
    this.pendingPrev = null;
    this.historyStack.length = 0;
    this.futureStack.length = 0;
    this.cleanSnapshot = extractSnapshot(useGradientStore.getState());
    this.commandQueue = Promise.resolve();
    this.notify();
  }

  private applySnapshot(snap: HistorySnapshot): void {
    this.applyingSnapshot = true;
    useGradientStore.setState({
      gradient: snap.gradient,
      noiseDistortion: normalizeNoiseDistortionConfig(snap.noiseDistortion),
      diffuse: snap.diffuse,
      imageGradient: snap.imageGradient,
      slitScan: snap.slitScan,
      animation: snap.animation,
      normalMap: snap.normalMap,
      seamless: snap.seamless ?? useGradientStore.getState().seamless,
      materialField: snap.materialField ?? useGradientStore.getState().materialField,
      texture: snap.texture ?? useGradientStore.getState().texture,
      distortChroma: snap.distortChroma ?? useGradientStore.getState().distortChroma,
      ice: snap.ice ?? useGradientStore.getState().ice,
      shapes: snap.shapes ?? useGradientStore.getState().shapes,
      aeEffects: snap.aeEffects ?? useGradientStore.getState().aeEffects,
      manualDistort: snap.manualDistort ?? useGradientStore.getState().manualDistort,
      postprocess: snap.postprocess ?? useGradientStore.getState().postprocess,
      keyframeTracks: snap.keyframeTracks ?? useGradientStore.getState().keyframeTracks,
      stretch: snap.stretch ?? useGradientStore.getState().stretch,
      clothGradient: snap.clothGradient ?? useGradientStore.getState().clothGradient,
      coneView: snap.coneView ?? useGradientStore.getState().coneView,
      flowGradient: snap.flowGradient ?? useGradientStore.getState().flowGradient,
      datamosh: snap.datamosh ?? useGradientStore.getState().datamosh,
      effectPipeline: snap.effectPipeline ?? useGradientStore.getState().effectPipeline,
      selectedStops: snap.selectedStops ?? [],
    });
    this.applyingSnapshot = false;
  }

  undo(): void {
    // pending 中（デバウンス待ち）なら、まず現在の状態を future に保存してから、
    // 溜まっていた「変更前」の状態を適用する
    if (this.pendingPrev) {
      this.schedulePush.cancel();
      const current = extractSnapshot(useGradientStore.getState());
      this.futureStack.push({ kind: 'state', snapshot: current });
      const prev = this.pendingPrev;
      this.pendingPrev = null;
      this.applySnapshot(prev);
      this.notify();
      return;
    }
    const entry = this.historyStack.pop();
    if (!entry) return;
    if (entry.kind === 'command') {
      this.futureStack.push(entry);
      this.runCommand(entry.command.undo);
      this.notify();
      return;
    }
    const current = extractSnapshot(useGradientStore.getState());
    this.futureStack.push({ kind: 'state', snapshot: current });
    this.applySnapshot(entry.snapshot);
    this.notify();
  }

  redo(): void {
    // 確定前の編集がある間はRedoの分岐が無いので何もしない（編集開始時にfutureStackを消している）。
    if (this.pendingPrev) return;
    const entry = this.futureStack.pop();
    if (!entry) return;
    if (entry.kind === 'command') {
      this.pushHistory(entry);
      this.runCommand(entry.command.redo);
      this.notify();
      return;
    }
    const current = extractSnapshot(useGradientStore.getState());
    this.pushHistory({ kind: 'state', snapshot: current });
    this.applySnapshot(entry.snapshot);
    this.notify();
  }

  canUndo(): boolean {
    return this.historyStack.length > 0 || this.pendingPrev !== null;
  }

  canRedo(): boolean {
    return this.futureStack.length > 0;
  }

  isDirty(): boolean {
    return this.pendingPrev !== null || !isSameDocument(extractSnapshot(useGradientStore.getState()), this.cleanSnapshot);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  getStatus(): HistoryStatus {
    return this.statusCache;
  }
}

const historyManager = new HistoryManager();

// 後方互換エクスポート (App.tsx の import 変更不要)
export const undo = () => historyManager.undo();
export const redo = () => historyManager.redo();
export const canUndo = () => historyManager.canUndo();
export const canRedo = () => historyManager.canRedo();
export const isDocumentDirty = () => historyManager.isDirty();
export const markDocumentClean = (checkpoint?: HistoryCheckpoint) => historyManager.markClean(checkpoint);
export const captureHistoryCheckpoint = () => historyManager.captureCheckpoint();
export const subscribeHistory = (listener: () => void) => historyManager.subscribe(listener);
export const getHistoryStatus = () => historyManager.getStatus();
export const recordHistoryCommand = (command: HistoryCommand) => historyManager.record(command);
export const resetHistoryForTest = () => historyManager.reset();
