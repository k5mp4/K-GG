import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGradientStore } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import { selectRenderState } from '../store/selectors';
import { AnimationLoop } from '../lib/animation';
import { useWebGL } from '../hooks/useWebGL';
import { renderFallbackPreview } from '../lib/presetPreview';
import { setTimelineTime } from '../lib/timelineClock';
import { hasActiveAnimation } from '../lib/sceneEvaluation';
import { renderPreviewScene } from '../features/diffuse/diffuseCompare';
import { DiffuseCompareOverlay } from '../features/diffuse/DiffuseCompareOverlay';
import { useDiffuseCompareStore } from '../features/diffuse/diffuseCompareStore';
import { renderSceneAtTime } from '../lib/renderSceneAtTime';
import { renderBridge } from '../lib/renderBridge';
import { LatestFrameScheduler } from '../lib/latestFrameScheduler';
import { publishProcessedCanvasFrame } from '../lib/processedCanvasClock';
import { syncVideoMotionToTimeline } from '../lib/videoMotionRuntime';
import { getDatamoshVideoFieldOptions, isDatamoshVideoSourceActive } from '../types/datamosh';
import { useLanguage } from '../i18n/LanguageProvider';
import { WebGLPerformancePanel } from './WebGLPerformancePanel';
import type { KggControlProjectAdapter, KggControlUiAdapter } from '../lib/kggControlRuntime';
import type { LatestState } from '../types/latestState';
import { FIELD_MODEL_CHANGED_EVENT } from '../lib/fieldModelRuntime';
import { AE_EFFECTS_REDRAW_EVENT } from '../lib/aeEffectsRuntime';
import { REACTION_REDRAW_EVENT } from '../lib/reactionDiffusionRenderer';
import { useShapesMaskStore } from '../features/shapes/shapesMaskStore';
import { useColorRegionsSourceStore } from '../features/colorRegions/colorRegionsSourceStore';
import { useSimulationStore } from '../store/simulationStore';
import { attachSimulation } from '../lib/webgl';


type Props = {
  width?: number;
  height?: number;
  animLoopRef: React.MutableRefObject<AnimationLoop | null>;
  seekVersion?: number;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  sourceImageCanvas?: HTMLCanvasElement | null;
  imageGradientSource?: HTMLCanvasElement | null;
  imageMaskSource?: TexImageSource | null;
  imageMaskEnabled?: boolean;
  textureImageSource?: HTMLCanvasElement | null;
  distortChromaImageSource?: HTMLCanvasElement | null;
  controlUi?: KggControlUiAdapter;
  controlProject?: KggControlProjectAdapter;
  /** 3D preview consumes this canvas as a texture, so the base cloth pass must stay out of it. */
  disableClothBase?: boolean;
};

