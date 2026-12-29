import { useEffect, useRef, useState } from 'react';
import {
  getRequiredExportProgramKeys,
  initWebGL,
  prepareExportPrograms,
  disposeWebGL,
  recordWebGLResourceLifecycleEvent,
  SHADER_VERSION,
  updateGradientRampTexture,
} from '../lib/webgl';
import { renderBridge } from '../lib/renderBridge';
import { AnimationLoop } from '../lib/animation';
import { renderSceneAtTime } from '../lib/renderSceneAtTime';
import { aeEffectsRuntime } from '../lib/aeEffectsRuntime';
import { publishProcessedCanvasFrame } from '../lib/processedCanvasClock';
import { getPostprocessStackSamplePadding } from '../lib/glass';
import { getIceTileRequirement } from '../lib/ice';
import { GLASS_MOTION_PROGRAM_KEYS } from '../lib/webglShaderSources';

/** Ice's strict tile margin for a scene, from the final output height. */
function iceTileRequirementFor(state: LatestState) {
  return getIceTileRequirement({
    ice: state.ice,
    effectPipeline: state.effectPipeline,
    imageGradientProtected: state.imageGradient.enabled && Boolean(state.imageGradientSource),
    outputHeight: state.height,
  });
}
import { useGradientStore } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import type { WebGLContext } from '../lib/webgl';
import type { TileRenderOptions } from '../types/rendering';
import type { GradientConfig } from '../types/gradient';
import type { LatestState } from '../types/latestState';
import { createExportStateSnapshot } from '../lib/exportRenderState';
import { registerKggControlRuntime, unregisterKggControlRuntime } from '../lib/kggControlRuntime';
import { mountKggE2EBridge } from '../lib/e2eBridge';
import { KggRuntimeBridgeClient } from '../lib/kggRuntimeBridgeClient';
import { isTauriWebView, resolveKggRuntimeBridgeConfig } from '../lib/kggRuntimeBridgeConfig';
import type { KggControlProjectAdapter, KggControlRuntime, KggControlUiAdapter } from '../lib/kggControlRuntime';
import { getWebGL2Availability, isWebGL2UnavailableError, markWebGL2AvailabilityUnknown } from '../lib/webglCapability';
import {
  acquireSharedWebGLInitRequest,
  bindWebGLContextLossHandlers,
  releaseSharedWebGLInitRequest,
  shouldDisposeResolvedWebGLRequest,
  type SharedWebGLInitRequest,
} from './webglLifecycle';
import { markShaderWarmupUnavailable, startShaderWarmup } from '../lib/shaderWarmup';
import { createPreviewShaderWarmupHost } from '../lib/shaderWarmupHost';

