import type { AnimationEasing } from '../types/animation';
import type { ColorStop } from '../types/gradient';
import type { Preset, StoreSnapshot } from '../lib/presetModel';
import type { PresetExportScope, PresetFolder, PresetLibrary } from '../lib/presetLibrary';
import type { UserColorPalette } from '../lib/colorPalettes';
import type { ExportSessionToken } from '../lib/renderBridge';
import type { AeFrameTiming } from '../lib/aeEffectsRuntime';
import type { AeEffectsService } from './aeEffects';

export type MaybePromise<T> = T | Promise<T>;
export type ExportDirectoryHandle = FileSystemDirectoryHandle | string;

export type AeStatus =
  | 'ok'
  | 'not-running'
  | 'save-failed'
  | 'jsx-failed'
  | 'composition-unavailable'
  | 'unsupported'
  | 'error';

export type AeSaveDirStatus = {
  mode: 'auto' | 'custom';
  path: string | null;
  name: string | null;
};

export type AeVideoImportOptions = {
  /** 保存済みExportをAEが直接参照する場合に使う検証済み入力パス。 */
  inputPath?: string;
  /** inputPathをAE用フォルダーへ再コピーせず、そのまま読み込む。 */
  reuseSource?: boolean;
};

export type AeRuntime = 'browser-bridge' | 'tauri-native';

/** FFmpegで生成するネイティブ動画形式。Rust側`NativeVideoFormat::id`と一致させる。 */
export type NativeVideoFormat = 'mov' | 'mp4' | 'gif' | 'webm';
export type MovCodec = 'h264' | 'prores' | 'qtrle';

export type NativeVideoArtifact = {
  kind: 'native-path';
  path: string;
  format: NativeVideoFormat;
  mimeType: 'video/quicktime' | 'video/mp4' | 'image/gif' | 'video/webm';
  release(): Promise<void>;
};

export interface AfterEffectsService {
  runtime: AeRuntime;
  isPlatformSupported(): Promise<boolean>;
  isAvailable(): Promise<boolean>;
  ping(): Promise<AeStatus>;
  getSaveDir(): Promise<AeSaveDirStatus>;
  chooseSaveDir(): Promise<AeSaveDirStatus>;
  clearSaveDir(): Promise<AeSaveDirStatus>;
  importImage(blob: Blob, name?: string): Promise<AeStatus>;
  importVideo(
    source: Blob | NativeVideoArtifact,
    ext?: 'mov' | 'mp4',
    name?: string,
    options?: AeVideoImportOptions,
  ): Promise<AeStatus>;
}
export const MP4_QUALITY_PRESETS = [
  { value: 'high', label: 'High', crf: 18, description: '画質優先' },
  { value: 'balanced', label: 'Balanced', crf: 22, description: 'バランス' },
  { value: 'small', label: 'Small', crf: 27, description: 'サイズ優先' },
] as const;
export type Mp4QualityPreset = (typeof MP4_QUALITY_PRESETS)[number]['value'];
/** GIFの最大ファイルサイズ（MB、1MB = 1,000,000 bytes）。範囲はRust側の検証と揃える。 */
export const GIF_MAX_FILE_MB = { default: 15, min: 1, max: 1000 } as const;
export type ExportStage = 'preparing' | 'rendering' | 'encoding' | 'saving';

/**
 * 2Dの書き出しフレームを別の表示面へ合成するためのコールバック。
 * 3D表示モードでは、renderBridgeが2Dフレームを生成した後に
 * 選択中の表示アダプターがCanvasTextureとしてマッピングし、返されたsequenceを
 * キャプチャ直前の整合性検証に使用する。
 */
export type VideoExportFrameRenderer = (options: {
  session: ExportSessionToken;
  time: number;
  normalizedTime: number;
  /** Frame time for After Effects effects, which run before the frame is mapped. */
  aeTiming: AeFrameTiming;
}) => MaybePromise<number>;

export interface PresetRepository {
  loadPresetLibrary(): MaybePromise<PresetLibrary>;
  savePreset(name: string, state: StoreSnapshot, folderId: string | null, thumbnail?: string): MaybePromise<Preset>;
  deletePreset(id: string): MaybePromise<void>;
  movePreset(id: string, folderId: string | null): MaybePromise<void>;
  /** 読み直したライブラリへ変換を適用して保存する。複数Presetの一括移動・削除と、その取り消しに使う。 */
  updatePresetLibrary(update: (library: PresetLibrary) => PresetLibrary): MaybePromise<void>;
  createFolder(name: string, parentId: string | null): MaybePromise<PresetFolder>;
  renameFolder(id: string, name: string): MaybePromise<void>;
  moveFolder(id: string, parentId: string | null): MaybePromise<void>;
  deleteFolder(id: string): MaybePromise<void>;
  exportPresetPackage(scope: PresetExportScope): MaybePromise<void>;
  importPresetPackage(file: File, targetFolderId: string | null): Promise<void>;
}