export function GradientCanvas({ width = 800, height = 800, animLoopRef, seekVersion = 0, canvasRef, sourceImageCanvas = null, imageGradientSource = null, imageMaskSource = null, imageMaskEnabled = false, textureImageSource = null, distortChromaImageSource = null, disableClothBase = false, controlUi, controlProject }: Props) {
  const { t } = useLanguage();
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticRenderSchedulerRef = useRef<LatestFrameScheduler | null>(null);
  const previousPlaybackRef = useRef<{ time: number; playing: boolean } | null>(null);
  if (!staticRenderSchedulerRef.current) {
    staticRenderSchedulerRef.current = new LatestFrameScheduler();
  }

  const { gradient, noiseDistortion, diffuse, imageGradient, colorRegions, slitScan, stretch, animation, normalMap, manualDistort, postprocess, effectPipeline, keyframeTracks, currentTime, clothGradient, coneView, seamless, materialField, texture, distortChroma, ice, shapes, aeEffects, flowGradient, datamosh } = useGradientStore(useShallow(selectRenderState));
  const shapesCustomMask = useShapesMaskStore(state => state.customMask);
  const {
    sourceCanvas: colorRegionsSource,
    sourceVersion: colorRegionsSourceVersion,
    analysis: colorRegionsAnalysis,
    compareOriginal: colorRegionsCompareOriginal,
  } = useColorRegionsSourceStore(useShallow(state => ({
    sourceCanvas: state.sourceCanvas,
    sourceVersion: state.sourceVersion,
    analysis: state.analysis,
    compareOriginal: state.compareOriginal,
  })));
  const diffuseCompare = useDiffuseCompareStore(state => state.enabled);
  const clothGradientForCanvas = disableClothBase
    ? { ...clothGradient, enabled: false }
    : clothGradient;

  const { webglRef, latestRef, isWebGLReady } = useWebGL(canvasRef, animLoopRef, gradient, { ui: controlUi, project: controlProject });

  const [lazyProgramReadyCount, setLazyProgramReadyCount] = useState(0);
  const editingFluid = useSimulationStore(state => state.editing);
  const simulationEnabled = useSimulationStore(state => state.enabled);
  useEffect(() => {
    const ctx = webglRef.current;
    const input = canvasRef.current;
    if (!simulationEnabled || !isWebGLReady || !ctx || !input) return;
    const controller = new AbortController();
    const { signal } = controller;
    let layer: Awaited<ReturnType<typeof attachSimulation>> | undefined;
    function redraw() {
      if (ctx?.disposed || webglRef.current !== ctx) return;
      const loop = animLoopRef.current;
      if (loop && !loop.isPaused) return; // The timeline already draws this layer.
      renderBridge.renderAtTime(0, loop?.currentNormalizedTime ?? useGradientStore.getState().currentTime);
    }
    function fail(error: unknown) {
      if (signal.aborted) return;
      console.warn('Fluid & Particles unavailable', error);
      useSimulationStore.setState({ enabled: false, failed: true });
    }
    void import('../rendering/webgpu/preview.mjs').then(async ({ startSimulation }) => {
      if (signal.aborted) return;
      layer = await attachSimulation(ctx, signal);
      if (!layer || signal.aborted) return;
      const session = await startSimulation(input, source => {
        if (signal.aborted || ctx.disposed || renderBridge.isExportSessionActive()) return;
        layer?.upload(source);
        redraw();
      }, signal, fail);
      if (!session || signal.aborted) return;
      useSimulationStore.setState({ session, values: session.values });
    }).catch(fail);
    return () => {
      controller.abort();
      layer?.dispose();
      useSimulationStore.setState({ session: undefined, values: undefined });
      redraw();
    };
  }, [simulationEnabled, isWebGLReady, canvasRef, webglRef, animLoopRef]);

  const syncVideoMotionFrame = (frameState: LatestState, normalizedTime: number, timelinePlaying: boolean) => {
    if (!frameState.datamosh || !isDatamoshVideoSourceActive(frameState.datamosh)) return;
    syncVideoMotionToTimeline(
      normalizedTime,
      frameState.animation.duration,
      getDatamoshVideoFieldOptions(frameState.datamosh),
      { timelinePlaying, timelineControlled: frameState.animation.enabled },
    );
  };

  useEffect(() => {
    if (isWebGLReady) return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas) return;
    renderFallbackPreview(canvas, gradient, width, height);
  }, [isWebGLReady, gradient, width, height]);

  useEffect(() => {
    const handleProgramState = (event: Event) => {
      const state = (event as CustomEvent<{ state?: string }>).detail?.state;
      // A failed optional program changes which V2 layers can be presented.
      // Re-evaluate the render plan so ready Core layers are not left showing
      // the Base frame that was drawn while the failed program was pending.
      if (state === 'ready' || state === 'failed' || state === 'fallback') {
        setLazyProgramReadyCount(c => c + 1);
      }
    };
    // A program that is not the active variant (for example the Generator's
    // Noise variant while Noise is drawn by its stack pass) reports only this
    // event, but the next frame can still use it.
    const handleProgramReady = () => setLazyProgramReadyCount(c => c + 1);
    window.addEventListener('kgg:webgl-lazy-program-state', handleProgramState);
    window.addEventListener('kgg:webgl-lazy-program-ready', handleProgramReady);
    return () => {
      window.removeEventListener('kgg:webgl-lazy-program-state', handleProgramState);
      window.removeEventListener('kgg:webgl-lazy-program-ready', handleProgramReady);
    };
  }, []);

  useEffect(() => {
    const handleVideoMotionFrame = () => {
      const ctx = webglRef.current;
      const frameState = latestRef.current;
      if (!ctx || !frameState) return;
      renderBridge.renderPreview(() => {
        const normalizedTime = frameState.animation.enabled
          ? (animLoopRef.current?.currentNormalizedTime ?? useGradientStore.getState().currentTime)
          : 0;
        syncVideoMotionFrame(frameState, normalizedTime, Boolean(frameState.animation.enabled && !(animLoopRef.current?.isPaused ?? true)));
        renderPreviewScene(ctx, frameState, normalizedTime);
        publishProcessedCanvasFrame(normalizedTime);
      });
    };
    window.addEventListener('kgg:video-motion-frame', handleVideoMotionFrame);
    // A newly loaded Geometry Field model redraws the current frame the same way.
    window.addEventListener(FIELD_MODEL_CHANGED_EVENT, handleVideoMotionFrame);
    window.addEventListener(AE_EFFECTS_REDRAW_EVENT, handleVideoMotionFrame);
    window.addEventListener(REACTION_REDRAW_EVENT, handleVideoMotionFrame);
    return () => {
      window.removeEventListener('kgg:video-motion-frame', handleVideoMotionFrame);
      window.removeEventListener(FIELD_MODEL_CHANGED_EVENT, handleVideoMotionFrame);
      window.removeEventListener(AE_EFFECTS_REDRAW_EVENT, handleVideoMotionFrame);
      window.removeEventListener(REACTION_REDRAW_EVENT, handleVideoMotionFrame);
    };
  }, [animLoopRef, latestRef, webglRef]);

  useEffect(() => () => {
    staticRenderSchedulerRef.current?.cancel();
  }, []);

  // latestRef を毎レンダー更新（ブラウザ描画前に同期更新し、RAFループが即座に最新値を参照できるようにする）
  useLayoutEffect(() => {
    latestRef.current = { gradient, noiseDistortion, diffuse, imageGradient, colorRegions, slitScan, stretch, normalMap, manualDistort, postprocess, effectPipeline, animation, keyframeTracks, width, height, animDirection: animation.direction, sourceImageCanvas, imageGradientSource, imageMaskSource, imageMaskEnabled, textureImageSource, distortChromaImageSource, clothGradient: clothGradientForCanvas, coneView, seamless, materialField, texture, distortChroma, ice, shapes, shapesCustomMask, colorRegionsSource, colorRegionsSourceVersion, colorRegionsAnalysis, colorRegionsCompareOriginal, aeEffects, flowGradient, datamosh };
  });

  // 静止レンダリング（アニメーション停止中の状態変化に反応）
  useLayoutEffect(() => {
    const latest = latestRef.current;
    if (!webglRef.current || !latest) return;
    const isPaused = animLoopRef.current?.isPaused ?? false;
    if (hasActiveAnimation(latest) && !isPaused) return;
    staticRenderSchedulerRef.current?.schedule(() => {
      const ctx = webglRef.current;
      const frameState = latestRef.current;
      if (!ctx || !frameState) return;
      const frameIsPaused = animLoopRef.current?.isPaused ?? false;
      if (hasActiveAnimation(frameState) && !frameIsPaused) return;
      const normalizedTime = frameState.animation.enabled
        ? (animLoopRef.current?.currentNormalizedTime ?? useGradientStore.getState().currentTime)
        : 0;
      renderBridge.renderPreview(() => {
        syncVideoMotionFrame(frameState, normalizedTime, Boolean(frameState.animation.enabled && !(animLoopRef.current?.isPaused ?? true)));
        renderPreviewScene(ctx, frameState, normalizedTime);
        publishProcessedCanvasFrame(normalizedTime);
      });
    });
  }, [gradient, noiseDistortion, diffuse, imageGradient, colorRegions, slitScan, stretch, normalMap, manualDistort, postprocess, effectPipeline, clothGradient, coneView, seamless, materialField, texture, distortChroma, ice, shapes, shapesCustomMask, colorRegionsSource, colorRegionsSourceVersion, colorRegionsAnalysis, colorRegionsCompareOriginal, aeEffects, flowGradient, datamosh, diffuseCompare, disableClothBase, width, height, animation.enabled, animation.speed, animation.rampOffsetSpeed, animation.direction, animation.easing, animation.affectNoise, animation.affectSlit, animation.affectRamp, animation.affectStretch, keyframeTracks, currentTime, lazyProgramReadyCount, seekVersion, isWebGLReady, sourceImageCanvas, imageGradientSource, imageMaskSource, imageMaskEnabled, textureImageSource, distortChromaImageSource]); // eslint-disable-line react-hooks/exhaustive-deps

  // アニメーションループの管理。
  // フレーム描画は latestRef から最新の設定を読むため、時計に関わる設定が変わったときだけ作り直す。
  // 設定値の変更ごとに作り直すと、1回の編集で同期描画とApp全体の再描画が重なる。
  useEffect(() => {
    if (!webglRef.current) return;
    if (renderBridge.isAnimationSuspended()) return;
    const previousLoop = animLoopRef.current;
    const previousPlayback = previousPlaybackRef.current ?? (
      previousLoop
        ? { time: previousLoop.currentNormalizedTime, playing: !previousLoop.isPaused }
        : null
    );
    previousPlaybackRef.current = null;
    const resumeTime = previousPlayback?.time ?? currentTime;
    const latest = latestRef.current;
    const playRequested = latest?.animation.enabled
      ? renderBridge.consumePlayRequest()
      : false;
    const wasPlaying = playRequested || (previousPlayback?.playing ?? false);
    previousLoop?.stop();
    animLoopRef.current = null;
    if (latest && latest.animation.enabled) {
      const loop = new AnimationLoop(
        animation.duration,
        (_loopTime, normalizedTime) => {
          setTimelineTime(normalizedTime);
          const ctx = webglRef.current;
          const frameState = latestRef.current;
          if (!ctx || !frameState) return;
          renderBridge.renderPreview(() => {
            syncVideoMotionFrame(frameState, normalizedTime, Boolean(frameState.animation.enabled && !(animLoopRef.current?.isPaused ?? true)));
            renderPreviewScene(ctx, frameState, normalizedTime);
            publishProcessedCanvasFrame(normalizedTime);
          });
        },
        {
          loop: animation.previewLoop ?? true,
          fps: animation.fps,
          onEnd: () => applicationCommands.setCurrentTime(animLoopRef.current?.currentNormalizedTime ?? 1),
        },
      );

      animLoopRef.current = loop;
      // 初回は停止状態でフレームだけ描画する。設定変更時は、直前に
      // 利用者が再生していた場合だけ再生状態を引き継ぐ。
      loop.start({ paused: !wasPlaying });
      const nextTime = Math.max(0, Math.min(1, resumeTime));
      if (nextTime > 0) {
        loop.seekTo(nextTime);
        loop.renderFrame(nextTime);
      }
    } else if (latest) {
      // effectMode/Motion切替時も静止描画を同期発行しない。
      // 上のlayout effectと同じフレームへ集約し、WebView2へ二重描画を投入しない。
      staticRenderSchedulerRef.current?.schedule(() => {
        const ctx = webglRef.current;
        const frameState = latestRef.current;
        if (!ctx || !frameState || hasActiveAnimation(frameState)) return;
        renderBridge.renderPreview(() => {
          const normalizedTime = frameState.animation.enabled
            ? useGradientStore.getState().currentTime
            : 0;
          syncVideoMotionFrame(frameState, normalizedTime, Boolean(frameState.animation.enabled && !(animLoopRef.current?.isPaused ?? true)));
          renderPreviewScene(ctx, frameState, normalizedTime);
          publishProcessedCanvasFrame(normalizedTime);
        });
      });
    }
    return () => {
      const loop = animLoopRef.current;
      if (loop) {
        previousPlaybackRef.current = {
          time: loop.currentNormalizedTime,
          playing: !loop.isPaused,
        };
        loop.stop();
      }
    };
  }, [animation.enabled, animation.duration, animation.previewLoop, animation.fps, isWebGLReady]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', isolation: 'isolate' }}>
      {!isWebGLReady && (
        <canvas
          ref={fallbackCanvasRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'block',
            width: '100%',
            height: '100%',
            zIndex: 0,
            pointerEvents: 'none',
          }}
        />
      )}
      <div
        aria-live="polite"
        data-viewport-ui
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          zIndex: 3,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 9px',
          borderRadius: 6,
          border: '1px solid rgba(255,255,255,0.16)',
          background: isWebGLReady ? 'rgba(7, 18, 15, 0.78)' : 'rgba(20, 20, 28, 0.82)',
          color: '#f4f7fb',
          boxShadow: '0 8px 24px rgba(0,0,0,0.24)',
          fontSize: 11,
          fontWeight: 700,
          lineHeight: 1,
          letterSpacing: 0,
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: 999,
            background: isWebGLReady ? '#36d399' : '#f59e0b',
            boxShadow: isWebGLReady ? '0 0 10px rgba(54,211,153,0.65)' : '0 0 10px rgba(245,158,11,0.65)',
            flex: '0 0 auto',
          }}
        />
        <span>{isWebGLReady ? t('canvas.gpuRender') : t('common.preview')}</span>
        {!isWebGLReady && (
          <span style={{ opacity: 0.68, fontWeight: 600 }}>{t('canvas.baseOnly')}</span>
        )}
      </div>
      <canvas
        ref={canvasRef}
        id="kgg-preview-canvas"
        data-fluid-brush={editingFluid || undefined}
        width={width}
        height={height}
        className="rounded-none shadow-2xl"
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          cursor: editingFluid ? 'crosshair' : undefined,
          backgroundColor: '#3a3a3a',
          backgroundImage: 'repeating-conic-gradient(#555 0% 25%, #333 0% 50%)',
          backgroundSize: '24px 24px',
        }}
      />
      <DiffuseCompareOverlay width={width} height={height} />
      <div data-viewport-ui><WebGLPerformancePanel
        profiler={webglRef.current?.performanceProfiler ?? null}
        canvas={canvasRef.current}
        onBenchmarkFrame={() => {
          const ctx = webglRef.current;
          const frameState = latestRef.current;
          if (!ctx || !frameState) return;
          const normalizedTime = frameState.animation.enabled
            ? (animLoopRef.current?.currentNormalizedTime ?? useGradientStore.getState().currentTime)
            : 0;
          syncVideoMotionFrame(frameState, normalizedTime, Boolean(frameState.animation.enabled && !(animLoopRef.current?.isPaused ?? true)));
          renderSceneAtTime(ctx, frameState, normalizedTime, { allowEffectStackTransition: false });
        }}
      /></div>
    </div>
  );
}