export function useWebGL(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  animLoopRef: React.MutableRefObject<AnimationLoop | null>,
  gradient: GradientConfig,
  controlAdapters: { ui?: KggControlUiAdapter; project?: KggControlProjectAdapter } = {},
) {
  const webglRef = useRef<WebGLContext | null>(null);
  const controlRuntimeRef = useRef<KggControlRuntime | null>(null);
  const latestRef = useRef<LatestState | null>(null);
  const initRequestRef = useRef<SharedWebGLInitRequest<HTMLCanvasElement, WebGLContext> | null>(null);
  const compiledShaderVersionRef = useRef(0); // コンパイル済みシェーダーのバージョン
  const [isWebGLReady, setIsWebGLReady] = useState(false);
  const [contextEpoch, setContextEpoch] = useState(0);
  const shaderVersion = SHADER_VERSION;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    return bindWebGLContextLossHandlers(canvas, {
      getContext: () => webglRef.current,
      clearContext: () => { webglRef.current = null; },
      disposeContext: disposeWebGL,
      recordEvent: recordWebGLResourceLifecycleEvent,
      onLost: () => {
        compiledShaderVersionRef.current = 0;
        markWebGL2AvailabilityUnknown();
        setIsWebGLReady(false);
      },
      onRestored: () => {
        markWebGL2AvailabilityUnknown();
        setContextEpoch(epoch => epoch + 1);
      },
    });
  }, [canvasRef]);

  // WebGL 初期化（非同期・stale チェック付き）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    // stale 検出: 古いコンテキストで必要な uniform が未登録なら再初期化
    // SHADER_VERSION が変わった場合（GLSL が HMR で更新された場合）も再初期化
    const stale = webglRef.current !== null && (
      webglRef.current.gl.canvas !== canvas ||
      webglRef.current.uniforms['u_imageGradientEnabled'] === undefined ||
      webglRef.current.uniforms['u_manualDistortEnabled'] === undefined ||
      webglRef.current.stretchProgram === undefined ||
      webglRef.current.postprocessProgram === undefined ||
      webglRef.current.blurProgram === undefined ||
      compiledShaderVersionRef.current !== shaderVersion
    );
    if (webglRef.current && !stale) {
      setIsWebGLReady(true);
      return;
    }

    setIsWebGLReady(false);
    if (getWebGL2Availability() === 'unavailable') {
      markShaderWarmupUnavailable();
      return;
    }

    // StrictMode は setup → cleanup → setup を意図的に行う。同じ canvas/version の
    // 初期化Promiseを共有することで、最初のcleanupが進行中のGPUコンパイルを無効化しない。
    // HMRでversionが変わった場合は、ドライバー上のlinkProgramを並列化しないよう直列実行する。
    const { request } = acquireSharedWebGLInitRequest(
      initRequestRef.current,
      canvas,
      shaderVersion,
      () => initWebGL(canvas),
    );
    if (initRequestRef.current !== request) {
      initRequestRef.current = request;
      void request.promise.then(
        () => {
          if (initRequestRef.current === request) initRequestRef.current = null;
        },
        () => {
          if (initRequestRef.current === request) initRequestRef.current = null;
        },
      );
    }

    void request.promise.then(ctx => {
      if (disposed) {
        // StrictMode can clean up one effect setup while a second setup shares
        // the same initialization promise. Only release the context when no
        // setup still owns the in-flight request.
        if (shouldDisposeResolvedWebGLRequest(request, disposed)) disposeWebGL(ctx);
        return;
      }
      webglRef.current = ctx;
      compiledShaderVersionRef.current = shaderVersion;
      setIsWebGLReady(true);
    }).catch(e => {
      if (disposed) return;
      markShaderWarmupUnavailable();
      if (isWebGL2UnavailableError(e)) {
        setIsWebGLReady(false);
        return;
      }
      console.error('WebGL init failed:', e);
      setIsWebGLReady(false);
    });

    return () => {
      disposed = true;
      releaseSharedWebGLInitRequest(request);
      const current = webglRef.current;
      if (current && current.gl.canvas === canvas) {
        disposeWebGL(current);
        webglRef.current = null;
        compiledShaderVersionRef.current = 0;
        setIsWebGLReady(false);
      }
    };
  }, [canvasRef, shaderVersion, contextEpoch]);

  // renderBridge への登録
  useEffect(() => {
    renderBridge.register(
      (t: number, nt?: number, tile?: TileRenderOptions) => {
        const ctx = webglRef.current;
        const latest = latestRef.current;
        if (!ctx || !latest) return;
        const totalDuration = Math.max((latest.animation.speed ?? 1) * (latest.animation.duration ?? 1), 0.0001);
        const normalizedTime = nt !== undefined ? nt : t / totalDuration;
        renderSceneAtTime(ctx, latest, normalizedTime, { tile, renderSessionId: 'preview' });
        // Keep the 3D output canvases in sync for every bridge-owned preview
        // render, including the cleanup render after an export preparation or
        // first-frame failure.
        publishProcessedCanvasFrame(normalizedTime);
      },
      () => { animLoopRef.current?.stop(); },
      () => { animLoopRef.current?.start(); },
      () => getPostprocessStackSamplePadding(
        latestRef.current?.postprocess,
        latestRef.current?.effectPipeline,
        latestRef.current ? iceTileRequirementFor(latestRef.current) : null,
      ),
      () => (latestRef.current
        ? iceTileRequirementFor(latestRef.current)
        : { padding: 0, unsupportedReason: null }),
    );
    renderBridge.registerExportRenderer(async (signal?: AbortSignal) => {
      const ctx = webglRef.current;
      const latest = latestRef.current;
      if (!ctx || !latest) throw new Error('WebGL export renderer is not ready');

      const snapshot = createExportStateSnapshot(latest);
      // The export snapshot fixes Ice's margin from the radius limits, so a
      // key that raises refraction later in the clip still fits.
      const tileRequirement = iceTileRequirementFor(snapshot);
      const tilePadding = getPostprocessStackSamplePadding(
        snapshot.postprocess,
        snapshot.effectPipeline,
        tileRequirement,
      );
      await prepareExportPrograms(ctx, snapshot, signal);
      const requiredPrograms = getRequiredExportProgramKeys(snapshot);

      return {
        renderAtTime: (_time, normalizedTime = 0, tile) => {
          renderSceneAtTime(ctx, snapshot, normalizedTime, {
            tile,
            allowEffectStackTransition: false,
            renderSessionId: 'export',
          });
        },
        finishGpu: () => ctx.gl.finish(),
        applyAeEffects: timing => aeEffectsRuntime.applyToCanvas(ctx, snapshot.aeEffects, timing),
        tilePadding,
        tileRequirement,
        diagnostics: {
          effectStack: snapshot.effectPipeline.effectStack
            .filter(layer => layer.enabled)
            .map(layer => layer.kind),
          requiredPrograms,
          readyPrograms: requiredPrograms,
          glassFallback: !ctx.glassProgram && ctx.glassFallbackActive,
          glassV2Fallback: (!ctx.glassV2Program && ctx.glassV2FallbackActive)
            || GLASS_MOTION_PROGRAM_KEYS.some(key => requiredPrograms.includes(key) && ctx.lazyProgramState[key].fallback),
          glassTileFallback: !ctx.glassTileProgram && ctx.glassTileFallbackActive,
          canvasSize: [snapshot.width, snapshot.height],
          tilePadding,
        },
        restorePreview: () => {
          const currentContext = webglRef.current;
          const currentState = latestRef.current;
          if (!currentContext || !currentState) return;
          const normalizedTime = currentState.animation.enabled
            ? (animLoopRef.current?.currentNormalizedTime ?? useGradientStore.getState().currentTime)
            : 0;
          renderSceneAtTime(currentContext, currentState, normalizedTime, {});
          // Cone/Cloth output canvases consume the processed source through
          // this clock. Publish the restored frame as well, otherwise Cone
          // can keep the last export frame after a stopped/failed export.
          publishProcessedCanvasFrame(normalizedTime);
        },
      };
    });
    renderBridge.registerPause(
      () => {
        const loop = animLoopRef.current;
        const state = useGradientStore.getState();
        if (!loop || !state.animation.enabled) {
          renderBridge.requestPlay();
          applicationCommands.setAnimation({ enabled: true });
          return;
        }
        if (loop.isPaused && loop.currentNormalizedTime >= 0.999999) {
          loop.seekTo(0);
        }
        loop.togglePause();
        applicationCommands.setCurrentTime(loop.currentNormalizedTime);
      },
      () => animLoopRef.current?.isPaused ?? false,
      () => animLoopRef.current?.currentLoopTime ?? 0,
      (normalizedTime: number) => {
        const loop = animLoopRef.current;
        loop?.seekTo(normalizedTime);
        const snappedTime = loop?.currentNormalizedTime ?? normalizedTime;
        applicationCommands.setCurrentTime(snappedTime);
        const ctx = webglRef.current;
        const latest = latestRef.current;
        if (ctx && latest) {
          renderSceneAtTime(ctx, latest, snappedTime, {});
        }
      },
      () => animLoopRef.current?.currentNormalizedTime ?? useGradientStore.getState().currentTime,
      () => {
        const loop = animLoopRef.current;
        if (!loop || loop.isPaused) return false;
        loop.pause();
        return true;
      },
      () => {
        const loop = animLoopRef.current;
        if (!loop) return;
        if (loop.isPaused) loop.resume();
        else loop.start();
      },
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The control runtime and E2E bridge must exist as soon as the canvas is
  // mounted. E2E methods wait for WebGL readiness themselves.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stopE2EBridge: (() => void) | null = null;
    const runtime = registerKggControlRuntime({
      canvas,
      getWebGLContext: () => webglRef.current,
      ui: controlAdapters.ui,
      project: controlAdapters.project,
    });
    controlRuntimeRef.current = runtime;
    if (import.meta.env.DEV && import.meta.env.VITE_KGG_E2E === '1') {
      stopE2EBridge = mountKggE2EBridge({
        canvas,
        getWebGLContext: () => webglRef.current,
        runtime,
      });
    }
    return () => {
      stopE2EBridge?.();
      if (controlRuntimeRef.current === runtime) controlRuntimeRef.current = null;
      unregisterKggControlRuntime(runtime);
    };
  }, [canvasRef, controlAdapters.ui, controlAdapters.project]);

  // MCP developer interface bridge. It is opt-in: without both environment
  // variables the renderer has no polling loop or external surface. Unlike
  // the E2E bridge, MCP starts only after WebGL is ready.
  useEffect(() => {
    if (!isWebGLReady) return;
    const canvas = canvasRef.current;
    const runtime = controlRuntimeRef.current;
    if (!canvas || !runtime) return;
    const bridgeConfig = import.meta.env.DEV
      ? resolveKggRuntimeBridgeConfig({
        bridgeUrl: import.meta.env.VITE_KGG_MCP_BRIDGE_URL as string | undefined,
        token: import.meta.env.VITE_KGG_MCP_TOKEN as string | undefined,
        isTauriDevelopment: import.meta.env.VITE_KGG_TAURI_DEV === '1'
          || isTauriWebView(),
        isDevelopment: true,
      })
      : null;
    const bridge = bridgeConfig
      ? new KggRuntimeBridgeClient({
        baseUrl: bridgeConfig.baseUrl,
        token: bridgeConfig.token,
        handleRequest: (method, params) => runtime.handleRequest(method, params),
      })
      : null;
    bridge?.start();
    return () => {
      bridge?.stop();
    };
  }, [canvasRef, isWebGLReady, controlAdapters.ui, controlAdapters.project]);

  // 現在のシーンに必要なShaderを優先し、残りのEffect Stack用Shaderを
  // アイドル時間に1つずつ事前コンパイルする。context lost/破棄時は停止する。
  useEffect(() => {
    if (!isWebGLReady) return;
    const ctx = webglRef.current;
    if (!ctx) return;
    return startShaderWarmup(createPreviewShaderWarmupHost(ctx, () => latestRef.current));
  }, [isWebGLReady]);

  // グラデーションランプテクスチャの更新
  useEffect(() => {
    const ctx = webglRef.current;
    if (!ctx) return;
    updateGradientRampTexture(ctx, gradient);
  }, [gradient, isWebGLReady]);

  return { webglRef, latestRef, isWebGLReady };
}