export interface ColorPaletteRepository {
  loadUserColorPalettes(): MaybePromise<UserColorPalette[]>;
  saveUserColorPalette(name: string, stops: ColorStop[]): MaybePromise<UserColorPalette>;
  deleteUserColorPalette(id: string): MaybePromise<void>;
  mergeUserColorPalettes(palettes: UserColorPalette[] | undefined): MaybePromise<void>;
}

export interface ExportService {
  sanitizeStem(name: string): string;
  canUseDirectoryPicker(): boolean;
  pickDirectory(): Promise<ExportDirectoryHandle | null>;
  createDirectory(
    dirHandle: ExportDirectoryHandle,
    dirname: string,
  ): Promise<ExportDirectoryHandle>;
  saveBlobToDir(
    blob: Blob,
    filename: string,
    dirHandle: ExportDirectoryHandle | null,
  ): Promise<boolean>;
  saveNativeVideoArtifact?(
    artifact: NativeVideoArtifact,
    filename: string,
    dirHandle: ExportDirectoryHandle | null,
  ): Promise<string | null>;
  canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob>;
  savePNG(
    canvas: HTMLCanvasElement,
    stem: string,
    dirHandle?: ExportDirectoryHandle | null,
  ): Promise<boolean>;
  saveJPG(
    canvas: HTMLCanvasElement,
    quality: number,
    stem: string,
    dirHandle?: ExportDirectoryHandle | null,
  ): Promise<boolean>;
  saveWebP(
    canvas: HTMLCanvasElement,
    quality: number,
    stem: string,
    dirHandle?: ExportDirectoryHandle | null,
  ): Promise<boolean>;
}

export type VideoExportConfig = {
  canvas: HTMLCanvasElement;
  renderFrame?: VideoExportFrameRenderer;
  fps: 24 | 30 | 60;
  duration: number;
  speed: number;
  easing?: AnimationEasing;
  mp4Quality?: Mp4QualityPreset;
  movCodec?: MovCodec;
  /** MP4をGPUエンコーダー（NVENC/QSV/AMF/VideoToolbox）で書き出す。利用不可・失敗時はCPUへ戻る。 */
  useGpu?: boolean;
  /** GIFをこのサイズ未満に収める。超えた場合は解像度を下げて再エンコードする。 */
  gifMaxFileMb?: number;
  signal?: AbortSignal;
  onProgress?: (p: number) => void;
  onStage?: (stage: ExportStage) => void;
};

export type NativeFfmpegStatus = {
  platform: 'windows' | 'macos' | 'unknown';
  supported: boolean;
  available: boolean;
  source: 'app-data-folder' | 'system-path' | null;
  path: string | null;
  version: string | null;
  error: string | null;
  warning: string | null;
  folderPath: string | null;
  ffprobePath: string | null;
  ffprobeVersion: string | null;
  /** 検出したFFmpegで書き出せる形式。未報告の場合はMOV・MP4のみとみなす。 */
  videoFormats?: NativeVideoFormat[];
  /** MOVで使用できるコーデック。未報告の旧バックエンドではqtrleのみ。 */
  movCodecs?: MovCodec[];
  /** MP4書き出しに使えるGPUエンコーダー名（テストエンコード成功時のみ）。未検出・未報告はnull。 */
  gpuEncoder?: string | null;
};

export interface VideoExportService {
  exportNativeVideo(format: NativeVideoFormat, config: VideoExportConfig): Promise<NativeVideoArtifact>;
  exportFrameZip(config: VideoExportConfig): Promise<Blob>;
  nativeFfmpegSupported?(): boolean;
  getNativeFfmpegStatus?(): Promise<NativeFfmpegStatus>;
  openNativeFfmpegFolder?(): Promise<void>;
  openFfmpegBuildsPage?(): Promise<void>;
}

export interface AppAdapters {
  presetRepository: PresetRepository;
  colorPaletteRepository: ColorPaletteRepository;
  exportService: ExportService;
  videoExportService: VideoExportService;
  afterEffectsService: AfterEffectsService;
  /** After Effects effect plugins; `afterEffectsService` talks to the application. */
  aeEffectsService: AeEffectsService;
}
