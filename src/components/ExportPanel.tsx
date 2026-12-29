import { useState, useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Toggle } from './Toggle';
import { CustomSelect } from './CustomSelect';
import { InputDrum, InputNumber } from 'tweeq';
import { useGradientStore } from '../store/gradientStore';
import { useRecorder } from '../hooks/useRecorder';
import {
  exportFrameZip,
  exportNativeVideo,
  nativeFfmpegSupported,
  openNativeFfmpegFolder,
  saveNativeVideoArtifact,
} from '../lib/exportVideo';
import {
  downloadPNG, downloadJPG, downloadWebP,
  sanitizeStem, saveBlobToDir, canvasToPngBlob,
  canUseDirectoryPicker, pickDirectory,
} from '../lib/export';
import { exportSlits } from '../lib/exportSlits';
import {
  aePing, aeImportImage, aeImportVideo, aeBridgeAvailable, aePlatformSupported as checkAePlatformSupported, aeRuntime,
  aeGetSaveDir, aeChooseSaveDir, aeClearSaveDir,
} from '../lib/aftereffectsExport';
import { GIF_MAX_FILE_MB, MP4_QUALITY_PRESETS } from '../adapters';
import type {
  ExportDirectoryHandle,
  ExportStage,
  Mp4QualityPreset,
  MovCodec,
  NativeFfmpegStatus,
  NativeVideoArtifact,
  NativeVideoFormat,
  VideoExportFrameRenderer,
} from '../adapters';
import type { AeSaveDirStatus, AeStatus } from '../lib/aftereffectsExport';
import {
  shouldRetryAeVideoFromNativeArtifact,
  shouldReuseExportVideoPath,
  type AeVideoSendMode,
} from '../lib/afterEffectsVideoDestination';
import { renderBridge } from '../lib/renderBridge';
import { exportDisplayProgress, exportProgressPercent, exportStageLabel } from '../lib/exportProgress';
import { completeVideoExport } from '../lib/videoExportLifecycle';
import { createAeStatusController } from '../lib/aeStatusController';
import { useLanguage } from '../i18n/LanguageProvider';
import { DesignAppSendPanel } from './DesignAppSendPanel';
import { SpoutOutputPanel } from './SpoutOutputPanel';
import {
  FRAME_ZIP_FORMAT,
  MOV_CODECS,
  availableMovCodecs,
  IMAGE_EXPORT_FORMATS,
  LOSSY_IMAGE_QUALITY,
  REQUIRED_NATIVE_VIDEO_FORMATS,
  availableNativeVideoFormats,
  gpuEncoderLabel,
  isNativeVideoFormat,
  nativeVideoFileName,
  nativeVideoFormatDefinition,
  type ImageExportFormat,
  type VideoExportFormat,
} from '../lib/videoExportFormats';

type ExportJob = VideoExportFormat | 'slits' | null;
type AeVideoExt = 'mov' | 'mp4';

function aeVideoExt(format: NativeVideoFormat): AeVideoExt | null {
  return nativeVideoFormatDefinition(format).afterEffectsCompatible ? format as AeVideoExt : null;
}

async function releaseVideoArtifact(artifact: NativeVideoArtifact): Promise<void> {
  let lastError: unknown;
  for (const delayMs of [0, 100, 500]) {
    if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
    try {
      await artifact.release();
      return;
    } catch (error) {
      lastError = error;
    }
  }
  console.warn('Native video workspace cleanup failed after retries:', lastError);
  throw lastError;
}

type Props = {
  onExportProgress?: (progress: number | null) => void;
  onExportStage?: (stage: ExportStage) => void;
  onResizeCanvas?: (w: number, h: number) => void;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  previewCanvasRef?: RefObject<HTMLCanvasElement | null>;
  exportFrameRendererRef?: MutableRefObject<VideoExportFrameRenderer | null>;
  ffmpegStatus: NativeFfmpegStatus | null;
  ffmpegChecking: boolean;
  onCheckFfmpeg: (showDialog: boolean) => Promise<NativeFfmpegStatus | null>;
};

export function ExportPanel({
  onExportProgress,
  onExportStage,
  onResizeCanvas,
  canvasRef,
  previewCanvasRef,
  exportFrameRendererRef,
  ffmpegStatus,
  ffmpegChecking,
  onCheckFfmpeg,
}: Props) {
  const { t } = useLanguage();
  const { animation, slitScan, presetName } = useGradientStore(useShallow(state => ({
    animation: state.animation,
    slitScan: state.slitScan,
    presetName: state.presetName,
  })));
  const outputCanvasRef = previewCanvasRef ?? canvasRef;
  const { recording } = useRecorder(outputCanvasRef);

  function getOutputCanvas(): HTMLCanvasElement | null {
    return outputCanvasRef.current;
  }

  function getOutputFrameRenderer(): VideoExportFrameRenderer | undefined {
    return exportFrameRendererRef?.current ?? undefined;
  }

  const [fileName, setFileName] = useState(sanitizeStem(presetName || 'gradient'));
  const [exportJob, setExportJob] = useState<ExportJob>(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState<ExportStage>('preparing');
  const [mp4Quality, setMp4Quality] = useState<Mp4QualityPreset>('high');
  const [movQuality, setMovQuality] = useState<Mp4QualityPreset>('balanced');
  const [movCodec, setMovCodec] = useState<MovCodec>('h264');
  const [gifMaxFileMb, setGifMaxFileMb] = useState<number>(GIF_MAX_FILE_MB.default);
  const [useGpuEncode, setUseGpuEncode] = useState(true);
  const [exportKind, setExportKind] = useState<'image' | 'video'>('image');
  const [imageFormat, setImageFormat] = useState<ImageExportFormat>('png');
  const [videoFormat, setVideoFormat] = useState<VideoExportFormat>(
    () => nativeFfmpegSupported() ? 'mov' : FRAME_ZIP_FORMAT,
  );
  const lastReportedProgressRef = useRef(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [savedFormats, setSavedFormats] = useState<Record<string, boolean>>({});
  const [slitTrimMode, setSlitTrimMode] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previewWasPlayingRef = useRef<boolean | null>(null);
  const mountedRef = useRef(true);

  // After Effects 連携
  const [aeStatus, setAeStatus] = useState<AeStatus | 'idle' | 'sending'>('idle');
  const [aePlatformSupported, setAePlatformSupported] = useState(true);
  const [sendToAe, setSendToAe] = useState(false);
  const [aeVideoSendMode, setAeVideoSendMode] = useState<AeVideoSendMode>('export');
  const [pendingAeVideoSends, setPendingAeVideoSends] = useState(0);
  const [aeSaveDirStatus, setAeSaveDirStatus] = useState<AeSaveDirStatus>({ mode: 'auto', path: null, name: null });
  const [bridgeAvailable, setBridgeAvailable] = useState(false);
  const [bridgeChecking, setBridgeChecking] = useState(false);
  const aeStatusControllerRef = useRef<ReturnType<typeof createAeStatusController> | null>(null);
  if (aeStatusControllerRef.current === null) {
    aeStatusControllerRef.current = createAeStatusController(setAeStatus);
  }
  const aeStatusController = aeStatusControllerRef.current;

  useEffect(() => {
    let cancelled = false;
    void checkAePlatformSupported().then((supported) => {
      if (cancelled) return;
      setAePlatformSupported(supported);
      if (!supported) setAeStatus('unsupported');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!bridgeAvailable) {
      setAeSaveDirStatus({ mode: 'auto', path: null, name: null });
      return;
    }

    let cancelled = false;
    aeGetSaveDir().then((status) => {
      if (!cancelled) setAeSaveDirStatus(status);
    });

    return () => {
      cancelled = true;
    };
  }, [bridgeAvailable]);

  // 動画エクスポート完了時に AE 送信できるよう最後のネイティブ成果物を保持
  const lastVideoRef = useRef<{
    artifact: NativeVideoArtifact;
    format: NativeVideoFormat;
    exportPath: string | null;
  } | null>(null);
  const videoSendPromisesRef = useRef(new Map<NativeVideoArtifact, Promise<void>>());
  const videoSendQueueRef = useRef<Promise<void>>(Promise.resolve());

  async function releaseVideoWhenIdle(artifact: NativeVideoArtifact): Promise<void> {
    await videoSendPromisesRef.current.get(artifact)?.catch(() => undefined);
    await releaseVideoArtifact(artifact);
  }

  useEffect(() => {
    mountedRef.current = true;
    const sendPromises = videoSendPromisesRef.current;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
      aeStatusController.dispose();
      const lastVideo = lastVideoRef.current;
      lastVideoRef.current = null;
      if (lastVideo) {
        const pendingSend = sendPromises.get(lastVideo.artifact);
        void (async () => {
          await pendingSend?.catch(() => undefined);
          await releaseVideoArtifact(lastVideo.artifact);
        })().catch(() => undefined);
      }
    };
  }, [aeStatusController]);

  function flashSaved(format: string) {
    setSavedFormats((prev) => ({ ...prev, [format]: true }));
    setTimeout(() => setSavedFormats((prev) => ({ ...prev, [format]: false })), 2000);
  }

  function reportProgress(p: number) {
    if (!mountedRef.current) return;
    console.log(`[Export] reportProgress: ${p.toFixed(3)}`);
    // 進捗更新頻度を制限（最低 1% 以上変化したとき、または 100% のときのみ更新）
    if (Math.abs(p - lastReportedProgressRef.current) < 0.01 && p < 0.99) return;
    lastReportedProgressRef.current = p;
    setExportProgress(p);
    onExportProgress?.(p);
  }

  function reportStage(stage: ExportStage) {
    if (!mountedRef.current) return;
    setExportStage(stage);
    onExportStage?.(stage);
  }

  function beginExport(job: Exclude<ExportJob, null>): AbortController {
    const controller = new AbortController();
    previewWasPlayingRef.current = renderBridge.suspendAnimation();
    abortControllerRef.current = controller;
    setExportJob(job);
    reportStage('preparing');
    lastReportedProgressRef.current = 0;
    setExportProgress(0);
    onExportProgress?.(0);
    return controller;
  }

  function reportDone() {
    setExportJob(null);
    setExportProgress(0);
    reportStage('preparing');
    lastReportedProgressRef.current = 0;
    onExportProgress?.(null);
  }

  function finishExport(controller: AbortController) {
    if (abortControllerRef.current !== controller) return;
    abortControllerRef.current = null;
    if (mountedRef.current) reportDone();
    const wasPlaying = previewWasPlayingRef.current;
    previewWasPlayingRef.current = null;
    renderBridge.resumeAnimation(wasPlaying ?? false);
  }

  function handleCancel() {
    abortControllerRef.current?.abort();
  }

  async function sendVideoToAe(
    artifact: NativeVideoArtifact,
    ext: AeVideoExt,
    exportPath: string | null = null,
    sendMode: AeVideoSendMode = aeVideoSendMode,
    aeSaveDir: string | null = aeSaveDirStatus.path,
  ) {
    const requestId = aeStatusController.begin();
    if (mountedRef.current) setPendingAeVideoSends(count => count + 1);

    const reuseExportPath = shouldReuseExportVideoPath(sendMode, exportPath, aeSaveDir);
    const send = videoSendQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        const status = await aeImportVideo(
          artifact,
          ext,
          stem,
          reuseExportPath
            ? { inputPath: exportPath ?? undefined, reuseSource: true }
            : undefined,
        );
        if (!shouldRetryAeVideoFromNativeArtifact(status, reuseExportPath)) {
          return status;
        }

        // 保存済みExportの許可登録がプロセス再起動などで失われた場合でも、
        // 保持中の一時成果物はRust側で検証済みなので、AE送信自体は継続する。
        console.warn('After Effects direct Export reuse was rejected; retrying from the retained native artifact.');
        return await aeImportVideo(artifact, ext, stem);
      });
    const sendSettled = send.then(() => undefined, () => undefined);
    videoSendQueueRef.current = sendSettled;

    const previousForArtifact = videoSendPromisesRef.current.get(artifact) ?? Promise.resolve();
    const tracked = Promise.allSettled([previousForArtifact, sendSettled]).then(() => undefined);
    videoSendPromisesRef.current.set(artifact, tracked);
    try {
      const status = await send;
      aeStatusController.complete(requestId, status);
    } catch (error) {
      console.error('After Effects video send failed:', error);
      aeStatusController.complete(requestId, 'error');
    } finally {
      await tracked;
      if (videoSendPromisesRef.current.get(artifact) === tracked) {
        videoSendPromisesRef.current.delete(artifact);
      }
      if (mountedRef.current) setPendingAeVideoSends(count => Math.max(0, count - 1));
    }
  }

  async function handleAePing() {
    const requestId = aeStatusController.begin();
    const s = await aePing();
    if (mountedRef.current && aeStatusController.isCurrent(requestId)) {
      setBridgeAvailable(s === 'ok');
    }
    aeStatusController.complete(requestId, s);
  }

  async function handleAeRefresh() {
    setBridgeChecking(true);
    const available = await aeBridgeAvailable();
    setBridgeAvailable(available);
    setBridgeChecking(false);
  }

  async function handleAeSendImage() {
    const canvas = getOutputCanvas();
    if (!canvas) return;
    const requestId = aeStatusController.begin();
    const blob = await canvasToPngBlob(canvas);
    if (!aeStatusController.isCurrent(requestId)) return;
    const s = await aeImportImage(blob, stem);
    aeStatusController.complete(requestId, s);
  }

  async function handleAeSendVideo() {
    if (!lastVideoRef.current) return;
    const { artifact, format, exportPath } = lastVideoRef.current;
    const ext = aeVideoExt(format);
    if (!ext) return;
    await sendVideoToAe(artifact, ext, exportPath);
  }

  // 書き出し先フォルダハンドル（セッション中保持）
  const dirHandleRef = useRef<ExportDirectoryHandle | null>(null);
  const [dirName, setDirName] = useState<string | null>(null);

  // presetName が変わったときにファイル名を追従
  useEffect(() => {
    setFileName(sanitizeStem(presetName || 'gradient'));
  }, [presetName]);

  const stem = sanitizeStem(fileName) || 'gradient';
  const videoReady = animation.enabled;
  const pickerAvailable = canUseDirectoryPicker();
  const nativeFfmpegAvailable = nativeFfmpegSupported();
  const nativeVideoEncodeReady = nativeFfmpegAvailable
    && !ffmpegChecking
    && ffmpegStatus?.available === true;
  const videoExportBlockedByAeQueue = sendToAe && pendingAeVideoSends >= 2;
  // FFmpeg未検出・Browser版では必須形式を無効状態で表示し、検出後は利用可能な形式だけを出す。
  const nativeVideoFormats = nativeVideoEncodeReady
    ? availableNativeVideoFormats(ffmpegStatus)
    : REQUIRED_NATIVE_VIDEO_FORMATS;
  const videoFormatOptions: VideoExportFormat[] = [...nativeVideoFormats, FRAME_ZIP_FORMAT];
  const videoFormatLabels = videoFormatOptions.map(format => isNativeVideoFormat(format)
    ? nativeVideoFormatDefinition(format).shortLabel
    : t('export.imageSequenceShort'));
  const selectedVideoFormat: VideoExportFormat = videoFormatOptions.includes(videoFormat)
    ? videoFormat
    : videoFormatOptions[0];
  const selectedNativeVideoFormat = isNativeVideoFormat(selectedVideoFormat)
    ? nativeVideoFormatDefinition(selectedVideoFormat)
    : null;
  const lastVideoAeExt = lastVideoRef.current ? aeVideoExt(lastVideoRef.current.format) : null;
  const movCodecOptions = nativeVideoEncodeReady ? availableMovCodecs(ffmpegStatus) : ['h264'] as MovCodec[];
  const selectedMovCodec = movCodecOptions.includes(movCodec) ? movCodec : movCodecOptions[0];
  const movDefinition = MOV_CODECS.find(codec => codec.value === selectedMovCodec);
  const videoQualityEnabled = selectedNativeVideoFormat?.value === 'mov'
    ? movDefinition?.supportsQuality : selectedNativeVideoFormat?.supportsQuality;

  const gpuEncoderName = nativeVideoEncodeReady ? gpuEncoderLabel(ffmpegStatus?.gpuEncoder) : null;

  async function ensureNativeVideoEncodeReady(): Promise<boolean> {
    // 起動時の自動検出で利用可能と分かっていれば再確認しない（Rust側が書き出し直前にも再検証する）。
    if (nativeVideoEncodeReady) return true;
    const status = await onCheckFfmpeg(true);
    return status?.available === true;
  }

  async function handlePickDirectory() {
    const handle = await pickDirectory();
    if (!handle) return;
    dirHandleRef.current = handle;
    setDirName(typeof handle === 'string'
      ? handle.split(/[\\/]/).filter(Boolean).pop() ?? handle
      : handle.name);
  }

  function handleClearDirectory() {
    dirHandleRef.current = null;
    setDirName(null);
  }

  async function handleAePickDirectory() {
    const status = await aeChooseSaveDir();
    setAeSaveDirStatus(status);
  }

  async function handleAeClearDirectory() {
    const status = await aeClearSaveDir();
    setAeSaveDirStatus(status);
  }

  async function handleExportNativeVideo(format: NativeVideoFormat) {
    const canvas = getOutputCanvas();
    const renderFrame = getOutputFrameRenderer();
    if (!canvas || exportJob) return;
    if (!await ensureNativeVideoEncodeReady()) return;

    const definition = nativeVideoFormatDefinition(format);
    const controller = beginExport(format);

    // キャンバスが描画されるまで待機（高解像度で WebGL 初期化が遅延する場合がある）
    console.log(`[Export] Canvas size: ${canvas.width}×${canvas.height}`);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 500);
    });

    let artifact: NativeVideoArtifact | null = null;
    let retained = false;
    let exportFinished = false;
    let savedExportPath: string | null = null;
    try {
      artifact = await exportNativeVideo(format, {
        canvas,
        renderFrame,
        fps: animation.fps,
        duration: animation.duration,
        speed: animation.speed,
        easing: animation.easing,
        mp4Quality: format === 'mov' ? movQuality : definition.supportsQuality ? mp4Quality : undefined,
        movCodec: format === 'mov' ? selectedMovCodec : undefined,
        gifMaxFileMb: format === 'gif' ? gifMaxFileMb : undefined,
        useGpu: format === 'mp4' && useGpuEncode && gpuEncoderName !== null,
        signal: controller.signal,
        onProgress: reportProgress,
        onStage: reportStage,
      });
      if (controller.signal.aborted || !mountedRef.current) return;
      reportStage('saving');
      const completedArtifact = artifact;
      const aeExt = aeVideoExt(format);
      const saved = await completeVideoExport({
        save: async () => {
          savedExportPath = await saveNativeVideoArtifact(
            completedArtifact,
            nativeVideoFileName(stem, format),
            dirHandleRef.current,
          );
          return savedExportPath !== null && !controller.signal.aborted && mountedRef.current;
        },
        onSaved: () => {
          reportProgress(1);
          const previous = lastVideoRef.current;
          lastVideoRef.current = {
            artifact: completedArtifact,
            format,
            exportPath: savedExportPath,
          };
          retained = true;
          if (previous) void releaseVideoWhenIdle(previous.artifact).catch(() => undefined);
          flashSaved(format);
        },
        releaseExport: () => {
          finishExport(controller);
          exportFinished = true;
        },
        sendToAe: sendToAe && aeExt
          ? () => sendVideoToAe(
            completedArtifact,
            aeExt,
            savedExportPath,
            aeVideoSendMode,
            aeSaveDirStatus.path,
          )
          : undefined,
      });
      if (!saved) return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') { /* cancelled */ }
      else {
        const errorMsg = e instanceof Error ? e.message : String(e);
        const formatName = format.toUpperCase();
        console.error(`${formatName} export failed:`, e);
        setExportError(format === 'mov' && !errorMsg.includes('ビデオサイズが大きすぎます')
          ? 'MOV エクスポートに失敗しました。コンソールを確認してください。'
          : errorMsg || `${formatName} エクスポートに失敗しました。コンソールを確認してください。`);
        setTimeout(() => setExportError(null), 8000);
      }
    } finally {
      if (!retained && artifact) await releaseVideoArtifact(artifact).catch(() => undefined);
      if (!exportFinished) finishExport(controller);
    }
  }

  function handleExportVideo() {
    if (isNativeVideoFormat(selectedVideoFormat)) {
      void handleExportNativeVideo(selectedVideoFormat);
    } else {
      void handleExportZip();
    }
  }

  function handleSaveImage() {
    const canvas = getOutputCanvas();
    if (!canvas) return;
    const format = imageFormat;
    const save = format === 'jpg'
      ? downloadJPG(canvas, LOSSY_IMAGE_QUALITY, stem, dirHandleRef.current)
      : format === 'webp'
        ? downloadWebP(canvas, LOSSY_IMAGE_QUALITY, stem, dirHandleRef.current)
        : downloadPNG(canvas, stem, dirHandleRef.current);
    void save.then(saved => { if (saved) flashSaved(format); });
  }

  async function handleExportZip() {
    const canvas = getOutputCanvas();
    const renderFrame = getOutputFrameRenderer();
    if (!canvas || exportJob) return;

    const controller = beginExport('zip');

    // キャンバスが描画されるまで待機
    console.log(`[Export] Canvas size: ${canvas.width}×${canvas.height}`);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 500);
    });

    try {
      reportStage('rendering');
      const blob = await exportFrameZip({
        canvas,
        renderFrame,
        fps: animation.fps,
        duration: animation.duration,
        speed: animation.speed,
        easing: animation.easing,
        signal: controller.signal,
        onProgress: reportProgress,
      });
      reportStage('saving');
      const saved = await saveBlobToDir(blob, `${stem}_frames.zip`, dirHandleRef.current);
      if (!saved) return;
      reportProgress(1);
      flashSaved('zip');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') { /* cancelled */ }
      else {
        console.error('ZIP export failed:', e);
        setExportError('ZIPエクスポートに失敗しました。コンソールを確認してください。');
        setTimeout(() => setExportError(null), 5000);
      }
    } finally {
      finishExport(controller);
    }
  }

  async function handleExportSlits() {
    console.log('[Export] handleExportSlits START');
    const canvas = getOutputCanvas();
    if (!canvas || exportJob) return;

    const controller = beginExport('slits');

    // キャンバスが描画されるまで待機
    console.log(`[Export] Canvas size: ${canvas.width}×${canvas.height}`);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 500);
    });

    try {
      reportStage('rendering');
      const saved = await exportSlits({
        canvas,
        slitScan,
        stem,
        dirHandle: dirHandleRef.current,
        signal: controller.signal,
        onProgress: reportProgress,
        trimToSlit: slitTrimMode,
      });
      if (!saved) return;
      reportStage('saving');
      reportProgress(1);
      flashSaved('slits');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') { /* cancelled */ }
      else {
        console.error('Slit export failed:', e);
        setExportError('スリット書き出しに失敗しました。コンソールを確認してください。');
        setTimeout(() => setExportError(null), 5000);
      }
    } finally {
      finishExport(controller);
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="font-display font-semibold text-xs uppercase tracking-wider text-k-text">{t('effect.export')}</h2>

      {/* ファイル名 */}
      <div className="space-y-1">
        <label className="text-xs text-k-label">{t('export.fileName')}</label>
        <input
          type="text"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
          className="w-full px-2 py-1.5 bg-k-field/60 border border-transparent rounded-none text-xs text-k-text focus:outline-none focus:border-k-edge"
          placeholder="gradient"
          spellCheck={false}
        />
      </div>

      {/* 書き出し先フォルダ */}
      {pickerAvailable && (
        <div className="space-y-1">
          <label className="text-xs text-k-label">{t('export.destination')}</label>
          {dirName ? (
            <div className="flex items-center gap-2">
              <span className="flex-1 px-2 py-1.5 bg-k-field/60 border border-transparent rounded-none text-xs text-k-text truncate">
                📁 {dirName}
              </span>
              <button
                onClick={handleClearDirectory}
                className="px-2 py-1.5 bg-k-muted hover:bg-k-muted/70 rounded-none text-xs text-k-text/80"
                title={t('export.clearDestination')}
                aria-label={t('export.clearDestination')}
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={handlePickDirectory}
              title={t('export.downloadFallback')}
              className="w-full px-3 py-1.5 bg-k-field/60 hover:bg-k-muted border border-transparent rounded-none text-xs text-k-label hover:text-k-text transition-colors"
            >
              {t('export.chooseFolder')}
            </button>
          )}
        </div>
      )}

      <div role="group" aria-label={t('effect.export')} className="grid grid-cols-2 gap-1">
        {(['image', 'video'] as const).map(kind => (
          <button
            key={kind}
            type="button"
            aria-pressed={exportKind === kind}
            className={`px-2 py-2 text-xs ${exportKind === kind ? 'k-accent-select text-k-on-select' : 'bg-k-field text-k-label'}`}
            onClick={() => setExportKind(kind)}
          >
            {t(kind === 'image' ? 'export.stillImage' : 'export.video')}
          </button>
        ))}
      </div>

      <div hidden={exportKind !== 'image'} className="space-y-4">
      <div className="space-y-2">
        <div>
          <InputDrum
            value={imageFormat}
            options={IMAGE_EXPORT_FORMATS.map(format => format.value)}
            labels={IMAGE_EXPORT_FORMATS.map(format => format.label)}
            onChange={(format) => format !== undefined && setImageFormat(format)}
            aria-label={t('export.format')}
            className="w-full"
          />
        </div>
        <button
          onClick={handleSaveImage}
          className="w-full py-2 k-accent-face hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed rounded-none text-sm font-display font-semibold text-k-text uppercase tracking-wider"
        >
          {savedFormats[imageFormat]
            ? `✓ ${t('export.saved')}`
            : t('export.saveImage', { format: IMAGE_EXPORT_FORMATS.find(format => format.value === imageFormat)?.label ?? 'PNG' })}
        </button>
      </div>

      {/* スリット書き出し */}
      {slitScan.enabled && (
        <div className="border-t border-panel-border pt-4 space-y-2">
          <p
            className="hint-label text-xs text-k-label"
            title={`${slitScan.mode === 'circular' ? '同心円' : slitScan.mode === 'polygon' ? `正${slitScan.polygonSides ?? 6}角形` : '直線'}スリットごとに個別 PNG を書き出します`}
          >
            スリット書き出し
          </p>
          {slitScan.mode === 'circular' && onResizeCanvas && (
            <button
              onClick={() => onResizeCanvas(1920, 1920)}
              className="w-full py-1.5 bg-k-muted hover:bg-k-muted/70 rounded-none text-xs text-k-text"
            >
              キャンバスを 1920×1920 に変更
            </button>
          )}
          <div className="flex items-center justify-between gap-2 select-none">
            <span className="text-xs text-k-text/80">
              トリムモード（各スリットサイズ・アルファなし）
            </span>
            <Toggle variant="switch" size="xs" checked={slitTrimMode} onChange={setSlitTrimMode} />
          </div>
          <div className="relative min-h-[40px]">
            <div style={{ display: exportJob === 'slits' ? 'block' : 'none' }}>
              <ProgressBar
                label="Slits"
                stage={exportStage}
                progress={exportProgress}
                onCancel={handleCancel}
              />
            </div>
            <div style={{ display: exportJob === null ? 'block' : 'none' }}>
              <button
                onClick={handleExportSlits}
                disabled={recording}
                className="w-full py-2 k-accent-face hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed rounded-none text-sm font-display font-semibold text-k-text uppercase tracking-wider"
              >
                {savedFormats['slits'] ? '✓ Saved' : 'Export Slit PNGs'}
              </button>
            </div>
          </div>

        </div>
      )}

      </div>

      {/* 動画 */}
      <div hidden={exportKind !== 'video'} className="border-t border-panel-border pt-4 space-y-3">
        <p
          className="hint-label w-fit text-xs text-k-label"
          title={selectedNativeVideoFormat
            ? selectedNativeVideoFormat.description
            : t('export.imageSequenceDescription')}
        >
          {t('export.video')}
        </p>

        {!animation.enabled && (
          <p className="text-xs text-tab-inactive">{t('export.enableAnimation')}</p>
        )}

        {nativeFfmpegAvailable && (
          <div className={`p-3 text-xs ${
            ffmpegStatus?.available
              ? 'bg-emerald-400/10'
              : 'bg-amber-300/10'
          }`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className={ffmpegStatus?.available ? 'text-emerald-300' : 'text-amber-200'}>
                  {ffmpegChecking
                    ? 'Checking FFmpeg…'
                    : ffmpegStatus?.available
                      ? `FFmpeg ready · ${ffmpegStatus.source === 'app-data-folder' ? 'K-GG folder' : 'System PATH'}`
                      : 'FFmpeg not found'}
                </p>
                {gpuEncoderName && (
                  <p className="mt-1 text-[10px] text-emerald-300/80">GPU encoder · {gpuEncoderName}</p>
                )}
                {ffmpegStatus?.version && (
                  <p className="mt-1 truncate text-[10px] text-k-text/65" title={ffmpegStatus.version}>
                    {ffmpegStatus.version}
                  </p>
                )}
                {ffmpegStatus?.warning && (
                  <p className="mt-1 text-[10px] leading-relaxed text-amber-200/80">
                    {ffmpegStatus.warning}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void onCheckFfmpeg(true)}
                disabled={ffmpegChecking}
                className="shrink-0 bg-k-field/60 px-2 py-1 text-[9px] font-display font-semibold uppercase tracking-wider text-k-text hover:bg-k-muted disabled:opacity-40"
              >
                Check
              </button>
            </div>
            {ffmpegStatus?.folderPath && (
              <button
                type="button"
                onClick={() => {
                  void openNativeFfmpegFolder().catch((error) => {
                    setExportError(error instanceof Error ? error.message : String(error));
                  });
                }}
                className="mt-2 text-[10px] text-k-accent-text underline underline-offset-2 hover:text-k-strong"
              >
                Open K-GG FFmpeg folder
              </button>
            )}
          </div>
        )}

        {/* オフライン書き出し */}
        <div className="space-y-1.5">
          <div>
            <InputDrum
              value={selectedVideoFormat}
              options={videoFormatOptions}
              labels={videoFormatLabels}
              onChange={(format) => format !== undefined && setVideoFormat(format)}
              aria-label={t('export.format')}
              className="w-full"
            />
          </div>

          {selectedNativeVideoFormat?.value === 'mov' && (
            <>
              <CustomSelect
                value={selectedMovCodec ?? ''}
                options={MOV_CODECS.filter(codec => movCodecOptions.includes(codec.value)).map(({ value, label }) => ({ value, label }))}
                onChange={(value) => setMovCodec(value as MovCodec)}
                label={t('export.movCodec')}
                localizeLabel={false}
                localizeOptions={false}
              />
              <p className="text-xs text-k-label">{movDefinition?.description}</p>
            </>
          )}

          {videoQualityEnabled && (
            <CustomSelect
              value={selectedNativeVideoFormat?.value === 'mov' ? movQuality : mp4Quality}
              options={MP4_QUALITY_PRESETS.map(({ value, label, crf, description }) => ({
                value,
                label: selectedNativeVideoFormat?.value === 'mp4'
                  ? `${label} — ${description}（CRF ${crf}）`
                  : `${label} — ${description}`,
              }))}
              onChange={(value) => selectedNativeVideoFormat?.value === 'mov'
                ? setMovQuality(value as Mp4QualityPreset) : setMp4Quality(value as Mp4QualityPreset)}
              label={t('export.videoQuality')}
              localizeLabel={false}
              localizeOptions={false}
            />
          )}

          {selectedNativeVideoFormat?.value === 'mp4' && gpuEncoderName && (
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Toggle size="sm" checked={useGpuEncode} onChange={setUseGpuEncode} />
              <span className="hint-label text-xs text-k-text/80" title={t('export.gpuEncodeDescription', { encoder: gpuEncoderName })}>{t('export.gpuEncode')}</span>
            </label>
          )}

          {selectedNativeVideoFormat?.value === 'gif' && (
            <div>
              <p className="hint-label w-fit text-xs mb-1 text-k-label font-display uppercase tracking-wider" title={t('export.gifMaxFileSizeDescription')}>{t('export.gifMaxFileSize')}</p>
              <div className="tq-input-number-shell w-full">
                <InputNumber
                  className="tq-input-number w-full"
                  value={gifMaxFileMb}
                  min={GIF_MAX_FILE_MB.min}
                  max={GIF_MAX_FILE_MB.max}
                  step={1}
                  precision={0}
                  suffix=" MB"
                  bar={false}
                  clampMin
                  clampMax
                  default={GIF_MAX_FILE_MB.default}
                  aria-label={t('export.gifMaxFileSize')}
                  onChange={(value) => {
                    if (Number.isFinite(value)) {
                      setGifMaxFileMb(Math.min(GIF_MAX_FILE_MB.max, Math.max(GIF_MAX_FILE_MB.min, Math.round(value))));
                    }
                  }}
                />
              </div>
            </div>
          )}

          {selectedNativeVideoFormat && !nativeFfmpegAvailable && (
            <p className="text-[10px] leading-relaxed text-amber-200/80">{t('export.desktopRequired')}</p>
          )}

          {selectedNativeVideoFormat && !selectedNativeVideoFormat.afterEffectsCompatible && sendToAe && (
            <p className="text-[10px] leading-relaxed text-amber-200/80">{t('export.aeFormatUnsupported')}</p>
          )}

          <div className="relative min-h-[40px]">
            {exportJob !== null && exportJob !== 'slits' && (
              <ProgressBar
                label={exportJob === FRAME_ZIP_FORMAT ? 'ZIP' : exportJob.toUpperCase()}
                stage={exportStage}
                progress={exportProgress}
                onCancel={handleCancel}
              />
            )}
            <div style={{ display: exportJob === null ? 'block' : 'none' }}>
              <button
                onClick={handleExportVideo}
                disabled={recording || !videoReady || (selectedNativeVideoFormat !== null
                  && (!nativeVideoEncodeReady || videoExportBlockedByAeQueue))}
                className="w-full py-1.5 k-accent-face hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed rounded-none text-xs font-display font-semibold text-k-text uppercase tracking-wider"
              >
                {savedFormats[selectedVideoFormat]
                  ? `✓ ${t('export.saved')}`
                  : selectedNativeVideoFormat
                    ? t('export.exportVideoFormat', { format: selectedNativeVideoFormat.shortLabel })
                    : t('export.exportZip')}
              </button>
            </div>
          </div>

          {exportError && (
            <p className="text-xs text-red-400 text-center">{exportError}</p>
          )}
        </div>
      </div>

      {/* After Effects Connect */}
      <div className="border-t border-panel-border pt-4 space-y-2 transition-opacity">
        <div className="flex items-center gap-2">
          <p className="text-xs text-k-label">{t('export.aeConnectionTitle')}</p>
          <span className="px-1.5 py-0.5 bg-k-accent-line/10 text-[9px] font-display font-semibold uppercase tracking-wider text-k-accent-text">
            Beta
          </span>
        </div>

        {/* ステータス表示 */}
        {aeStatus === 'sending' && (
          <p className="text-xs text-yellow-400">{t('export.aeSending')}</p>
        )}
        {aeStatus === 'ok' && (
          <p className="text-xs text-green-400">✓ {t('export.aeSent')}</p>
        )}
        {aeStatus === 'not-running' && (
          <p className="text-xs text-red-400">{t('export.aeNotRunning')}</p>
        )}
        {aeStatus === 'save-failed' && (
          <p className="text-xs text-red-400">{t('export.aeSaveFailed')}</p>
        )}
        {aeStatus === 'jsx-failed' && (
          <p className="text-xs text-red-400">{t('export.aeJsxFailed')}</p>
        )}
        {aeStatus === 'composition-unavailable' && (
          <p className="text-xs text-red-400">{t('export.aeCompositionUnavailable')}</p>
        )}
        {aeStatus === 'unsupported' && (
          <p className="text-xs text-red-400">{t('export.aeUnsupported')}</p>
        )}
        {aeStatus === 'error' && (
          <p className="text-xs text-red-400">{t('export.aeError')}</p>
        )}

        {!aePlatformSupported ? (
          <div className="rounded-none bg-k-field/60 px-3 py-2 space-y-1">
            <p className="text-xs text-red-400">{t('export.aeUnsupported')}</p>
          </div>
        ) : bridgeAvailable ? (
          <>
            <div className="space-y-1.5">
              <p className="text-xs text-tab-inactive">{t('export.aeVideoDestination')}</p>
              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="radio"
                  name="ae-video-destination"
                  value="export"
                  checked={aeVideoSendMode === 'export'}
                  onChange={() => setAeVideoSendMode('export')}
                  className="mt-0.5 accent-k-accent-line"
                />
                <span className="hint-label text-xs text-k-text/80" title={t('export.aeVideoDestinationExportDescription')}>
                  {t('export.aeVideoDestinationExport')}
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="radio"
                  name="ae-video-destination"
                  value="custom"
                  checked={aeVideoSendMode === 'custom'}
                  onChange={() => setAeVideoSendMode('custom')}
                  className="mt-0.5 accent-k-accent-line"
                />
                <span className="text-xs text-k-text/80">{t('export.aeVideoDestinationCustom')}</span>
              </label>
            </div>

            <div className="space-y-1.5">
              <p
                className="hint-label w-fit text-xs text-tab-inactive"
                title={t(
                  aeVideoSendMode === 'export'
                    ? 'export.aeSaveDirectoryExportDescription'
                    : 'export.aeSaveDirectoryDescription',
                )}
              >
                {t('export.aeSaveDirectory')}
              </p>
              {aeSaveDirStatus.mode === 'custom' ? (
                <div className="flex items-center gap-2">
                  <span className="flex-1 px-2 py-1.5 bg-k-field/60 border border-transparent rounded-none text-xs text-k-text truncate">
                    {aeSaveDirStatus.name ?? aeSaveDirStatus.path}
                  </span>
                  <button
                    type="button"
                    onClick={handleAeClearDirectory}
                    className="px-2 py-1.5 bg-k-muted hover:bg-k-muted/70 rounded-none text-xs text-k-text/80"
                    title={t('export.aeClearDirectory')}
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleAePickDirectory}
                  className="w-full px-3 py-1.5 bg-k-field/60 hover:bg-k-muted border border-transparent rounded-none text-xs text-k-label hover:text-k-text transition-colors"
                >
                  {t('export.aeChooseDirectory')}
                </button>
              )}
            </div>

            {/* 接続テスト */}
            <button
              onClick={handleAePing}
              disabled={aeStatus === 'sending'}
              className="w-full py-1.5 bg-k-surface hover:bg-k-muted disabled:opacity-40 disabled:cursor-not-allowed rounded-none text-xs text-k-text/80"
            >
              {t('export.aePing')}
            </button>

            {/* 画像送信 */}
            <button
              onClick={handleAeSendImage}
              disabled={aeStatus === 'sending'}
              className="w-full py-1.5 bg-k-surface hover:bg-k-muted disabled:opacity-40 disabled:cursor-not-allowed rounded-none text-xs text-k-text/80"
            >
              {t('export.aeSendImage')}
            </button>

            {/* 動画エクスポート後に自動送信するトグル */}
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Toggle size="sm" checked={sendToAe} onChange={setSendToAe} />
              <span className="text-xs text-k-text/80">{t('export.aeAutoSend')}</span>
            </label>

            {/* 手動送信（前回エクスポート分） */}
            <button
              onClick={handleAeSendVideo}
              disabled={aeStatus === 'sending' || !lastVideoAeExt}
              className="w-full py-1.5 bg-k-surface hover:bg-k-muted disabled:opacity-40 disabled:cursor-not-allowed rounded-none text-xs text-k-text/80"
              title={lastVideoRef.current
                ? lastVideoAeExt ? undefined : t('export.aeFormatUnsupported')
                : '先に動画をエクスポートしてください'}
            >
              {t('export.aeSendVideo')}
              {lastVideoRef.current && (
                <span className="ml-1 text-tab-inactive">(.{lastVideoRef.current.format})</span>
              )}
            </button>
          </>
        ) : (
          <div className="rounded-none bg-k-field/60 px-3 py-2 space-y-1">
            <p className="text-xs text-yellow-400">
              {t(aeRuntime === 'tauri-native' ? 'export.aeUnavailable' : 'export.aeDevelopment')}
            </p>
            <p className="text-xs text-k-label">
              {t(aeRuntime === 'tauri-native' ? 'export.aeUnavailableDescription' : 'export.aeDevelopmentDescription')}
            </p>
            <button
              type="button"
              onClick={handleAeRefresh}
              disabled={bridgeChecking}
              className="w-full py-1.5 bg-k-surface hover:bg-k-muted disabled:opacity-40 disabled:cursor-not-allowed rounded-none text-xs text-k-text/80"
            >
              {bridgeChecking ? t('common.checking') : t('export.aePing')}
            </button>
          </div>
        )}
      </div>
      <DesignAppSendPanel canvas={getOutputCanvas()} imageName={stem} />
      <SpoutOutputPanel canvasRef={canvasRef} />
    </div>
  );
}

function ProgressBar({ label, stage, progress, onCancel }: { label: string; stage: ExportStage; progress: number; onCancel?: () => void }) {
  const percent = exportProgressPercent(stage, progress);
  const displayProgress = exportDisplayProgress(stage, progress);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-k-label">{label} · {exportStageLabel(stage)}{percent}</span>
        {onCancel && (
          <button
            onClick={onCancel}
            className="text-[10px] px-2 py-0.5 bg-k-surface hover:bg-red-900/60 text-tab-inactive hover:text-red-300 rounded-none transition-colors"
          >
            キャンセル
          </button>
        )}
      </div>
      <div className="w-full bg-k-muted rounded-full h-1.5">
        <div
          className={`bg-k-accent-line h-1.5 rounded-full transition-all ${stage === 'encoding' ? 'animate-pulse' : ''}`}
          style={{ width: `${displayProgress * 100}%` }}
        />
      </div>
    </div>
  );
}
