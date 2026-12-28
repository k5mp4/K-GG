import { releaseAeEffectsPass } from './aeEffectsPass';
import type { ClothGradientConfig } from '../types/clothGradient';
import { ClothGradientRenderer } from './clothGradientRenderer';
import { normalizeFlowGradientConfig, type FlowGradientConfig } from '../types/flowGradient';
import {
  createFlowGradientResources,
  resetFlowGradientResources,
  resizeFlowGradientResources,
  disposeFlowGradientResources,
  type FlowGradientResources,
  renderFlowGradient,
} from './flowGradientRenderer';
import type { GradientConfig } from '../types/gradient';
import {
  DEFAULT_CONE_VIEW,
  normalizeConeViewConfig,
  type ConeViewConfig,
} from '../types/coneView';
import type { NoiseDistortionConfig, DiffuseConfig, SlitScanConfig, StretchConfig, NormalMapConfig, ManualDistortConfig, PostprocessConfig, PostprocessStackKind, EffectPipelineConfig } from '../types/distortion';
import { DEFAULT_DIFFUSE_ASCII_CHARSET, DEFAULT_DIFFUSE_BACKGROUND_COLOR, DIFFUSE_COLOR_PICKS, DIFFUSE_GRAIN_PATTERNS, POSTPROCESS_KALEIDOSCOPE_SHADER_IDS, getEffectiveDiffuseColorPick, normalizeDiffuseGrainPattern, type DiffuseColorPick } from '../types/distortion';
import { BLUE_NOISE_SIZE, createDiffuseBlueNoiseTexels } from './blueNoise';
import { IMAGE_GRADIENT_DEFAULTS, type ImageGradientConfig } from '../types/imageGradient';
import { GRADIENT_ANCHOR_DEFAULTS, defaultBezierControlsForAnchors } from '../store/documentModel';
import { normalizeMeshGradientConfig, type MeshGradientConfig } from '../types/gradient';
import { buildRampTextureData, RAMP_TEX_WIDTH } from './gradientRampUtils';
import {
  GENERATOR_WITHOUT_NOISE_VARIANT,
  getInitialProgramSource,
  getProgramSource,
  getThreeDProgramKey,
  isNoiseVariantProgramKey,
  getNoiseTypeIndex,
  isThreeDProgramKey,
  getGlassProgramKey,
  isGlassMotionProgramKey,
  NOISE_TYPE_MAP,
  NOISE_VARIANT_PROGRAM_KEYS,
  SHADER_VERSION,
  type LazyProgramKey,
  type NoiseVariantProgramKey,
  type ThreeDProgramKey,
  type GlassMotionProgramKey,
  type GlassProgramKey,
} from './webglShaderSources';
import {
  collectGpuDiagnostics,
  optimizeNoiseDistortion,
  optimizeNormalMap,
  optimizePostprocess,
  optimizeStretch,
} from './gpuDiagnostics';
import { recordShaderError } from './shaderDiagnostics';
import type { GpuDiagnostics, RenderOptimization } from './gpuDiagnostics';
import {
  isGlassOpticallyIdentity,
  normalizeGlassRenderParameters,
  normalizeGlassV2ColorParameters,
  GLASS_SURFACE_TYPE_INDEX,
} from './glass';
import { isGlassTileOpticallyIdentity, normalizeGlassTileRenderParameters } from './glassTile';
import { getActivePostprocessStackLayers } from './postprocessStack';
import {
  generatorNeedsNoiseVariant,
  getNoiseProgramVariants,
  getRequiredSceneProgramKeys,
  getSceneNoiseProgramVariants,
  getSceneRenderPlan,
  getSceneRenderPlanInput,
  type NoiseProgramVariants,
} from './sceneRenderPlan';
import { buildDiffuseBezierLut, normalizeDiffuseBezier } from './diffuseCurve';
import { normalizeBoundaryCurves } from './boundaryCurve';
import { createColorFieldRenderer, type ColorFieldRenderer } from './colorFieldRenderer';
import {
  createColorRegionsRenderer,
  type ColorRegionsCompositeRegionInput,
  type ColorRegionsFrameBeginInput,
  type ColorRegionsRenderer,
} from './colorRegionsRenderer';
import { packPoints, sampleFreePoints } from './freeform';
import { normalizeAgate } from './agate';
import { getContourField } from './contourField';
import { normalizeFlowLines } from './flowLines';
import { normalizeStrata } from './strata';
import { normalizeFolds } from './folds';
import { normalizeMisregistration } from './misregistration';
import { normalizeQuasicrystal } from './quasicrystal';
import { normalizeScales } from './scales';
import { normalizeThinFilm } from './thinFilm';
import { normalizeVeil } from './veil';
import { normalizeInterference } from './interference';
import { resolvePatternPhase, type PatternBase } from './surfacePattern';
import { getActiveSurfacePattern, isSurfacePatternType, withoutNoiseLayer, type SurfacePatternSettings, type SurfacePatternType } from './surfacePatterns';
import { normalizeReactionDiffusion } from './reactionDiffusion';
import { createReactionDiffusionRenderer, type ReactionDiffusionRenderer, type ReactionField } from './reactionDiffusionRenderer';
import { buildMeshGradientField, MESH_FIELD_SIZE, MESH_FIELD_SUBDIVISIONS } from './meshGradientField';
import { DEFAULT_MATERIAL_FIELD, normalizeMaterialFieldConfig, type MaterialFieldConfig } from '../types/materialField';
import { getMaterialFieldUniforms } from './materialField';
import { DEFAULT_ICE, isIceOpticallyIdentity, normalizeIceConfig, type IceConfig } from '../types/ice';
import { getIceUniformValues } from './ice';
import { noiseAngleDegreesForShader, noiseAngleRadiansForShader } from './noiseAngle';
import { getChladniUniformValues } from './chladniNoise';
import { clampParameter, getParameterLimit } from './parameterLimits';
import { getAnimationDirectionVector } from './animationDirection';
import { getSlitAnimationPhase } from './slitAnimation';
import { getSlitEdgeUniform } from './slitEdge';
import { shouldRenderNormalMap } from './normalMap';
import { VORONOI_DISTANCE_MAP, VORONOI_FEATURE_MAP } from './voronoi';
import type { LatestState } from '../types/latestState';
import { DEFAULT_SEAMLESS, normalizeSeamlessConfig, type SeamlessConfig } from '../types/seamless';
import {
  exportDiagnosticsEnabled,
  recordGlassPassDiagnostics,
} from './exportDiagnostics';
import {
  createWebGLPerformanceProfiler,
  getSafeWebGLExtension,
  loadDevelopmentWebGLTools,
  type WebGLPerformanceProfiler,
  type DevelopmentTools,
} from './webglPerformance';
import type { PerformanceSnapshot } from '../types/webglPerformance';
import { createWebGL2Context, WebGL2UnavailableError } from './webglCapability';
import type { TileRenderOptions } from '../types/rendering';
import { createWebGLFramebufferWithTexture, createWebGLTexture2D, ensureWebGLTargetStorage, recordWebGLTargetStorage } from './webglResources';
import {
  CORE_RENDER_TARGETS,
  FULL_RENDER_TARGETS,
  isEffectStackLayerEnabled,
  DISTORT_CHROMA_MIN_LENS_BLUR,
  type RenderPlanFallbackProgram,
  type RenderTargetKey,
  type V2RenderPlan,
} from './effectPipeline';
import { installWebGLResourceLedger, type WebGLResourceLedger } from './webglResourceLedger';
import { normalizeDatamoshConfig, type DatamoshConfig } from '../types/datamosh';
import { getVideoMotionRuntime } from './videoMotionRuntime';
import { getFieldModel } from './fieldModelRuntime';
import { VIDEO_MOTION_FIELD_HEIGHT, VIDEO_MOTION_FIELD_WIDTH } from './videoMotionSource';
import { getThreeDRenderParams } from './coneView';
import { bindFieldModelTexture, uploadThreeDUniforms } from './threeDUniforms';
import { DEFAULT_DISTORT_CHROMA, normalizeDistortChromaConfig, resolveDistortChromaColors, type DistortChromaConfig } from '../types/distortChroma';
import { DEFAULT_TEXTURE, normalizeTextureConfig, resolveTextureLightAngle, type TextureConfig } from '../types/texture';
import {
  evaluateShapesReveal,
  normalizeShapesConfig,
  resolveShapesFillPhase,
  SHAPES_WIPE_SOFTNESS,
  type ShapesConfig,
} from '../types/shapes';
import type { ShapesMask } from './shapesLibrary';

export type { TileRenderOptions } from '../types/rendering';

export { SHADER_VERSION };

type ShaderCompileExt = { COMPLETION_STATUS_KHR: number } | null;
const PARALLEL_SHADER_COMPILE_TIMEOUT_MS = 30_000;
const GLASS_PARALLEL_SHADER_COMPILE_TIMEOUT_MS = Number.POSITIVE_INFINITY;
type TextureStackKind = PostprocessStackKind | 'diffuse' | 'noise' | 'slit';
type LazyProgramState = {
  promise: Promise<void> | null;
  failed: boolean;
  timedOut: boolean;
  fallback: boolean;
  /** Last status sent when this variant was selected. */
  reported?: 'ready' | 'failed' | 'loading';
};

/**
 * Lazy compile priority. `demand` is a program the current frame or an export
 * needs, `prefetch` is a likely next interaction (for example hovering an
 * Effect Stack row), and `warmup` is idle background preparation.
 */
export type LazyCompilePriority = 'demand' | 'prefetch' | 'warmup';

const LAZY_COMPILE_PRIORITY_RANK: Record<LazyCompilePriority, number> = {
  demand: 0,
  prefetch: 1,
  warmup: 2,
};

export type SerialAsyncQueue = {
  enqueue<T>(task: () => Promise<T>, options?: { priority?: LazyCompilePriority; id?: string }): Promise<T>;
  /** Raises the priority of a task that is still waiting. Running or unknown tasks are unchanged. */
  promote(id: string, priority: LazyCompilePriority): void;
};

/**
 * Runs one task at a time. Waiting tasks start in priority order and in FIFO
 * order within the same priority, so user demand never queues behind idle
 * warmup. A running task is never preempted.
 */
export function createSerialAsyncQueue(): SerialAsyncQueue {
  type Entry = { id?: string; rank: number; order: number; start: () => void };
  const pending: Entry[] = [];
  let running = false;
  let order = 0;

  const pump = () => {
    if (running || pending.length === 0) return;
    let nextIndex = 0;
    for (let index = 1; index < pending.length; index++) {
      const candidate = pending[index];
      const best = pending[nextIndex];
      if (candidate.rank < best.rank || (candidate.rank === best.rank && candidate.order < best.order)) {
        nextIndex = index;
      }
    }
    const [entry] = pending.splice(nextIndex, 1);
    running = true;
    entry.start();
  };

  return {
    enqueue<T>(task: () => Promise<T>, options: { priority?: LazyCompilePriority; id?: string } = {}): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        pending.push({
          id: options.id,
          rank: LAZY_COMPILE_PRIORITY_RANK[options.priority ?? 'demand'],
          order: order++,
          start: () => {
            Promise.resolve()
              .then(task)
              .then(resolve, reject)
              .finally(() => {
                running = false;
                pump();
              });
          },
        });
        pump();
      });
    },
    promote(id: string, priority: LazyCompilePriority): void {
      const rank = LAZY_COMPILE_PRIORITY_RANK[priority];
      for (const entry of pending) {
        if (entry.id === id && rank < entry.rank) {
          // Join the new priority at the back, as if it had been requested now.
          entry.rank = rank;
          entry.order = order++;
        }
      }
    },
  };
}

/**
 * webgl-lint records program/uniform metadata from the synchronous link
 * callback. KHR_parallel_shader_compile can report LINK_STATUS before that
 * metadata is available, which leaves webgl-lint with no entry for the
 * program. Keep the parallel path for normal startup, but use synchronous
 * linking whenever development validation is enabled.
 */
export function selectShaderCompileExtension(
  extension: ShaderCompileExt,
  validationEnabled: boolean,
): ShaderCompileExt {
  return validationEnabled ? null : extension;
}

export function selectShaderCompileExtensionForSnapshot(
  extension: ShaderCompileExt,
  snapshot: Pick<PerformanceSnapshot, 'validationAvailable' | 'validationEnabled'> | null | undefined,
): ShaderCompileExt {
  return selectShaderCompileExtension(extension, snapshot?.validationEnabled ?? false);
}

const EFFECT_STACK_TRANSITION_FRAGMENT_SHADER = `
  precision mediump float;
  uniform sampler2D u_transitionFrom;
  uniform sampler2D u_transitionTo;
  uniform float u_transitionProgress;
  uniform vec2 u_resolution;
  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    gl_FragColor = mix(
      texture2D(u_transitionFrom, uv),
      texture2D(u_transitionTo, uv),
      clamp(u_transitionProgress, 0.0, 1.0)
    );
  }
`;

/**
 * 変位マップのTextureと、最後に転送した入力。GeneratorとDistortレイヤーは同じフレームで
 * 別の変位を使うため、Textureとcacheを共有すると毎フレーム両方のCPU再サンプリングが走る。
 */
type DistortMapSlot = {
  texture: WebGLTexture;
  displacement: number[] | null;
  smoothMask: number[] | null;
  mapResolution: number;
};

export type WebGLContext = {
  simulation?: { draw: () => void; dispose: () => void };
  gl: WebGL2RenderingContext;
  performanceProfiler: WebGLPerformanceProfiler | null;
  gpuDiagnostics: GpuDiagnostics;
  renderOptimization: RenderOptimization;
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
  geometryBuffer: WebGLBuffer;
  transitionGeometryBuffer: WebGLBuffer;
  generatorProgram: WebGLProgram | null;
  generatorUniforms: Record<string, WebGLUniformLocation | null>;
  /** The Noise-free Generator compiled during init; also the Base frame while a Noise variant compiles. */
  bootstrapProgram: WebGLProgram;
  bootstrapUniforms: Record<string, WebGLUniformLocation | null>;
  /** Variant (NOISE_TYPE_MAP index) each Noise-dependent program field currently exposes. */
  activeNoiseVariants: Record<NoiseVariantProgramKey, number>;
  /** Compiled Noise variants by `noiseVariantId`, including inactive ones. */
  noiseVariantPrograms: Map<string, { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> }>;
  noiseVariantStates: Map<string, LazyProgramState>;
  /** Variants required by the active performance set are retained until that set changes. */
  retainedNoiseVariantIds?: ReadonlySet<string>;
  gradientRampTexture: WebGLTexture; // TEXTURE1: グラデーションランプ
  meshGradientTexture: WebGLTexture; // TEXTURE2: 前方向テッセレーション済みMeshフィールド
  meshGradientTextureSignature: string;
  /** Smooth Mesh and bounded Freeform fields. Created on first use; null when unsupported. */
  colorField?: ColorFieldRenderer | null;
  /** Reaction-Diffusion simulations. Created on first use; null when unsupported. */
  reactionDiffusion?: ReactionDiffusionRenderer | null;
  /** Per-region composited gradient renderer for loaded images/SVGs. */
  colorRegionsRenderer?: ColorRegionsRenderer | null;
  diffuseCurveTexture: WebGLTexture; // TEXTURE8: Diffuse輝度カーブLUT
  diffuseCurveSignature: string;
  diffuseBlueNoiseTexture: WebGLTexture; // TEXTURE13: Diffuse Blue Noise（初回使用時に生成）
  diffuseBlueNoiseReady: boolean;
  diffuseAsciiTexture: WebGLTexture; // TEXTURE9: Diffuse ASCIIグリフアトラス
  diffuseAsciiSignature: string;
  diffuseAsciiCount: number;
  diffuseAsciiRows: number;
  diffuseHistogramAt: number;
  manualDistortMap: DistortMapSlot; // TEXTURE5: Generatorの手作業UV変位マップ
  distortLayerMap: DistortMapSlot; // TEXTURE5: Effect StackのDistortレイヤーの変位マップ
  sourceImageTexture: WebGLTexture; // TEXTURE4: 読み込み画像
  sourceImageCanvas: HTMLCanvasElement | null;
  imageGradientTexture: WebGLTexture; // TEXTURE7: 再配色用入力画像
  imageGradientSource: HTMLCanvasElement | null;
  imageMaskTexture: WebGLTexture; // TEXTURE6: IMAGE OVERLAY/MASK の alpha マスク
  imageMaskSource: TexImageSource | null;
  // ノーマルマップ別パス用
  normalMapProgram: WebGLProgram | null;
  normalMapUniforms: Record<string, WebGLUniformLocation | null>;
  gradFbo: WebGLFramebuffer;        // グラデーションを一時レンダリングするFBO
  gradTexture: WebGLTexture;        // TEXTURE2: グラデーション結果テクスチャ
  // Gaussian blur 用
  blurProgram: WebGLProgram | null;
  blurUniforms: Record<string, WebGLUniformLocation | null>;
  stretchProgram: WebGLProgram | null;
  stretchUniforms: Record<string, WebGLUniformLocation | null>;
  seamlessProgram: WebGLProgram | null;
  seamlessUniforms: Record<string, WebGLUniformLocation | null>;
  postprocessProgram: WebGLProgram | null;
  postprocessUniforms: Record<string, WebGLUniformLocation | null>;
  stackCoreProgram: WebGLProgram | null;
  stackCoreUniforms: Record<string, WebGLUniformLocation | null>;
  noiseStackProgram: WebGLProgram | null;
  noiseStackUniforms: Record<string, WebGLUniformLocation | null>;
  noiseDiffuseStackProgram: WebGLProgram | null;
  noiseDiffuseStackUniforms: Record<string, WebGLUniformLocation | null>;
  glassProgram: WebGLProgram | null;
  glassUniforms: Record<string, WebGLUniformLocation | null>;
  glassFallbackActive: boolean;
  glassV2Program: WebGLProgram | null;
  glassV2Uniforms: Record<string, WebGLUniformLocation | null>;
  glassV2FallbackActive: boolean;
  /** One program per moving Glass surface, compiled on demand (see GlassMotionProgramKey). */
  glassMotionPrograms: Partial<Record<GlassMotionProgramKey, { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> }>>;
  glassTileProgram: WebGLProgram | null;
  glassTileUniforms: Record<string, WebGLUniformLocation | null>;
  glassTileFallbackActive: boolean;
  prismProgram: WebGLProgram | null;
  prismUniforms: Record<string, WebGLUniformLocation | null>;
  prismCompositeProgram: WebGLProgram | null;
  prismCompositeUniforms: Record<string, WebGLUniformLocation | null>;
  particleProgram: WebGLProgram | null;
  particleUniforms: Record<string, WebGLUniformLocation | null>;
  particleVao: WebGLVertexArrayObject | null;
  particleQuadBuffer: WebGLBuffer | null;
  particleInstanceBuffer: WebGLBuffer | null;
  particleInstanceCount: number;
  particleInstanceSeed: number;
  datamoshProgram: WebGLProgram | null;
  datamoshUniforms: Record<string, WebGLUniformLocation | null>;
  /** One program per 3D shape, compiled on demand (see ThreeDProgramKey). */
  threeDPrograms: Partial<Record<ThreeDProgramKey, { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> }>>;
  textureProgram: WebGLProgram | null;
  iceProgram: WebGLProgram | null;
  iceUniforms: Record<string, WebGLUniformLocation | null>;
  textureUniforms: Record<string, WebGLUniformLocation | null>;
  /** Height map of the SANDBOX Texture stage (unit 4 during its pass). */
  textureImageTexture: WebGLTexture;
  textureImageSource: HTMLCanvasElement | null;
  distortChromaProgram: WebGLProgram | null;
  distortChromaUniforms: Record<string, WebGLUniformLocation | null>;
  /** Session-only Lens image of the Distort Chroma layer (unit 4 during its pass). */
  distortChromaImageTexture: WebGLTexture;
  distortChromaImageSource: HTMLCanvasElement | null;
  /** SANDBOX Shapes: final-stage program, mipmapped alpha mask, and captured frame. */
  shapesProgram: WebGLProgram | null;
  shapesUniforms: Record<string, WebGLUniformLocation | null>;
  shapesMaskTexture: WebGLTexture;
  shapesMaskKey: string | null;
  /** Signed distance to the Shapes outline, followed by Flow Lines. */
  contourTexture: WebGLTexture;
  contourMask: ShapesMask | null;
  shapesFrameTexture: WebGLTexture;
  shapesFrameSize: [number, number];
  /** Geometry Field model atlas (unit 13) and the model version it holds, 0 when none. */
  fieldModelTexture: WebGLTexture;
  fieldModelVersion: number;
  videoMotionFieldTexture: WebGLTexture;
  /** Ping-pong pair: one holds the previous Datamosh output, the other receives this frame. */
  datamoshHistoryFbos: [WebGLFramebuffer, WebGLFramebuffer];
  datamoshHistoryTextures: [WebGLTexture, WebGLTexture];
  /** Layer inputs indexed like the history, for the Animation Flow source. */
  datamoshInputFbos: [WebGLFramebuffer, WebGLFramebuffer];
  datamoshInputTextures: [WebGLTexture, WebGLTexture];
  datamoshHistory: DatamoshHistoryState;
  flowGradient: FlowGradientResources;
  normalFbo: WebGLFramebuffer;      // ノーマルマップ出力 (ブラー前)
  normalTexture: WebGLTexture;
  hBlurFbo: WebGLFramebuffer;       // 水平ブラー済み
  hBlurTexture: WebGLTexture;
  postprocessFboA: WebGLFramebuffer;
  postprocessTextureA: WebGLTexture;
  postprocessFboB: WebGLFramebuffer;
  postprocessTextureB: WebGLTexture;
  prismScratchFbo: WebGLFramebuffer;
  prismScratchTexture: WebGLTexture;
  prismBlurFbo: WebGLFramebuffer;
  prismBlurTexture: WebGLTexture;
  prismGlowFbo: WebGLFramebuffer;
  prismGlowTexture: WebGLTexture;
  shaderCompileExt: ShaderCompileExt;
  lazyProgramState: Record<LazyProgramKey, LazyProgramState>;
  lazyProgramCompileQueue: SerialAsyncQueue;
  resourceLedger: (WebGLResourceLedger & { restore: () => void }) | null;
  clothRenderer?: ClothGradientRenderer | null;
  clothStatus?: 'loading' | 'ready' | 'failed' | 'fallback';
  hasPresentedFrame: boolean;
  disposed: boolean;
};

type EffectStackTransitionResources = {
  program: WebGLProgram;
  from: WebGLUniformLocation | null;
  to: WebGLUniformLocation | null;
  progress: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
  textureFrom: WebGLTexture;
  textureTo: WebGLTexture;
  textureSize: [number, number];
};

const effectStackTransitionResources = new WeakMap<WebGLContext, EffectStackTransitionResources>();
type GradientRampStopSnapshot = { position: number; color: string };
type GradientRampOpacityStopSnapshot = { position: number; opacity: number };
type GradientRampCache = {
  data: Uint8Array;
  stops: readonly GradientRampStopSnapshot[];
  opacityStops: readonly GradientRampOpacityStopSnapshot[];
  rampInterpolation: GradientConfig['rampInterpolation'];
  rampMirror: boolean;
  rampColorMode: GradientConfig['rampColorMode'];
  rampVariable: number;
  rampRepeat: number;
  rampOffset: number;
};
const gradientRampCache = new WeakMap<WebGLContext, GradientRampCache>();
const registeredWebGLContexts = new WeakMap<HTMLCanvasElement, WebGL2RenderingContext>();
const webglLifecycleHandlers = new WeakMap<HTMLCanvasElement, {
  lost: (event: Event) => void;
  restored: () => void;
}>();

export function recordWebGLResourceLifecycleEvent(
  event: 'context-lost' | 'context-restored' | 'dispose',
  ledger: WebGLResourceLedger,
): void {
  if (!import.meta.env.DEV) return;
  const root = globalThis as typeof globalThis & {
    __KGG_WEBGL_RESOURCE_EVENTS__?: unknown[];
  };
  const events = root.__KGG_WEBGL_RESOURCE_EVENTS__ ?? (root.__KGG_WEBGL_RESOURCE_EVENTS__ = []);
  events.push({ event, resources: ledger.snapshot(), timestamp: new Date().toISOString() });
  if (events.length > 128) events.splice(0, events.length - 128);
}

export function getRegisteredWebGLContext(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  return registeredWebGLContexts.get(canvas) ?? null;
}

const DIFFUSE_REFERENCE_WIDTH = 1920;
const DIFFUSE_REFERENCE_HEIGHT = 1080;
const DIFFUSE_REFERENCE_AREA = DIFFUSE_REFERENCE_WIDTH * DIFFUSE_REFERENCE_HEIGHT;
const DISTORT_TEXTURE_UPSCALE = 4;
const DISTORT_TEXTURE_MIN_RESOLUTION = 256;
const DISTORT_TEXTURE_MAX_RESOLUTION = 512;

function diffuseResolutionScale(width: number, height: number): number {
  if (width <= 0 || height <= 0) return 1;
  return Math.sqrt((width * height) / DIFFUSE_REFERENCE_AREA);
}

function clampNumber(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function distortTextureResolution(mapResolution: number): number {
  const resolution = Math.max(1, Math.floor(mapResolution) || 1);
  const upscaled = resolution < DISTORT_TEXTURE_MIN_RESOLUTION
    ? DISTORT_TEXTURE_MIN_RESOLUTION
    : resolution * DISTORT_TEXTURE_UPSCALE;
  return Math.max(resolution, Math.min(DISTORT_TEXTURE_MAX_RESOLUTION, upscaled));
}

function catmullRom(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * b +
    (-a + c) * t +
    (2 * a - 5 * b + 4 * c - d) * t2 +
    (-a + 3 * b - 3 * c + d) * t3
  );
}

function sampleManualDistortChannel(
  displacement: number[],
  smoothMask: number[] | undefined,
  resolution: number,
  x: number,
  y: number,
  channel: 0 | 1 | 2,
): number {
  const baseX = Math.floor(x);
  const baseY = Math.floor(y);
  const tx = x - baseX;
  const ty = y - baseY;
  const rows = [0, 0, 0, 0];

  for (let row = 0; row < 4; row++) {
    const sy = clampNumber(baseY + row - 1, 0, resolution - 1);
    const values = [0, 0, 0, 0];
    for (let col = 0; col < 4; col++) {
      const sx = clampNumber(baseX + col - 1, 0, resolution - 1);
      const cellIdx = sy * resolution + sx;
      values[col] = channel === 2
        ? smoothMask?.[cellIdx] ?? 0
        : displacement[cellIdx * 2 + channel] ?? 0;
    }
    rows[row] = catmullRom(values[0], values[1], values[2], values[3], tx);
  }

  return catmullRom(rows[0], rows[1], rows[2], rows[3], ty);
}

export async function initWebGL(canvas: HTMLCanvasElement): Promise<WebGLContext> {
  const developmentTools: DevelopmentTools = await loadDevelopmentWebGLTools();
  const gl = createWebGL2Context(canvas, {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    desynchronized: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
    premultipliedAlpha: false,
  });
  if (!gl) throw new WebGL2UnavailableError();
  if (gl.isContextLost()) throw new Error('WebGL context is currently lost');
  const resourceLedger = import.meta.env.DEV ? installWebGLResourceLedger(gl) : null;
  registeredWebGLContexts.set(canvas, gl);
  const performanceProfiler = createWebGLPerformanceProfiler(gl, developmentTools);
  const previousLifecycleHandlers = webglLifecycleHandlers.get(canvas);
  let initializedContext: WebGLContext | null = null;
  if (previousLifecycleHandlers) {
    canvas.removeEventListener('webglcontextlost', previousLifecycleHandlers.lost);
    canvas.removeEventListener('webglcontextrestored', previousLifecycleHandlers.restored);
  }
  const handleContextLost = (event: Event) => {
    event.preventDefault();
    resourceLedger?.markContextLost();
    if (resourceLedger) recordWebGLResourceLifecycleEvent('context-lost', resourceLedger);
    const contextEvent = event as WebGLContextEvent;
    console.warn('[WebGL context] lost', { statusMessage: contextEvent.statusMessage });
    // Applies to every raw-WebGL owner, including the hidden thumbnail.
    // UI coordinators may also dispose; disposal is deliberately idempotent.
    if (initializedContext) disposeWebGL(initializedContext);
  };
  const handleContextRestored = () => {
    resourceLedger?.markContextRestored();
    if (resourceLedger) recordWebGLResourceLifecycleEvent('context-restored', resourceLedger);
    console.info('[WebGL context] restored; renderer reinitialization is required');
  };
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);
  webglLifecycleHandlers.set(canvas, { lost: handleContextLost, restored: handleContextRestored });

  // Initialization is asynchronous and can fail after several GPU objects
  // have already been allocated. Keep a temporary ownership ledger until the
  // complete context can take over those objects.
  const ownedPrograms = new Set<WebGLProgram>();
  const ownedBuffers = new Set<WebGLBuffer>();
  const ownedTextures = new Set<WebGLTexture>();
  const ownedFramebuffers = new Set<WebGLFramebuffer>();
  let ownedFlowGradient: FlowGradientResources | null = null;
  const ownProgram = (resource: WebGLProgram) => {
    ownedPrograms.add(resource);
    return resource;
  };
  const ownBuffer = (resource: WebGLBuffer) => {
    ownedBuffers.add(resource);
    return resource;
  };
  const ownTexture = (resource: WebGLTexture) => {
    ownedTextures.add(resource);
    return resource;
  };
  const ownFramebufferPair = () => {
    const resources = createFboWithTexture(gl);
    ownedFramebuffers.add(resources.fbo);
    ownedTextures.add(resources.tex);
    return resources;
  };
  const createOwnedTexture = () => {
    const resource = gl.createTexture();
    if (!resource) throw new Error('Failed to create WebGL texture');
    return ownTexture(resource);
  };
  const cleanupFailedInitialization = () => {
    if (ownedFlowGradient) disposeFlowGradientResources(gl, ownedFlowGradient);
    for (const buffer of ownedBuffers) gl.deleteBuffer(buffer);
    for (const framebuffer of ownedFramebuffers) gl.deleteFramebuffer(framebuffer);
    for (const texture of ownedTextures) gl.deleteTexture(texture);
    for (const program of ownedPrograms) gl.deleteProgram(program);
    performanceProfiler?.dispose();
    const handlers = webglLifecycleHandlers.get(canvas);
    if (handlers?.lost === handleContextLost) {
      canvas.removeEventListener('webglcontextlost', handlers.lost);
      canvas.removeEventListener('webglcontextrestored', handlers.restored);
      webglLifecycleHandlers.delete(canvas);
    }
    if (registeredWebGLContexts.get(canvas) === gl) registeredWebGLContexts.delete(canvas);
    if (resourceLedger) {
      resourceLedger.dispose();
      recordWebGLResourceLifecycleEvent('dispose', resourceLedger);
      resourceLedger.restore();
    }
  };

  try {

  // WebGL テクスチャサイズ制限を確認（デバッグ用）
  const canvasWidth = canvas.width;
  const canvasHeight = canvas.height;
  const dbW = gl.drawingBufferWidth;
  const dbH = gl.drawingBufferHeight;
  const clamped = dbW !== canvasWidth || dbH !== canvasHeight;
  const gpuDiagnostics = await collectGpuDiagnostics(gl);
  const { maxTextureSize, maxRenderbufferSize, maxViewportDims } = gpuDiagnostics.webgl;
  if (gl.isContextLost()) throw new Error('WebGL context was lost during initialization');
  const renderOptimization = gpuDiagnostics.optimization;

  if (clamped) {
    console.warn(
      `[WebGL diag] DrawingBuffer was clamped: requested ${canvasWidth}×${canvasHeight}, ` +
      `got ${dbW}×${dbH}. Output will be partially black because viewport extends beyond actual buffer.`
    );
  }
  if (canvasWidth > maxTextureSize || canvasHeight > maxTextureSize) {
    console.warn(
      `[WebGL diag] Canvas size (${canvasWidth}×${canvasHeight}) exceeds MAX_TEXTURE_SIZE (${maxTextureSize}). ` +
      `Rendering may fail or produce black output.`
    );
  }
  if (canvasWidth > maxRenderbufferSize || canvasHeight > maxRenderbufferSize) {
    console.warn(
      `[WebGL diag] Canvas size (${canvasWidth}×${canvasHeight}) exceeds MAX_RENDERBUFFER_SIZE (${maxRenderbufferSize}).`
    );
  }
  if (canvasWidth > maxViewportDims[0] || canvasHeight > maxViewportDims[1]) {
    console.warn(
      `[WebGL diag] Canvas size (${canvasWidth}×${canvasHeight}) exceeds MAX_VIEWPORT_DIMS (${maxViewportDims[0]}×${maxViewportDims[1]}).`
    );
  }

  // 浮動小数点テクスチャのリニアフィルタリングとFBOアタッチメント用拡張
  getSafeWebGLExtension(gl, 'OES_texture_float_linear');
  getSafeWebGLExtension(gl, 'EXT_color_buffer_float');

  // KHR_parallel_shader_compile: シェーダーコンパイルを非同期化してメインスレッドをブロックしない
  const ext = getSafeWebGLExtension<ShaderCompileExt>(gl, 'KHR_parallel_shader_compile');
  const shaderCompileExt = selectShaderCompileExtensionForSnapshot(
    ext,
    performanceProfiler?.getSnapshot(),
  );
  // 初期表示はメインのグラデーションプログラムだけを待つ。
  // 補助プログラムは init 完了後に順次コンパイルし、最初のグラデーション表示を早める。
  const initialSource = getInitialProgramSource();
  const program = ownProgram(await createProgramAsync(gl, initialSource.fragment, shaderCompileExt, initialSource.vertex));
  const geometryBuffer = ownBuffer(setupGeometry(gl, program));
  const transitionProgram = ownProgram(await createProgramAsync(
    gl,
    EFFECT_STACK_TRANSITION_FRAGMENT_SHADER,
    shaderCompileExt,
    initialSource.vertex,
    'effect-stack-transition',
  ));
  const transitionGeometryBuffer = ownBuffer(setupGeometry(gl, transitionProgram));
  // Reflect every active uniform: this program stays the Noise-free
  // Generator, so a hand-written subset could silently drop an upload.
  const uniforms = getGeneratorUniforms(gl, program);
  const imageMaskTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, imageMaskTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const gradientRampTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, gradientRampTexture);
  const initRamp = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) { initRamp[i * 4] = i; initRamp[i * 4 + 1] = i; initRamp[i * 4 + 2] = i; initRamp[i * 4 + 3] = 255; }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, initRamp);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const meshGradientTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, meshGradientTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MESH_FIELD_SIZE, MESH_FIELD_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(MESH_FIELD_SIZE * MESH_FIELD_SIZE * 4));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const diffuseCurveTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, diffuseCurveTexture);
  const identityCurve = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    identityCurve[i * 4] = i;
    identityCurve[i * 4 + 1] = i;
    identityCurve[i * 4 + 2] = i;
    identityCurve[i * 4 + 3] = 255;
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, identityCurve);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const diffuseBlueNoiseTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, diffuseBlueNoiseTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4));
  // NEAREST keeps the lattice values; linear filtering would average the blue noise away.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const diffuseAsciiTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, diffuseAsciiTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ASCII_ATLAS_WIDTH, ASCII_ATLAS_HEIGHT, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const createDistortMapSlot = (): DistortMapSlot => {
    const texture = createOwnedTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array([0.5, 0.5, 0.0, 1.0]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { texture, displacement: null, smoothMask: null, mapResolution: 0 };
  };
  const manualDistortMap = createDistortMapSlot();
  const distortLayerMap = createDistortMapSlot();
  const sourceImageTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, sourceImageTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const imageGradientTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, imageGradientTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const textureImageTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, textureImageTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  // The tile fit repeats the image, so the wrap mode must repeat too.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const distortChromaImageTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, distortChromaImageTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shapesMaskTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, shapesMaskTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const contourTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, contourTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array([1]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shapesFrameTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, shapesFrameTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fieldModelTexture = createOwnedTexture();
  gl.bindTexture(gl.TEXTURE_2D, fieldModelTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 0, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const videoMotionFieldTexture = createOwnedTexture();
  const initialMotionField = new Uint8Array(VIDEO_MOTION_FIELD_WIDTH * VIDEO_MOTION_FIELD_HEIGHT * 4);
  for (let index = 0; index < initialMotionField.length; index += 4) {
    initialMotionField[index] = 128;
    initialMotionField[index + 1] = 128;
    initialMotionField[index + 3] = 0;
  }
  gl.bindTexture(gl.TEXTURE_2D, videoMotionFieldTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, VIDEO_MOTION_FIELD_WIDTH, VIDEO_MOTION_FIELD_HEIGHT, 0, gl.RGBA, gl.UNSIGNED_BYTE, initialMotionField);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.useProgram(program);
  const { fbo: normalFbo, tex: normalTexture } = ownFramebufferPair();
  const { fbo: hBlurFbo, tex: hBlurTexture } = ownFramebufferPair();
  const { fbo: gradFbo, tex: gradTexture } = ownFramebufferPair();
  const { fbo: postprocessFboA, tex: postprocessTextureA } = ownFramebufferPair();
  const { fbo: postprocessFboB, tex: postprocessTextureB } = ownFramebufferPair();
  const { fbo: prismScratchFbo, tex: prismScratchTexture } = ownFramebufferPair();
  const { fbo: prismBlurFbo, tex: prismBlurTexture } = ownFramebufferPair();
  const { fbo: prismGlowFbo, tex: prismGlowTexture } = ownFramebufferPair();
  const { fbo: datamoshHistoryFboA, tex: datamoshHistoryTextureA } = ownFramebufferPair();
  const { fbo: datamoshHistoryFboB, tex: datamoshHistoryTextureB } = ownFramebufferPair();
  const { fbo: datamoshInputFboA, tex: datamoshInputTextureA } = ownFramebufferPair();
  const { fbo: datamoshInputFboB, tex: datamoshInputTextureB } = ownFramebufferPair();
  const flowGradient = createFlowGradientResources(gl);
  ownedFlowGradient = flowGradient;
  const transitionTextureFrom = ownTexture(createTexture(gl));
  const transitionTextureTo = ownTexture(createTexture(gl));
  const ctx: WebGLContext = { gl, performanceProfiler, gpuDiagnostics, renderOptimization, program, uniforms, geometryBuffer, transitionGeometryBuffer, generatorProgram: program, generatorUniforms: uniforms, bootstrapProgram: program, bootstrapUniforms: uniforms, activeNoiseVariants: createInitialNoiseVariants(), noiseVariantPrograms: new Map([[noiseVariantId('generator', GENERATOR_WITHOUT_NOISE_VARIANT), { program, uniforms }]]), noiseVariantStates: new Map(), gradientRampTexture, meshGradientTexture, meshGradientTextureSignature: '', diffuseCurveTexture, diffuseCurveSignature: '', diffuseBlueNoiseTexture, diffuseBlueNoiseReady: false, diffuseAsciiTexture, diffuseAsciiSignature: '', diffuseAsciiCount: 1, diffuseAsciiRows: ASCII_ATLAS_MAX_ROWS, diffuseHistogramAt: 0, manualDistortMap, distortLayerMap, sourceImageTexture, sourceImageCanvas: null, imageGradientTexture, imageGradientSource: null, imageMaskTexture, imageMaskSource: null, normalMapProgram: null, normalMapUniforms: {}, datamoshProgram: null, datamoshUniforms: {}, threeDPrograms: {}, textureProgram: null, textureUniforms: {}, iceProgram: null, iceUniforms: {}, textureImageTexture, textureImageSource: null, distortChromaProgram: null, distortChromaUniforms: {}, distortChromaImageTexture, distortChromaImageSource: null, shapesProgram: null, shapesUniforms: {}, shapesMaskTexture, shapesMaskKey: null, contourTexture, contourMask: null, shapesFrameTexture, shapesFrameSize: [1, 1], fieldModelTexture, fieldModelVersion: 0, videoMotionFieldTexture, datamoshHistoryFbos: [datamoshHistoryFboA, datamoshHistoryFboB], datamoshHistoryTextures: [datamoshHistoryTextureA, datamoshHistoryTextureB], datamoshInputFbos: [datamoshInputFboA, datamoshInputFboB], datamoshInputTextures: [datamoshInputTextureA, datamoshInputTextureB], datamoshHistory: createDatamoshHistoryState(), gradFbo, gradTexture, blurProgram: null, blurUniforms: {}, stretchProgram: null, stretchUniforms: {}, seamlessProgram: null, seamlessUniforms: {}, postprocessProgram: null, postprocessUniforms: {}, stackCoreProgram: null, stackCoreUniforms: {}, noiseStackProgram: null, noiseStackUniforms: {}, noiseDiffuseStackProgram: null, noiseDiffuseStackUniforms: {}, glassProgram: null, glassUniforms: {}, glassFallbackActive: false, glassV2Program: null, glassV2Uniforms: {}, glassV2FallbackActive: false, glassMotionPrograms: {}, glassTileProgram: null, glassTileUniforms: {}, glassTileFallbackActive: false, prismProgram: null, prismUniforms: {}, prismCompositeProgram: null, prismCompositeUniforms: {}, particleProgram: null, particleUniforms: {}, particleVao: null, particleQuadBuffer: null, particleInstanceBuffer: null, particleInstanceCount: 0, particleInstanceSeed: Number.NaN, flowGradient, normalFbo, normalTexture, hBlurFbo, hBlurTexture, postprocessFboA, postprocessTextureA, postprocessFboB, postprocessTextureB, prismScratchFbo, prismScratchTexture, prismBlurFbo, prismBlurTexture, prismGlowFbo, prismGlowTexture, shaderCompileExt, lazyProgramState: createLazyProgramState(), lazyProgramCompileQueue: createSerialAsyncQueue(), resourceLedger, hasPresentedFrame: false, disposed: false };
  initializedContext = ctx;
  for (const key of NOISE_VARIANT_PROGRAM_KEYS) {
    ctx.lazyProgramState[key] = getNoiseVariantState(ctx, key, ctx.activeNoiseVariants[key]);
  }
  effectStackTransitionResources.set(ctx, {
    program: transitionProgram,
    from: gl.getUniformLocation(transitionProgram, 'u_transitionFrom'),
    to: gl.getUniformLocation(transitionProgram, 'u_transitionTo'),
    progress: gl.getUniformLocation(transitionProgram, 'u_transitionProgress'),
    resolution: gl.getUniformLocation(transitionProgram, 'u_resolution'),
    textureFrom: transitionTextureFrom,
    textureTo: transitionTextureTo,
    textureSize: [0, 0],
  });
  return ctx;
  } catch (error) {
    cleanupFailedInitialization();
    throw error;
  }
}

/**
 * Releases all resources owned by one WebGL renderer instance.
 *
 * The editor can recreate this context after HMR, context restoration, or a
 * canvas replacement.  Keeping cleanup beside init makes the owner explicit
 * and prevents stale programs, FBOs, hidden Cloth contexts, and lifecycle
 * listeners from surviving the React component that created them.
 */
export function disposeWebGL(ctx: WebGLContext): void {
  ctx.simulation?.dispose();
  if (ctx.disposed) return;
  ctx.disposed = true;
  releaseAeEffectsPass(ctx);
  const { gl } = ctx;
  const canvas = gl.canvas as HTMLCanvasElement;
  const isRegisteredContext = registeredWebGLContexts.get(canvas) === gl;
  const lifecycleHandlers = webglLifecycleHandlers.get(canvas);
  if (isRegisteredContext && lifecycleHandlers) {
    canvas.removeEventListener('webglcontextlost', lifecycleHandlers.lost);
    canvas.removeEventListener('webglcontextrestored', lifecycleHandlers.restored);
    webglLifecycleHandlers.delete(canvas);
  }

  ctx.performanceProfiler?.dispose();
  gradientRampCache.delete(ctx);
  ctx.colorField?.dispose();
  ctx.colorField = null;
  ctx.reactionDiffusion?.dispose();
  ctx.reactionDiffusion = null;
  ctx.colorRegionsRenderer?.dispose();
  ctx.colorRegionsRenderer = null;

  const transition = effectStackTransitionResources.get(ctx);
  if (transition) {
    gl.deleteProgram(transition.program);
    gl.deleteTexture(transition.textureFrom);
    gl.deleteTexture(transition.textureTo);
    effectStackTransitionResources.delete(ctx);
  }

  const programs = [
    ctx.program,
    ctx.bootstrapProgram,
    ...Array.from(ctx.noiseVariantPrograms.values(), entry => entry.program),
    ctx.generatorProgram,
    ctx.normalMapProgram,
    ctx.blurProgram,
    ctx.stretchProgram,
    ctx.seamlessProgram,
    ctx.postprocessProgram,
    ctx.stackCoreProgram,
    ctx.noiseStackProgram,
    ctx.noiseDiffuseStackProgram,
    ctx.glassProgram,
    ctx.glassV2Program,
    ctx.glassTileProgram,
    ctx.prismProgram,
    ctx.prismCompositeProgram,
    ctx.particleProgram,
    ctx.datamoshProgram,
    ...Object.values(ctx.threeDPrograms).map(entry => entry.program),
    ...Object.values(ctx.glassMotionPrograms).map(entry => entry.program),
    ctx.textureProgram,
    ctx.iceProgram,
    ctx.distortChromaProgram,
    ctx.shapesProgram,
  ];
  const uniquePrograms = new Set(programs.filter((program): program is WebGLProgram => Boolean(program)));
  for (const program of uniquePrograms) gl.deleteProgram(program);

  const textures = [
    ctx.gradientRampTexture,
    ctx.meshGradientTexture,
    ctx.diffuseCurveTexture,
    ctx.diffuseBlueNoiseTexture,
    ctx.diffuseAsciiTexture,
    ctx.manualDistortMap.texture,
    ctx.distortLayerMap.texture,
    ctx.sourceImageTexture,
    ctx.imageGradientTexture,
    ctx.imageMaskTexture,
    ctx.textureImageTexture,
    ctx.distortChromaImageTexture,
    ctx.shapesMaskTexture,
    ctx.contourTexture,
    ctx.shapesFrameTexture,
    ctx.fieldModelTexture,
    ctx.videoMotionFieldTexture,
    ...ctx.datamoshHistoryTextures,
    ...ctx.datamoshInputTextures,
    ctx.gradTexture,
    ctx.normalTexture,
    ctx.hBlurTexture,
    ctx.postprocessTextureA,
    ctx.postprocessTextureB,
    ctx.prismScratchTexture,
    ctx.prismBlurTexture,
    ctx.prismGlowTexture,
  ];
  for (const texture of textures) gl.deleteTexture(texture);

  const framebuffers = [
    ctx.gradFbo,
    ctx.normalFbo,
    ctx.hBlurFbo,
    ctx.postprocessFboA,
    ctx.postprocessFboB,
    ctx.prismScratchFbo,
    ctx.prismBlurFbo,
    ctx.prismGlowFbo,
    ...ctx.datamoshHistoryFbos,
    ...ctx.datamoshInputFbos,
  ];
  for (const framebuffer of framebuffers) gl.deleteFramebuffer(framebuffer);

  if (ctx.particleVao) gl.deleteVertexArray(ctx.particleVao);
  for (const buffer of [ctx.particleQuadBuffer, ctx.particleInstanceBuffer]) {
    if (buffer) gl.deleteBuffer(buffer);
  }
  for (const buffer of [ctx.geometryBuffer, ctx.transitionGeometryBuffer]) {
    gl.deleteBuffer(buffer);
  }
  disposeFlowGradientResources(gl, ctx.flowGradient);
  ctx.clothRenderer?.dispose();
  ctx.clothRenderer = null;
  ctx.clothStatus = undefined;
  if (ctx.resourceLedger) {
    ctx.resourceLedger.dispose();
    recordWebGLResourceLifecycleEvent('dispose', ctx.resourceLedger);
    ctx.resourceLedger.restore();
  }
  if (isRegisteredContext) registeredWebGLContexts.delete(canvas);
}

async function createProgramAsync(
  gl: WebGL2RenderingContext,
  fragSrc: string,
  ext: ShaderCompileExt,
  vertSrc: string,
  diagnosticLabel = 'gradient',
  compileTimeoutMs = PARALLEL_SHADER_COMPILE_TIMEOUT_MS,
  shouldCancel: () => boolean = () => false,
): Promise<WebGLProgram> {
  const compileStartedAt = performance.now();
  console.info('[WebGL shader] compile requested', {
    program: diagnosticLabel,
    fragmentSourceLength: fragSrc.length,
    parallelCompile: Boolean(ext),
  });
  if (gl.isContextLost()) throw new Error('WebGL context lost before compile');
  let vert: WebGLShader | null = null;
  let frag: WebGLShader | null = null;
  let program: WebGLProgram | null = null;
  try {
    vert = gl.createShader(gl.VERTEX_SHADER);
    if (!vert) throw new Error('Failed to create vertex shader');
    gl.shaderSource(vert, vertSrc);
    gl.compileShader(vert);
    frag = gl.createShader(gl.FRAGMENT_SHADER);
    if (!frag) throw new Error('Failed to create fragment shader');
    gl.shaderSource(frag, fragSrc);
    gl.compileShader(frag);
    program = gl.createProgram();
    if (!program) throw new Error('Failed to create WebGL program');
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.bindAttribLocation(program, 0, 'a_position');
    gl.linkProgram(program);
    if (ext) {
    // KHR_parallel_shader_compileの完了前にステータスを参照すると同期化される。
    // Glass系はドライバ側の長いコンパイルを許容し、通常のprogramは有限時間の
    // watchdog後にステータス参照へフォールバックする。完了通知を返さないドライバでも
    // 有効なProgramをタイムアウト扱いで破棄しないための最後の同期確認になる。
      await new Promise<void>((resolve, reject) => {
        const poll = () => {
          if (shouldCancel()) {
            resolve();
            return;
          }
          if (gl.isContextLost()) {
            reject(new Error('WebGL context lost during compilation'));
            return;
          }
          if (gl.getProgramParameter(program!, ext.COMPLETION_STATUS_KHR)) {
            resolve();
            return;
          }
          if (Number.isFinite(compileTimeoutMs) && performance.now() - compileStartedAt >= compileTimeoutMs) {
            console.warn('[WebGL shader] Parallel shader compile completion watchdog expired; falling back to synchronous status checks', {
              program: diagnosticLabel,
              elapsedMs: Math.round(performance.now() - compileStartedAt),
            });
            resolve();
            return;
          }
          requestAnimationFrame(poll);
        };
        requestAnimationFrame(poll);
      });
    }
    if (shouldCancel()) return program;
    // エラーチェック（extなし = ここで初めて同期ブロック、extあり = 完了通知を受信済み、
    // またはwatchdog後の同期フォールバック）
    if (!gl.getShaderParameter(vert, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(vert);
      console.error('[GLSL] VERTEX compile error:', log);
      recordShaderError('vertex', diagnosticLabel, String(log ?? 'unknown vertex shader compile error'));
      throw new Error('Shader compile failed: ' + log);
    }
    if (!gl.getShaderParameter(frag, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(frag);
      console.error('[GLSL] FRAGMENT compile error:', log);
      recordShaderError('fragment', diagnosticLabel, String(log ?? 'unknown fragment shader compile error'));
      throw new Error('Shader compile failed: ' + log);
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program);
      console.error('[WebGL] Link failed:', log);
      console.error('[WebGL] MAX_FRAGMENT_UNIFORM_VECTORS:', gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS));
      console.error('[WebGL] MAX_VERTEX_UNIFORM_VECTORS:', gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS));
      console.error('[WebGL] MAX_VARYING_VECTORS:', gl.getParameter(gl.MAX_VARYING_VECTORS));
      recordShaderError('link', diagnosticLabel, String(log ?? 'unknown program link error'));
      throw new Error('Program link failed: ' + log);
    }
    console.info('[WebGL shader] compile completed', {
      program: diagnosticLabel,
      durationMs: Math.round(performance.now() - compileStartedAt),
    });
    return program;
  } catch (error) {
    if (program) {
      const failedProgram = program;
      gl.deleteProgram(failedProgram);
    }
    throw error;
  } finally {
    // Shader objects are only link inputs. The linked program keeps its binary
    // after these handles are deleted, so they must not remain unowned.
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
  }
}

function createLazyProgramState(): Record<LazyProgramKey, LazyProgramState> {
  return {
    generator: { promise: null, failed: false, timedOut: false, fallback: false },
    blur: { promise: null, failed: false, timedOut: false, fallback: false },
    normalMap: { promise: null, failed: false, timedOut: false, fallback: false },
    stretch: { promise: null, failed: false, timedOut: false, fallback: false },
    stackCore: { promise: null, failed: false, timedOut: false, fallback: false },
    noiseStack: { promise: null, failed: false, timedOut: false, fallback: false },
    noiseDiffuseStack: { promise: null, failed: false, timedOut: false, fallback: false },
    glass: { promise: null, failed: false, timedOut: false, fallback: false },
    glassV2: { promise: null, failed: false, timedOut: false, fallback: false },
    glassFlow: { promise: null, failed: false, timedOut: false, fallback: false },
    glassMelt: { promise: null, failed: false, timedOut: false, fallback: false },
    glassSlab: { promise: null, failed: false, timedOut: false, fallback: false },
    glassFluted: { promise: null, failed: false, timedOut: false, fallback: false },
    glassLiquid: { promise: null, failed: false, timedOut: false, fallback: false },
    glassSheets: { promise: null, failed: false, timedOut: false, fallback: false },
    glassCellophane: { promise: null, failed: false, timedOut: false, fallback: false },
    glassTile: { promise: null, failed: false, timedOut: false, fallback: false },
    prism: { promise: null, failed: false, timedOut: false, fallback: false },
    postprocess: { promise: null, failed: false, timedOut: false, fallback: false },
    prismComposite: { promise: null, failed: false, timedOut: false, fallback: false },
    particles: { promise: null, failed: false, timedOut: false, fallback: false },
    seamless: { promise: null, failed: false, timedOut: false, fallback: false },
    flowSplat: { promise: null, failed: false, timedOut: false, fallback: false },
    flowTrail: { promise: null, failed: false, timedOut: false, fallback: false },
    flowComposite: { promise: null, failed: false, timedOut: false, fallback: false },
    datamosh: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDCone: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDTorus: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDLattice: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDTerrain: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDRibbon: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDRings: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDField: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDDiscs: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDCrystal: { promise: null, failed: false, timedOut: false, fallback: false },
    threeDAbstract: { promise: null, failed: false, timedOut: false, fallback: false },
    texture: { promise: null, failed: false, timedOut: false, fallback: false },
    distortChroma: { promise: null, failed: false, timedOut: false, fallback: false },
    ice: { promise: null, failed: false, timedOut: false, fallback: false },
    shapes: { promise: null, failed: false, timedOut: false, fallback: false },
  };
}

function getBlurUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_tex: gl.getUniformLocation(program, 'u_tex'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_blurDir: gl.getUniformLocation(program, 'u_blurDir'),
    u_blurSigma: gl.getUniformLocation(program, 'u_blurSigma'),
    u_blurRadius: gl.getUniformLocation(program, 'u_blurRadius'),
  };
}

function getNormalMapUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_gradientTex: gl.getUniformLocation(program, 'u_gradientTex'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_normalMapStrength: gl.getUniformLocation(program, 'u_normalMapStrength'),
    u_normalMapAngle: gl.getUniformLocation(program, 'u_normalMapAngle'),
    u_normalMapBevelSize: gl.getUniformLocation(program, 'u_normalMapBevelSize'),
    u_normalMapInvert: gl.getUniformLocation(program, 'u_normalMapInvert'),
  };
}

function getStretchUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_sourceTex: gl.getUniformLocation(program, 'u_sourceTex'),
    u_gradientRamp: gl.getUniformLocation(program, 'u_gradientRamp'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_bandHeight: gl.getUniformLocation(program, 'u_bandHeight'),
    u_bandHeightVariance: gl.getUniformLocation(program, 'u_bandHeightVariance'),
    u_scan: gl.getUniformLocation(program, 'u_scan'),
    u_variation: gl.getUniformLocation(program, 'u_variation'),
    u_seed: gl.getUniformLocation(program, 'u_seed'),
    u_glowEnabled: gl.getUniformLocation(program, 'u_glowEnabled'),
    u_glowIntensity: gl.getUniformLocation(program, 'u_glowIntensity'),
    u_glowRadius: gl.getUniformLocation(program, 'u_glowRadius'),
    u_glowThreshold: gl.getUniformLocation(program, 'u_glowThreshold'),
    u_glowTint: gl.getUniformLocation(program, 'u_glowTint'),
  };
}

function getSeamlessUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_sourceTex: gl.getUniformLocation(program, 'u_sourceTex'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_blendWidth: gl.getUniformLocation(program, 'u_blendWidth'),
    u_axis: gl.getUniformLocation(program, 'u_axis'),
  };
}

function getPostprocessUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  const locations: Record<string, WebGLUniformLocation | null> = {};
  const activeUniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let index = 0; index < activeUniformCount; index += 1) {
    const uniform = gl.getActiveUniform(program, index);
    if (!uniform) continue;
    const name = uniform.name.replace(/\[0\]$/, '');
    const location = gl.getUniformLocation(program, uniform.name);
    locations[name] = location;
    // The shared upload path calls this field u_resolution while the
    // postprocess shaders expose the more specific u_tileResolution name.
    if (name === 'u_tileResolution') locations.u_resolution = location;
  }

  // Different stack programs intentionally expose different subsets of this
  // shared uniform contract. Keep missing entries as null so uploads remain
  // no-ops without asking webgl-lint to resolve nonexistent uniforms.
  return new Proxy(locations, {
    get(target, property) {
      return typeof property === 'string' ? (target[property] ?? null) : null;
    },
  }) as Record<string, WebGLUniformLocation | null>;
}

function setUniform1i(
  gl: WebGL2RenderingContext,
  location: WebGLUniformLocation | null | undefined,
  value: number,
): void {
  if (location == null) return;
  gl.uniform1i(location, value);
}

function getPrismCompositeUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_baseTex: gl.getUniformLocation(program, 'u_baseTex'),
    u_glowTex: gl.getUniformLocation(program, 'u_glowTex'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_prismCenter: gl.getUniformLocation(program, 'u_prismCenter'),
    u_glowIntensity: gl.getUniformLocation(program, 'u_glowIntensity'),
    u_chromaticAberration: gl.getUniformLocation(program, 'u_chromaticAberration'),
  };
}

function getParticleUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_gradientRamp: gl.getUniformLocation(program, 'u_gradientRamp'),
    u_sourceTex: gl.getUniformLocation(program, 'u_sourceTex'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_fullResolution: gl.getUniformLocation(program, 'u_fullResolution'),
    u_tileOffset: gl.getUniformLocation(program, 'u_tileOffset'),
    u_gradAnchor0: gl.getUniformLocation(program, 'u_gradAnchor0'),
    u_gradAnchor1: gl.getUniformLocation(program, 'u_gradAnchor1'),
    u_emitterPoint: gl.getUniformLocation(program, 'u_emitterPoint'),
    u_emitterType: gl.getUniformLocation(program, 'u_emitterType'),
    u_perlinMode: gl.getUniformLocation(program, 'u_perlinMode'),
    u_particleCount: gl.getUniformLocation(program, 'u_particleCount'),
    u_time: gl.getUniformLocation(program, 'u_time'),
    u_size: gl.getUniformLocation(program, 'u_size'),
    u_sizeRandomness: gl.getUniformLocation(program, 'u_sizeRandomness'),
    u_lifeCycle: gl.getUniformLocation(program, 'u_lifeCycle'),
    u_lifeRandom: gl.getUniformLocation(program, 'u_lifeRandom'),
    u_sizeOverLife: gl.getUniformLocation(program, 'u_sizeOverLife'),
    u_speed: gl.getUniformLocation(program, 'u_speed'),
    u_spread: gl.getUniformLocation(program, 'u_spread'),
    u_turbulence: gl.getUniformLocation(program, 'u_turbulence'),
    u_opacity: gl.getUniformLocation(program, 'u_opacity'),
    u_colorVariance: gl.getUniformLocation(program, 'u_colorVariance'),
    u_direction: gl.getUniformLocation(program, 'u_direction'),
    u_edgeFade: gl.getUniformLocation(program, 'u_edgeFade'),
    u_curlScale: gl.getUniformLocation(program, 'u_curlScale'),
    u_curlStrength: gl.getUniformLocation(program, 'u_curlStrength'),
    u_curlSpeed: gl.getUniformLocation(program, 'u_curlSpeed'),
    u_curlEvolution: gl.getUniformLocation(program, 'u_curlEvolution'),
    u_radialForce: gl.getUniformLocation(program, 'u_radialForce'),
    u_radialFalloff: gl.getUniformLocation(program, 'u_radialFalloff'),
    u_depth: gl.getUniformLocation(program, 'u_depth'),
    u_feather: gl.getUniformLocation(program, 'u_feather'),
    u_core: gl.getUniformLocation(program, 'u_core'),
    u_brightness: gl.getUniformLocation(program, 'u_brightness'),
    u_colorOverLife: gl.getUniformLocation(program, 'u_colorOverLife'),
    u_colorOverLifeMode: gl.getUniformLocation(program, 'u_colorOverLifeMode'),
  };
}

function getFlowSplatUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_fullResolution: gl.getUniformLocation(program, 'u_fullResolution'),
    u_tileOffset: gl.getUniformLocation(program, 'u_tileOffset'),
    u_phase: gl.getUniformLocation(program, 'u_phase'),
    u_seed: gl.getUniformLocation(program, 'u_seed'),
    u_curlScale: gl.getUniformLocation(program, 'u_curlScale'),
    u_curlStrength: gl.getUniformLocation(program, 'u_curlStrength'),
    u_speed: gl.getUniformLocation(program, 'u_speed'),
    u_ribbonWidth: gl.getUniformLocation(program, 'u_ribbonWidth'),
    u_stretch: gl.getUniformLocation(program, 'u_stretch'),
    u_particleSize: gl.getUniformLocation(program, 'u_particleSize'),
    u_density: gl.getUniformLocation(program, 'u_density'),
    u_particleOpacity: gl.getUniformLocation(program, 'u_particleOpacity'),
  };
}

function getFlowTrailUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_densityTex: gl.getUniformLocation(program, 'u_densityTex'),
    u_previousTrailTex: gl.getUniformLocation(program, 'u_previousTrailTex'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_retention: gl.getUniformLocation(program, 'u_retention'),
  };
}

function getFlowCompositeUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return {
    u_sourceTex: gl.getUniformLocation(program, 'u_sourceTex'),
    u_trailTex: gl.getUniformLocation(program, 'u_trailTex'),
    u_gradientRamp: gl.getUniformLocation(program, 'u_gradientRamp'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_fullResolution: gl.getUniformLocation(program, 'u_fullResolution'),
    u_tileOffset: gl.getUniformLocation(program, 'u_tileOffset'),
    u_contrast: gl.getUniformLocation(program, 'u_contrast'),
    u_flowOpacity: gl.getUniformLocation(program, 'u_flowOpacity'),
  };
}

const DISTORT_CHROMA_UNIFORM_NAMES = [
  'u_sourceTex', 'u_lensTex', 'u_resolution', 'u_fullResolution', 'u_tileOffset', 'u_amount',
  'u_warpRed', 'u_warpBlue', 'u_steps', 'u_bump', 'u_rotate', 'u_tap',
  'u_color1', 'u_color2', 'u_color3', 'u_wrap',
] as const;

function getDistortChromaUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return Object.fromEntries(DISTORT_CHROMA_UNIFORM_NAMES.map(name => [name, gl.getUniformLocation(program, name)]));
}

const TEXTURE_UNIFORM_NAMES = [
  'u_sourceTex', 'u_textureImage', 'u_resolution', 'u_fullResolution', 'u_tileOffset', 'u_imageSize',
  'u_source', 'u_preset', 'u_imageFit', 'u_strength', 'u_scale', 'u_rotation', 'u_bump', 'u_center',
  'u_roughness', 'u_anisotropy', 'u_metallic', 'u_specular', 'u_lightAngle', 'u_lightHeight',
  'u_diffraction', 'u_diffractionSpread',
] as const;

const ICE_UNIFORM_NAMES = [
  'u_sourceTex', 'u_resolution', 'u_fullResolution', 'u_tileOffset', 'u_mix', 'u_refractionPx',
  'u_dispersionPx', 'u_roughnessPx', 'u_roughness', 'u_roughnessVariation', 'u_noiseScale', 'u_bump',
  'u_bumpCoverage', 'u_bevel', 'u_microBump', 'u_highlight', 'u_backlight', 'u_reflection', 'u_ior', 'u_absorption',
  'u_scattering', 'u_absorptionColor', 'u_scatterColor', 'u_lightAngle', 'u_surfaceAngle',
  'u_evolution', 'u_flow', 'u_flowDirection', 'u_growth',
  'u_mfSeedZ', 'u_mfSeedOffset', 'u_mfScale', 'u_mfThickness', 'u_mfThicknessVariation',
  'u_mfWarp', 'u_mfMorph', 'u_mfAngle',
] as const;

function getIceUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return Object.fromEntries(ICE_UNIFORM_NAMES.map(name => [name, gl.getUniformLocation(program, name)]));
}

function getTextureUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return Object.fromEntries(TEXTURE_UNIFORM_NAMES.map(name => [name, gl.getUniformLocation(program, name)]));
}

const SHAPES_UNIFORM_NAMES = [
  'u_frameTex', 'u_maskTex', 'u_rampTex', 'u_resolution', 'u_tileOffset', 'u_maskSize',
  'u_shapeCenter', 'u_shapeExtent', 'u_contentHalf', 'u_shapeUnit', 'u_rotation',
  'u_softness', 'u_innerShadow', 'u_innerShadowSize', 'u_shadowOffset', 'u_lightAngle',
  'u_colorMode', 'u_fillSource', 'u_fillAmount', 'u_fillScale', 'u_fillWarp', 'u_fillAngle', 'u_fillPhase',
  'u_glowRadius', 'u_glowIntensity', 'u_contrast', 'u_grain', 'u_transparentBackground',
  'u_revealOpacity', 'u_revealGlowScale', 'u_wipeAngle', 'u_wipeRange', 'u_wipeSoftness',
] as const;

const SHAPES_COLOR_MODE_INDEX = { ramp: 0, original: 1 } as const;
const SHAPES_FILL_SOURCE_INDEX = { flow: 0, ripple: 1, stripes: 2, render: 3 } as const;

function getShapesUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return Object.fromEntries(SHAPES_UNIFORM_NAMES.map(name => [name, gl.getUniformLocation(program, name)]));
}

const DATAMOSH_UNIFORM_NAMES = [
  'u_currentTex', 'u_historyTex', 'u_motionField', 'u_gradientRamp', 'u_resolution', 'u_time',
  'u_frameSeed', 'u_historyPrimed', 'u_previousInputTex', 'u_previousInputValid', 'u_blockLock', 'u_motionSource', 'u_mixMode', 'u_strength', 'u_refresh',
  'u_feedback', 'u_blockSize', 'u_blockVariance', 'u_lumaStretch', 'u_saturationStretch', 'u_motionScale', 'u_motionSpeed', 'u_glitchAmount',
  'u_glitchThreshold', 'u_neighborMix', 'u_jitter', 'u_colorDrift', 'u_pixelStretchDirection',
  'u_pixelStretchLength', 'u_pixelStretchThreshold', 'u_pixelStretchVariance', 'u_pixelStretchCurl',
  'u_pixelStretchCurlScale', 'u_pixelStretchCurlPhase',
] as const;

function getDatamoshUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  return Object.fromEntries(DATAMOSH_UNIFORM_NAMES.map(name => [name, gl.getUniformLocation(program, name)]));
}

/**
 * The full generator is compiled after the lightweight bootstrap
 * program. Reflect its active uniforms so program switching cannot leave a
 * stale bootstrap-only location in use. Inactive uniforms deliberately read
 * as null: WebGL treats uploads to null locations as no-ops.
 */
function getGeneratorUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  const locations: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let index = 0; index < count; index += 1) {
    const uniform = gl.getActiveUniform(program, index);
    if (!uniform) continue;
    const name = uniform.name.replace(/\[0\]$/, '');
    locations[name] = gl.getUniformLocation(program, uniform.name);
  }

  return new Proxy(locations, {
    get(target, property) {
      return typeof property === 'string' ? (target[property] ?? null) : null;
    },
  }) as Record<string, WebGLUniformLocation | null>;
}

async function compileLazyProgram(
  ctx: WebGLContext,
  key: LazyProgramKey,
  noiseVariant: number | undefined,
): Promise<void> {
  const { gl } = ctx;
  if (ctx.disposed || gl.isContextLost() || lazyProgramReady(ctx, key, noiseVariant)) return;

  const source = getProgramSource(key, { noiseVariant });
  const fragSrc = source.fragment;
  const label = lazyProgramQueueId(key, noiseVariant);
  const compileStartedAt = performance.now();
  const shaderCompileExt = selectShaderCompileExtensionForSnapshot(
    ctx.shaderCompileExt,
    ctx.performanceProfiler?.getSnapshot(),
  );
  let program: WebGLProgram | null = null;
  try {
    program = await createProgramAsync(
      gl,
      fragSrc,
      shaderCompileExt,
      source.vertex,
      label,
      key === 'glass' || key === 'glassV2' || key === 'glassTile' || isGlassMotionProgramKey(key)
        ? GLASS_PARALLEL_SHADER_COMPILE_TIMEOUT_MS
        : PARALLEL_SHADER_COMPILE_TIMEOUT_MS,
      () => ctx.disposed,
    );
    if (ctx.disposed || gl.isContextLost()) {
      gl.deleteProgram(program);
      return;
    }
    // Reflect uniforms before publishing the program. If webgl-lint or a
    // driver rejects reflection, no partially initialized program can enter
    // the render path and make the whole effect stack unusable.
    installLazyProgram(ctx, key, program, noiseVariant);
  } catch (error) {
    if (ctx.disposed || gl.isContextLost()) {
      if (program) gl.deleteProgram(program);
      return;
    }
    console.error('[WebGL shader] compile failed', {
      program: label,
      durationMs: Math.round(performance.now() - compileStartedAt),
      fragmentSourceLength: fragSrc.length,
      parallelCompile: Boolean(shaderCompileExt),
      error,
    });
    if (program) gl.deleteProgram(program);
    throw error;
  }
}

function installLazyProgram(
  ctx: WebGLContext,
  key: LazyProgramKey,
  program: WebGLProgram,
  noiseVariant: number | undefined,
): void {
  const { gl } = ctx;
  if (isNoiseVariantProgramKey(key)) {
    const uniforms = key === 'generator' ? getGeneratorUniforms(gl, program) : getPostprocessUniforms(gl, program);
    const variant = noiseVariant ?? ctx.activeNoiseVariants[key];
    ctx.noiseVariantPrograms.set(noiseVariantId(key, variant), { program, uniforms });
    if (ctx.activeNoiseVariants[key] === variant) applyActiveNoiseVariantProgram(ctx, key);
    touchNoiseVariantProgram(ctx, key, variant);
  } else if (key === 'blur') {
    const uniforms = getBlurUniforms(gl, program);
    ctx.blurProgram = program;
    ctx.blurUniforms = uniforms;
  } else if (key === 'normalMap') {
    const uniforms = getNormalMapUniforms(gl, program);
    ctx.normalMapProgram = program;
    ctx.normalMapUniforms = uniforms;
  } else if (key === 'stretch') {
    const uniforms = getStretchUniforms(gl, program);
    ctx.stretchProgram = program;
    ctx.stretchUniforms = uniforms;
  } else if (key === 'seamless') {
    const uniforms = getSeamlessUniforms(gl, program);
    ctx.seamlessProgram = program;
    ctx.seamlessUniforms = uniforms;
  } else if (key === 'stackCore') {
    const uniforms = getPostprocessUniforms(gl, program);
    ctx.stackCoreProgram = program;
    ctx.stackCoreUniforms = uniforms;
  } else if (key === 'glass') {
    const uniforms = getPostprocessUniforms(gl, program);
    ctx.glassProgram = program;
    ctx.glassUniforms = uniforms;
  } else if (key === 'glassV2') {
    const uniforms = getPostprocessUniforms(gl, program);
    ctx.glassV2Program = program;
    ctx.glassV2Uniforms = uniforms;
  } else if (isGlassMotionProgramKey(key)) {
    ctx.glassMotionPrograms[key] = { program, uniforms: getPostprocessUniforms(gl, program) };
  } else if (key === 'glassTile') {
    const uniforms = getPostprocessUniforms(gl, program);
    ctx.glassTileProgram = program;
    ctx.glassTileUniforms = uniforms;
  } else if (key === 'prism') {
    const uniforms = getPostprocessUniforms(gl, program);
    ctx.prismProgram = program;
    ctx.prismUniforms = uniforms;
  } else if (key === 'postprocess') {
    const uniforms = getPostprocessUniforms(gl, program);
    ctx.postprocessProgram = program;
    ctx.postprocessUniforms = uniforms;
  } else if (key === 'prismComposite') {
    const uniforms = getPrismCompositeUniforms(gl, program);
    ctx.prismCompositeProgram = program;
    ctx.prismCompositeUniforms = uniforms;
  } else if (key === 'flowSplat') {
    ctx.flowGradient.splatProgram = program;
    ctx.flowGradient.splatUniforms = getFlowSplatUniforms(gl, program);
  } else if (key === 'flowTrail') {
    ctx.flowGradient.trailProgram = program;
    ctx.flowGradient.trailUniforms = getFlowTrailUniforms(gl, program);
  } else if (key === 'flowComposite') {
    ctx.flowGradient.compositeProgram = program;
    ctx.flowGradient.compositeUniforms = getFlowCompositeUniforms(gl, program);
  } else if (key === 'datamosh') {
    ctx.datamoshProgram = program;
    ctx.datamoshUniforms = getDatamoshUniforms(gl, program);
  } else if (isThreeDProgramKey(key)) {
    ctx.threeDPrograms[key] = { program, uniforms: getPostprocessUniforms(gl, program) };
  } else if (key === 'texture') {
    ctx.textureProgram = program;
    ctx.textureUniforms = getTextureUniforms(gl, program);
  } else if (key === 'ice') {
    ctx.iceProgram = program;
    ctx.iceUniforms = getIceUniforms(gl, program);
  } else if (key === 'distortChroma') {
    ctx.distortChromaProgram = program;
    ctx.distortChromaUniforms = getDistortChromaUniforms(gl, program);
  } else if (key === 'shapes') {
    ctx.shapesProgram = program;
    ctx.shapesUniforms = getShapesUniforms(gl, program);
  } else {
    const uniforms = getParticleUniforms(gl, program);
    ctx.particleProgram = program;
    ctx.particleUniforms = uniforms;
    setupParticleGeometry(ctx);
  }
}

/**
 * Resolves the Noise variant a request refers to. Programs outside
 * NOISE_VARIANT_PROGRAM_KEYS have none; the others default to the variant
 * the latest frame selected.
 */
function resolveNoiseVariant(ctx: WebGLContext, key: LazyProgramKey, noiseVariant?: number): number | undefined {
  if (!isNoiseVariantProgramKey(key)) return undefined;
  return noiseVariant ?? ctx.activeNoiseVariants[key];
}

function lazyProgramStateFor(ctx: WebGLContext, key: LazyProgramKey, noiseVariant: number | undefined): LazyProgramState {
  return noiseVariant === undefined || !isNoiseVariantProgramKey(key)
    ? ctx.lazyProgramState[key]
    : getNoiseVariantState(ctx, key, noiseVariant);
}

function lazyProgramQueueId(key: LazyProgramKey, noiseVariant: number | undefined): string {
  return noiseVariant === undefined || !isNoiseVariantProgramKey(key) ? key : noiseVariantId(key, noiseVariant);
}

function requestLazyProgram(
  ctx: WebGLContext,
  key: LazyProgramKey,
  priority: LazyCompilePriority = 'demand',
  requestedNoiseVariant?: number,
): boolean {
  const noiseVariant = resolveNoiseVariant(ctx, key, requestedNoiseVariant);
  if (ctx.disposed || ctx.gl.isContextLost()) return false;
  if (lazyProgramReady(ctx, key, noiseVariant)) return true;

  const state = lazyProgramStateFor(ctx, key, noiseVariant);
  const queueId = lazyProgramQueueId(key, noiseVariant);
  // Status events describe the variant the canvas currently uses; a variant
  // prepared for another Noise type stays silent.
  const isActiveVariant = () => noiseVariant === undefined
    || ctx.activeNoiseVariants[key as NoiseVariantProgramKey] === noiseVariant;
  if (state.promise) {
    // A program first queued by warmup/prefetch must not keep a user request waiting.
    ctx.lazyProgramCompileQueue.promote(queueId, priority);
  } else if (!state.failed) {
    if (isActiveVariant()) dispatchLazyProgramState(key, 'loading');
    state.promise = ctx.lazyProgramCompileQueue.enqueue(
      () => compileLazyProgram(ctx, key, noiseVariant),
      { priority, id: queueId },
    ).catch((error) => {
      if (ctx.disposed || ctx.gl.isContextLost()) return;
      state.failed = true;
      state.timedOut = error instanceof Error && error.message.includes('timed out');
      console.error(`[WebGL] Lazy shader compile failed (${queueId}):`, error);
      if (isActiveVariant()) dispatchLazyProgramState(key, 'failed');
    }).finally(() => {
      state.promise = null;
      if (ctx.disposed || ctx.gl.isContextLost() || state.failed) return;
      if (isActiveVariant()) dispatchLazyProgramState(key, 'ready');
      // An inactive variant can still change the next frame: the Generator
      // variant prepared while Noise is drawn by its stack pass takes over
      // once it is ready, so the preview must redraw.
      window.dispatchEvent(new CustomEvent('kgg:webgl-lazy-program-ready'));
    });
  }
  return false;
}

function dispatchLazyProgramState(key: LazyProgramKey, state: 'loading' | 'ready' | 'failed' | 'fallback'): void {
  window.dispatchEvent(new CustomEvent('kgg:webgl-lazy-program-state', {
    detail: state === 'fallback' ? { key, state, fallback: true } : { key, state },
  }));
}

function createInitialNoiseVariants(): Record<NoiseVariantProgramKey, number> {
  return {
    generator: GENERATOR_WITHOUT_NOISE_VARIANT,
    noiseStack: NOISE_TYPE_MAP.simplex,
    noiseDiffuseStack: NOISE_TYPE_MAP.simplex,
  };
}

function noiseVariantId(key: NoiseVariantProgramKey, noiseVariant: number): string {
  return `${key}:${noiseVariant}`;
}

function getNoiseVariantState(ctx: WebGLContext, key: NoiseVariantProgramKey, noiseVariant: number): LazyProgramState {
  const id = noiseVariantId(key, noiseVariant);
  let state = ctx.noiseVariantStates.get(id);
  if (!state) {
    state = { promise: null, failed: false, timedOut: false, fallback: false };
    ctx.noiseVariantStates.set(id, state);
  }
  return state;
}

/** Compiled variants kept per Noise-dependent program, including the active one. */
const MAX_CACHED_NOISE_VARIANTS = 3;

/**
 * Marks a compiled variant as recently used (Map order doubles as recency)
 * and releases the least recently used inactive variants beyond the cache
 * size, so switching through Noise types does not keep every program alive.
 */
function touchNoiseVariantProgram(ctx: WebGLContext, key: NoiseVariantProgramKey, noiseVariant: number): void {
  const id = noiseVariantId(key, noiseVariant);
  const entry = ctx.noiseVariantPrograms.get(id);
  if (!entry) return;
  ctx.noiseVariantPrograms.delete(id);
  ctx.noiseVariantPrograms.set(id, entry);
  trimNoiseVariantPrograms(ctx, key);
}

function trimNoiseVariantPrograms(ctx: WebGLContext, key: NoiseVariantProgramKey): void {
  const activeId = noiseVariantId(key, ctx.activeNoiseVariants[key]);
  const bootstrapId = noiseVariantId('generator', GENERATOR_WITHOUT_NOISE_VARIANT);
  const evictable = [...ctx.noiseVariantPrograms.keys()]
    .filter(candidate => candidate.startsWith(`${key}:`) && candidate !== bootstrapId && !ctx.retainedNoiseVariantIds?.has(candidate));
  let excess = evictable.length - MAX_CACHED_NOISE_VARIANTS;
  for (const candidate of evictable) {
    if (excess <= 0) break;
    if (candidate === activeId) continue;
    ctx.gl.deleteProgram(ctx.noiseVariantPrograms.get(candidate)!.program);
    ctx.noiseVariantPrograms.delete(candidate);
    ctx.noiseVariantStates.delete(candidate);
    excess -= 1;
  }
}

/** Retain only the finite Noise variants used by a prepared performance set. */
export function retainNoiseProgramVariants(ctx: WebGLContext, targets: readonly { key: LazyProgramKey; noiseVariant?: number }[]): void {
  ctx.retainedNoiseVariantIds = new Set(targets.flatMap(target =>
    isNoiseVariantProgramKey(target.key) && target.noiseVariant !== undefined
      ? [noiseVariantId(target.key, target.noiseVariant)] : []));
  for (const key of NOISE_VARIANT_PROGRAM_KEYS) {
    trimNoiseVariantPrograms(ctx, key);
  }
}

/** Publishes the active variant of `key` (or its absence) into the program fields. */
function applyActiveNoiseVariantProgram(ctx: WebGLContext, key: NoiseVariantProgramKey): void {
  const installed = ctx.noiseVariantPrograms.get(noiseVariantId(key, ctx.activeNoiseVariants[key])) ?? null;
  if (key === 'generator') {
    ctx.generatorProgram = installed?.program ?? null;
    ctx.generatorUniforms = installed?.uniforms ?? {};
    // Draws made before the variant is ready keep the Noise-free Base frame.
    ctx.program = installed?.program ?? ctx.bootstrapProgram;
    ctx.uniforms = installed?.uniforms ?? ctx.bootstrapUniforms;
  } else if (key === 'noiseStack') {
    ctx.noiseStackProgram = installed?.program ?? null;
    ctx.noiseStackUniforms = installed?.uniforms ?? {};
  } else {
    ctx.noiseDiffuseStackProgram = installed?.program ?? null;
    ctx.noiseDiffuseStackUniforms = installed?.uniforms ?? {};
  }
}

/**
 * Points the Noise-dependent program fields at the variants a frame needs.
 * A variant that is not compiled yet reads as not ready, so the existing
 * readiness checks request it and keep the Base frame meanwhile.
 */
export function selectNoiseProgramVariants(ctx: WebGLContext, variants: NoiseProgramVariants): void {
  for (const key of NOISE_VARIANT_PROGRAM_KEYS) {
    const noiseVariant = variants[key];
    if (ctx.activeNoiseVariants[key] === noiseVariant) continue;
    ctx.activeNoiseVariants[key] = noiseVariant;
    const state = getNoiseVariantState(ctx, key, noiseVariant);
    ctx.lazyProgramState[key] = state;
    applyActiveNoiseVariantProgram(ctx, key);
    touchNoiseVariantProgram(ctx, key, noiseVariant);
    const status = ctx.noiseVariantPrograms.has(noiseVariantId(key, noiseVariant)) ? 'ready'
      : state.failed ? 'failed' : state.promise ? 'loading' : null;
    // Color Regions can switch the Generator several times in one frame, and
    // 'ready' redraws the preview: report each variant only when it changes.
    if (status && (key !== 'generator' || state.reported !== status)) dispatchLazyProgramState(key, status);
    if (status) state.reported = status;
    if (state.fallback) dispatchLazyProgramState(key, 'fallback');
  }
}

function requestNoiseStackProgram(ctx: WebGLContext, fallbackProgram: 'postprocess' = 'postprocess'): boolean {
  if (lazyProgramReady(ctx, 'noiseStack')) return true;

  const noiseState = ctx.lazyProgramState.noiseStack;
  if (!noiseState.failed) return requestLazyProgram(ctx, 'noiseStack');
  // Noise has a complete legacy/general implementation. If the specialized
  // stack shader was rejected by a driver or a transient WebGL instrumentation
  // wrapper, keep the Effect Stack usable by switching to that implementation
  // instead of leaving the row permanently in an unavailable state.
  const fallbackReady = requestLazyProgram(ctx, fallbackProgram);
  if (!fallbackReady) return false;
  if (!noiseState.fallback) {
    noiseState.fallback = true;
    window.dispatchEvent(new CustomEvent('kgg:webgl-lazy-program-state', {
      detail: { key: 'noiseStack', state: 'fallback' as const, fallback: true },
    }));
  }
  return true;
}

function requestPlanFallbackProgram(
  ctx: WebGLContext,
  target: RenderPlanFallbackProgram,
  noiseStackFallback: 'postprocess',
): boolean {
  return target === 'noiseStack'
    ? requestNoiseStackProgram(ctx, noiseStackFallback)
    : requestLazyProgram(ctx, target);
}

function markNoiseDiffuseStackFallback(ctx: WebGLContext): void {
  const state = ctx.lazyProgramState.noiseDiffuseStack;
  if (state.fallback) return;
  state.fallback = true;
  window.dispatchEvent(new CustomEvent('kgg:webgl-lazy-program-state', {
    detail: { key: 'noiseDiffuseStack', state: 'fallback' as const, fallback: true },
  }));
}

export function lazyProgramReady(ctx: WebGLContext, key: LazyProgramKey, noiseVariant?: number): boolean {
  if (isThreeDProgramKey(key)) return Boolean(ctx.threeDPrograms[key]);
  if (isGlassMotionProgramKey(key)) return Boolean(ctx.glassMotionPrograms[key]);
  if (noiseVariant !== undefined && isNoiseVariantProgramKey(key)) {
    return ctx.noiseVariantPrograms.has(noiseVariantId(key, noiseVariant));
  }
  const resources = {
    generator: [ctx.generatorProgram, ctx.generatorUniforms],
    blur: [ctx.blurProgram, ctx.blurUniforms],
    normalMap: [ctx.normalMapProgram, ctx.normalMapUniforms],
    datamosh: [ctx.datamoshProgram, ctx.datamoshUniforms],
    texture: [ctx.textureProgram, ctx.textureUniforms],
    distortChroma: [ctx.distortChromaProgram, ctx.distortChromaUniforms],
    ice: [ctx.iceProgram, ctx.iceUniforms],
    shapes: [ctx.shapesProgram, ctx.shapesUniforms],
    stretch: [ctx.stretchProgram, ctx.stretchUniforms],
    seamless: [ctx.seamlessProgram, ctx.seamlessUniforms],
    stackCore: [ctx.stackCoreProgram, ctx.stackCoreUniforms],
    noiseStack: [ctx.noiseStackProgram, ctx.noiseStackUniforms],
    noiseDiffuseStack: [ctx.noiseDiffuseStackProgram, ctx.noiseDiffuseStackUniforms],
    glass: [ctx.glassProgram, ctx.glassUniforms],
    glassV2: [ctx.glassV2Program, ctx.glassV2Uniforms],
    glassTile: [ctx.glassTileProgram, ctx.glassTileUniforms],
    prism: [ctx.prismProgram, ctx.prismUniforms],
    postprocess: [ctx.postprocessProgram, ctx.postprocessUniforms],
    prismComposite: [ctx.prismCompositeProgram, ctx.prismCompositeUniforms],
    particles: [ctx.particleProgram, ctx.particleUniforms],
    flowSplat: [ctx.flowGradient.splatProgram, ctx.flowGradient.splatUniforms],
    flowTrail: [ctx.flowGradient.trailProgram, ctx.flowGradient.trailUniforms],
    flowComposite: [ctx.flowGradient.compositeProgram, ctx.flowGradient.compositeUniforms],
  }[key];
  return Boolean(resources?.[0] && resources?.[1]);
}

function abortError(): DOMException {
  return new DOMException('Export cancelled', 'AbortError');
}

async function waitForLazyProgram(
  ctx: WebGLContext,
  key: LazyProgramKey,
  signal?: AbortSignal,
  requestedNoiseVariant?: number,
): Promise<void> {
  if (signal?.aborted) throw abortError();
  const noiseVariant = resolveNoiseVariant(ctx, key, requestedNoiseVariant);
  if (lazyProgramReady(ctx, key, noiseVariant)) return;

  requestLazyProgram(ctx, key, 'demand', noiseVariant);
  const pending = lazyProgramStateFor(ctx, key, noiseVariant).promise;
  if (pending) {
    if (signal) {
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => reject(abortError());
        signal.addEventListener('abort', onAbort, { once: true });
        void pending.then(resolve, reject).finally(() => {
          signal.removeEventListener('abort', onAbort);
        });
      });
    } else {
      await pending;
    }
  }

  if (signal?.aborted) throw abortError();
  if (!lazyProgramReady(ctx, key, noiseVariant)) {
    throw new Error(`Required WebGL program is unavailable: ${key}`);
  }
}

export type LazyProgramSettleResult = 'ready' | 'failed' | 'disposed';

/**
 * Starts (or promotes) one lazy compile without waiting for it. Returns true
 * only when the program is already usable.
 */
export function requestLazyProgramCompile(
  ctx: WebGLContext,
  key: LazyProgramKey,
  priority: LazyCompilePriority,
  noiseVariant?: number,
): boolean {
  return requestLazyProgram(ctx, key, priority, noiseVariant);
}

/**
 * Waits until one lazy program is usable or has failed. Unlike
 * `waitForLazyProgram`, this never rejects: warmup and splash readiness must
 * not turn an optional compile failure into a startup failure.
 */
export async function settleLazyProgram(
  ctx: WebGLContext,
  key: LazyProgramKey,
  priority: LazyCompilePriority,
  requestedNoiseVariant?: number,
): Promise<LazyProgramSettleResult> {
  if (ctx.disposed || ctx.gl.isContextLost()) return 'disposed';
  const noiseVariant = resolveNoiseVariant(ctx, key, requestedNoiseVariant);
  if (requestLazyProgram(ctx, key, priority, noiseVariant)) return 'ready';
  const pending = lazyProgramStateFor(ctx, key, noiseVariant).promise;
  if (pending) await pending.catch(() => undefined);
  if (ctx.disposed || ctx.gl.isContextLost()) return 'disposed';
  return lazyProgramReady(ctx, key, noiseVariant) ? 'ready' : 'failed';
}

/**
 * Background warmup is limited to contexts that compile through
 * KHR_parallel_shader_compile. Without it (or while development validation
 * forces synchronous linking) a warmup compile would block the main thread.
 */
export function canWarmLazyProgramsInBackground(ctx: WebGLContext): boolean {
  if (ctx.disposed || ctx.gl.isContextLost()) return false;
  return selectShaderCompileExtensionForSnapshot(
    ctx.shaderCompileExt,
    ctx.performanceProfiler?.getSnapshot(),
  ) !== null;
}

/**
 * Export で使う lazy program を最初のフレームより前に確定する。
 * GLASS/GLASS V2 は専用 program を要求し、途中フレームで fallback へ
 * 切り替わる余地を残さない。
 */
export async function prepareExportPrograms(
  ctx: WebGLContext,
  state: LatestState,
  signal?: AbortSignal,
): Promise<void> {
  // Each color region draws its own gradient, which can need another Generator.
  const regions = state.colorRegions?.enabled && state.colorRegionsSource ? state.colorRegions.regions : [];
  const scenes = [state, ...regions.filter(region => region.enabled)
    .map(region => ({ ...state, gradient: region.gradient, sourceImageCanvas: null, imageGradientSource: null }))];
  for (const scene of scenes) {
    const variants = getSceneNoiseProgramVariants(scene);
    for (const key of getRequiredSceneProgramKeys(scene)) {
      await waitForLazyProgram(ctx, key, signal, isNoiseVariantProgramKey(key) ? variants[key] : undefined);
    }
  }
}

// Compatibility export: program selection belongs to the pure scene plan.
export { getRequiredSceneProgramKeys as getRequiredExportProgramKeys } from './sceneRenderPlan';

/**
 * GLASS is allowed to fall back to the general postprocess program when the
 * specialized variant cannot link on a particular WebGL implementation.
 * The fallback is still lazy, so the rest of the stack remains usable while
 * it is compiling.
 */
function requestGlassProgram(
  ctx: WebGLContext,
  key: 'glass' | GlassProgramKey | 'glassTile',
  fallbackProgram: 'postprocess' = 'postprocess',
): boolean {
  const dedicatedProgram = key === 'glass'
    ? ctx.glassProgram
    : key === 'glassV2'
      ? ctx.glassV2Program
      : key === 'glassTile'
        ? ctx.glassTileProgram
        : ctx.glassMotionPrograms[key]?.program;
  if (dedicatedProgram) return true;

  const glassState = ctx.lazyProgramState[key];
  if (!glassState.failed) return requestLazyProgram(ctx, key);
  // A timeout means the driver may still be compiling the dedicated shader;
  // immediately requesting the larger fallback can reproduce the same stall.
  if (glassState.timedOut) return false;

  const fallbackReady = requestLazyProgram(ctx, fallbackProgram);
  if (!fallbackReady) return false;

  const fallbackActive = key === 'glass'
    ? ctx.glassFallbackActive
    : key === 'glassV2'
      ? ctx.glassV2FallbackActive
      : key === 'glassTile'
        ? ctx.glassTileFallbackActive
        : glassState.fallback;
  if (!fallbackActive) {
    if (key === 'glass') ctx.glassFallbackActive = true;
    else if (key === 'glassV2') ctx.glassV2FallbackActive = true;
    else if (key === 'glassTile') ctx.glassTileFallbackActive = true;
    else glassState.fallback = true;
    window.dispatchEvent(new CustomEvent('kgg:webgl-lazy-program-state', {
      detail: { key, state: 'fallback' as const, fallback: true },
    }));
  }
  return true;
}

function setupParticleGeometry(ctx: WebGLContext): void {
  const { gl, particleProgram } = ctx;
  if (!particleProgram) return;

  const vao = gl.createVertexArray();
  const quadBuffer = gl.createBuffer();
  const instanceBuffer = gl.createBuffer();
  if (!vao || !quadBuffer || !instanceBuffer) {
    if (vao) gl.deleteVertexArray(vao);
    if (quadBuffer) gl.deleteBuffer(quadBuffer);
    if (instanceBuffer) gl.deleteBuffer(instanceBuffer);
    return;
  }

  try {
    gl.bindVertexArray(vao);

    const quad = new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
      -1,  1,
       1, -1,
       1,  1,
    ]);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    const stride = 8 * Float32Array.BYTES_PER_ELEMENT;
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 4 * Float32Array.BYTES_PER_ELEMENT);
    gl.vertexAttribDivisor(2, 1);

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    ctx.particleVao = vao;
    ctx.particleQuadBuffer = quadBuffer;
    ctx.particleInstanceBuffer = instanceBuffer;
  } catch (error) {
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(quadBuffer);
    gl.deleteBuffer(instanceBuffer);
    throw error;
  }
}

function setupGeometry(gl: WebGL2RenderingContext, program: WebGLProgram): WebGLBuffer {
  const vertices = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
  const buf = gl.createBuffer();
  if (!buf) throw new Error('Failed to create WebGL geometry buffer');
  try {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return buf;
  } catch (error) {
    gl.deleteBuffer(buf);
    throw error;
  }
}

function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
  return createWebGLTexture2D(gl, 'Failed to create WebGL texture');
}

function createFboWithTexture(gl: WebGL2RenderingContext): { fbo: WebGLFramebuffer; tex: WebGLTexture } {
  const tex = createWebGLTexture2D(gl, 'Failed to create WebGL framebuffer texture');
  try {
    return {
      fbo: createWebGLFramebufferWithTexture(gl, tex, 'Failed to create WebGL framebuffer'),
      tex,
    };
  } catch (error) {
    gl.deleteTexture(tex);
    throw error;
  }
}

const FLUID_WARP_FRAGMENT_SHADER = `
  precision highp float;
  uniform sampler2D u_frame;
  uniform sampler2D u_field;
  uniform sampler2D u_particleRamp;
  uniform vec2 u_resolution;
  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    // Clamp to texel centers so linear filtering cannot cross the atlas seam.
    float x = clamp(uv.x, 0.5 / 960.0, 1.0 - 0.5 / 960.0) * 0.5;
    vec3 field = texture2D(u_field, vec2(x, uv.y)).rgb;
    vec3 dots = texture2D(u_field, vec2(x + 0.5, uv.y)).rgb;
    // WebGPU stores offsets in top-down UV. The upload flips the rows,
    // while the vector itself still needs its Y component inverted.
    vec2 encoded = (field.rg * 255.0 - 128.0) / 127.0;
    vec2 offset = encoded * abs(encoded) * vec2(0.35, -0.35);
    // Mirror beyond the frame so large eddies never stretch a single border texel.
    vec2 sourceUv = 1.0 - abs(1.0 - abs(uv + offset));
    vec4 scene = texture2D(u_frame, sourceUv);
    float rampT = field.b > 0.5 ? uv.x : dots.r / max(dots.g, 1.0 / 255.0);
    vec4 pigment = texture2D(u_particleRamp, vec2(rampT, 0.5));
    gl_FragColor = vec4(mix(scene.rgb, pigment.rgb, dots.b * pigment.a), scene.a);
  }
`;

export async function attachSimulation(ctx: WebGLContext, signal: AbortSignal) {
  const { gl } = ctx;
  const program = await createProgramAsync(
    gl, FLUID_WARP_FRAGMENT_SHADER, ctx.shaderCompileExt, getInitialProgramSource().vertex,
    'fluid-warp', undefined, () => signal.aborted || ctx.disposed,
  );
  if (signal.aborted || ctx.disposed) {
    gl.deleteProgram(program);
    return;
  }
  ctx.simulation?.dispose();
  const fieldUniform = gl.getUniformLocation(program, 'u_field');
  const frameUniform = gl.getUniformLocation(program, 'u_frame');
  const rampUniform = gl.getUniformLocation(program, 'u_particleRamp');
  const resolution = gl.getUniformLocation(program, 'u_resolution');
  let allocatedField: WebGLTexture | undefined;
  let frame: WebGLTexture;
  try {
    allocatedField = createTexture(gl);
    frame = createTexture(gl);
  } catch (error) {
    if (allocatedField) gl.deleteTexture(allocatedField);
    gl.deleteProgram(program);
    throw error;
  }
  let width = 0;
  let height = 0;
  const texture = allocatedField;
  let ready = false;
  let disposed = false;
  const layer = {
    upload(source: HTMLCanvasElement) {
      if (disposed || ctx.disposed || gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      try {
        if (!ready) gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, source.width, source.height);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
        ready = true;
      } finally {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
    },
    draw() {
      if (!ready || disposed) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      if (!w || !h) return;
      gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, frame);
      if (width !== w || height !== h) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        width = w;
        height = h;
      }
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.useProgram(program);
      setUniform1i(gl, fieldUniform, 0);
      setUniform1i(gl, frameUniform, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, ctx.gradientRampTexture);
      setUniform1i(gl, rampUniform, 2);
      gl.uniform2f(resolution, w, h);
      gl.disable(gl.BLEND);
      drawArrays(ctx, 'Fluid & Particles', gl.TRIANGLES, 0, 6);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (ctx.simulation === layer) delete ctx.simulation;
      gl.deleteProgram(program);
      gl.deleteTexture(frame);
      gl.deleteTexture(texture);
    },
  };
  ctx.simulation = layer;
  return layer;
}

export function captureEffectStackTransitionFrame(
  ctx: WebGLContext,
  slot: 'from' | 'to',
): void {
  const resources = effectStackTransitionResources.get(ctx);
  if (!resources) return;
  const { gl } = ctx;
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  if (width <= 0 || height <= 0) return;

  const texture = slot === 'from' ? resources.textureFrom : resources.textureTo;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  if (resources.textureSize[0] !== width || resources.textureSize[1] !== height) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    resources.textureSize = [width, height];
  }
  gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, width, height, 0);
  gl.bindTexture(gl.TEXTURE_2D, null);
}

export function blendEffectStackTransitionFrames(
  ctx: WebGLContext,
  progress: number,
): void {
  const resources = effectStackTransitionResources.get(ctx);
  if (!resources) return;
  const { gl } = ctx;
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  if (width <= 0 || height <= 0) return;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, width, height);
  gl.useProgram(resources.program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, resources.textureFrom);
  setUniform1i(gl, resources.from, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, resources.textureTo);
  setUniform1i(gl, resources.to, 1);
  gl.uniform1f(resources.progress, Math.max(0, Math.min(1, progress)));
  gl.uniform2f(resources.resolution, width, height);
  drawArrays(ctx, 'Effect Stack Transition', gl.TRIANGLES, 0, 6);
  gl.bindTexture(gl.TEXTURE_2D, null);
}

function reportIncompleteFramebuffer(
  gl: WebGL2RenderingContext,
  label: string,
  framebuffer: WebGLFramebuffer,
): void {
  const previous = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, previous);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    console.error('[WebGL framebuffer] incomplete', { label, status });
  }
}

const RENDER_TARGET_FIELDS = {
  gradient: ['gradTexture', 'gradFbo'],
  postprocessA: ['postprocessTextureA', 'postprocessFboA'],
  postprocessB: ['postprocessTextureB', 'postprocessFboB'],
  normal: ['normalTexture', 'normalFbo'],
  horizontalBlur: ['hBlurTexture', 'hBlurFbo'],
  prismScratch: ['prismScratchTexture', 'prismScratchFbo'],
  prismBlur: ['prismBlurTexture', 'prismBlurFbo'],
  prismGlow: ['prismGlowTexture', 'prismGlowFbo'],
} as const satisfies Record<RenderTargetKey, readonly [keyof WebGLContext, keyof WebGLContext]>;

function ensureRenderTargets(ctx: WebGLContext, targets: readonly RenderTargetKey[], width: number, height: number): void {
  const { gl } = ctx;
  let resized = false;
  for (const key of targets) {
    const [texture, framebuffer] = RENDER_TARGET_FIELDS[key];
    if (ensureWebGLTargetStorage(gl, ctx[texture], width, height)) {
      resized = true;
      reportIncompleteFramebuffer(gl, key, ctx[framebuffer]);
    }
  }
  if (resized) gl.bindTexture(gl.TEXTURE_2D, null);
}

export function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return [r, g, b];
}

export { NOISE_TYPE_MAP } from './webglShaderSources';
export const GRADIENT_TYPE_MAP = { linear: 0, radial: 1, fourcolor: 2, diamond: 3, angle: 4, bezier: 5, mesh: 6, freeform: 7 } as const;
const DIFFUSE_MODE_MAP = { block: 0, smooth: 1, dither: 2, halftone: 3, ascii: 4, legacy: 5 } as const;
const PARTICLE_EMITTER_TYPE_MAP = { field: 0, line: 1, burst: 2, point: 3, perlin3d: 4 } as const;
const ASCII_ATLAS_COLUMNS = 16;
const ASCII_GLYPH_WIDTH = 32;
const ASCII_GLYPH_HEIGHT = 32;
const ASCII_ATLAS_WIDTH = ASCII_ATLAS_COLUMNS * ASCII_GLYPH_WIDTH;
const ASCII_ATLAS_MAX_ROWS = 4;
const ASCII_ATLAS_HEIGHT = ASCII_ATLAS_MAX_ROWS * ASCII_GLYPH_HEIGHT;

function finiteClamp(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** Uploads the same Chladni uniforms to the Legacy generator and the V2 Noise programs. */
function applyChladniUniforms(
  gl: WebGL2RenderingContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  noiseDistortion: NoiseDistortionConfig,
): void {
  const chladni = getChladniUniformValues(noiseDistortion);
  setUniform1i(gl, uniforms.u_chladniPatternCount, chladni.patternCount);
  gl.uniform4f(uniforms.u_chladniModesAB, ...chladni.modesAB);
  gl.uniform4f(uniforms.u_chladniModesCD, ...chladni.modesCD);
  gl.uniform1f(uniforms.u_chladniLineWidth, chladni.lineWidth);
  gl.uniform1f(uniforms.u_chladniSharpness, chladni.sharpness);
  gl.uniform1f(uniforms.u_chladniWarpStrength, chladni.warpStrength);
  gl.uniform1f(uniforms.u_chladniRotation, chladni.rotation);
  setUniform1i(gl, uniforms.u_chladniMode, chladni.mode);
  setUniform1i(gl, uniforms.u_chladniMapProfile, chladni.mapProfile);
  gl.uniform1f(uniforms.u_chladniMapAngle, chladni.mapAngle);
  gl.uniform1f(uniforms.u_chladniModeMix, chladni.modeMix);
  gl.uniform1f(uniforms.u_chladniEdgePhase, chladni.edgePhase);
}

export function applyMeshGradientUniforms(
  gl: WebGL2RenderingContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  config: MeshGradientConfig | undefined,
): void {
  const mesh = normalizeMeshGradientConfig(config);
  const setPoint = (name: string, point: [number, number]) => gl.uniform2f(uniforms[name], point[0], point[1]);
  setPoint('u_meshCorner0', mesh.corners[0]);
  setPoint('u_meshCorner1', mesh.corners[1]);
  setPoint('u_meshCorner2', mesh.corners[2]);
  setPoint('u_meshCorner3', mesh.corners[3]);
  setPoint('u_meshBottomCp0', mesh.handles.bottom[0]);
  setPoint('u_meshBottomCp1', mesh.handles.bottom[1]);
  setPoint('u_meshRightCp0', mesh.handles.right[0]);
  setPoint('u_meshRightCp1', mesh.handles.right[1]);
  setPoint('u_meshTopCp0', mesh.handles.top[0]);
  setPoint('u_meshTopCp1', mesh.handles.top[1]);
  setPoint('u_meshLeftCp0', mesh.handles.left[0]);
  setPoint('u_meshLeftCp1', mesh.handles.left[1]);
  // Legacy corner ramp positions were removed from the data model. The mesh is
  // colored either by the shared ramp (projected along v) or by per-point
  // direct colors baked into the field texture, so these uniforms are unused
  // by the shader. Send a neutral value to keep the legacy location valid.
  gl.uniform4f(uniforms.u_meshColorPositions, 0, 1 / 3, 2 / 3, 1);
}

function gradientRampOffset(gradient: GradientConfig): number {
  return Number.isFinite(gradient.rampOffset) ? gradient.rampOffset ?? 0 : 0;
}

function buildGradientRampData(gradient: GradientConfig): Uint8Array {
  return buildRampTextureData(
    gradient.stops,
    gradient.rampInterpolation,
    gradient.rampMirror ?? false,
    gradient.opacityStops,
    gradient.rampColorMode,
    gradient.rampVariable ?? 0,
    gradient.rampRepeat ?? 1,
    gradientRampOffset(gradient),
  );
}

function gradientRampCacheMatches(cache: GradientRampCache, gradient: GradientConfig): boolean {
  if (
    cache.rampInterpolation !== gradient.rampInterpolation
    || cache.rampMirror !== (gradient.rampMirror ?? false)
    || cache.rampColorMode !== gradient.rampColorMode
    || cache.rampVariable !== (gradient.rampVariable ?? 0)
    || cache.rampRepeat !== (gradient.rampRepeat ?? 1)
    || cache.rampOffset !== gradientRampOffset(gradient)
    || cache.stops.length !== gradient.stops.length
    || cache.opacityStops.length !== (gradient.opacityStops?.length ?? 0)
  ) return false;

  for (let index = 0; index < gradient.stops.length; index += 1) {
    const current = gradient.stops[index];
    const previous = cache.stops[index];
    if (current.position !== previous.position || current.color !== previous.color) return false;
  }
  for (let index = 0; index < (gradient.opacityStops?.length ?? 0); index += 1) {
    const current = gradient.opacityStops?.[index];
    const previous = cache.opacityStops[index];
    if (!current || current.position !== previous.position || current.opacity !== previous.opacity) return false;
  }
  return true;
}

function createGradientRampCache(gradient: GradientConfig, data: Uint8Array): GradientRampCache {
  return {
    data,
    stops: gradient.stops.map(stop => ({ position: stop.position, color: stop.color })),
    opacityStops: gradient.opacityStops?.map(stop => ({ position: stop.position, opacity: stop.opacity })) ?? [],
    rampInterpolation: gradient.rampInterpolation,
    rampMirror: gradient.rampMirror ?? false,
    rampColorMode: gradient.rampColorMode,
    rampVariable: gradient.rampVariable ?? 0,
    rampRepeat: gradient.rampRepeat ?? 1,
    rampOffset: gradientRampOffset(gradient),
  };
}

/** The renderer owns uploads; equal evaluated values reuse the last ramp. */
export function updateGradientRampTexture(ctx: WebGLContext, gradient: GradientConfig): Uint8Array {
  if (ctx.disposed || ctx.gl.isContextLost()) throw new Error('Cannot update a lost or disposed renderer');
  const cached = gradientRampCache.get(ctx);
  if (cached && gradientRampCacheMatches(cached, gradient)) return cached.data;
  const data = buildGradientRampData(gradient);
  uploadGradientRampTexture(ctx, data);
  gradientRampCache.set(ctx, createGradientRampCache(gradient, data));
  return data;
}

function uploadGradientRampTexture(ctx: WebGLContext, data: Uint8Array): void {
  const { gl } = ctx;
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, ctx.gradientRampTexture);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RAMP_TEX_WIDTH, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
}

function hashRamp(rampData: Uint8Array): number {
  let hash = 2166136261;
  for (let index = 0; index < rampData.length; index += 1) {
    hash ^= rampData[index];
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function meshFieldSignature(mesh: MeshGradientConfig, rampData: Uint8Array): string {
  return `${JSON.stringify(mesh)}:${hashRamp(rampData)}:${MESH_FIELD_SIZE}:${MESH_FIELD_SUBDIVISIONS}`;
}

/**
 * Renders the fields that live in their own pass and returns the texture to
 * sample as a Mesh, or null when the main shader evaluates the gradient itself.
 * Changes the program, framebuffer and viewport, so call it before setting them.
 */
function getColorRegionsRenderer(ctx: WebGLContext): ColorRegionsRenderer | null {
  if (ctx.disposed || ctx.gl.isContextLost()) return null;
  if (ctx.colorRegionsRenderer === undefined) {
    try {
      ctx.colorRegionsRenderer = createColorRegionsRenderer(ctx.gl);
    } catch (error) {
      if (!ctx.gl.isContextLost()) console.warn('ColorRegions renderer init failed:', error);
      ctx.colorRegionsRenderer = null;
      return null;
    }
  }
  return ctx.colorRegionsRenderer ?? null;
}

export function beginColorRegionsPass(ctx: WebGLContext, input: ColorRegionsFrameBeginInput): boolean {
  return getColorRegionsRenderer(ctx)?.beginFrame(input) ?? false;
}

export function compositeColorRegionPass(ctx: WebGLContext, input: ColorRegionsCompositeRegionInput): boolean {
  return getColorRegionsRenderer(ctx)?.compositeFromBackbuffer(input) ?? false;
}

export function presentColorRegionsPass(ctx: WebGLContext): boolean {
  const ok = getColorRegionsRenderer(ctx)?.present() ?? false;
  if (ok) ctx.hasPresentedFrame = true;
  return ok;
}

function renderColorField(ctx: WebGLContext, gradient: GradientConfig, width: number, height: number): WebGLTexture | null {
  const curves = gradient.gradientType === 'freeform' ? normalizeBoundaryCurves(gradient.freeformEdges) : [];
  const smoothMesh = gradient.gradientType === 'mesh' && gradient.mesh?.surface === 'smooth';
  if (!curves.length && !smoothMesh) return null;
  if (ctx.colorField === undefined) ctx.colorField = createColorFieldRenderer(ctx.gl);
  if (!ctx.colorField) return null;
  const rampData = updateGradientRampTexture(ctx, gradient);
  try {
    const rendered = smoothMesh
      ? ctx.colorField.renderMesh(normalizeMeshGradientConfig(gradient.mesh), ctx.gradientRampTexture, String(hashRamp(rampData)))
      : ctx.colorField.renderFreeform(sampleFreePoints(gradient.freeform, rampData), curves, width, height);
    return rendered ? ctx.colorField.texture : null;
  } catch (error) {
    if (!ctx.gl.isContextLost()) console.warn('GPU color field failed:', error);
    ctx.colorField.dispose();
    ctx.colorField = null;
    return null;
  }
}

function uploadMeshGradientTexture(ctx: WebGLContext, gradient: GradientConfig, rampData: Uint8Array): void {
  const mesh = normalizeMeshGradientConfig(gradient.mesh);
  const signature = meshFieldSignature(mesh, rampData);
  if (ctx.meshGradientTextureSignature === signature) return;
  const field = buildMeshGradientField(mesh, rampData, RAMP_TEX_WIDTH, {
    width: MESH_FIELD_SIZE,
    height: MESH_FIELD_SIZE,
    subdivisions: MESH_FIELD_SUBDIVISIONS,
  });
  const { gl } = ctx;
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, ctx.meshGradientTexture);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MESH_FIELD_SIZE, MESH_FIELD_SIZE, gl.RGBA, gl.UNSIGNED_BYTE, field);
  ctx.meshGradientTextureSignature = signature;
}

function uploadDiffuseCurveTexture(ctx: WebGLContext, diffuse: Pick<DiffuseConfig, 'luminanceBezier' | 'grainBezier'>): void {
  const curve = normalizeDiffuseBezier(diffuse.luminanceBezier);
  const grainCurve = normalizeDiffuseBezier(diffuse.grainBezier);
  const signature = `${curve.map(point => point.toFixed(6)).join('|')}::${grainCurve.map(point => point.toFixed(6)).join('|')}`;
  if (ctx.diffuseCurveSignature === signature) return;
  const lut = buildDiffuseBezierLut(curve);
  const grainLut = buildDiffuseBezierLut(grainCurve, lut.length);
  const rgba = new Uint8Array(lut.length * 4);
  for (let index = 0; index < lut.length; index++) {
    rgba[index * 4] = lut[index];
    rgba[index * 4 + 1] = grainLut[index];
    rgba[index * 4 + 2] = grainLut[index];
    rgba[index * 4 + 3] = 255;
  }
  const { gl } = ctx;
  gl.activeTexture(gl.TEXTURE8);
  gl.bindTexture(gl.TEXTURE_2D, ctx.diffuseCurveTexture);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, lut.length, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  ctx.diffuseCurveSignature = signature;
}

/** Settings that the Generator and the postprocess passes share through diffuse-scatter.glsl. */
function applyDiffuseScatterUniforms(
  ctx: WebGLContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  grainPattern: DiffuseConfig['grainPattern'],
  linkContrast: number | undefined,
  colorPick: DiffuseColorPick,
): void {
  const { gl } = ctx;
  const pattern = normalizeDiffuseGrainPattern(grainPattern);
  setUniform1i(gl, uniforms.u_diffuseGrainPattern, DIFFUSE_GRAIN_PATTERNS.indexOf(pattern));
  setUniform1i(gl, uniforms.u_diffuseColorPick, DIFFUSE_COLOR_PICKS.indexOf(colorPick));
  gl.uniform1f(uniforms.u_diffuseLinkContrast ?? null, clampParameter(linkContrast ?? 0, 0, getParameterLimit('diffuse.linkContrast')));
  gl.activeTexture(gl.TEXTURE13);
  gl.bindTexture(gl.TEXTURE_2D, ctx.diffuseBlueNoiseTexture);
  setUniform1i(gl, uniforms.u_diffuseBlueNoise, 13);
  if (pattern !== 'classic' && !ctx.diffuseBlueNoiseReady) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, BLUE_NOISE_SIZE, BLUE_NOISE_SIZE, 0, gl.RGBA, gl.FLOAT, createDiffuseBlueNoiseTexels());
    ctx.diffuseBlueNoiseReady = true;
  }
}

function normalizeAsciiCharset(value: string | undefined): string[] {
  const chars = Array.from(typeof value === 'string' && value.length > 0 ? value : DEFAULT_DIFFUSE_ASCII_CHARSET).slice(0, 64);
  return chars.length > 0 ? chars : Array.from(DEFAULT_DIFFUSE_ASCII_CHARSET);
}

const ASCII_GENERIC_FONTS = new Set(['monospace', 'serif', 'sans-serif', 'cursive', 'fantasy']);

function cssQuote(name: string): string {
  return `"${name.replace(/["\\]/g, '\\$&')}"`;
}

function cssFontShorthand(size: number, family: string): string {
  return `bold ${size}px ${family}`;
}

// The font list is built from installed font files and the Windows font
// registry, so an entry can be a full face name such as "AP OTF A1MinchoStdN
// Medium" that is not a CSS family. Canvas silently draws such a name with the
// default font. Resolve each name once: use it as a family when the browser
// knows it, otherwise register a `local()` FontFace, which matches full and
// PostScript names, under a private alias.
const asciiFontFamilies = new Map<string, string>();
const asciiFontPending = new Set<string>();
let asciiFontAliasSeed = 0;

function isCssFontFamilyAvailable(name: string): boolean {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return true;
  // An unknown family is drawn with the fallback that follows it, so the two
  // fallbacks produce different widths only when the family is missing.
  const probe = 'mmmmmmmmmmlliWM0あ漢';
  const measure = (fallback: string): number => {
    context.font = `40px ${cssQuote(name)}, ${fallback}`;
    return context.measureText(probe).width;
  };
  return measure('monospace') === measure('serif');
}

function resolveAsciiFontFamily(ctx: WebGLContext, font: string): string {
  if (ASCII_GENERIC_FONTS.has(font)) return font;
  const cached = asciiFontFamilies.get(font);
  if (cached) return cached;
  const quoted = cssQuote(font);
  if (typeof document === 'undefined' || asciiFontPending.has(font)) return quoted;
  if (isCssFontFamilyAvailable(font)) {
    asciiFontFamilies.set(font, quoted);
    return quoted;
  }
  if (typeof FontFace === 'undefined' || !document.fonts) {
    asciiFontFamilies.set(font, quoted);
    return quoted;
  }
  if (!asciiFontPending.has(font)) {
    asciiFontPending.add(font);
    const alias = `kgg-ascii-font-${asciiFontAliasSeed += 1}`;
    void new FontFace(alias, `local(${cssQuote(font)})`).load().then((face) => {
      document.fonts.add(face);
      asciiFontFamilies.set(font, cssQuote(alias));
    }).catch(() => {
      // Not installed under any name; keep the plain family and its fallback.
      asciiFontFamilies.set(font, quoted);
    }).finally(() => {
      asciiFontPending.delete(font);
      // Redraw the atlas with the resolved face on the next frame.
      ctx.diffuseAsciiSignature = '';
    });
  }
  return quoted;
}

function uploadDiffuseAsciiTexture(
  ctx: WebGLContext,
  value: string | undefined,
  font?: string,
  fontSize?: number,
): void {
  const chars = normalizeAsciiCharset(value);
  const resolvedFont = typeof font === 'string' && font.length > 0 ? font : 'monospace';
  const resolvedSize = Number.isFinite(fontSize) && fontSize! > 0 ? fontSize! : 29;
  // Grow the atlas glyph cell with the font size so a large font never bleeds
  // into the neighboring atlas glyph. The cell fraction in the shader stays in
  // [0, 1], so the glyph fills its own cell at any font size.
  const glyphSize = Math.max(Math.ceil(resolvedSize * 1.15), ASCII_GLYPH_WIDTH);
  const atlasWidth = ASCII_ATLAS_COLUMNS * glyphSize;
  const atlasHeight = ASCII_ATLAS_MAX_ROWS * glyphSize;
  const fontFamily = resolveAsciiFontFamily(ctx, resolvedFont);
  const signature = `${chars.join('')}::${fontFamily}::${resolvedSize}`;
  if (ctx.diffuseAsciiSignature === signature) return;
  const { gl } = ctx;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) return;
  canvas.width = atlasWidth;
  canvas.height = atlasHeight;
  const context = canvas.getContext('2d');
  if (!context) return;
  const fontShorthand = cssFontShorthand(resolvedSize, fontFamily);
  const draw = (): void => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = fontShorthand;
    chars.forEach((char, index) => {
      const column = index % ASCII_ATLAS_COLUMNS;
      const row = Math.floor(index / ASCII_ATLAS_COLUMNS);
      const centerX = column * glyphSize + glyphSize / 2;
      const centerY = row * glyphSize + glyphSize / 2 + 1;
      // Shrink a glyph whose ink is larger than its atlas cell (wide or tall
      // glyphs, fallback fonts) and clip it to the cell, so no glyph is cut at
      // the cell edge or bleeds into the neighboring glyph when sampled.
      const metrics = context.measureText(char);
      const halfWidth = Math.max(metrics.actualBoundingBoxLeft, metrics.actualBoundingBoxRight);
      const halfHeight = Math.max(metrics.actualBoundingBoxAscent, metrics.actualBoundingBoxDescent);
      const fitScale = Math.min(
        1,
        halfWidth > 0 ? (glyphSize / 2 - 1) / halfWidth : 1,
        halfHeight > 0 ? (glyphSize / 2 - 1) / halfHeight : 1,
      );
      context.save();
      context.beginPath();
      context.rect(column * glyphSize, row * glyphSize, glyphSize, glyphSize);
      context.clip();
      context.translate(centerX, centerY);
      context.scale(fitScale, fitScale);
      context.fillText(char, 0, 0);
      context.restore();
    });
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D, ctx.diffuseAsciiTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    ctx.diffuseAsciiSignature = signature;
    ctx.diffuseAsciiCount = chars.length;
    ctx.diffuseAsciiRows = ASCII_ATLAS_MAX_ROWS;
  };
  // Draw synchronously with the currently available font, so a font change is
  // visible immediately. A name that needs a `local()` FontFace resolves
  // asynchronously and invalidates the signature when it is ready.
  draw();
}

function publishDiffuseInputHistogram(ctx: WebGLContext, gradient: GradientConfig, sourceCanvas: HTMLCanvasElement | null | undefined): void {
  if (typeof window === 'undefined') return;
  const now = performance.now();
  if (now - ctx.diffuseHistogramAt < 250) return;
  ctx.diffuseHistogramAt = now;
  const histogram = new Uint32Array(256);
  try {
    if (sourceCanvas) {
      const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });
      if (sourceContext) {
        const image = sourceContext.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
        for (let index = 0; index < image.data.length; index += 4) {
          const luminance = Math.max(0, Math.min(255, Math.round(
            image.data[index] * 0.299 + image.data[index + 1] * 0.587 + image.data[index + 2] * 0.114,
          )));
          histogram[luminance]++;
        }
      }
    }
    if (histogram.every(value => value === 0)) {
      const ramp = buildRampTextureData(
        gradient.stops,
        gradient.rampInterpolation,
        gradient.rampMirror ?? false,
        gradient.opacityStops,
        gradient.rampColorMode,
        gradient.rampVariable ?? 0,
        gradient.rampRepeat ?? 1,
        gradientRampOffset(gradient),
      );
      for (let index = 0; index < ramp.length; index += 4) {
        const luminance = Math.max(0, Math.min(255, Math.round(
          ramp[index] * 0.299 + ramp[index + 1] * 0.587 + ramp[index + 2] * 0.114,
        )));
        histogram[luminance]++;
      }
    }
    window.dispatchEvent(new CustomEvent('kgg:diffuse-histogram', { detail: { histogram: Array.from(histogram) } }));
  } catch {
    // A tainted source canvas should not interrupt rendering or curve editing.
  }
}

function uploadManualDistortMap(ctx: WebGLContext, slot: DistortMapSlot, manualDistort: ManualDistortConfig): void {
  const { gl } = ctx;
  const resolution = Math.max(1, Math.floor(manualDistort.mapResolution) || 1);
  if (
    slot.displacement === manualDistort.displacement &&
    slot.smoothMask === manualDistort.smoothMask &&
    slot.mapResolution === resolution
  ) {
    return;
  }

  const textureResolution = distortTextureResolution(resolution);
  const data = new Float32Array(textureResolution * textureResolution * 4);
  const sourceScale = resolution / textureResolution;

  for (let y = 0; y < textureResolution; y++) {
    const sourceY = (y + 0.5) * sourceScale - 0.5;
    for (let x = 0; x < textureResolution; x++) {
      const sourceX = (x + 0.5) * sourceScale - 0.5;
      const dst = (y * textureResolution + x) * 4;
      const dx = clampNumber(
        sampleManualDistortChannel(manualDistort.displacement, manualDistort.smoothMask, resolution, sourceX, sourceY, 0),
        -1,
        1,
      );
      const dy = clampNumber(
        sampleManualDistortChannel(manualDistort.displacement, manualDistort.smoothMask, resolution, sourceX, sourceY, 1),
        -1,
        1,
      );
      const smooth = clampNumber(
        sampleManualDistortChannel(manualDistort.displacement, manualDistort.smoothMask, resolution, sourceX, sourceY, 2),
        0,
        8,
      );
      data[dst] = dx * 0.5 + 0.5;
      data[dst + 1] = dy * 0.5 + 0.5;
      data[dst + 2] = smooth / 8;
      data[dst + 3] = 1.0;
    }
  }

  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, slot.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, textureResolution, textureResolution, 0, gl.RGBA, gl.FLOAT, data);
  slot.displacement = manualDistort.displacement;
  slot.smoothMask = manualDistort.smoothMask;
  slot.mapResolution = resolution;
}
/**
 * タイルレンダリングオプション。タイル単位で描画する際に指定。
 * - viewport: drawingBuffer 上の描画範囲（通常は (width, height) と同じ）
 * - offset:   u_resolution（最終出力サイズ）空間における、このタイルの左下原点
 *             gl_FragCoord は bottom-up なので、Y も bottom-up で指定する。
 */
function drawArraysDirect(
  ctx: WebGLContext,
  _label: string,
  mode: number,
  first: number,
  count: number,
): void {
  ctx.gl.drawArrays(mode, first, count);
}

function drawArraysWithProfiler(
  ctx: WebGLContext,
  label: string,
  mode: number,
  first: number,
  count: number,
): void {
  const profiler = ctx.performanceProfiler;
  if (!profiler) {
    drawArraysDirect(ctx, label, mode, first, count);
    return;
  }
  profiler.beginPass(label);
  profiler.recordDraw(label);
  try {
    ctx.gl.drawArrays(mode, first, count);
  } finally {
    profiler.endPass();
  }
}

const drawArrays = import.meta.env.DEV ? drawArraysWithProfiler : drawArraysDirect;

function drawArraysInstancedDirect(
  ctx: WebGLContext,
  _label: string,
  mode: number,
  first: number,
  count: number,
  instanceCount: number,
): void {
  ctx.gl.drawArraysInstanced(mode, first, count, instanceCount);
}

function drawArraysInstancedWithProfiler(
  ctx: WebGLContext,
  label: string,
  mode: number,
  first: number,
  count: number,
  instanceCount: number,
): void {
  const profiler = ctx.performanceProfiler;
  if (!profiler) {
    drawArraysInstancedDirect(ctx, label, mode, first, count, instanceCount);
    return;
  }
  profiler.beginPass(label);
  profiler.recordDraw(label);
  try {
    ctx.gl.drawArraysInstanced(mode, first, count, instanceCount);
  } finally {
    profiler.endPass();
  }
}

const drawArraysInstanced = import.meta.env.DEV ? drawArraysInstancedWithProfiler : drawArraysInstancedDirect;

function drawStretchPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  stretch: StretchConfig,
  scan: number,
  seed: number,
  width: number,
  height: number,
  targetFramebuffer: WebGLFramebuffer | null = null,
): boolean {
  const { gl } = ctx;
  if (!ctx.stretchProgram) return false;
  gl.useProgram(ctx.stretchProgram);
  gl.viewport(0, 0, width, height);
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  setUniform1i(gl, ctx.stretchUniforms.u_sourceTex, 3);
  gl.uniform2f(ctx.stretchUniforms.u_resolution, width, height);
  gl.uniform1f(ctx.stretchUniforms.u_bandHeight, Math.max(stretch.bandHeight, 1));
  gl.uniform1f(ctx.stretchUniforms.u_bandHeightVariance, stretch.bandHeightVariance ?? 0);
  gl.uniform1f(ctx.stretchUniforms.u_scan, scan);
  gl.uniform1f(ctx.stretchUniforms.u_variation, stretch.variation);
  gl.uniform1f(ctx.stretchUniforms.u_seed, seed);
  setUniform1i(gl, ctx.stretchUniforms.u_glowEnabled, stretch.glowEnabled ? 1 : 0);
  gl.uniform1f(ctx.stretchUniforms.u_glowIntensity, stretch.glowIntensity ?? 0.6);
  gl.uniform1f(ctx.stretchUniforms.u_glowRadius, stretch.glowRadius ?? 18);
  gl.uniform1f(ctx.stretchUniforms.u_glowThreshold, stretch.glowThreshold ?? 0.55);
  const [glowR, glowG, glowB] = hexToRgb(stretch.glowTint ?? '#F0EAD9');
  gl.uniform3f(ctx.stretchUniforms.u_glowTint, glowR, glowG, glowB);
  drawArrays(ctx, 'Stretch', gl.TRIANGLES, 0, 6);
  return true;
}

type DrawPostprocessPassOptions = {
  targetFramebuffer?: WebGLFramebuffer | null;
  slitScan?: SlitScanConfig | null;
  animDirectionDegrees?: number;
  slitAnimTimeOverride?: number | null;
  useV2Programs?: boolean;
  diffuseAfterSlit?: boolean;
  useNoiseDiffuseStack?: boolean;
};

function drawPostprocessPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  gradient: GradientConfig,
  noiseDistortion: NoiseDistortionConfig,
  postprocess: PostprocessConfig,
  effectMode: TextureStackKind,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  time: number,
  noiseLoopPeriod: number,
  animationSpeed: number,
  applyPostDiffuse: boolean,
  options: DrawPostprocessPassOptions = {},
): boolean {
  const {
    targetFramebuffer = null,
    slitScan = null,
    animDirectionDegrees = 0,
    slitAnimTimeOverride,
    useV2Programs = false,
    diffuseAfterSlit = false,
    useNoiseDiffuseStack = false,
  } = options;
  const { gl } = ctx;
  if (
    (targetFramebuffer === ctx.postprocessFboA && sourceTexture === ctx.postprocessTextureA) ||
    (targetFramebuffer === ctx.postprocessFboB && sourceTexture === ctx.postprocessTextureB)
  ) {
    throw new Error('Postprocess pass cannot sample from its destination texture');
  }
  const useNoiseDiffuseStackProgram = useV2Programs
    && useNoiseDiffuseStack
    && !ctx.lazyProgramState.noiseDiffuseStack.fallback
    && Boolean(ctx.noiseDiffuseStackProgram);
  const useNoiseStack = useV2Programs && effectMode === 'noise' && Boolean(ctx.noiseStackProgram);
  const useStackCore = useV2Programs && Boolean(ctx.stackCoreProgram) && (
    effectMode === 'slit'
    || effectMode === 'distort'
    || effectMode === 'mirror'
    || effectMode === 'kaleidoscope'
    || effectMode === 'voronoi'
    || effectMode === 'diffuse'
  );
  const glassProgramKey = getGlassProgramKey(postprocess.glassSurfaceType);
  const glassMotionKey = isGlassMotionProgramKey(glassProgramKey) ? glassProgramKey : null;
  const glassProgram = effectMode === 'glassV2'
    ? glassMotionKey ? ctx.glassMotionPrograms[glassMotionKey]?.program : ctx.glassV2Program
    : effectMode === 'glassTile'
      ? ctx.glassTileProgram
      : ctx.glassProgram;
  const glassUniforms = effectMode === 'glassV2'
    ? (glassMotionKey ? ctx.glassMotionPrograms[glassMotionKey]?.uniforms : ctx.glassV2Uniforms) ?? {}
    : effectMode === 'glassTile'
      ? ctx.glassTileUniforms
      : ctx.glassUniforms;
  const glassFallbackActive = effectMode === 'glassV2'
    ? glassMotionKey ? ctx.lazyProgramState[glassMotionKey].fallback : ctx.glassV2FallbackActive
    : effectMode === 'glassTile'
      ? ctx.glassTileFallbackActive
      : ctx.glassFallbackActive;
  const useGlassProgram = useV2Programs
    && (effectMode === 'glass' || effectMode === 'glassV2' || effectMode === 'glassTile')
    && Boolean(glassProgram || glassFallbackActive);
  const usePrismProgram = useV2Programs && effectMode === 'prism' && Boolean(ctx.prismProgram);
  const selectedProgram = useNoiseDiffuseStackProgram
    ? ctx.noiseDiffuseStackProgram
    : useNoiseStack
    ? ctx.noiseStackProgram
    : useStackCore
    ? ctx.stackCoreProgram
    : useGlassProgram
      ? (glassProgram ?? ctx.postprocessProgram)
      : usePrismProgram
        ? ctx.prismProgram
        : ctx.postprocessProgram;
  const selectedUniforms = useNoiseDiffuseStackProgram
    ? ctx.noiseDiffuseStackUniforms
    : useNoiseStack
    ? ctx.noiseStackUniforms
    : useStackCore
    ? ctx.stackCoreUniforms
    : useGlassProgram
      ? (glassProgram ? glassUniforms : ctx.postprocessUniforms)
      : usePrismProgram
        ? ctx.prismUniforms
        : ctx.postprocessUniforms;
  if (!selectedProgram || !selectedUniforms) return false;
  const previousProgram = ctx.postprocessProgram;
  const previousUniforms = ctx.postprocessUniforms;
  ctx.postprocessProgram = selectedProgram;
  ctx.postprocessUniforms = selectedUniforms;
  try {
    if (effectMode === 'distort') uploadManualDistortMap(ctx, ctx.distortLayerMap, postprocess);
    gl.useProgram(ctx.postprocessProgram);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
    if (targetFramebuffer) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    setUniform1i(gl, ctx.postprocessUniforms.u_sourceTex, 3);
    if (useNoiseDiffuseStackProgram) {
      // The fused pass only samples the Diffuse curve. Avoid binding the
      // gradient/ASCII/distort textures here; the latter would rebuild the
      // ASCII atlas even though this shader has no pattern branch.
      uploadDiffuseCurveTexture(ctx, {
        luminanceBezier: postprocess.diffuseLuminanceBezier ?? normalizeDiffuseBezier(undefined),
        grainBezier: postprocess.diffuseGrainBezier ?? normalizeDiffuseBezier(undefined),
      });
      gl.activeTexture(gl.TEXTURE8);
      gl.bindTexture(gl.TEXTURE_2D, ctx.diffuseCurveTexture);
      setUniform1i(gl, ctx.postprocessUniforms.u_diffuseCurve, 8);
    } else {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, ctx.gradientRampTexture);
      setUniform1i(gl, ctx.postprocessUniforms.u_gradientRamp, 1);
      gl.activeTexture(gl.TEXTURE8);
      uploadDiffuseCurveTexture(ctx, {
        luminanceBezier: postprocess.diffuseLuminanceBezier ?? normalizeDiffuseBezier(undefined),
        grainBezier: postprocess.diffuseGrainBezier ?? normalizeDiffuseBezier(undefined),
      });
      gl.bindTexture(gl.TEXTURE_2D, ctx.diffuseCurveTexture);
      setUniform1i(gl, ctx.postprocessUniforms.u_diffuseCurve, 8);
      uploadDiffuseAsciiTexture(ctx, postprocess.diffuseAsciiCharset, postprocess.diffuseAsciiFont, postprocess.diffuseAsciiFontSize);
      gl.activeTexture(gl.TEXTURE9);
      gl.bindTexture(gl.TEXTURE_2D, ctx.diffuseAsciiTexture);
      setUniform1i(gl, ctx.postprocessUniforms.u_diffuseAsciiAtlas, 9);
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, ctx.distortLayerMap.texture);
      setUniform1i(gl, ctx.postprocessUniforms.u_distortMap, 5);
    }
    gl.uniform2f(ctx.postprocessUniforms.u_resolution, width, height);
    gl.uniform2f(ctx.postprocessUniforms.u_fullResolution, fullWidth, fullHeight);
    gl.uniform2f(ctx.postprocessUniforms.u_tileOffset, offsetX, offsetY);
    if (!useNoiseDiffuseStackProgram) {
      const anchors = gradient.anchors ?? GRADIENT_ANCHOR_DEFAULTS[gradient.gradientType ?? 'linear'];
      gl.uniform2f(ctx.postprocessUniforms.u_gradAnchor0, anchors[0][0], anchors[0][1]);
      gl.uniform2f(ctx.postprocessUniforms.u_gradAnchor1, anchors[1][0], anchors[1][1]);
      gl.uniform1f(ctx.postprocessUniforms.u_maxDisplacement, postprocess.maxDisplacement);
      setUniform1i(gl, ctx.postprocessUniforms.u_effectEnabled, 1);
      const effectModeMap = { distort: 0, mirror: 1, kaleidoscope: 2, prism: 3, voronoi: 4, glass: 5, diffuse: 6, noise: 7, slit: 8, glassV2: 9, glassTile: 10, particles: 0 } as const;
      setUniform1i(gl, ctx.postprocessUniforms.u_effectMode, effectModeMap[effectMode]);
      setUniform1i(gl, ctx.postprocessUniforms.u_stackSlitDiffuseAfter, diffuseAfterSlit ? 1 : 0);
    }
  setUniform1i(gl, ctx.postprocessUniforms.u_noiseEnabled, noiseDistortion.enabled ? 1 : 0);
  setUniform1i(gl, ctx.postprocessUniforms.u_noiseType, getNoiseTypeIndex(noiseDistortion.type));
  gl.uniform1f(ctx.postprocessUniforms.u_noiseAmount, noiseDistortion.amount ?? 0);
  gl.uniform1f(ctx.postprocessUniforms.u_noiseScale, noiseDistortion.scale ?? 1);
  setUniform1i(gl, ctx.postprocessUniforms.u_noiseOctaves, noiseDistortion.octaves ?? 3);
  gl.uniform1f(ctx.postprocessUniforms.u_noiseEvolution, noiseDistortion.evolution ?? 0);
  gl.uniform1f(ctx.postprocessUniforms.u_noiseSpeed, finiteClamp(noiseDistortion.speed, 0.5, 0, 4));
  gl.uniform1f(ctx.postprocessUniforms.u_noiseSeed, noiseDistortion.noiseSeed ?? 0);
  gl.uniform1f(ctx.postprocessUniforms.u_time, time);
  gl.uniform1f(ctx.postprocessUniforms.u_noiseLoopPeriod, Math.max(Math.abs(noiseLoopPeriod), 0.0001));
  setUniform1i(gl, ctx.postprocessUniforms.u_noiseLoopMode, noiseDistortion.noiseLoopMode === 'seamless' ? 1 : 0);
  gl.uniform1f(ctx.postprocessUniforms.u_noiseLoopBlend, Math.min(Math.max(noiseDistortion.noiseLoopBlend ?? 0.75, 0.001), 1));
  const [postprocessAnimDirX, postprocessAnimDirY] = getAnimationDirectionVector(animDirectionDegrees);
  gl.uniform2f(ctx.postprocessUniforms.u_animDir, postprocessAnimDirX, postprocessAnimDirY);
  gl.uniform1f(ctx.postprocessUniforms.u_dwInitVal, noiseDistortion.dwInitVal);
  gl.uniform1f(ctx.postprocessUniforms.u_dwInitAmp, noiseDistortion.dwInitAmp);
  // Match Noise's screen-space rotation with the canvas InputAngle. The
  // shader's coordinate rotation uses the opposite sign; persisted values
  // remain unchanged and are mirrored only at the upload boundary.
  gl.uniform1f(ctx.postprocessUniforms.u_dwRotAngle1, noiseAngleRadiansForShader(noiseDistortion.dwRotAngle1));
  gl.uniform1f(ctx.postprocessUniforms.u_dwRotAngle2, noiseAngleRadiansForShader(noiseDistortion.dwRotAngle2));
  gl.uniform1f(ctx.postprocessUniforms.u_dwDist1, noiseDistortion.dwDist1);
  gl.uniform1f(ctx.postprocessUniforms.u_dwDist2, noiseDistortion.dwDist2);
  gl.uniform1f(ctx.postprocessUniforms.u_dwDist3, noiseDistortion.dwDist3);
  gl.uniform1f(ctx.postprocessUniforms.u_dwDriftAngle, noiseAngleDegreesForShader(noiseDistortion.dwDriftAngle));
  const seamlessTypeMap = { simplex: 0, fbm: 1, curl: 2 } as const;
  setUniform1i(gl, ctx.postprocessUniforms.u_noiseSeamlessType, seamlessTypeMap[noiseDistortion.seamlessType] ?? 0);
  setUniform1i(gl, ctx.postprocessUniforms.u_seamlessAnimation, noiseDistortion.seamlessAnimation === 'radial' ? 1 : 0);
  gl.uniform1f(ctx.postprocessUniforms.u_seamlessTwist, noiseDistortion.seamlessTwist);


  setUniform1i(gl, ctx.postprocessUniforms.u_voronoiDistMetric, VORONOI_DISTANCE_MAP[noiseDistortion.voronoiDistMetric] ?? 0);
  gl.uniform1f(ctx.postprocessUniforms.u_voronoiRandomness, noiseDistortion.voronoiRandomness ?? 1);
  setUniform1i(gl, ctx.postprocessUniforms.u_voronoiFeature, VORONOI_FEATURE_MAP[noiseDistortion.voronoiFeature] ?? 0);
  gl.uniform1f(ctx.postprocessUniforms.u_voronoiMinkowskiExp, noiseDistortion.voronoiMinkowskiExp ?? 2);
  gl.uniform1f(ctx.postprocessUniforms.u_ridgeSharpness, noiseDistortion.ridgeSharpness ?? 2);
  gl.uniform1f(ctx.postprocessUniforms.u_ridgeGain, noiseDistortion.ridgeGain ?? 0);
  gl.uniform1f(ctx.postprocessUniforms.u_ridgeLacunarity, noiseDistortion.ridgeLacunarity ?? 2);
  gl.uniform1f(ctx.postprocessUniforms.u_ridgePersistence, noiseDistortion.ridgePersistence ?? 0.6);
  gl.uniform1f(ctx.postprocessUniforms.u_ridgeOffset, noiseDistortion.ridgeOffset ?? 1);
  gl.uniform1f(ctx.postprocessUniforms.u_ridgeWarp, noiseDistortion.ridgeWarp ?? 1);
  gl.uniform1f(ctx.postprocessUniforms.u_perlinRoughness, finiteClamp(noiseDistortion.perlinRoughness, 0.29, 0, 1));
  gl.uniform1f(ctx.postprocessUniforms.u_perlinSharpness, finiteClamp(noiseDistortion.perlinSharpness, 4, 1, 8));
  gl.uniform1f(ctx.postprocessUniforms.u_perlinLayerMix, finiteClamp(noiseDistortion.perlinLayerMix, 0.56, 0, 1));
  gl.uniform1f(ctx.postprocessUniforms.u_perlinAngle, finiteClamp(noiseDistortion.perlinAngle, 90, 0, 360));
  setUniform1i(gl, ctx.postprocessUniforms.u_perlinDimension, noiseDistortion.perlinDimension === '4d' ? 1 : 0);
  gl.uniform1f(ctx.postprocessUniforms.u_perlinLoopWobble, finiteClamp(noiseDistortion.perlinLoopWobble, 0.5, 0, 1));
  setUniform1i(gl, ctx.postprocessUniforms.u_aeFractalType, noiseDistortion.aeFractalType === 'turbulent' ? 1 : 0);
  gl.uniform1f(ctx.postprocessUniforms.u_aeSubInfluence, noiseDistortion.aeSubInfluence ?? 0.7);
  gl.uniform1f(ctx.postprocessUniforms.u_aeSubScaling, noiseDistortion.aeSubScaling ?? 1.78);
  gl.uniform1f(ctx.postprocessUniforms.u_aeSubRotation, noiseAngleDegreesForShader(noiseDistortion.aeSubRotation ?? 0));
  gl.uniform1f(ctx.postprocessUniforms.u_aeContrast, noiseDistortion.aeContrast ?? 1);
  gl.uniform1f(ctx.postprocessUniforms.u_aeBrightness, noiseDistortion.aeBrightness ?? 0);
  gl.uniform1f(ctx.postprocessUniforms.u_causticsDepth, finiteClamp(noiseDistortion.causticsDepth, 0.65, 0.05, 3));
  gl.uniform1f(ctx.postprocessUniforms.u_causticsRefraction, 1.0);
  gl.uniform1f(ctx.postprocessUniforms.u_causticsSharpness, finiteClamp(noiseDistortion.causticsSharpness, 2.5, 0.5, 8));
  setUniform1i(gl, ctx.postprocessUniforms.u_causticsComplexity, Math.round(finiteClamp(noiseDistortion.causticsComplexity, 4, 2, 8)));
  gl.uniform1f(ctx.postprocessUniforms.u_causticsWaveSpread, finiteClamp(noiseDistortion.causticsWaveSpread, 0.75, 0, 1));
  gl.uniform1f(ctx.postprocessUniforms.u_causticsBoundaryWidth, finiteClamp(noiseDistortion.causticsBoundaryWidth, 0.75, 0.05, 1));
  const phasorDirectionMode = { directional: 0, radial: 1, swirl: 2 } as const;
  gl.uniform1f(ctx.postprocessUniforms.u_phasorFrequency, finiteClamp(noiseDistortion.phasorFrequency, 5.0, 0.5, 20));
  gl.uniform1f(ctx.postprocessUniforms.u_phasorBandwidth, finiteClamp(noiseDistortion.phasorBandwidth, 0.8, 0.1, 2));
  gl.uniform1f(ctx.postprocessUniforms.u_phasorDirection, finiteClamp(noiseDistortion.phasorDirection, 28, 0, 360) * Math.PI / 180);
  gl.uniform1f(ctx.postprocessUniforms.u_phasorDirectionSpread, finiteClamp(noiseDistortion.phasorDirectionSpread, 0.35, 0, 1));
  gl.uniform1f(ctx.postprocessUniforms.u_phasorSharpness, finiteClamp(noiseDistortion.phasorSharpness, 3.0, 0.5, 10));
  gl.uniform1f(ctx.postprocessUniforms.u_phasorWarpStrength, finiteClamp(noiseDistortion.phasorWarpStrength, 0.18, 0, 1));
  gl.uniform1f(ctx.postprocessUniforms.u_phasorTangentMix, finiteClamp(noiseDistortion.phasorTangentMix, 0.65, 0, 1));
  gl.uniform1f(ctx.postprocessUniforms.u_phasorKernelDensity, finiteClamp(noiseDistortion.phasorKernelDensity, 1.0, 0.25, 2));
  setUniform1i(gl, ctx.postprocessUniforms.u_phasorDirectionMode, phasorDirectionMode[noiseDistortion.phasorDirectionMode] ?? 0);
  applyChladniUniforms(gl, ctx.postprocessUniforms, noiseDistortion);
  setUniform1i(gl, ctx.postprocessUniforms.u_curlSteps, noiseDistortion.curlSteps);
  gl.uniform1f(ctx.postprocessUniforms.u_curlSpeed, noiseDistortion.curlSpeed ?? 1);
  gl.uniform1f(ctx.postprocessUniforms.u_curlEps, noiseDistortion.curlEps ?? 0.01);
  gl.uniform1f(ctx.postprocessUniforms.u_curlSeed, noiseDistortion.curlSeed ?? 0);
  if (!useNoiseDiffuseStackProgram) {
    gl.uniform1f(ctx.postprocessUniforms.u_prismSpeed, Math.max(Math.abs(animationSpeed), 0.0));
    const mirrorModeMap = { horizontal: 0, vertical: 1, quad: 2 } as const;
    setUniform1i(gl, ctx.postprocessUniforms.u_mirrorMode, mirrorModeMap[postprocess.mirrorMode ?? 'horizontal']);
    setUniform1i(gl, ctx.postprocessUniforms.u_kaleidoscopeType, POSTPROCESS_KALEIDOSCOPE_SHADER_IDS[postprocess.kaleidoscopeType ?? 'unfold'] ?? 0);
    gl.uniform1f(ctx.postprocessUniforms.u_kaleidoscopeSlices, postprocess.kaleidoscopeSlices ?? 8);
    gl.uniform1f(ctx.postprocessUniforms.u_kaleidoscopeRotation, ((postprocess.kaleidoscopeRotation ?? 0) * Math.PI) / 180);
    gl.uniform1f(ctx.postprocessUniforms.u_kaleidoscopeZoom, postprocess.kaleidoscopeZoom ?? 1);
    const prismCenter = postprocess.prismCenter ?? [0.5, 0.5];
    gl.uniform2f(ctx.postprocessUniforms.u_prismCenter, prismCenter[0], prismCenter[1]);
    gl.uniform1f(ctx.postprocessUniforms.u_prismRayCount, postprocess.prismRayCount ?? 24);
    gl.uniform1f(ctx.postprocessUniforms.u_prismLength, postprocess.prismLength ?? 0.65);
    gl.uniform1f(ctx.postprocessUniforms.u_prismLengthRandomness, postprocess.prismLengthRandomness ?? 0.45);
    gl.uniform1f(ctx.postprocessUniforms.u_prismWidth, postprocess.prismWidth ?? 0.018);
    gl.uniform1f(ctx.postprocessUniforms.u_prismRandomness, postprocess.prismRandomness ?? 0.45);
    gl.uniform1f(ctx.postprocessUniforms.u_prismBlur, postprocess.prismBlur ?? 0.35);
    gl.uniform1f(ctx.postprocessUniforms.u_prismIntensity, postprocess.prismIntensity ?? 0.9);
    gl.uniform1f(ctx.postprocessUniforms.u_prismSeed, postprocess.prismSeed ?? 0);
    gl.uniform1f(ctx.postprocessUniforms.u_prismInnerRadius, postprocess.prismInnerRadius ?? 0.16);
    gl.uniform1f(ctx.postprocessUniforms.u_postVoronoiScale, postprocess.voronoiScale ?? 8);
    gl.uniform1f(ctx.postprocessUniforms.u_postVoronoiRandomness, postprocess.voronoiRandomness ?? 0.85);
    setUniform1i(gl, ctx.postprocessUniforms.u_postVoronoiDistMetric, VORONOI_DISTANCE_MAP[postprocess.voronoiDistMetric ?? 'euclidean']);
    setUniform1i(gl, ctx.postprocessUniforms.u_postVoronoiFeature, VORONOI_FEATURE_MAP[postprocess.voronoiFeature ?? 'f1']);
    gl.uniform1f(ctx.postprocessUniforms.u_postVoronoiMinkowskiExp, postprocess.voronoiMinkowskiExp ?? 2);
    gl.uniform1f(ctx.postprocessUniforms.u_postVoronoiAngle, ((postprocess.voronoiAngle ?? 35) * Math.PI) / 180);


    gl.uniform1f(ctx.postprocessUniforms.u_postVoronoiSeed, postprocess.voronoiSeed ?? 0);
    const glass = normalizeGlassRenderParameters(postprocess);
    const glassV2Color = normalizeGlassV2ColorParameters(postprocess);
    gl.uniform1f(ctx.postprocessUniforms.u_glassScale, glass.scale);
    gl.uniform1f(ctx.postprocessUniforms.u_glassStretch, glass.stretch);
    gl.uniform1f(ctx.postprocessUniforms.u_glassRotation, glass.rotationRadians);
    setUniform1i(gl, ctx.postprocessUniforms.u_glassComplexity, glass.complexity);
    gl.uniform1f(ctx.postprocessUniforms.u_glassWarp, glass.warp);
    gl.uniform1f(ctx.postprocessUniforms.u_glassSeed, glass.seed);
    gl.uniform1f(ctx.postprocessUniforms.u_glassNoiseInfluence, glass.noiseInfluence);
    setUniform1i(gl, ctx.postprocessUniforms.u_glassSurfaceType, GLASS_SURFACE_TYPE_INDEX[glass.surfaceType]);
    gl.uniform1f(ctx.postprocessUniforms.u_glassRippleFrequency, glass.rippleFrequency);
    gl.uniform1f(ctx.postprocessUniforms.u_glassRippleDepth, glass.rippleDepth);
    gl.uniform1f(ctx.postprocessUniforms.u_glassRippleSpeed, glass.rippleSpeed);
    gl.uniform1f(ctx.postprocessUniforms.u_glassRefraction, glass.refraction);
    gl.uniform1f(ctx.postprocessUniforms.u_glassIor, glass.ior);
    gl.uniform1f(ctx.postprocessUniforms.u_glassChromaticAberration, glass.chromaticAberration);
    setUniform1i(gl, ctx.postprocessUniforms.u_glassChromaticSteps, glass.chromaticSteps);
    gl.uniform1f(ctx.postprocessUniforms.u_glassRoughness, glass.roughness);
    gl.uniform1f(ctx.postprocessUniforms.u_glassHighlight, glass.highlight);
    gl.uniform1f(ctx.postprocessUniforms.u_glassMix, glass.mix);
    gl.uniform1f(ctx.postprocessUniforms.u_glassEvolution, glass.evolution);
    gl.uniform1f(ctx.postprocessUniforms.u_glassMotion, glass.motion);
    gl.uniform1f(ctx.postprocessUniforms.u_glassCycles, glass.cycles);
    gl.uniform1f(ctx.postprocessUniforms.u_glassLightMotion, glass.lightMotion);
    gl.uniform1f(ctx.postprocessUniforms.u_glassCaustics, glass.caustics);
    gl.uniform1f(ctx.postprocessUniforms.u_glassThickness, glass.thickness);
    gl.uniform1f(ctx.postprocessUniforms.u_glassIridescence, glass.iridescence);
    gl.uniform1f(ctx.postprocessUniforms.u_glassV2ChromaticHue, glassV2Color.chromaticHueRadians);
    gl.uniform1f(ctx.postprocessUniforms.u_glassV2ChromaticSaturation, glassV2Color.chromaticSaturation);
    const [glassV2TransmissionR, glassV2TransmissionG, glassV2TransmissionB] = hexToRgb(
      glassV2Color.transmissionTint,
    );
    gl.uniform3f(
      ctx.postprocessUniforms.u_glassV2TransmissionTint,
      glassV2TransmissionR,
      glassV2TransmissionG,
      glassV2TransmissionB,
    );
    const [glassV2HighlightR, glassV2HighlightG, glassV2HighlightB] = hexToRgb(
      glassV2Color.highlightTint,
    );
    gl.uniform3f(
      ctx.postprocessUniforms.u_glassV2HighlightTint,
      glassV2HighlightR,
      glassV2HighlightG,
      glassV2HighlightB,
    );
    const glassTile = normalizeGlassTileRenderParameters(postprocess);
    setUniform1i(gl, ctx.postprocessUniforms.u_glassTilePattern, glassTile.patternIndex);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileFacetDensity, glassTile.facetDensity);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileFacetDepth, glassTile.facetDepth);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileSize, glassTile.tileSize);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileBevel, glassTile.bevel);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileSurfaceHeight, glassTile.surfaceHeight);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileCurvature, glassTile.curvature);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileRefraction, glassTile.refraction);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileDispersion, glassTile.dispersion);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileRoughness, glassTile.roughness);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileDetailScale, glassTile.detailScale);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileRotation, glassTile.rotationRadians);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileMix, glassTile.mix);
    setUniform1i(gl, ctx.postprocessUniforms.u_glassTileEdgeMode, glassTile.edgeModeIndex);
    gl.uniform1f(ctx.postprocessUniforms.u_glassTileSeed, glassTile.seed);
  }
  const diffuseScale = diffuseResolutionScale(fullWidth, fullHeight);
  setUniform1i(gl, ctx.postprocessUniforms.u_diffuseEnabled, applyPostDiffuse && postprocess.diffuseEnabled ? 1 : 0);
  setUniform1i(gl, ctx.postprocessUniforms.u_diffuseMode, DIFFUSE_MODE_MAP[postprocess.diffuseMode ?? 'block'] ?? 0);
  gl.uniform1f(ctx.postprocessUniforms.u_diffuseScatter, postprocess.diffuseMode === 'dither' ? 100 : postprocess.diffuseScatter * diffuseScale);
  gl.uniform1f(ctx.postprocessUniforms.u_diffuseGrain, postprocess.diffuseGrain * diffuseScale);
  gl.uniform1f(ctx.postprocessUniforms.u_diffuseSeed, postprocess.diffuseSeed);
  if (!useNoiseDiffuseStackProgram) {
    gl.uniform1f(ctx.postprocessUniforms.u_diffuseDitherThreshold, postprocess.diffuseDitherThreshold ?? 0.5);
  }
  applyDiffuseScatterUniforms(ctx, ctx.postprocessUniforms, postprocess.diffuseGrainPattern, postprocess.diffuseLinkContrast, getEffectiveDiffuseColorPick({
    mode: postprocess.diffuseMode, colorPick: postprocess.diffuseColorPick,
  }));
  setUniform1i(gl, ctx.postprocessUniforms.u_diffuseAdaptiveEnabled, postprocess.diffuseAdaptiveEnabled ? 1 : 0);
  const postDiffuseChannelMap = { luminance: 0, hue: 1, saturation: 2 } as const;
  setUniform1i(gl, ctx.postprocessUniforms.u_diffuseAdaptiveChannel, postDiffuseChannelMap[postprocess.diffuseAdaptiveChannel ?? 'luminance']);
  setUniform1i(gl, ctx.postprocessUniforms.u_diffuseGrainAdaptiveEnabled, postprocess.diffuseGrainAdaptiveEnabled ? 1 : 0);
  gl.uniform1f(ctx.postprocessUniforms.u_diffuseGrainAdaptiveAmount, postprocess.diffuseGrainAdaptiveAmount ?? 1);
  if (!useNoiseDiffuseStackProgram) {
    setUniform1i(gl, ctx.postprocessUniforms.u_diffuseHalftoneShape, postprocess.diffuseHalftoneShape === 'square' ? 1 : 0);
    gl.uniform1f(ctx.postprocessUniforms.u_diffuseHalftoneSize, postprocess.diffuseHalftoneSize ?? 0.82);
    const [postDiffuseBackgroundR, postDiffuseBackgroundG, postDiffuseBackgroundB] = hexToRgb(
      postprocess.diffuseBackgroundColor ?? DEFAULT_DIFFUSE_BACKGROUND_COLOR,
    );
    gl.uniform3f(ctx.postprocessUniforms.u_diffuseBackgroundColor, postDiffuseBackgroundR, postDiffuseBackgroundG, postDiffuseBackgroundB);
    gl.uniform1f(ctx.postprocessUniforms.u_diffuseAsciiCount, ctx.diffuseAsciiCount);
    gl.uniform1f(ctx.postprocessUniforms.u_diffuseAsciiColumns, ASCII_ATLAS_COLUMNS);
    gl.uniform1f(ctx.postprocessUniforms.u_diffuseAsciiRows, ctx.diffuseAsciiRows);
    gl.uniform1f(ctx.postprocessUniforms.u_diffuseAsciiRotation, ((postprocess.diffuseAsciiRotation ?? 0) * Math.PI) / 180);
  }
  if (!useNoiseDiffuseStackProgram) {
    const stackSlitModeMap = { linear: 0, circular: 1, polygon: 2, wave: 3 } as const;
    const stackSlit: SlitScanConfig = slitScan ?? {
      enabled: false,
      mode: 'linear' as const,
      angle: 0,
      waveType: 'sine',
      waveHeight: 0,
      polygonSides: 6,
      slitWidth: 1,
      offset: 0,
      offsetSpeed: 0,
      animEnabled: false,
      animMode: 'off',
      variance: 0,
      seed: 0,
      slitPhase: 0,
      selectedSlitIdx: -1,
      slitDeltas: {},
      pixelPerfect: false,
      offsetAngle: 90,
    };
    setUniform1i(gl, ctx.postprocessUniforms.u_stackSlitMode, stackSlitModeMap[stackSlit.mode]);
    gl.uniform1f(ctx.postprocessUniforms.u_stackSlitAngle, (stackSlit.angle * Math.PI) / 180);
    const stackSlitWaveTypeMap = { sine: 0, sawtooth: 1, semicircle: 2 } as const;
    setUniform1i(gl, ctx.postprocessUniforms.u_stackSlitWaveType, stackSlitWaveTypeMap[stackSlit.waveType ?? 'sine']);
    gl.uniform1f(ctx.postprocessUniforms.u_stackSlitWaveHeight, stackSlit.waveHeight ?? 0);
    setUniform1i(gl, ctx.postprocessUniforms.u_stackSlitPolygonSides, Math.max(3, Math.min(32, Math.round(stackSlit.polygonSides ?? 6))));
    gl.uniform1f(ctx.postprocessUniforms.u_stackSlitOffsetAngle, ((stackSlit.offsetAngle ?? 90) * Math.PI) / 180);
    const stackSlitPixelPerfect = stackSlit.pixelPerfect ?? false;
    const roundStackSlit = (value: number) => stackSlitPixelPerfect ? Math.round(value) : value;
    const stackSlitWidth = Math.max(1, roundStackSlit(stackSlit.slitWidth));
    gl.uniform1f(ctx.postprocessUniforms.u_stackSlitWidth, stackSlitWidth);
    gl.uniform1f(ctx.postprocessUniforms.u_stackSlitOffset, stackSlit.offset);
    gl.uniform1f(ctx.postprocessUniforms.u_stackSlitVariance, stackSlit.variance);
    const stackSlitAnimationBaseTime = stackSlit.animEnabled
      ? (slitAnimTimeOverride != null ? slitAnimTimeOverride : performance.now() / 1000)
      : 0;
    const stackSlitOffsetAnimationActive = stackSlit.animEnabled
      && stackSlit.animMode !== 'off'
      && stackSlit.offsetSpeed !== 0;
    const stackSlitAnimationTime = stackSlitOffsetAnimationActive
      ? getSlitAnimationPhase(stackSlitAnimationBaseTime, noiseLoopPeriod, stackSlit.offsetSpeed)
      : 0;
    gl.uniform2f(
      ctx.postprocessUniforms.u_stackSlitParams,
      roundStackSlit(stackSlit.slitPhase ?? 0),
      stackSlit.seed,
    );
    const stackSlitDeltas: Array<[number, number]> = [];
    for (const indexKey in stackSlit.slitDeltas ?? {}) {
      if (!Object.prototype.hasOwnProperty.call(stackSlit.slitDeltas, indexKey)) continue;
      const index = Number(indexKey);
      const rawDelta = stackSlit.slitDeltas[index];
      const delta = stackSlitPixelPerfect ? Math.round(rawDelta) : rawDelta;
      if (!Number.isFinite(index) || !Number.isFinite(delta) || delta === 0) continue;
      stackSlitDeltas.push([index, delta]);
      if (stackSlitDeltas.length === 32) break;
    }
    stackSlitDeltas.sort((a, b) => a[0] - b[0]);
    const stackSlitDeltaUniforms = [
      'u_stackSlitDelta01', 'u_stackSlitDelta23', 'u_stackSlitDelta45', 'u_stackSlitDelta67',
      'u_stackSlitDelta89', 'u_stackSlitDeltaAB', 'u_stackSlitDeltaCD', 'u_stackSlitDeltaEF',
      'u_stackSlitDeltaGH', 'u_stackSlitDeltaIJ', 'u_stackSlitDeltaKL', 'u_stackSlitDeltaMN',
      'u_stackSlitDeltaOP', 'u_stackSlitDeltaQR', 'u_stackSlitDeltaST', 'u_stackSlitDeltaUV',
    ] as const;
    for (let uniformIndex = 0; uniformIndex < stackSlitDeltaUniforms.length; uniformIndex++) {
      const first = stackSlitDeltas[uniformIndex * 2] ?? [-9999, 0];
      const second = stackSlitDeltas[uniformIndex * 2 + 1] ?? [-9999, 0];
      gl.uniform4f(
        ctx.postprocessUniforms[stackSlitDeltaUniforms[uniformIndex]],
        first[0], first[1], second[0], second[1],
      );
    }
    setUniform1i(gl, ctx.postprocessUniforms.u_stackSlitAnimEnabled, stackSlitOffsetAnimationActive ? 1 : 0);
    gl.uniform1f(ctx.postprocessUniforms.u_stackSlitAnimTime, stackSlitAnimationTime);
    setUniform1i(gl, ctx.postprocessUniforms.u_stackSlitAnimMode, stackSlit.animMode === 'pingpong' ? 1 : 0);
    setUniform1i(gl, ctx.postprocessUniforms.u_stackSlitPixelPerfect, stackSlitPixelPerfect ? 1 : 0);
    const stackSlitEdge = getSlitEdgeUniform(stackSlit);
    gl.uniform3f(ctx.postprocessUniforms.u_stackSlitEdge, stackSlitEdge[0], stackSlitEdge[1], stackSlitEdge[2]);
    gl.uniform4f(ctx.postprocessUniforms.u_stackSlitEdgeBar, stackSlitEdge[3], stackSlitEdge[4], stackSlitEdge[5], stackSlitEdge[6]);
  }
  if ((effectMode === 'glass' || effectMode === 'glassV2' || effectMode === 'glassTile') && exportDiagnosticsEnabled()) {
    const destinationTexture = targetFramebuffer === ctx.postprocessFboA
      ? ctx.postprocessTextureA
      : targetFramebuffer === ctx.postprocessFboB
        ? ctx.postprocessTextureB
        : null;
    recordGlassPassDiagnostics({
      effectMode,
      program: selectedProgram,
      sourceTexture,
      destinationFramebuffer: targetFramebuffer,
      destinationTexture,
      viewport: [width, height],
      activeTexture: gl.getParameter(gl.ACTIVE_TEXTURE) as number,
      sourceSamplerUnit: 3,
      framebufferStatus: targetFramebuffer ? gl.checkFramebufferStatus(gl.FRAMEBUFFER) : null,
      glError: gl.getError(),
      fallback: !glassProgram && glassFallbackActive,
    });
  }
    drawArrays(ctx, useNoiseDiffuseStackProgram ? 'Noise + Diffuse' : effectMode, gl.TRIANGLES, 0, 6);
    if (targetFramebuffer === null) ctx.hasPresentedFrame = true;
    return true;
  } catch (error) {
    // A validation wrapper or driver can reject one optional effect pass.
    // Restore the previous program and let the caller keep the other layers.
    console.error(`[WebGL render] ${effectMode} pass skipped:`, error);
    return false;
  } finally {
    ctx.postprocessProgram = previousProgram;
    ctx.postprocessUniforms = previousUniforms;
  }
}

function drawPrismCompositePass(
  ctx: WebGLContext,
  baseTexture: WebGLTexture,
  glowTexture: WebGLTexture,
  postprocess: PostprocessConfig,
  width: number,
  height: number,
  targetFramebuffer: WebGLFramebuffer | null = null,
): void {
  const { gl } = ctx;
  if (!ctx.prismCompositeProgram) return;
  gl.useProgram(ctx.prismCompositeProgram);
  gl.viewport(0, 0, width, height);
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, baseTexture);
  setUniform1i(gl, ctx.prismCompositeUniforms.u_baseTex, 2);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, glowTexture);
  setUniform1i(gl, ctx.prismCompositeUniforms.u_glowTex, 3);
  gl.uniform2f(ctx.prismCompositeUniforms.u_resolution, width, height);
  const prismCenter = postprocess.prismCenter ?? [0.5, 0.5];
  gl.uniform2f(ctx.prismCompositeUniforms.u_prismCenter, prismCenter[0], prismCenter[1]);
  gl.uniform1f(ctx.prismCompositeUniforms.u_glowIntensity, postprocess.prismIntensity ?? 0.9);
  gl.uniform1f(ctx.prismCompositeUniforms.u_chromaticAberration, postprocess.prismChromaticAberration ?? 0);
  drawArrays(ctx, 'Prism', gl.TRIANGLES, 0, 6);
  if (targetFramebuffer === null) ctx.hasPresentedFrame = true;
}

function drawPrismPostprocessPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  gradient: GradientConfig,
  noiseDistortion: NoiseDistortionConfig,
  postprocess: PostprocessConfig,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  time: number,
  noiseLoopPeriod: number,
  animationSpeed: number,
  applyPostDiffuse: boolean,
  targetFramebuffer: WebGLFramebuffer | null = null,
  useV2Programs = false,
): void {
  const { gl } = ctx;
  if (!(ctx.prismProgram || ctx.postprocessProgram) || !ctx.prismCompositeProgram) return;
  drawPostprocessPass(
    ctx, sourceTexture, gradient, noiseDistortion, postprocess, 'prism',
    width, height, fullWidth, fullHeight, offsetX, offsetY, time,
    noiseLoopPeriod, animationSpeed, applyPostDiffuse,
    { targetFramebuffer: ctx.prismScratchFbo, useV2Programs },
  );

  const sigma = Math.max(postprocess.prismGlowRadius ?? 0, 0);
  if (sigma <= 0.01) {
    drawPrismCompositePass(ctx, ctx.prismScratchTexture, ctx.prismScratchTexture, { ...postprocess, prismIntensity: 0 }, width, height, targetFramebuffer);
    return;
  }

  const radius = Math.min(Math.ceil(sigma * 3), 32);
  if (!ctx.blurProgram) return;
  gl.useProgram(ctx.blurProgram);
  gl.uniform2f(ctx.blurUniforms.u_resolution, width, height);
  gl.uniform1f(ctx.blurUniforms.u_blurSigma, sigma);
  setUniform1i(gl, ctx.blurUniforms.u_blurRadius, radius);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, ctx.prismScratchTexture);
  setUniform1i(gl, ctx.blurUniforms.u_tex, 2);
  gl.uniform2f(ctx.blurUniforms.u_blurDir, 1.0, 0.0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.prismBlurFbo);
  drawArrays(ctx, 'Prism Blur', gl.TRIANGLES, 0, 6);
  gl.bindTexture(gl.TEXTURE_2D, ctx.prismBlurTexture);
  gl.uniform2f(ctx.blurUniforms.u_blurDir, 0.0, 1.0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.prismGlowFbo);
  drawArrays(ctx, 'Prism Blur', gl.TRIANGLES, 0, 6);

  drawPrismCompositePass(ctx, ctx.prismScratchTexture, ctx.prismGlowTexture, postprocess, width, height, targetFramebuffer);
}

function drawPostprocessLayerOutput(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  gradient: GradientConfig,
  noiseDistortion: NoiseDistortionConfig,
  postprocess: PostprocessConfig,
  effectMode: PostprocessStackKind,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  time: number,
  noiseLoopPeriod: number,
  animationSpeed: number,
  applyPostDiffuse: boolean,
  targetFramebuffer: WebGLFramebuffer | null,
): void {
  if (effectMode === 'prism') {
    drawPrismPostprocessPass(ctx, sourceTexture, gradient, noiseDistortion, postprocess, width, height, fullWidth, fullHeight, offsetX, offsetY, time, noiseLoopPeriod, animationSpeed, applyPostDiffuse, targetFramebuffer);
  } else {
    drawPostprocessPass(
      ctx, sourceTexture, gradient, noiseDistortion, postprocess, effectMode,
      width, height, fullWidth, fullHeight, offsetX, offsetY, time,
      noiseLoopPeriod, animationSpeed, applyPostDiffuse, { targetFramebuffer },
    );
  }
}

export function choosePostprocessTarget(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
): { fbo: WebGLFramebuffer; texture: WebGLTexture } {
  if (sourceTexture === ctx.postprocessTextureA) {
    return { fbo: ctx.postprocessFboB, texture: ctx.postprocessTextureB };
  }
  return { fbo: ctx.postprocessFboA, texture: ctx.postprocessTextureA };
}

type SeamlessTarget = { fbo: WebGLFramebuffer; texture: WebGLTexture };

function getSeamlessTargetCandidates(ctx: WebGLContext): SeamlessTarget[] {
  return [
    { fbo: ctx.postprocessFboA, texture: ctx.postprocessTextureA },
    { fbo: ctx.postprocessFboB, texture: ctx.postprocessTextureB },
    { fbo: ctx.gradFbo, texture: ctx.gradTexture },
  ];
}

function drawSeamlessAxisPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  width: number,
  height: number,
  blendWidth: number,
  axis: 0 | 1,
  targetFramebuffer: WebGLFramebuffer | null,
): boolean {
  const { gl } = ctx;
  if (!ctx.seamlessProgram) return false;
  const destination = targetFramebuffer === ctx.postprocessFboA
    ? ctx.postprocessTextureA
    : targetFramebuffer === ctx.postprocessFboB
      ? ctx.postprocessTextureB
      : targetFramebuffer === ctx.gradFbo
        ? ctx.gradTexture
        : null;
  if (destination === sourceTexture) {
    throw new Error('Seamless pass cannot sample from its destination texture');
  }

  gl.useProgram(ctx.seamlessProgram);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.BLEND);
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  setUniform1i(gl, ctx.seamlessUniforms.u_sourceTex, 3);
  gl.uniform2f(ctx.seamlessUniforms.u_resolution, width, height);
  gl.uniform1f(ctx.seamlessUniforms.u_blendWidth, blendWidth);
  setUniform1i(gl, ctx.seamlessUniforms.u_axis, axis);
  drawArrays(ctx, 'Seamless', gl.TRIANGLES, 0, 6);
  return true;
}

function getFramebufferForTexture(ctx: WebGLContext, texture: WebGLTexture): WebGLFramebuffer | null {
  if (texture === ctx.gradTexture) return ctx.gradFbo;
  if (texture === ctx.normalTexture) return ctx.normalFbo;
  if (texture === ctx.hBlurTexture) return ctx.hBlurFbo;
  if (texture === ctx.postprocessTextureA) return ctx.postprocessFboA;
  if (texture === ctx.postprocessTextureB) return ctx.postprocessFboB;
  if (texture === ctx.prismScratchTexture) return ctx.prismScratchFbo;
  if (texture === ctx.prismBlurTexture) return ctx.prismBlurFbo;
  if (texture === ctx.prismGlowTexture) return ctx.prismGlowFbo;
  if (texture === ctx.datamoshHistoryTextures[0]) return ctx.datamoshHistoryFbos[0];
  if (texture === ctx.datamoshHistoryTextures[1]) return ctx.datamoshHistoryFbos[1];
  return null;
}

function copyTextureToFramebuffer(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  targetFramebuffer: WebGLFramebuffer | null,
  width: number,
  height: number,
): void {
  const sourceFramebuffer = getFramebufferForTexture(ctx, sourceTexture);
  if (!sourceFramebuffer) throw new Error('Texture copy received an unknown source texture');
  if (sourceFramebuffer === targetFramebuffer) throw new Error('Texture copy cannot target its source framebuffer');

  const { gl } = ctx;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sourceFramebuffer);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targetFramebuffer);
  gl.blitFramebuffer(
    0, 0, width, height,
    0, 0, width, height,
    gl.COLOR_BUFFER_BIT,
    gl.NEAREST,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

/**
 * Runs the two-axis Seamless pass. A texture target is used when a later
 * overlay needs the processed frame as a sampler; null presents directly.
 */
function renderSeamlessPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  width: number,
  height: number,
  config: SeamlessConfig,
  targetFramebuffer: WebGLFramebuffer | null,
): WebGLTexture | null {
  const normalized = normalizeSeamlessConfig(config);
  if (!normalized.enabled || !ctx.seamlessProgram) return targetFramebuffer === ctx.postprocessFboA
    ? ctx.postprocessTextureA
    : targetFramebuffer === ctx.postprocessFboB
      ? ctx.postprocessTextureB
      : null;

  const horizontalTarget = getSeamlessTargetCandidates(ctx).find(candidate => (
    candidate.texture !== sourceTexture && candidate.fbo !== targetFramebuffer
  ));
  if (!horizontalTarget) throw new Error('No safe framebuffer is available for Seamless processing');
  if (!drawSeamlessAxisPass(ctx, sourceTexture, width, height, normalized.blendWidth, 0, horizontalTarget.fbo)) {
    return null;
  }
  if (!drawSeamlessAxisPass(ctx, horizontalTarget.texture, width, height, normalized.blendWidth, 1, targetFramebuffer)) {
    return null;
  }
  if (targetFramebuffer === null) ctx.hasPresentedFrame = true;
  return targetFramebuffer === ctx.postprocessFboA
    ? ctx.postprocessTextureA
    : targetFramebuffer === ctx.postprocessFboB
      ? ctx.postprocessTextureB
      : targetFramebuffer === ctx.gradFbo
        ? ctx.gradTexture
        : null;
}

const TEXTURE_SOURCE_MAP = { procedural: 0, image: 1 } as const;
const TEXTURE_PRESET_MAP = { brushedMetal: 0, spunMetal: 1, cdGroove: 2, paper: 3 } as const;
const TEXTURE_IMAGE_FIT_MAP = { cover: 0, tile: 1 } as const;

/**
 * SANDBOX Texture: lights the Main Stack result with a procedural or image
 * height field. The pass is evaluated from global pixel coordinates, so it is
 * valid for tiled export as well. An image source without a loaded image
 * falls back to the selected procedural preset.
 */
function drawTexturePass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  config: TextureConfig,
  imageSource: HTMLCanvasElement | null,
  normalizedTime: number,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  targetFramebuffer: WebGLFramebuffer | null,
): boolean {
  const { gl } = ctx;
  if (!ctx.textureProgram) return false;
  const uniforms = ctx.textureUniforms;
  const useImage = config.source === 'image' && imageSource != null && imageSource.width > 0 && imageSource.height > 0;
  const degrees = Math.PI / 180;

  gl.useProgram(ctx.textureProgram);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.BLEND);
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  setUniform1i(gl, uniforms.u_sourceTex, 3);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, ctx.textureImageTexture);
  if (useImage && ctx.textureImageSource !== imageSource) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageSource);
    ctx.textureImageSource = imageSource;
  } else if (!useImage) {
    ctx.textureImageSource = null;
  }
  setUniform1i(gl, uniforms.u_textureImage, 4);
  gl.uniform2f(uniforms.u_resolution, width, height);
  gl.uniform2f(uniforms.u_fullResolution, fullWidth, fullHeight);
  gl.uniform2f(uniforms.u_tileOffset, offsetX, offsetY);
  gl.uniform2f(uniforms.u_imageSize, useImage ? imageSource.width : 1, useImage ? imageSource.height : 1);
  setUniform1i(gl, uniforms.u_source, TEXTURE_SOURCE_MAP[useImage ? 'image' : 'procedural']);
  setUniform1i(gl, uniforms.u_preset, TEXTURE_PRESET_MAP[config.preset]);
  setUniform1i(gl, uniforms.u_imageFit, TEXTURE_IMAGE_FIT_MAP[config.imageFit]);
  gl.uniform1f(uniforms.u_strength, config.strength);
  gl.uniform1f(uniforms.u_scale, config.scale);
  gl.uniform1f(uniforms.u_rotation, config.rotation * degrees);
  gl.uniform1f(uniforms.u_bump, config.bump);
  gl.uniform2f(uniforms.u_center, config.centerX, config.centerY);
  gl.uniform1f(uniforms.u_roughness, config.roughness);
  gl.uniform1f(uniforms.u_anisotropy, config.anisotropy);
  gl.uniform1f(uniforms.u_metallic, config.metallic);
  gl.uniform1f(uniforms.u_specular, config.specular);
  gl.uniform1f(uniforms.u_lightAngle, resolveTextureLightAngle(config, normalizedTime) * degrees);
  gl.uniform1f(uniforms.u_lightHeight, config.lightHeight);
  gl.uniform1f(uniforms.u_diffraction, config.diffraction);
  gl.uniform1f(uniforms.u_diffractionSpread, config.diffractionSpread);
  drawArrays(ctx, 'Texture', gl.TRIANGLES, 0, 6);
  return true;
}

/**
 * Ice: refracts, absorbs, scatters, and reflects the previous texture through
 * the shared Material Field. Every source reference stays inside
 * getIceSampleRadii(), which the tile padding reserves.
 */
function drawIcePass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  ice: IceConfig,
  materialField: MaterialFieldConfig,
  materialPhase: number,
  iceLightPhase: number,
  iceSurfacePhase: number,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  targetFramebuffer: WebGLFramebuffer | null,
): boolean {
  const { gl } = ctx;
  if (!ctx.iceProgram) return false;
  const uniforms = ctx.iceUniforms;
  gl.useProgram(ctx.iceProgram);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.BLEND);
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  setUniform1i(gl, uniforms.u_sourceTex, 3);
  gl.uniform2f(uniforms.u_resolution, width, height);
  gl.uniform2f(uniforms.u_fullResolution, fullWidth, fullHeight);
  gl.uniform2f(uniforms.u_tileOffset, offsetX, offsetY);
  const values = getIceUniformValues(ice, getMaterialFieldUniforms(materialField, materialPhase), iceLightPhase, iceSurfacePhase, fullHeight);
  for (const [name, value] of Object.entries(values.floats)) gl.uniform1f(uniforms[name], value);
  for (const [name, value] of Object.entries(values.vec2s)) gl.uniform2f(uniforms[name], value[0], value[1]);
  for (const [name, value] of Object.entries(values.vec3s)) gl.uniform3f(uniforms[name], value[0], value[1], value[2]);
  drawArrays(ctx, 'Ice', gl.TRIANGLES, 0, 6);
  return true;
}

const DISTORT_CHROMA_WRAP_MAP = { clamp: 0, repeat: 1, mirror: 2 } as const;

/**
 * Distort Chroma: refracts the stack result along the luminance slope of a
 * Lens and disperses colour over `steps` spectrum samples.
 *
 * The Lens is the layer's own input or a session-only image. A Lens Blur at or
 * above the minimum is applied with the shared separable blur program: the
 * horizontal pass goes to the horizontal-blur target and the vertical pass to
 * a second scratch target that is never the layer input, so the blur never
 * reads and writes the same texture. The image Lens is stretched over the
 * canvas, so it is blurred in canvas pixels like the stack input.
 */
function drawDistortChromaPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  config: DistortChromaConfig,
  imageSource: HTMLCanvasElement | null,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  targetFramebuffer: WebGLFramebuffer | null,
): boolean {
  const { gl } = ctx;
  if (!ctx.distortChromaProgram) return false;
  const useImage = config.lensSource === 'image' && imageSource != null && imageSource.width > 0 && imageSource.height > 0;
  let lensTexture: WebGLTexture = sourceTexture;
  if (useImage) {
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, ctx.distortChromaImageTexture);
    if (ctx.distortChromaImageSource !== imageSource) {
      // Canvas rows run top to bottom while the stack textures run bottom to top.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageSource);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      ctx.distortChromaImageSource = imageSource;
    }
    lensTexture = ctx.distortChromaImageTexture;
  } else {
    ctx.distortChromaImageSource = null;
  }

  gl.viewport(0, 0, width, height);
  gl.disable(gl.BLEND);
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);

  if (config.lensBlur >= DISTORT_CHROMA_MIN_LENS_BLUR && ctx.blurProgram) {
    const blurTarget = sourceTexture === ctx.normalTexture
      ? { fbo: ctx.gradFbo, texture: ctx.gradTexture }
      : { fbo: ctx.normalFbo, texture: ctx.normalTexture };
    gl.useProgram(ctx.blurProgram);
    gl.uniform2f(ctx.blurUniforms.u_resolution, width, height);
    gl.uniform1f(ctx.blurUniforms.u_blurSigma, config.lensBlur);
    setUniform1i(gl, ctx.blurUniforms.u_blurRadius, Math.min(Math.ceil(config.lensBlur * 3), 32));
    setUniform1i(gl, ctx.blurUniforms.u_tex, 2);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, lensTexture);
    gl.uniform2f(ctx.blurUniforms.u_blurDir, 1, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.hBlurFbo);
    drawArrays(ctx, 'Distort Chroma Lens Blur', gl.TRIANGLES, 0, 6);
    gl.bindTexture(gl.TEXTURE_2D, ctx.hBlurTexture);
    gl.uniform2f(ctx.blurUniforms.u_blurDir, 0, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, blurTarget.fbo);
    drawArrays(ctx, 'Distort Chroma Lens Blur', gl.TRIANGLES, 0, 6);
    lensTexture = blurTarget.texture;
  }

  const uniforms = ctx.distortChromaUniforms;
  const [color1, color2, color3] = resolveDistortChromaColors(config);
  gl.useProgram(ctx.distortChromaProgram);
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  setUniform1i(gl, uniforms.u_sourceTex, 3);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, lensTexture);
  setUniform1i(gl, uniforms.u_lensTex, 4);
  gl.uniform2f(uniforms.u_resolution, width, height);
  gl.uniform2f(uniforms.u_fullResolution, fullWidth, fullHeight);
  gl.uniform2f(uniforms.u_tileOffset, offsetX, offsetY);
  gl.uniform2f(uniforms.u_amount, config.amountX, config.amountY);
  gl.uniform1f(uniforms.u_warpRed, config.warpRed);
  gl.uniform1f(uniforms.u_warpBlue, config.warpBlue);
  setUniform1i(gl, uniforms.u_steps, config.steps);
  gl.uniform1f(uniforms.u_bump, config.bump);
  gl.uniform1f(uniforms.u_rotate, config.rotate * Math.PI / 180);
  gl.uniform1f(uniforms.u_tap, Math.max(1, config.lensBlur));
  gl.uniform3f(uniforms.u_color1, color1[0], color1[1], color1[2]);
  gl.uniform3f(uniforms.u_color2, color2[0], color2[1], color2[2]);
  gl.uniform3f(uniforms.u_color3, color3[0], color3[1], color3[2]);
  setUniform1i(gl, uniforms.u_wrap, DISTORT_CHROMA_WRAP_MAP[config.wrap]);
  drawArrays(ctx, 'Distort Chroma', gl.TRIANGLES, 0, 6);
  return true;
}

function drawPostprocessStackOutput(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  gradient: GradientConfig,
  noiseDistortion: NoiseDistortionConfig,
  postprocess: PostprocessConfig,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  time: number,
  noiseLoopPeriod: number,
  animationSpeed: number,
  outputToTexture: boolean,
): WebGLTexture | null {
  const layers = getActivePostprocessStackLayers(postprocess).filter(layer => (
    (layer.kind !== 'glass' && layer.kind !== 'glassV2' && layer.kind !== 'glassTile')
      || (layer.kind === 'glassTile' ? !isGlassTileOpticallyIdentity(postprocess) : !isGlassOpticallyIdentity(postprocess))
  ));
  if (layers.length === 0) return null;

  let currentTexture = sourceTexture;
  let outputTexture: WebGLTexture | null = null;
  layers.forEach((layer, index) => {
    const isLast = index === layers.length - 1;
    const renderToScreen = isLast && !outputToTexture;
    const target = renderToScreen ? null : choosePostprocessTarget(ctx, currentTexture);
    drawPostprocessLayerOutput(
      ctx,
      currentTexture,
      gradient,
      noiseDistortion,
      postprocess,
      layer.kind,
      width,
      height,
      fullWidth,
      fullHeight,
      offsetX,
      offsetY,
      time,
      noiseLoopPeriod,
      animationSpeed,
      isLast,
      target?.fbo ?? null,
    );
    if (target) {
      currentTexture = target.texture;
      outputTexture = target.texture;
    }
  });

  return outputToTexture ? outputTexture : null;
}

function seededRandom(seed: number): () => number {
  let state = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ensureParticleInstances(ctx: WebGLContext, count: number, seed: number): void {
  const { gl } = ctx;
  if (!ctx.particleInstanceBuffer) return;
  if (ctx.particleInstanceCount === count && ctx.particleInstanceSeed === seed) return;

  const rand = seededRandom(seed);
  const data = new Float32Array(count * 8);
  const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / cols));
  for (let i = 0; i < count; i++) {
    const o = i * 8;
    const col = i % cols;
    const row = Math.floor(i / cols);
    data[o + 0] = (col + rand()) / cols;
    data[o + 1] = (row + rand()) / rows;
    data[o + 2] = rand();
    data[o + 3] = rand();
    data[o + 4] = rand();
    data[o + 5] = rand();
    data[o + 6] = rand();
    data[o + 7] = rand();
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, ctx.particleInstanceBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  ctx.particleInstanceCount = count;
  ctx.particleInstanceSeed = seed;
}

function drawParticleOverlay(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  gradient: GradientConfig,
  postprocess: PostprocessConfig,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  time: number,
  targetFramebuffer: WebGLFramebuffer | null = null,
): void {
  const { gl } = ctx;
  if (!ctx.particleProgram || !ctx.particleVao) return;

  const count = Math.max(0, Math.min(500000, Math.round(postprocess.particleCount ?? 0)));
  const opacity = Math.max(0, Math.min(1, postprocess.particleOpacity ?? 0.65));
  if (count <= 0 || (opacity <= 0 && postprocess.particleEmitterType !== 'perlin3d')) return;

  const seed = postprocess.particleSeed ?? 0;
  ensureParticleInstances(ctx, count, seed);

  const anchors = gradient.anchors ?? GRADIENT_ANCHOR_DEFAULTS[gradient.gradientType ?? 'linear'];
  gl.useProgram(ctx.particleProgram);
  gl.viewport(0, 0, width, height);
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
  if (!targetFramebuffer || postprocess.particleEmitterType === 'perlin3d') {
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  setUniform1i(gl, ctx.particleUniforms.u_sourceTex, 3);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, ctx.gradientRampTexture);
  // Older emitters sampled the default unit because their sampler was never
  // registered. Restore that binding when switching back to an old preset.
  setUniform1i(gl, ctx.particleUniforms.u_gradientRamp, postprocess.particleEmitterType === 'perlin3d' ? 1 : 0);
  gl.uniform2f(ctx.particleUniforms.u_resolution, width, height);
  gl.uniform2f(ctx.particleUniforms.u_fullResolution, fullWidth, fullHeight);
  gl.uniform2f(ctx.particleUniforms.u_tileOffset, offsetX, offsetY);
  gl.uniform2f(ctx.particleUniforms.u_gradAnchor0, anchors[0][0], anchors[0][1]);
  gl.uniform2f(ctx.particleUniforms.u_gradAnchor1, anchors[1][0], anchors[1][1]);
  const emitterType = (postprocess.particleEmitterType as string) === 'nexus'
    ? 'point'
    : postprocess.particleEmitterType ?? 'field';
  const emitterPoint = postprocess.particleEmitterPoint ?? [0.5, 0.5];
  gl.uniform2f(
    ctx.particleUniforms.u_emitterPoint,
    Math.max(0, Math.min(1, emitterPoint[0] ?? 0.5)),
    Math.max(0, Math.min(1, emitterPoint[1] ?? 0.5)),
  );
  setUniform1i(gl, ctx.particleUniforms.u_emitterType, PARTICLE_EMITTER_TYPE_MAP[emitterType as keyof typeof PARTICLE_EMITTER_TYPE_MAP] ?? 0);
  setUniform1i(gl, ctx.particleUniforms.u_perlinMode, postprocess.particlePerlinMode === 'persistent' ? 1 : 0);
  gl.uniform1f(ctx.particleUniforms.u_particleCount, count);
  gl.uniform1f(ctx.particleUniforms.u_time, time);
  gl.uniform1f(ctx.particleUniforms.u_size, Math.max(0.1, postprocess.particleSize ?? 3.5));
  gl.uniform1f(ctx.particleUniforms.u_sizeRandomness, Math.max(0, Math.min(1, postprocess.particleSizeRandomness ?? 0.65)));
  gl.uniform1f(ctx.particleUniforms.u_lifeCycle, Math.max(0.001, postprocess.particleLifeCycle ?? 4));
  gl.uniform1f(ctx.particleUniforms.u_lifeRandom, Math.max(0, Math.min(1, postprocess.particleLifeRandom ?? 0)));
  gl.uniform1f(ctx.particleUniforms.u_sizeOverLife, Math.max(0, Math.min(1, postprocess.particleSizeOverLife ?? 0)));
  gl.uniform1f(ctx.particleUniforms.u_speed, Math.max(0, postprocess.particleSpeed ?? 0.32));
  gl.uniform1f(ctx.particleUniforms.u_spread, Math.max(0, Math.min(1, postprocess.particleSpread ?? 0.85)));
  gl.uniform1f(ctx.particleUniforms.u_turbulence, Math.max(0, Math.min(1, postprocess.particleTurbulence ?? 0.45)));
  gl.uniform1f(ctx.particleUniforms.u_opacity, opacity);
  gl.uniform1f(ctx.particleUniforms.u_colorVariance, Math.max(0, Math.min(0.5, postprocess.particleColorVariance ?? 0.18)));
  gl.uniform1f(ctx.particleUniforms.u_direction, ((postprocess.particleDirection ?? 0) * Math.PI) / 180);
  gl.uniform1f(ctx.particleUniforms.u_edgeFade, Math.max(0, Math.min(1, postprocess.particleEdgeFade ?? 0.08)));
  gl.uniform1f(ctx.particleUniforms.u_curlScale, Math.max(0.001, postprocess.particleCurlScale ?? 5.5));
  gl.uniform1f(ctx.particleUniforms.u_curlStrength, Math.max(0, postprocess.particleCurlStrength ?? 0.88));
  gl.uniform1f(ctx.particleUniforms.u_curlSpeed, Math.max(0, postprocess.particleCurlSpeed ?? 0.9));
  gl.uniform1f(ctx.particleUniforms.u_curlEvolution, postprocess.particleCurlEvolution ?? 0);
  gl.uniform1f(ctx.particleUniforms.u_radialForce, postprocess.particleRadialForce ?? 0.18);
  gl.uniform1f(ctx.particleUniforms.u_radialFalloff, Math.max(0.001, postprocess.particleRadialFalloff ?? 0.85));
  gl.uniform1f(ctx.particleUniforms.u_depth, Math.max(0, postprocess.particleDepth ?? 0.75));
  gl.uniform1f(ctx.particleUniforms.u_feather, Math.max(0, Math.min(1, postprocess.particleFeather ?? 0.55)));
  gl.uniform1f(ctx.particleUniforms.u_core, Math.max(0, Math.min(1, postprocess.particleCore ?? 0.35)));
  gl.uniform1f(ctx.particleUniforms.u_brightness, Math.max(0, postprocess.particleBrightness ?? 1.25));
  gl.uniform1f(ctx.particleUniforms.u_colorOverLife, Math.max(0, Math.min(1, postprocess.particleColorOverLife ?? 0)));
  setUniform1i(gl, ctx.particleUniforms.u_colorOverLifeMode, 1);

  gl.bindVertexArray(ctx.particleVao);
  gl.enable(gl.BLEND);
  if (emitterType === 'perlin3d') {
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  } else if ((postprocess.particleBlendMode ?? 'alpha') === 'add') {
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  } else {
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  drawArraysInstanced(ctx, 'Particles', gl.TRIANGLES, 0, 6, count);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(null);
}

type DatamoshHistoryState = {
  /** Index of the texture holding the previous frame's output. */
  historyIndex: 0 | 1;
  /** True once `historyIndex` holds a rendered frame. */
  primed: boolean;
  /** Key of the frame last written into the other texture, or null. */
  frameKey: string | null;
  frameIndex: number;
  sessionId: string | null;
  motionSource: DatamoshConfig['motionSource'] | null;
  videoResetVersion: number;
  /** Whether each input texture holds the layer input of its frame. */
  inputValid: [boolean, boolean];
};

function createDatamoshHistoryState(): DatamoshHistoryState {
  return {
    historyIndex: 0,
    primed: false,
    frameKey: null,
    frameIndex: 0,
    sessionId: null,
    motionSource: null,
    videoResetVersion: 0,
    inputValid: [false, false],
  };
}

function resetDatamoshHistory(history: DatamoshHistoryState): void {
  history.primed = false;
  history.frameKey = null;
  history.frameIndex = 0;
  history.inputValid = [false, false];
}

const DATAMOSH_MIX_MODE_MAP = { mix: 0, lighten: 1, difference: 2, rampLock: 3 } as const;
const DATAMOSH_MOTION_SOURCE_MAP = { procedural: 0, video: 1, animation: 2, pixelStretch: 3 } as const;

type DatamoshFrame = {
  /** Shader time shared with Noise; drives the procedural motion field. */
  time: number;
  /** Timeline position; a new value is a new logical frame. */
  normalizedTime: number;
  sessionId: string;
};

function uploadVideoMotionField(ctx: WebGLContext): void {
  const { gl } = ctx;
  const field = getVideoMotionRuntime().source.field;
  gl.activeTexture(gl.TEXTURE10);
  gl.bindTexture(gl.TEXTURE_2D, ctx.videoMotionFieldTexture);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, field.width, field.height, gl.RGBA, gl.UNSIGNED_BYTE, field.data);
}

/**
 * Advances the ping-pong history only when the logical frame changes, so a
 * re-render of the same frame (parameter edits while paused) re-evaluates
 * from the same history instead of smearing further. Freeze keeps the
 * current history texture as the reference until it is released.
 */
function advanceDatamoshHistory(
  ctx: WebGLContext,
  config: DatamoshConfig,
  frame: DatamoshFrame,
  width: number,
  height: number,
): DatamoshHistoryState {
  const { gl } = ctx;
  const history = ctx.datamoshHistory;
  const runtime = getVideoMotionRuntime();
  const videoSource = config.motionSource === 'video';
  let resized = ensureWebGLTargetStorage(gl, ctx.datamoshHistoryTextures[0], width, height);
  resized = ensureWebGLTargetStorage(gl, ctx.datamoshHistoryTextures[1], width, height) || resized;
  if (config.motionSource === 'animation') {
    resized = ensureWebGLTargetStorage(gl, ctx.datamoshInputTextures[0], width, height) || resized;
    resized = ensureWebGLTargetStorage(gl, ctx.datamoshInputTextures[1], width, height) || resized;
  }
  if (resized) {
    gl.bindTexture(gl.TEXTURE_2D, null);
    reportIncompleteFramebuffer(gl, 'datamoshHistoryA', ctx.datamoshHistoryFbos[0]);
    reportIncompleteFramebuffer(gl, 'datamoshHistoryB', ctx.datamoshHistoryFbos[1]);
  }
  if (
    resized
    || history.sessionId !== frame.sessionId
    || history.motionSource !== config.motionSource
    || (videoSource && history.videoResetVersion !== runtime.feedbackResetVersion)
    || (videoSource && !runtime.source.field.hasFrame)
  ) {
    resetDatamoshHistory(history);
  }
  history.sessionId = frame.sessionId;
  history.motionSource = config.motionSource;
  history.videoResetVersion = runtime.feedbackResetVersion;

  const frameKey = `${frame.normalizedTime}|${frame.time}|${videoSource ? runtime.source.frameCount : 0}`;
  if (frameKey !== history.frameKey) {
    if (history.frameKey !== null && (!config.freeze || !history.primed)) {
      history.historyIndex = history.historyIndex === 0 ? 1 : 0;
      history.primed = true;
      history.frameIndex += 1;
    }
    history.frameKey = frameKey;
  }
  return history;
}

/** Renders one Datamosh frame and returns the texture holding its output. */
function drawDatamoshPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  config: DatamoshConfig,
  frame: DatamoshFrame,
  width: number,
  height: number,
): WebGLTexture | null {
  if (!ctx.datamoshProgram) return null;
  const { gl } = ctx;
  const uniforms = ctx.datamoshUniforms;
  const history = advanceDatamoshHistory(ctx, config, frame, width, height);
  const writeIndex = history.historyIndex === 0 ? 1 : 0;
  if (config.motionSource === 'video') uploadVideoMotionField(ctx);
  if (config.motionSource === 'animation') {
    // Keep this frame's layer input so the next frame can measure how the
    // upstream animation moved. Rewriting the same slot keeps re-renders of
    // one logical frame idempotent.
    const sourceFramebuffer = getFramebufferForTexture(ctx, sourceTexture);
    if (sourceFramebuffer) copyTextureToFramebuffer(ctx, sourceTexture, ctx.datamoshInputFbos[writeIndex], width, height);
    history.inputValid[writeIndex] = sourceFramebuffer !== null;
  }
  const previousInputValid = config.motionSource === 'animation'
    && history.primed
    && history.inputValid[history.historyIndex];

  gl.useProgram(ctx.datamoshProgram);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.datamoshHistoryFbos[writeIndex]);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  setUniform1i(gl, uniforms.u_currentTex, 3);
  gl.activeTexture(gl.TEXTURE11);
  gl.bindTexture(gl.TEXTURE_2D, ctx.datamoshHistoryTextures[history.historyIndex]);
  setUniform1i(gl, uniforms.u_historyTex, 11);
  gl.activeTexture(gl.TEXTURE12);
  gl.bindTexture(gl.TEXTURE_2D, ctx.datamoshInputTextures[history.historyIndex]);
  setUniform1i(gl, uniforms.u_previousInputTex, 12);
  setUniform1i(gl, uniforms.u_previousInputValid, previousInputValid ? 1 : 0);
  gl.activeTexture(gl.TEXTURE10);
  gl.bindTexture(gl.TEXTURE_2D, ctx.videoMotionFieldTexture);
  setUniform1i(gl, uniforms.u_motionField, 10);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, ctx.gradientRampTexture);
  setUniform1i(gl, uniforms.u_gradientRamp, 1);
  gl.uniform2f(uniforms.u_resolution, width, height);
  gl.uniform1f(uniforms.u_time, frame.time);
  // Keep the hash input small so float precision does not collapse the rolls.
  gl.uniform1f(uniforms.u_frameSeed, history.frameIndex % 4096);
  setUniform1i(gl, uniforms.u_historyPrimed, history.primed ? 1 : 0);
  setUniform1i(gl, uniforms.u_motionSource, DATAMOSH_MOTION_SOURCE_MAP[config.motionSource]);
  setUniform1i(gl, uniforms.u_mixMode, DATAMOSH_MIX_MODE_MAP[config.mixMode]);
  gl.uniform1f(uniforms.u_strength, config.strength);
  gl.uniform1f(uniforms.u_refresh, config.refresh);
  gl.uniform1f(uniforms.u_feedback, config.feedback);
  gl.uniform1f(uniforms.u_blockSize, config.blockSize);
  gl.uniform1f(uniforms.u_blockLock, config.blockLock);
  gl.uniform1f(uniforms.u_blockVariance, config.blockVariance);
  gl.uniform1f(uniforms.u_lumaStretch, config.lumaStretch);
  gl.uniform1f(uniforms.u_saturationStretch, config.saturationStretch);
  gl.uniform1f(uniforms.u_motionScale, config.motionScale);
  gl.uniform1f(uniforms.u_motionSpeed, config.motionSpeed);
  gl.uniform1f(uniforms.u_glitchAmount, config.glitchAmount);
  gl.uniform1f(uniforms.u_glitchThreshold, config.glitchThreshold);
  gl.uniform1f(uniforms.u_neighborMix, config.neighborMix);
  gl.uniform1f(uniforms.u_jitter, config.jitter);
  setUniform1i(gl, uniforms.u_colorDrift, config.useColorDrift ? 1 : 0);
  const pixelStretchAngle = config.pixelStretchAngle * Math.PI / 180;
  gl.uniform2f(uniforms.u_pixelStretchDirection, Math.cos(pixelStretchAngle), Math.sin(pixelStretchAngle));
  gl.uniform1f(uniforms.u_pixelStretchLength, config.pixelStretchLength);
  gl.uniform1f(uniforms.u_pixelStretchThreshold, config.pixelStretchThreshold);
  gl.uniform1f(uniforms.u_pixelStretchVariance, config.pixelStretchVariance);
  gl.uniform1f(uniforms.u_pixelStretchCurl, config.pixelStretchCurl);
  gl.uniform1f(uniforms.u_pixelStretchCurlScale, config.pixelStretchCurlScale);
  // Whole cycles per timeline loop: the curl field is back at its start at time 1.
  const curlPhase = 2 * Math.PI * config.pixelStretchCurlLoops * (Number.isFinite(frame.normalizedTime) ? frame.normalizedTime : 0);
  gl.uniform2f(uniforms.u_pixelStretchCurlPhase, Math.cos(curlPhase), Math.sin(curlPhase));
  drawArrays(ctx, 'Datamosh', gl.TRIANGLES, 0, 6);
  return ctx.datamoshHistoryTextures[writeIndex];
}

function drawThreeDPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  coneView: ConeViewConfig,
  normalizedTime: number,
  width: number,
  height: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  targetFramebuffer: WebGLFramebuffer | null,
): boolean {
  const config = normalizeConeViewConfig(coneView);
  const threeD = ctx.threeDPrograms[getThreeDProgramKey(config.shape)];
  if (!threeD) return false;
  const { gl } = ctx;
  const uniforms = threeD.uniforms;
  const params = getThreeDRenderParams(
    config,
    normalizedTime,
    fullWidth / Math.max(fullHeight, 1),
  );
  gl.useProgram(threeD.program);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFramebuffer);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  setUniform1i(gl, uniforms.u_sourceTex, 3);
  gl.uniform2f(uniforms.u_fullResolution, fullWidth, fullHeight);
  gl.uniform2f(uniforms.u_tileOffset, offsetX, offsetY);
  gl.uniform2f(uniforms.u_tileResolution, width, height);
  uploadThreeDUniforms(gl, uniforms, params);
  ctx.fieldModelVersion = bindFieldModelTexture(gl, uniforms, ctx.fieldModelTexture, getFieldModel(), ctx.fieldModelVersion);
  drawArrays(ctx, '3D', gl.TRIANGLES, 0, 6);
  if (targetFramebuffer === null) ctx.hasPresentedFrame = true;
  return true;
}

function drawFlowGradientPass(
  ctx: WebGLContext,
  sourceTexture: WebGLTexture,
  flowGradient: FlowGradientConfig,
  normalizedTime: number,
  loopEnabled: boolean,
  viewportWidth: number,
  viewportHeight: number,
  fullWidth: number,
  fullHeight: number,
  offsetX: number,
  offsetY: number,
  targetFramebuffer: WebGLFramebuffer | null,
  sessionId = 'preview',
): boolean {
  const regionKey = 'region:'
    + viewportWidth + 'x' + viewportHeight
    + '/full:' + fullWidth + 'x' + fullHeight
    + '@' + offsetX + ',' + offsetY;
  return renderFlowGradient(ctx.gl, ctx.flowGradient, {
    config: flowGradient,
    normalizedTime,
    loopEnabled,
    sourceTexture,
    gradientRampTexture: ctx.gradientRampTexture,
    targetFramebuffer,
    viewport: [viewportWidth, viewportHeight],
    fullResolution: [fullWidth, fullHeight],
    tileOffset: [offsetX, offsetY],
    sessionId,
    regionKey,
  });
}

/**
 * SANDBOX Cloth Gradient: 3D布メッシュをオフスクリーン描画し、その結果を
 * V2 パイプラインの Base テクスチャ `ctx.gradTexture` へ転送する。
 * 失敗時は `false` を返し、呼び出し側は既存の Base Gradient へフォールバックする。
 */
function renderClothIntoGradTexture(
  ctx: WebGLContext,
  gradient: GradientConfig,
  clothGradient: ClothGradientConfig,
  clothTime: number,
  vpW: number,
  vpH: number,
  tile: TileRenderOptions | undefined,
  loopPeriod = 1,
): boolean {
  const { gl } = ctx;
  try {
    if (!ctx.clothRenderer) {
      ctx.clothRenderer = new ClothGradientRenderer();
    }
    const rampData = updateGradientRampTexture(ctx, gradient);
    ctx.clothRenderer.updateRampData(rampData);
    // Cloth はアニメーションON時のみ動く専用の時間 clothTime を使う。
    // 共有の renderTime (time) は noise 等の Auto 有効時以外は進まず、
    // Cloth 単体の波が動かない原因になるため分離している。
    const clothCanvas = ctx.clothRenderer.render(clothGradient, clothTime, vpW, vpH, tile, loopPeriod);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, ctx.gradTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, clothCanvas);
    recordWebGLTargetStorage(ctx.gradTexture, clothCanvas.width, clothCanvas.height);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    ctx.clothStatus = 'ready';
    window.dispatchEvent(new CustomEvent('kgg:webgl-lazy-program-state', { detail: { key: 'cloth', state: 'ready' } }));
    return true;
  } catch (err) {
    console.error('[ClothGradientRenderer] Error rendering cloth frame:', err);
    ctx.clothStatus = 'fallback';
    window.dispatchEvent(new CustomEvent('kgg:webgl-lazy-program-state', { detail: { key: 'cloth', state: 'fallback' } }));
    return false;
  }
}

/**
 * gradTexture に転送済みの cloth フレームを画面へコピーする。
 * stack プログラムが未コンパイルでも、Base Generator としての cloth 結果を
 * 提示するために使う。
 */
function presentClothGradTextureToScreen(
  ctx: WebGLContext,
  gradient: GradientConfig,
  width: number,
  height: number,
  vpW: number,
  vpH: number,
  tileOx: number,
  tileOy: number,
): void {
  const { gl } = ctx;
  const colorField = ctx.postprocessProgram ? null : renderColorField(ctx, gradient, width, height);
  gl.useProgram(ctx.postprocessProgram ?? ctx.program);
  gl.viewport(0, 0, vpW, vpH);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, ctx.gradTexture);
  if (ctx.postprocessProgram) {
    setUniform1i(gl, ctx.postprocessUniforms.u_sourceTex, 2);
    gl.uniform2f(ctx.postprocessUniforms.u_resolution, vpW, vpH);
    gl.uniform2f(ctx.postprocessUniforms.u_fullResolution, vpW, vpH);
    gl.uniform2f(ctx.postprocessUniforms.u_tileOffset, tileOx, tileOy);
  } else {
    setUniform1i(gl, ctx.uniforms.u_gradientRamp, 2);
    gl.uniform2f(ctx.uniforms.u_resolution, width, height);
    setUniform1i(gl, ctx.uniforms.u_gradientType, GRADIENT_TYPE_MAP[colorField ? 'mesh' : gradient.gradientType ?? 'linear']);
    if (colorField) {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, colorField);
      setUniform1i(gl, ctx.uniforms.u_meshGradient, 3);
    } else if (gradient.gradientType === 'freeform') {
      const data = packPoints(sampleFreePoints(gradient.freeform, updateGradientRampTexture(ctx, gradient)));
      gl.uniform4fv(ctx.uniforms.u_freePoints, data);
      setUniform1i(gl, ctx.uniforms.u_freeCount, data.length / 20);
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  drawArrays(ctx, 'Base', gl.TRIANGLES, 0, 6);
  ctx.hasPresentedFrame = true;
}

export type PatternFrame = {
  /** Loop phase; 0 while Animation is off. */
  time: number;
  /** The Shapes stage whose outline the pattern follows, or null when it is off. */
  shapes: ShapesConfig | null;
  mask: ShapesMask | null;
  /** The interactive preview, where a simulated pattern may still be growing. */
  live?: boolean;
};

type ReactionFrame = ReactionField & {
  /** Centre and extent (pixels) and rotation (degrees) of the shape the grid is attached to. */
  box: { center: [number, number]; extent: [number, number]; rotation: number } | null;
};

/** Runs the simulation of the Reaction-Diffusion pattern; null draws the plain gradient. */
function renderReactionDiffusion(ctx: WebGLContext, settings: SurfacePatternSettings, frame: PatternFrame, width: number, height: number): ReactionFrame | null {
  if (ctx.reactionDiffusion === undefined) ctx.reactionDiffusion = createReactionDiffusionRenderer(ctx.gl);
  if (!ctx.reactionDiffusion) return null;
  const config = normalizeReactionDiffusion(settings.reactionDiffusion);
  const { shapes, mask } = frame;
  const field = shapes && mask && config.contourFollow > 0 ? getContourField(mask) : null;
  try {
    if (!shapes || !mask || !field) {
      const result = ctx.reactionDiffusion.render(config, frame.time, width / height, null, frame.live === true);
      return result && { ...result, box: null };
    }
    // The grid is attached to the shape, so moving, scaling or turning it needs no new simulation.
    const { contentScale } = mask;
    const placement = getShapesPlacement(normalizeShapesConfig(shapes), mask, width, height);
    const content = [placement.extent[0] * contentScale[0], placement.extent[1] * contentScale[1]];
    const aspect = mask.aspect > 0 && Number.isFinite(mask.aspect) ? mask.aspect : 1;
    const result = ctx.reactionDiffusion.render(config, frame.time, aspect, { field, contentScale }, frame.live === true);
    return result && {
      ...result,
      box: {
        center: placement.center,
        extent: [content[0] * result.grid.overscan[0], content[1] * result.grid.overscan[1]],
        rotation: normalizeShapesConfig(shapes).rotation,
      },
    };
  } catch (error) {
    if (!ctx.gl.isContextLost()) console.warn('Reaction-diffusion simulation failed:', error);
    ctx.reactionDiffusion.dispose();
    ctx.reactionDiffusion = null;
    return null;
  }
}

/** Uploads the uniforms of a surface pattern and returns the texture that holds the outline distance. */
function applySurfacePattern(
  ctx: WebGLContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  pattern: SurfacePatternType,
  settings: SurfacePatternSettings,
  frame: PatternFrame,
  width: number,
  height: number,
  reaction: ReactionFrame | null = null,
): WebGLTexture {
  const { gl } = ctx;
  if (pattern === 'reactionDiffusion') {
    // Strength 0 leaves the plain gradient while there is no simulation.
    const strength = reaction ? normalizeReactionDiffusion(settings.reactionDiffusion).contrast : 0;
    gl.uniform4f(uniforms.u_patternA, strength, reaction?.grid.width ?? 1, reaction?.grid.height ?? 1, 0);
    gl.uniform2f(uniforms.u_contour, reaction?.box ? 1 : 0, 1);
    if (reaction?.box) {
      const angle = reaction.box.rotation * Math.PI / 180;
      gl.uniform4f(uniforms.u_contourBox, ...reaction.box.center, ...reaction.box.extent);
      gl.uniform2f(uniforms.u_contourRotation, Math.cos(angle), Math.sin(angle));
    }
    return reaction?.texture ?? ctx.contourTexture;
  }
  let config: PatternBase;
  if (pattern === 'agate') {
    const agate = normalizeAgate(settings.agate);
    gl.uniform4f(uniforms.u_patternA, agate.bands, agate.scale, agate.contrast, agate.fine);
    gl.uniform4f(uniforms.u_patternB, agate.warp, 0, 0, 0);
    config = agate;
  } else if (pattern === 'strata') {
    const strata = normalizeStrata(settings.strata);
    const light = strata.lightAngle * Math.PI / 180;
    gl.uniform4f(uniforms.u_patternA, strata.layers, strata.scale, strata.relief, strata.blend);
    gl.uniform4f(uniforms.u_patternB, strata.shadow, strata.shadowLength, Math.cos(light), Math.sin(light));
    config = strata;
  } else if (pattern === 'interference') {
    const interference = normalizeInterference(settings.interference);
    gl.uniform4f(uniforms.u_patternA, interference.lines, interference.bands, interference.contrast, interference.fine);
    gl.uniform4f(uniforms.u_patternB, interference.warp, 0, 0, 0);
    config = interference;
  } else if (pattern === 'folds') {
    const folds = normalizeFolds(settings.folds);
    const light = folds.lightAngle * Math.PI / 180;
    gl.uniform4f(uniforms.u_patternA, folds.density, folds.scale, folds.contrast, folds.spread);
    gl.uniform4f(uniforms.u_patternB, folds.shading, 0, Math.cos(light), Math.sin(light));
    config = folds;
  } else if (pattern === 'veil') {
    const veil = normalizeVeil(settings.veil);
    const across = (veil.angle - 90) * Math.PI / 180;
    gl.uniform4f(uniforms.u_patternA, veil.fold, veil.scale, veil.contrast, veil.softness);
    gl.uniform4f(uniforms.u_patternB, Math.cos(across), Math.sin(across), 0, 0);
    config = veil;
  } else if (pattern === 'scales') {
    const scales = normalizeScales(settings.scales);
    gl.uniform4f(uniforms.u_patternA, scales.ribs, scales.scale, scales.contrast, scales.shadow);
    gl.uniform4f(uniforms.u_patternB, scales.sway, scales.variation, 0, 0);
    config = scales;
  } else if (pattern === 'quasicrystal') {
    const quasicrystal = normalizeQuasicrystal(settings.quasicrystal);
    gl.uniform4f(uniforms.u_patternA, quasicrystal.symmetry, quasicrystal.scale, quasicrystal.contrast, quasicrystal.bands);
    config = quasicrystal;
  } else if (pattern === 'misregistration') {
    const print = normalizeMisregistration(settings.misregistration);
    gl.uniform4f(uniforms.u_patternA, print.dots, 1, print.contrast, print.shift);
    gl.uniform4f(uniforms.u_patternB, print.unevenness, print.paper, print.grain, 0);
    config = print;
  } else if (pattern === 'thinFilm') {
    const film = normalizeThinFilm(settings.thinFilm);
    gl.uniform4f(uniforms.u_patternA, film.thickness, film.scale, film.contrast, film.range);
    gl.uniform4f(uniforms.u_patternB, film.iridescence, film.gloss, 0, 0);
    config = film;
  } else {
    const flowLines = normalizeFlowLines(settings.flowLines);
    gl.uniform4f(uniforms.u_patternA, flowLines.density, flowLines.scale, flowLines.contrast, 0);
    config = flowLines;
  }
  gl.uniform2f(uniforms.u_patternSeedPhase, config.seed, resolvePatternPhase(config, frame.time));
  const field = frame.shapes && frame.mask && config.contourFollow > 0 ? getContourField(frame.mask) : null;
  if (!frame.shapes || !frame.mask || !field) {
    gl.uniform2f(uniforms.u_contour, 0, 1);
    return ctx.contourTexture;
  }
  const shapes = normalizeShapesConfig(frame.shapes);
  const placement = getShapesPlacement(shapes, frame.mask, width, height);
  const angle = shapes.rotation * Math.PI / 180;
  gl.uniform2f(uniforms.u_contour, config.contourFollow, config.contourReach * placement.unit * 2 / Math.min(width, height));
  gl.uniform4f(uniforms.u_contourBox, ...placement.center, ...placement.extent);
  gl.uniform2f(uniforms.u_contourRotation, Math.cos(angle), Math.sin(angle));
  if (ctx.contourMask !== frame.mask) {
    gl.bindTexture(gl.TEXTURE_2D, ctx.contourTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, field.width, field.height, 0, gl.RED, gl.FLOAT, field.data);
    ctx.contourMask = frame.mask;
  }
  return ctx.contourTexture;
}

export function render(
  ctx: WebGLContext,
  gradient: GradientConfig,
  noiseDistortion: NoiseDistortionConfig,
  diffuse: DiffuseConfig,
  slitScan: SlitScanConfig,
  stretch: StretchConfig,
  normalMap: NormalMapConfig,
  manualDistort: ManualDistortConfig,
  postprocess: PostprocessConfig,
  width: number,
  height: number,
  time = 0,
  animDirection = 0,
  slitAnimTimeOverride?: number | null,
  stretchScanOverride?: number | null,
  tile?: TileRenderOptions,
  sourceImageCanvas?: HTMLCanvasElement | null,
  imageGradientSource?: HTMLCanvasElement | null,
  imageGradient: ImageGradientConfig = IMAGE_GRADIENT_DEFAULTS,
  noiseLoopPeriod = 1,
  animationSpeed = 1,
  imageMaskSource?: TexImageSource | null,
  imageMaskEnabled = false,
  effectPipeline?: EffectPipelineConfig,
  clothGradient?: ClothGradientConfig,
  clothTime = 0,
  clothLoopPeriod = 1,
  seamless: SeamlessConfig = DEFAULT_SEAMLESS,
  flowGradient?: FlowGradientConfig,
  flowNormalizedTime = 0,
  flowLoopEnabled = true,
  flowSessionId = 'preview',
  datamosh: DatamoshConfig = normalizeDatamoshConfig(undefined),
  coneView: ConeViewConfig = DEFAULT_CONE_VIEW,
  texture: TextureConfig = DEFAULT_TEXTURE,
  textureImageSource: HTMLCanvasElement | null = null,
  textureNormalizedTime = 0,
  distortChroma: DistortChromaConfig = DEFAULT_DISTORT_CHROMA,
  distortChromaImageSource: HTMLCanvasElement | null = null,
  materialField: MaterialFieldConfig = DEFAULT_MATERIAL_FIELD,
  materialPhase = 0,
  ice: IceConfig = DEFAULT_ICE,
  iceLightPhase = 0,
  iceSurfacePhase = 0,
  patternFrame: PatternFrame = { time: 0, shapes: null, mask: null },
): void {
  seamless = normalizeSeamlessConfig(seamless);
  materialField = normalizeMaterialFieldConfig(materialField);
  ice = normalizeIceConfig(ice);
  texture = normalizeTextureConfig(texture);
  distortChroma = normalizeDistortChromaConfig(distortChroma);
  coneView = normalizeConeViewConfig(coneView);
  if (ctx.disposed || ctx.gl.isContextLost()) return;
  // A surface pattern belongs to the Generator. Everything below sees a scene without Noise.
  const pattern = getActiveSurfacePattern({ noiseDistortion, effectPipeline });
  const patternSettings: SurfacePatternSettings = noiseDistortion;
  if (isSurfacePatternType(noiseDistortion.type)) {
    noiseDistortion = { ...noiseDistortion, type: 'simplex', enabled: false };
    if (effectPipeline) effectPipeline = withoutNoiseLayer(effectPipeline);
  }
  const isV2Pipeline = effectPipeline?.version === 'stack-v2';
  const imageGradientProtected = imageGradient.enabled && !!imageGradientSource;
  const flowRequested = effectPipeline?.flowGradientEnabled === true && flowGradient != null;
  if (!flowRequested && ctx.flowGradient.hasTrail) resetFlowGradientResources(ctx.gl, ctx.flowGradient);
  const normalizedFlowGradient = flowRequested ? normalizeFlowGradientConfig(flowGradient) : null;
  const flowProgramsReady = !flowRequested || (
    requestLazyProgram(ctx, 'flowSplat') &&
    requestLazyProgram(ctx, 'flowTrail') &&
    requestLazyProgram(ctx, 'flowComposite')
  );
  let flowActive = flowRequested && flowProgramsReady && normalizedFlowGradient != null;
  datamosh = normalizeDatamoshConfig(datamosh);
  // V2 keeps the on/off state in the Effect Stack layer. Datamosh feeds whole
  // frames back, so tiled export cannot reproduce it.
  const datamoshLayerEnabled = isV2Pipeline && effectPipeline
    ? isEffectStackLayerEnabled(effectPipeline, 'datamosh')
    : datamosh.enabled;
  const datamoshRequested = datamoshLayerEnabled && !tile;
  const datamoshActive = datamoshRequested && requestLazyProgram(ctx, 'datamosh');
  // Fit whole particle cycles to the shared animation period so a loop
  // also closes when playback speed or the timeline duration changes.
  const cycle = Math.max(0.001, postprocess.particleLifeCycle ?? 4);
  const period = Math.max(0.0001, noiseLoopPeriod);
  const particleTime = postprocess.particleEmitterType === 'perlin3d' && flowLoopEnabled
    ? (time / period) * Math.max(1, Math.round(period / cycle)) * cycle
    : time;
  const datamoshFrame = { time, normalizedTime: flowNormalizedTime, sessionId: flowSessionId };
  const threeDRequested = isV2Pipeline && effectPipeline
    ? isEffectStackLayerEnabled(effectPipeline, 'cone')
    : false;
  // Only the shape being drawn is compiled; switching shapes compiles that
  // shape's program the first time and reuses it afterwards.
  const threeDProgramKey = getThreeDProgramKey(coneView.shape);
  const threeDActive = threeDRequested && requestLazyProgram(ctx, threeDProgramKey);
  const threeDPending = threeDRequested && !threeDActive && !ctx.lazyProgramState[threeDProgramKey].failed;
  const { gl, gradientRampTexture, meshGradientTexture, sourceImageTexture, imageGradientTexture, imageMaskTexture } = ctx;
  gradient = { ...gradient, angle: clampParameter(gradient.angle, 0, getParameterLimit('gradient.angle')) };
  noiseDistortion = {
    ...noiseDistortion,
    dwRotAngle1: clampParameter(noiseDistortion.dwRotAngle1, 0.5, getParameterLimit('noise.dwRotAngle1')),
    dwRotAngle2: clampParameter(noiseDistortion.dwRotAngle2, 0.1, getParameterLimit('noise.dwRotAngle2')),
    dwDriftAngle: clampParameter(noiseDistortion.dwDriftAngle, 45, getParameterLimit('noise.dwDriftAngle')),
    aeSubRotation: clampParameter(noiseDistortion.aeSubRotation, 45, getParameterLimit('noise.aeSubRotation')),
    phasorFrequency: clampParameter(noiseDistortion.phasorFrequency, 5, getParameterLimit('noise.phasorFrequency')),
    phasorBandwidth: clampParameter(noiseDistortion.phasorBandwidth, 0.8, getParameterLimit('noise.phasorBandwidth')),
    phasorDirection: clampParameter(noiseDistortion.phasorDirection, 28, getParameterLimit('noise.phasorDirection')),
    phasorDirectionSpread: clampParameter(noiseDistortion.phasorDirectionSpread, 0.35, getParameterLimit('noise.phasorDirectionSpread')),
    phasorSharpness: clampParameter(noiseDistortion.phasorSharpness, 3, getParameterLimit('noise.phasorSharpness')),
    phasorWarpStrength: clampParameter(noiseDistortion.phasorWarpStrength, 0.18, getParameterLimit('noise.phasorWarpStrength')),
    phasorTangentMix: clampParameter(noiseDistortion.phasorTangentMix, 0.65, getParameterLimit('noise.phasorTangentMix')),
    phasorKernelDensity: clampParameter(noiseDistortion.phasorKernelDensity, 1, getParameterLimit('noise.phasorKernelDensity')),
  };
  diffuse = {
    ...diffuse,
    scatter: clampParameter(diffuse.scatter, 0, getParameterLimit('diffuse.scatter')),
    grain: clampParameter(
      diffuse.grain,
      1,
      getParameterLimit(
        diffuse.mode === 'dither'
          ? 'diffuse.ditherGrain'
          : diffuse.mode === 'halftone'
            ? 'diffuse.halftoneGrain'
            : diffuse.mode === 'ascii'
              ? 'diffuse.asciiGrain'
              : 'diffuse.grain',
      ),
    ),
    seed: clampParameter(diffuse.seed, 0, getParameterLimit('diffuse.seed')),
    ditherThreshold: clampParameter(diffuse.ditherThreshold, 0.5, getParameterLimit('diffuse.ditherThreshold')),
    luminanceBezier: normalizeDiffuseBezier(diffuse.luminanceBezier),
    grainBezier: normalizeDiffuseBezier(diffuse.grainBezier),
    grainAdaptiveAmount: clampParameter(diffuse.grainAdaptiveAmount, 1, getParameterLimit('diffuse.grainAdaptiveAmount')),
    halftoneSize: clampParameter(diffuse.halftoneSize, 0.82, getParameterLimit('diffuse.halftoneSize')),
  };
  slitScan = {
    ...slitScan,
    angle: clampParameter(slitScan.angle, 0, getParameterLimit('slit.angle')),
    offsetAngle: clampParameter(slitScan.offsetAngle, 90, getParameterLimit('slit.offsetAngle')),
  };
  normalMap = { ...normalMap, angle: clampParameter(normalMap.angle, 0, getParameterLimit('normalMap.angle')) };
  postprocess = {
    ...postprocess,
    kaleidoscopeRotation: clampParameter(postprocess.kaleidoscopeRotation, 0, getParameterLimit('postprocess.kaleidoscopeRotation')),
    voronoiAngle: clampParameter(postprocess.voronoiAngle, 35, getParameterLimit('postprocess.voronoiAngle')),
    glassRotation: clampParameter(postprocess.glassRotation, 12, getParameterLimit('postprocess.glassRotation')),
    particleDirection: clampParameter(postprocess.particleDirection, 0, getParameterLimit('postprocess.particleDirection')),
  };
  noiseDistortion = optimizeNoiseDistortion(noiseDistortion, ctx.renderOptimization);
  stretch = optimizeStretch(stretch, ctx.renderOptimization);
  normalMap = optimizeNormalMap(normalMap, ctx.renderOptimization);
  postprocess = optimizePostprocess(postprocess, ctx.renderOptimization);

  // タイル指定時はタイルの viewport サイズを使用、未指定なら全体サイズ
  const vpW = tile ? tile.viewport[0] : width;
  const vpH = tile ? tile.viewport[1] : height;
  const tileOx = tile ? tile.offset[0] : 0;
  const tileOy = tile ? tile.offset[1] : 0;
  const seamlessRequested = seamless.enabled && !tile;
  // Texture is an Effect Stack layer, so only V2 has it; its shader is tile-safe.
  const textureRequested = isV2Pipeline && effectPipeline
    ? isEffectStackLayerEnabled(effectPipeline, 'texture')
    : false;
  // Distort Chroma is an Effect Stack layer, so only V2 has it. It resamples the
  // image, so a protected Image Gradient bypasses it like the other geometry layers.
  const distortChromaRequested = isV2Pipeline && effectPipeline && !imageGradientProtected
    ? isEffectStackLayerEnabled(effectPipeline, 'distortChroma')
    : false;
  // Ice refracts the image, so a protected Image Gradient bypasses it. Mix 0
  // is an identity pass and never needs the program.
  const iceRequested = isV2Pipeline && effectPipeline && !imageGradientProtected && !isIceOpticallyIdentity(ice)
    ? isEffectStackLayerEnabled(effectPipeline, 'ice')
    : false;
  const planScene = {
    gradient,
    noiseDistortion,
    diffuse,
    imageGradient,
    normalMap,
    postprocess,
    effectPipeline: effectPipeline!,
    clothGradient,
    seamless,
    flowGradient,
    sourceImageCanvas,
    imageGradientSource,
    distortChroma,
  };
  const planOverrides = {
    imageGradientEnabled: imageGradientProtected,
    flowGradientEnabled: flowRequested,
  };
  const noiseVariantsFor = (plan: V2RenderPlan | null) => getNoiseProgramVariants(
    noiseDistortion.type,
    generatorNeedsNoiseVariant({
      isV2Pipeline,
      imageGradientProtected,
      renderPlan: plan,
      noiseEnabled: noiseDistortion.enabled,
      manualDistortEnabled: manualDistort.enabled,
    }),
    pattern,
    plan?.generatorPicksColors,
  );
  let renderPlan = isV2Pipeline && effectPipeline
    ? getSceneRenderPlan(getSceneRenderPlanInput(planScene, planOverrides))
    : null;
  let noiseVariants = noiseVariantsFor(renderPlan);
  if (
    renderPlan?.analyticPrefix.consumedLayers.includes('noise')
    && !ctx.disposed
    && !lazyProgramReady(ctx, 'generator', noiseVariants.generator)
  ) {
    // The Generator variant for this Noise type compiles for seconds on
    // ANGLE/Direct3D. Present Noise through its fast stack pass meanwhile;
    // the analytic path takes over once the variant is ready. Queue the
    // variant after this frame's requests, below demand, so the stack pass
    // programs compile first.
    const pendingVariant = noiseVariants.generator;
    queueMicrotask(() => {
      requestLazyProgram(ctx, 'generator', 'prefetch', pendingVariant);
    });
    renderPlan = getSceneRenderPlan(getSceneRenderPlanInput(planScene, {
      ...planOverrides,
      analyticNoisePending: true,
    }));
    noiseVariants = noiseVariantsFor(renderPlan);
  }
  selectNoiseProgramVariants(ctx, noiseVariants);
  const { program, uniforms } = ctx;
  const analyticPrefixEnabled = renderPlan?.analyticPrefix.enabled === true;
  // Legacy and protected Image Gradient rendering still use the full
  // generator. V2 requests it only when the Render Plan can safely consume a
  // leading Noise/Diffuse prefix in one analytic pass.
  // Until the program of a surface pattern is ready, the plain gradient is drawn.
  if (!renderPlan || renderPlan.programs.generator || pattern) requestLazyProgram(ctx, 'generator');
  if (flowActive) {
    resizeFlowGradientResources(
      gl,
      ctx.flowGradient,
      Math.max(1, Math.floor(vpW * 0.4)),
      Math.max(1, Math.floor(vpH * 0.4)),
    );
    flowActive = ctx.flowGradient.available;
  }

  // キャンバスサイズをチェック（readPixels や toBlob が失敗する可能性がある）
  const maxTexSize = ctx.gpuDiagnostics.webgl.maxTextureSize;
  if (vpW > maxTexSize || vpH > maxTexSize) {
    console.error(
      `[WebGL render] Viewport size (${vpW}×${vpH}) exceeds MAX_TEXTURE_SIZE (${maxTexSize}). ` +
      `This may cause black or corrupted output. Consider reducing tile size.`
    );
  }
  // 描画前の drawingBuffer 状態を確認（高解像度時の黒出力デバッグ）
  if (gl.drawingBufferWidth !== vpW || gl.drawingBufferHeight !== vpH) {
    console.warn(
      `[WebGL render] drawingBuffer (${gl.drawingBufferWidth}×${gl.drawingBufferHeight}) ` +
      `does not match viewport size (${vpW}×${vpH}). Viewport will overflow → black regions expected.`
    );
  }

  const colorField = renderColorField(ctx, gradient, width, height);
  const reaction = pattern === 'reactionDiffusion' ? renderReactionDiffusion(ctx, patternSettings, patternFrame, width, height) : null;
  gl.useProgram(program);
  gl.viewport(0, 0, vpW, vpH);
  gl.uniform2f(uniforms.u_tileOffset, tileOx, tileOy);
  gl.uniform2f(uniforms.u_tileSize, vpW, vpH);
  setUniform1i(gl, uniforms.u_gradientType, GRADIENT_TYPE_MAP[colorField ? 'mesh' : gradient.gradientType ?? 'linear']);
  // アンカーポイントをシェーダーに渡す（フォールバックはデフォルト値）
  const anchors = gradient.anchors ?? GRADIENT_ANCHOR_DEFAULTS[gradient.gradientType ?? 'linear'];
  gl.uniform2f(uniforms.u_gradAnchor0, anchors[0][0], anchors[0][1]);
  gl.uniform2f(uniforms.u_gradAnchor1, anchors[1][0], anchors[1][1]);
  gl.uniform2f(uniforms.u_gradAnchor2, anchors[2][0], anchors[2][1]);
  gl.uniform2f(uniforms.u_gradAnchor3, anchors[3][0], anchors[3][1]);
  const bezierControls = gradient.bezierControls ?? defaultBezierControlsForAnchors(anchors);
  gl.uniform2f(uniforms.u_gradBezierCp0, bezierControls[0][0], bezierControls[0][1]);
  gl.uniform2f(uniforms.u_gradBezierCp1, bezierControls[1][0], bezierControls[1][1]);
  applyMeshGradientUniforms(gl, uniforms, gradient.mesh);

  gl.uniform2f(uniforms.u_resolution, width, height);
  const generatorLegacyColorFieldEnabled = !isV2Pipeline || imageGradientProtected;
  const analyticNoiseConsumed = renderPlan?.analyticPrefix.consumedLayers.includes('noise') === true;
  const analyticDiffuseConsumed = renderPlan?.analyticPrefix.consumedLayers.includes('diffuse') === true;
  const generatorColorFieldEnabled = generatorLegacyColorFieldEnabled || analyticPrefixEnabled;
  const generatorNoiseEnabled = isV2Pipeline && !imageGradientProtected
    ? analyticNoiseConsumed
    : noiseDistortion.enabled;
  setUniform1i(gl, uniforms.u_noiseEnabled, generatorColorFieldEnabled && generatorNoiseEnabled ? 1 : 0);
  setUniform1i(gl, uniforms.u_noiseType, getNoiseTypeIndex(noiseDistortion.type));
  gl.uniform1f(uniforms.u_noiseAmount, noiseDistortion.amount);
  gl.uniform1f(uniforms.u_noiseScale, noiseDistortion.scale);
  setUniform1i(gl, uniforms.u_noiseOctaves, noiseDistortion.octaves);
  gl.uniform1f(uniforms.u_noiseEvolution, noiseDistortion.evolution);
  gl.uniform1f(uniforms.u_noiseSpeed, finiteClamp(noiseDistortion.speed, 0.5, 0, 4));
  const stMap = { simplex: 0, fbm: 1, curl: 2 };
  setUniform1i(gl, uniforms.u_noiseSeamlessType, stMap[noiseDistortion.seamlessType] ?? 0);
  setUniform1i(gl, uniforms.u_seamlessAnimation, noiseDistortion.seamlessAnimation === 'radial' ? 1 : 0);
  gl.uniform1f(uniforms.u_seamlessTwist, noiseDistortion.seamlessTwist);
  setUniform1i(gl, uniforms.u_noiseLoopMode, noiseDistortion.noiseLoopMode === 'seamless' ? 1 : 0);
  gl.uniform1f(uniforms.u_noiseLoopBlend, Math.min(Math.max(noiseDistortion.noiseLoopBlend ?? 0.75, 0.001), 1.0));
  setUniform1i(gl, uniforms.u_curlSteps, noiseDistortion.curlSteps);
  gl.uniform1f(uniforms.u_curlSpeed, noiseDistortion.curlSpeed ?? 1.0);
  gl.uniform1f(uniforms.u_curlEps, noiseDistortion.curlEps ?? 0.01);
  gl.uniform1f(uniforms.u_curlSeed, noiseDistortion.curlSeed ?? 0.0);
  gl.uniform1f(uniforms.u_noiseSeed, noiseDistortion.noiseSeed ?? 0.0);


  setUniform1i(gl, uniforms.u_voronoiDistMetric, VORONOI_DISTANCE_MAP[noiseDistortion.voronoiDistMetric] ?? 0);
  gl.uniform1f(uniforms.u_voronoiRandomness, noiseDistortion.voronoiRandomness ?? 1.0);
  setUniform1i(gl, uniforms.u_voronoiFeature, VORONOI_FEATURE_MAP[noiseDistortion.voronoiFeature] ?? 0);
  gl.uniform1f(uniforms.u_voronoiMinkowskiExp, noiseDistortion.voronoiMinkowskiExp ?? 2.0);
  gl.uniform1f(uniforms.u_ridgeSharpness, noiseDistortion.ridgeSharpness ?? 2.0);
  gl.uniform1f(uniforms.u_ridgeGain, noiseDistortion.ridgeGain ?? 0.0);
  gl.uniform1f(uniforms.u_ridgeLacunarity, noiseDistortion.ridgeLacunarity ?? 2.0);
  gl.uniform1f(uniforms.u_ridgePersistence, noiseDistortion.ridgePersistence ?? 0.6);
  gl.uniform1f(uniforms.u_ridgeOffset, noiseDistortion.ridgeOffset ?? 1.0);
  gl.uniform1f(uniforms.u_ridgeWarp, noiseDistortion.ridgeWarp ?? 1.0);
  gl.uniform1f(uniforms.u_perlinRoughness, finiteClamp(noiseDistortion.perlinRoughness, 0.29, 0, 1));
  gl.uniform1f(uniforms.u_perlinSharpness, finiteClamp(noiseDistortion.perlinSharpness, 4, 1, 8));
  gl.uniform1f(uniforms.u_perlinLayerMix, finiteClamp(noiseDistortion.perlinLayerMix, 0.56, 0, 1));
  gl.uniform1f(uniforms.u_perlinAngle, finiteClamp(noiseDistortion.perlinAngle, 90, 0, 360));
  setUniform1i(gl, uniforms.u_perlinDimension, noiseDistortion.perlinDimension === '4d' ? 1 : 0);
  gl.uniform1f(uniforms.u_perlinLoopWobble, finiteClamp(noiseDistortion.perlinLoopWobble, 0.5, 0, 1));
  setUniform1i(gl, uniforms.u_aeFractalType, noiseDistortion.aeFractalType === 'turbulent' ? 1 : 0);
  gl.uniform1f(uniforms.u_aeSubInfluence, noiseDistortion.aeSubInfluence ?? 0.7);
  gl.uniform1f(uniforms.u_aeSubScaling, noiseDistortion.aeSubScaling ?? 1.78);
  gl.uniform1f(uniforms.u_aeSubRotation, noiseAngleDegreesForShader(noiseDistortion.aeSubRotation ?? 0));
  gl.uniform1f(uniforms.u_aeContrast, noiseDistortion.aeContrast ?? 1.0);
  gl.uniform1f(uniforms.u_aeBrightness, noiseDistortion.aeBrightness ?? 0.0);
  gl.uniform1f(uniforms.u_causticsDepth, finiteClamp(noiseDistortion.causticsDepth, 0.65, 0.05, 3));
  gl.uniform1f(uniforms.u_causticsRefraction, 1.0);
  gl.uniform1f(uniforms.u_causticsSharpness, finiteClamp(noiseDistortion.causticsSharpness, 2.5, 0.5, 8));
  setUniform1i(gl, uniforms.u_causticsComplexity, Math.round(finiteClamp(noiseDistortion.causticsComplexity, 4, 2, 8)));
  gl.uniform1f(uniforms.u_causticsWaveSpread, finiteClamp(noiseDistortion.causticsWaveSpread, 0.75, 0, 1));
  gl.uniform1f(uniforms.u_causticsBoundaryWidth, finiteClamp(noiseDistortion.causticsBoundaryWidth, 0.75, 0.05, 1));
  const phasorDirectionMode = { directional: 0, radial: 1, swirl: 2 } as const;
  gl.uniform1f(uniforms.u_phasorFrequency, finiteClamp(noiseDistortion.phasorFrequency, 5.0, 0.5, 20));
  gl.uniform1f(uniforms.u_phasorBandwidth, finiteClamp(noiseDistortion.phasorBandwidth, 0.8, 0.1, 2));
  gl.uniform1f(uniforms.u_phasorDirection, finiteClamp(noiseDistortion.phasorDirection, 28, 0, 360) * Math.PI / 180);
  gl.uniform1f(uniforms.u_phasorDirectionSpread, finiteClamp(noiseDistortion.phasorDirectionSpread, 0.35, 0, 1));
  gl.uniform1f(uniforms.u_phasorSharpness, finiteClamp(noiseDistortion.phasorSharpness, 3.0, 0.5, 10));
  gl.uniform1f(uniforms.u_phasorWarpStrength, finiteClamp(noiseDistortion.phasorWarpStrength, 0.18, 0, 1));
  gl.uniform1f(uniforms.u_phasorTangentMix, finiteClamp(noiseDistortion.phasorTangentMix, 0.65, 0, 1));
  gl.uniform1f(uniforms.u_phasorKernelDensity, finiteClamp(noiseDistortion.phasorKernelDensity, 1.0, 0.25, 2));
  setUniform1i(gl, uniforms.u_phasorDirectionMode, phasorDirectionMode[noiseDistortion.phasorDirectionMode] ?? 0);
  applyChladniUniforms(gl, uniforms, noiseDistortion);
  gl.uniform1f(uniforms.u_time, time);
  gl.uniform1f(uniforms.u_noiseLoopPeriod, Math.max(Math.abs(noiseLoopPeriod), 0.0001));
  const [animDirX, animDirY] = getAnimationDirectionVector(animDirection);
  gl.uniform2f(uniforms.u_animDir, animDirX, animDirY);
  const diffuseScale = diffuseResolutionScale(width, height);
  const generatorDiffuseEnabled = isV2Pipeline && !imageGradientProtected
    ? analyticDiffuseConsumed
    : generatorLegacyColorFieldEnabled && diffuse.enabled && !(isV2Pipeline && imageGradientProtected && diffuse.mode === 'legacy');
  setUniform1i(gl, uniforms.u_diffuseEnabled, generatorDiffuseEnabled ? 1 : 0);
  setUniform1i(gl, uniforms.u_diffuseMode, DIFFUSE_MODE_MAP[diffuse.mode ?? 'block'] ?? 0);
  gl.uniform1f(uniforms.u_diffuseScatter, diffuse.mode === 'dither' ? 100 : diffuse.scatter * diffuseScale);
  gl.uniform1f(uniforms.u_diffuseGrain, diffuse.grain * diffuseScale);
  gl.uniform1f(uniforms.u_diffuseSeed, diffuse.seed);
  applyDiffuseScatterUniforms(ctx, uniforms, diffuse.grainPattern, diffuse.linkContrast, analyticDiffuseConsumed ? getEffectiveDiffuseColorPick(diffuse) : 'single');
  gl.uniform1f(uniforms.u_diffuseDitherThreshold, diffuse.ditherThreshold ?? 0.5);
  uploadDiffuseCurveTexture(ctx, diffuse);
  gl.activeTexture(gl.TEXTURE8);
  gl.bindTexture(gl.TEXTURE_2D, ctx.diffuseCurveTexture);
  setUniform1i(gl, uniforms.u_diffuseCurve, 8);
  setUniform1i(gl, uniforms.u_diffuseAdaptiveEnabled, diffuse.adaptiveEnabled ? 1 : 0);
  const diffuseChannelMap = { luminance: 0, hue: 1, saturation: 2 } as const;
  setUniform1i(gl, uniforms.u_diffuseAdaptiveChannel, diffuseChannelMap[diffuse.adaptiveChannel ?? 'luminance']);
  setUniform1i(gl, uniforms.u_diffuseGrainAdaptiveEnabled, diffuse.grainAdaptiveEnabled ? 1 : 0);
  gl.uniform1f(uniforms.u_diffuseGrainAdaptiveAmount, diffuse.grainAdaptiveAmount ?? 1);
  setUniform1i(gl, uniforms.u_diffuseHalftoneShape, diffuse.halftoneShape === 'square' ? 1 : 0);
  gl.uniform1f(uniforms.u_diffuseHalftoneSize, diffuse.halftoneSize ?? 0.82);
  const [diffuseBackgroundR, diffuseBackgroundG, diffuseBackgroundB] = hexToRgb(
    diffuse.backgroundColor ?? DEFAULT_DIFFUSE_BACKGROUND_COLOR,
  );
  gl.uniform3f(uniforms.u_diffuseBackgroundColor, diffuseBackgroundR, diffuseBackgroundG, diffuseBackgroundB);
  uploadDiffuseAsciiTexture(ctx, diffuse.asciiCharset, diffuse.asciiFont, diffuse.asciiFontSize);
  gl.activeTexture(gl.TEXTURE9);
  gl.bindTexture(gl.TEXTURE_2D, ctx.diffuseAsciiTexture);
  setUniform1i(gl, uniforms.u_diffuseAsciiAtlas, 9);
  gl.uniform1f(uniforms.u_diffuseAsciiCount, ctx.diffuseAsciiCount);
  gl.uniform1f(uniforms.u_diffuseAsciiColumns, ASCII_ATLAS_COLUMNS);
  gl.uniform1f(uniforms.u_diffuseAsciiRows, ctx.diffuseAsciiRows);
  gl.uniform1f(uniforms.u_diffuseAsciiRotation, ((diffuse.asciiRotation ?? 0) * Math.PI) / 180);
  const rampData = updateGradientRampTexture(ctx, gradient);
  if (gradient.gradientType === 'freeform' && !colorField) {
    const data = packPoints(sampleFreePoints(gradient.freeform, rampData));
    gl.uniform4fv(uniforms.u_freePoints, data);
    setUniform1i(gl, uniforms.u_freeCount, data.length / 20);
  }

  if ((gradient.gradientType ?? 'linear') === 'mesh' && !colorField) uploadMeshGradientTexture(ctx, gradient, rampData);
  if (diffuse.enabled && !isV2Pipeline) publishDiffuseInputHistogram(ctx, gradient, imageGradientSource ?? sourceImageCanvas);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gradientRampTexture);
  setUniform1i(gl, uniforms.u_gradientRamp, 1);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, colorField ?? meshGradientTexture);
  setUniform1i(gl, uniforms.u_meshGradient, 2);
  if (pattern) {
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, applySurfacePattern(ctx, uniforms, pattern, patternSettings, patternFrame, width, height, reaction));
    setUniform1i(gl, uniforms.u_patternField, 3);
  }
  gl.uniform1f(uniforms.u_rampRepeat, Math.max(1, Math.min(20, Math.round(gradient.rampRepeat ?? 1))));
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, sourceImageTexture);
  if (sourceImageCanvas && ctx.sourceImageCanvas !== sourceImageCanvas) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceImageCanvas);
    ctx.sourceImageCanvas = sourceImageCanvas;
  } else if (!sourceImageCanvas) {
    ctx.sourceImageCanvas = null;
  }
  setUniform1i(gl, uniforms.u_sourceImage, 4);
  setUniform1i(gl, uniforms.u_sourceImageEnabled, sourceImageCanvas ? 1 : 0);
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D, imageGradientTexture);
  if (imageGradientSource && ctx.imageGradientSource !== imageGradientSource) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageGradientSource);
    ctx.imageGradientSource = imageGradientSource;
  } else if (!imageGradientSource) {
    ctx.imageGradientSource = null;
  }
  const imageGradientActive = imageGradient.enabled && !!imageGradientSource;
  const imageGradientChannel = { luminance: 0, red: 1, green: 2, blue: 3 } as const;
  setUniform1i(gl, uniforms.u_imageGradient, 7);
  setUniform1i(gl, uniforms.u_imageGradientEnabled, imageGradientActive ? 1 : 0);
  gl.uniform2f(uniforms.u_imageGradientSize, imageGradientSource?.width ?? 1, imageGradientSource?.height ?? 1);
  setUniform1i(gl, uniforms.u_imageGradientChannel, imageGradientChannel[imageGradient.channel]);
  gl.uniform1f(uniforms.u_imageGradientAnchorInfluence, Math.min(1, Math.max(0, imageGradient.anchorInfluence)));
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D, imageMaskTexture);
  if (imageMaskSource && ctx.imageMaskSource !== imageMaskSource) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageMaskSource);
    ctx.imageMaskSource = imageMaskSource;
  } else if (!imageMaskSource) {
    ctx.imageMaskSource = null;
  }
  setUniform1i(gl, uniforms.u_imageMask, 6);
  setUniform1i(gl, uniforms.u_imageMaskEnabled, imageMaskEnabled && imageMaskSource ? 1 : 0);
  gl.uniform1f(uniforms.u_dwInitVal, noiseDistortion.dwInitVal);
  gl.uniform1f(uniforms.u_dwInitAmp, noiseDistortion.dwInitAmp);
  gl.uniform1f(uniforms.u_dwRotAngle1, noiseAngleRadiansForShader(noiseDistortion.dwRotAngle1));
  gl.uniform1f(uniforms.u_dwRotAngle2, noiseAngleRadiansForShader(noiseDistortion.dwRotAngle2));
  gl.uniform1f(uniforms.u_dwDist1, noiseDistortion.dwDist1);
  gl.uniform1f(uniforms.u_dwDist2, noiseDistortion.dwDist2);
  gl.uniform1f(uniforms.u_dwDist3, noiseDistortion.dwDist3);
  gl.uniform1f(uniforms.u_dwDriftAngle, noiseAngleDegreesForShader(noiseDistortion.dwDriftAngle));
  setUniform1i(gl, uniforms.u_slitEnabled, generatorLegacyColorFieldEnabled && slitScan.enabled ? 1 : 0);
  setUniform1i(gl, uniforms.u_slitMode, slitScan.mode === 'circular' ? 1 : slitScan.mode === 'polygon' ? 2 : slitScan.mode === 'wave' ? 3 : 0);
  gl.uniform1f(uniforms.u_slitAngle, (slitScan.angle * Math.PI) / 180);
  const slitWaveTypeMap = { sine: 0, sawtooth: 1, semicircle: 2 } as const;
  setUniform1i(gl, uniforms.u_slitWaveType, slitWaveTypeMap[slitScan.waveType ?? 'sine']);
  gl.uniform1f(uniforms.u_slitWaveHeight, slitScan.waveHeight ?? 24);
  setUniform1i(gl, uniforms.u_slitPolygonSides, Math.max(3, Math.min(32, Math.round(slitScan.polygonSides ?? 6))));
  gl.uniform1f(uniforms.u_slitOffsetAngle, ((slitScan.offsetAngle ?? 90) * Math.PI) / 180);
  // pixelPerfect 時はシェーダーへ渡す値も丸め、実ピクセル単位でスリット境界を制御する
  const _pp = slitScan.pixelPerfect;
  const _ppR = (v: number) => _pp ? Math.round(v) : v;
  gl.uniform1f(uniforms.u_slitWidth, Math.max(_ppR(slitScan.slitWidth), 1));
  gl.uniform1f(uniforms.u_slitOffset, slitScan.offset);
  gl.uniform1f(uniforms.u_slitVariance, slitScan.variance);
  const slitAnimBaseTime = slitScan.animEnabled
    ? (slitAnimTimeOverride != null ? slitAnimTimeOverride : performance.now() / 1000)
    : 0.0;
  const slitOffsetAnimActive = slitScan.animEnabled && slitScan.animMode !== 'off' && slitScan.offsetSpeed !== 0;
  const slitTime = slitOffsetAnimActive
    ? getSlitAnimationPhase(slitAnimBaseTime, noiseLoopPeriod, slitScan.offsetSpeed)
    : 0.0;
  gl.uniform2f(uniforms.u_slitParams, _ppR(slitScan.slitPhase ?? 0), slitScan.seed);
  {
    // 最大32エントリ。スリットインデックス昇順ソート。空スロットは (-9999, 0)。
    // センチネルを -9999 にすることでスリットインデックス -1 との混同を回避。
    const E = Object.entries(slitScan.slitDeltas ?? {})
      .map(([k, v]) => [Number(k), _pp ? Math.round(v) : v] as [number, number])
      .filter(([, v]) => v !== 0)
      .sort((a, b) => a[0] - b[0])
      .slice(0, 32);
    const g = (i: number): [number, number] => E[i] ?? [-9999, 0];
    const [s0,  d0]  = g(0);  const [s1,  d1]  = g(1);
    const [s2,  d2]  = g(2);  const [s3,  d3]  = g(3);
    const [s4,  d4]  = g(4);  const [s5,  d5]  = g(5);
    const [s6,  d6]  = g(6);  const [s7,  d7]  = g(7);
    const [s8,  d8]  = g(8);  const [s9,  d9]  = g(9);
    const [s10, d10] = g(10); const [s11, d11] = g(11);
    const [s12, d12] = g(12); const [s13, d13] = g(13);
    const [s14, d14] = g(14); const [s15, d15] = g(15);
    const [s16, d16] = g(16); const [s17, d17] = g(17);
    const [s18, d18] = g(18); const [s19, d19] = g(19);
    const [s20, d20] = g(20); const [s21, d21] = g(21);
    const [s22, d22] = g(22); const [s23, d23] = g(23);
    const [s24, d24] = g(24); const [s25, d25] = g(25);
    const [s26, d26] = g(26); const [s27, d27] = g(27);
    const [s28, d28] = g(28); const [s29, d29] = g(29);
    const [s30, d30] = g(30); const [s31, d31] = g(31);
    gl.uniform4f(uniforms.u_slitDelta01, s0,  d0,  s1,  d1);
    gl.uniform4f(uniforms.u_slitDelta23, s2,  d2,  s3,  d3);
    gl.uniform4f(uniforms.u_slitDelta45, s4,  d4,  s5,  d5);
    gl.uniform4f(uniforms.u_slitDelta67, s6,  d6,  s7,  d7);
    gl.uniform4f(uniforms.u_slitDelta89, s8,  d8,  s9,  d9);
    gl.uniform4f(uniforms.u_slitDeltaAB, s10, d10, s11, d11);
    gl.uniform4f(uniforms.u_slitDeltaCD, s12, d12, s13, d13);
    gl.uniform4f(uniforms.u_slitDeltaEF, s14, d14, s15, d15);
    gl.uniform4f(uniforms.u_slitDeltaGH, s16, d16, s17, d17);
    gl.uniform4f(uniforms.u_slitDeltaIJ, s18, d18, s19, d19);
    gl.uniform4f(uniforms.u_slitDeltaKL, s20, d20, s21, d21);
    gl.uniform4f(uniforms.u_slitDeltaMN, s22, d22, s23, d23);
    gl.uniform4f(uniforms.u_slitDeltaOP, s24, d24, s25, d25);
    gl.uniform4f(uniforms.u_slitDeltaQR, s26, d26, s27, d27);
    gl.uniform4f(uniforms.u_slitDeltaST, s28, d28, s29, d29);
    gl.uniform4f(uniforms.u_slitDeltaUV, s30, d30, s31, d31);
  }
  setUniform1i(gl, uniforms.u_slitAnimEnabled, slitOffsetAnimActive ? 1 : 0);
  gl.uniform1f(uniforms.u_slitAnimTime, slitTime);
  setUniform1i(gl, uniforms.u_slitAnimMode, slitScan.animMode === 'pingpong' ? 1 : 0);
  // Legacy rendering keeps one fixed order. V2 uses the explicit stack order.
  setUniform1i(gl, uniforms.u_slitNoiseAfter, 0);
  setUniform1i(gl, uniforms.u_slitPixelPerfect, _pp ? 1 : 0);
  const slitEdge = getSlitEdgeUniform(slitScan);
  gl.uniform3f(uniforms.u_slitEdge, slitEdge[0], slitEdge[1], slitEdge[2]);
  gl.uniform4f(uniforms.u_slitEdgeBar, slitEdge[3], slitEdge[4], slitEdge[5], slitEdge[6]);
  // Stretch is applied later as a post-process that samples the rendered texture.
  uploadManualDistortMap(ctx, ctx.manualDistortMap, manualDistort);
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, ctx.manualDistortMap.texture);
  setUniform1i(gl, uniforms.u_manualDistortMap, 5);
  setUniform1i(gl, uniforms.u_manualDistortEnabled, generatorLegacyColorFieldEnabled && manualDistort.enabled ? 1 : 0);
  gl.uniform1f(uniforms.u_manualDistortMaxDisplacement, manualDistort.maxDisplacement);
  gl.uniform1f(uniforms.u_manualDistortSmoothStrength, manualDistort.smoothStrength ?? 0.65);
  gl.uniform1f(uniforms.u_manualDistortSmoothRadius, manualDistort.smoothRadius ?? 18);

  if (isV2Pipeline && effectPipeline && renderPlan) {
    const diffuseLayerEnabled = renderPlan.diffuseEnabled;
    const protectedLayerEnabled = (kind: EffectPipelineConfig['effectStack'][number]['kind']) =>
      renderPlan.normalizedStack.some(layer => layer.kind === kind && layer.enabled);
    // Protected Image Gradient normally bypasses reorderable geometry layers.
    // Stipple is the exception: it needs the old texture postprocess path.
    const protectedStipple = imageGradientProtected
      && diffuse.mode === 'legacy'
      && diffuseLayerEnabled;
    const protectedCone = imageGradientProtected && protectedLayerEnabled('cone');
    // Lighting does not resample the image, so a protected Image Gradient keeps it.
    const protectedTexture = imageGradientProtected && protectedLayerEnabled('texture');
    const consumedAnalyticLayers = new Set<string>(renderPlan.analyticPrefix.consumedLayers);
    const mainLayerEntries = renderPlan.enabledLayers
      .map((layer, index) => ({ layer, index }))
      .filter(({ layer }) => imageGradientProtected
        ? (protectedStipple && layer.kind === 'diffuse') || (protectedCone && layer.kind === 'cone') || (protectedTexture && layer.kind === 'texture')
        : !consumedAnalyticLayers.has(layer.kind));
    const normalRequested = renderPlan.normalRequested;
    const normalNeedsBlur = renderPlan.normalNeedsBlur;
    const prismRequested = renderPlan.prismRequested;
    const prismNeedsBlur = renderPlan.prismNeedsBlur;
    const particlesRequested = renderPlan.particlesRequested;
    const glassIdentity = isGlassOpticallyIdentity(postprocess);
    const glassTileIdentity = isGlassTileOpticallyIdentity(postprocess);

    // The V2 default is Diffuse-only. Analytic Block/Smooth prefixes stay in
    // the Generator, while Stipple and other legacy modes remain texture
    // passes so their existing postprocess contract is preserved.
    const protectedDirect = imageGradientProtected
      && !protectedStipple
      && !normalRequested
      && !renderPlan.prismRequested
      && !renderPlan.particlesRequested
      && !seamlessRequested
      && !protectedCone
      && !protectedTexture
      && !datamoshActive;
    const generatorReady = !analyticPrefixEnabled || requestLazyProgram(ctx, 'generator');
    if ((renderPlan.framebufferAllocationMode === 'direct' || protectedDirect) && !flowActive && !datamoshActive && generatorReady) {
      if (imageGradientProtected) {
        setUniform1i(gl, uniforms.u_noiseEnabled, protectedLayerEnabled('noise') && noiseDistortion.enabled ? 1 : 0);
        setUniform1i(gl, uniforms.u_slitEnabled, protectedLayerEnabled('slit') && slitScan.enabled ? 1 : 0);
        setUniform1i(gl, uniforms.u_diffuseEnabled, diffuseLayerEnabled ? 1 : 0);
      }
      setUniform1i(gl, uniforms.u_diffuseEnabled, diffuseLayerEnabled ? 1 : 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      drawArrays(ctx, 'Base', gl.TRIANGLES, 0, 6);
      ctx.hasPresentedFrame = true;
      return;
    }

    // Texture ends in the shared final present, which is a Stack Core pass, even when
    // a protected Image Gradient would otherwise skip the reorderable stack.
    const stackCoreRequested = (!imageGradientProtected || protectedStipple || protectedCone || protectedTexture) && renderPlan.programs.stackCore;
    // V2's texture stack has its own specialized programs. It must not wait
    // for the Legacy generator unless the analytic prefix explicitly needs
    // the full Generator output.
    const stackCoreReady = !stackCoreRequested || requestLazyProgram(ctx, 'stackCore');
    const noiseDiffuseStackRequested = renderPlan.programs.noiseDiffuseStack;
    const noiseDiffuseStackFailed = noiseDiffuseStackRequested
      && (ctx.lazyProgramState.noiseDiffuseStack.failed || ctx.lazyProgramState.noiseDiffuseStack.fallback);
    const noiseDiffuseStackReady = !noiseDiffuseStackRequested
      || requestLazyProgram(ctx, 'noiseDiffuseStack');
    const noiseStackFallbackRequested = !imageGradientProtected
      && (renderPlan.programs.noiseStack || noiseDiffuseStackFailed);
    let noiseStackReady = imageGradientProtected || !noiseStackFallbackRequested || (
      stackCoreReady && requestNoiseStackProgram(ctx, renderPlan.fallbacks.noiseStack)
    );
    const noiseDiffuseStackUsable = noiseDiffuseStackReady && !noiseDiffuseStackFailed;
    const noiseDiffuseCompositionReady = !noiseDiffuseStackRequested
      || noiseDiffuseStackUsable
      || (noiseDiffuseStackFailed && noiseStackReady);
    const glassV2Ready = imageGradientProtected || glassIdentity || !renderPlan.programs.glassV2 || (
      stackCoreReady && noiseStackReady && requestGlassProgram(ctx, getGlassProgramKey(postprocess.glassSurfaceType), renderPlan.fallbacks.glassV2)
    );
    const glassTileReady = imageGradientProtected || glassTileIdentity || !renderPlan.programs.glassTile || (
      stackCoreReady && noiseStackReady && requestGlassProgram(ctx, 'glassTile', renderPlan.fallbacks.glassTile)
    );
    const normalReady = !normalRequested || (
      requestLazyProgram(ctx, 'normalMap') &&
      (!normalNeedsBlur || requestLazyProgram(ctx, 'blur'))
    );
    const stretchReady = imageGradientProtected || !renderPlan.programs.stretch || requestLazyProgram(ctx, 'stretch');
    const seamlessReady = !seamlessRequested || requestLazyProgram(ctx, 'seamless');
    const textureReady = !textureRequested || requestLazyProgram(ctx, 'texture');
    const iceReady = !iceRequested || requestLazyProgram(ctx, 'ice');
    const distortChromaReady = !distortChromaRequested || (
      requestLazyProgram(ctx, 'distortChroma') &&
      (!renderPlan.distortChromaNeedsBlur || requestLazyProgram(ctx, 'blur'))
    );
    const prismReady = !prismRequested || (
      requestLazyProgram(ctx, 'prism') &&
      requestLazyProgram(ctx, 'prismComposite') &&
      (!prismNeedsBlur || requestLazyProgram(ctx, 'blur'))
    );
    const particlesReady = !particlesRequested || requestLazyProgram(ctx, 'particles');

    // Lazy programs compile asynchronously. Keep a usable base frame until every
    // requested V2 stage is available instead of presenting a partial stack.
    if (!generatorReady || !stackCoreReady || !noiseDiffuseCompositionReady || !normalReady || !stretchReady || !prismReady || !particlesReady || !seamlessReady || !textureReady || !iceReady || !distortChromaReady || !flowProgramsReady || (datamoshRequested && !datamoshActive) || threeDPending) {
      // Cloth is a Base generator and does not depend on the stack programs:
      // present the cloth frame even while they compile.
      const clothReady = clothGradient?.enabled
        ? renderClothIntoGradTexture(ctx, gradient, clothGradient, clothTime, vpW, vpH, tile, clothLoopPeriod)
        : false;
      if (clothReady) {
        presentClothGradTextureToScreen(ctx, gradient, width, height, vpW, vpH, tileOx, tileOy);
        return;
      }
      // Keep rendering the current base state while programs compile so
      // anchor and parameter edits remain visible instead of freezing the
      // first frame that happened to be presented.
      setUniform1i(gl, uniforms.u_diffuseEnabled, diffuseLayerEnabled ? 1 : 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      drawArrays(ctx, 'Base', gl.TRIANGLES, 0, 6);
      ctx.hasPresentedFrame = true;
      return;
    }

    // V2 keeps several full-size intermediate textures. Limit direct preview
    // allocations; high-resolution export continues through the tile path.
    if (vpW * vpH > 16_777_216) {
      console.error('[WebGL render] V2 viewport exceeds the 16M-pixel FBO safety budget. Use tiled export or reduce preview resolution.');
      const clothReady = clothGradient?.enabled
        ? renderClothIntoGradTexture(ctx, gradient, clothGradient, clothTime, vpW, vpH, tile, clothLoopPeriod)
        : false;
      if (clothReady) {
        presentClothGradTextureToScreen(ctx, gradient, width, height, vpW, vpH, tileOx, tileOy);
        return;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      drawArrays(ctx, 'Base', gl.TRIANGLES, 0, 6);
      return;
    }
    const targets = flowActive && renderPlan.framebufferAllocationMode === 'direct'
      ? CORE_RENDER_TARGETS
      : renderPlan.framebufferTargets;
    ensureRenderTargets(ctx, targets, vpW, vpH);

    // Base -> Surface. When the analytic prefix is enabled, the Generator
    // evaluates its consumed Noise/Diffuse layers here once; otherwise the
    // Bootstrap/Base result is the input for the existing texture stack.
    let clothRenderSuccess = false;
    if (clothGradient?.enabled) {
      clothRenderSuccess = renderClothIntoGradTexture(ctx, gradient, clothGradient, clothTime, vpW, vpH, tile, clothLoopPeriod);
    }

    if (!clothRenderSuccess) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.gradFbo);
      drawArrays(ctx, 'Base', gl.TRIANGLES, 0, 6);
    }
    let currentTexture: WebGLTexture = ctx.gradTexture;

    if (normalRequested && ctx.normalMapProgram) {
      gl.useProgram(ctx.normalMapProgram);
      gl.viewport(0, 0, vpW, vpH);
      gl.uniform2f(ctx.normalMapUniforms.u_resolution, vpW, vpH);
      gl.uniform1f(ctx.normalMapUniforms.u_normalMapStrength, normalMap.strength);
      gl.uniform1f(ctx.normalMapUniforms.u_normalMapAngle, (normalMap.angle * Math.PI) / 180);
      gl.uniform1f(ctx.normalMapUniforms.u_normalMapBevelSize, normalMap.bevelSize);
      setUniform1i(gl, ctx.normalMapUniforms.u_normalMapInvert, normalMap.invert ? 1 : 0);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, ctx.gradTexture);
      setUniform1i(gl, ctx.normalMapUniforms.u_gradientTex, 2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.normalFbo);
      drawArrays(ctx, 'Normal', gl.TRIANGLES, 0, 6);
      currentTexture = ctx.normalTexture;

      if (normalNeedsBlur && ctx.blurProgram) {
        const sigma = normalMap.blur;
        gl.useProgram(ctx.blurProgram);
        gl.uniform2f(ctx.blurUniforms.u_resolution, vpW, vpH);
        gl.uniform1f(ctx.blurUniforms.u_blurSigma, sigma);
        setUniform1i(gl, ctx.blurUniforms.u_blurRadius, Math.min(Math.ceil(sigma * 3), 32));
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, ctx.normalTexture);
        setUniform1i(gl, ctx.blurUniforms.u_tex, 2);
        gl.uniform2f(ctx.blurUniforms.u_blurDir, 1, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.hBlurFbo);
        drawArrays(ctx, 'Normal Blur', gl.TRIANGLES, 0, 6);
        gl.bindTexture(gl.TEXTURE_2D, ctx.hBlurTexture);
        gl.uniform2f(ctx.blurUniforms.u_blurDir, 0, 1);
        gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.gradFbo);
        drawArrays(ctx, 'Normal Blur', gl.TRIANGLES, 0, 6);
        currentTexture = ctx.gradTexture;
      }
    }

    const v2Postprocess: PostprocessConfig = {
      ...postprocess,
      diffuseEnabled: diffuseLayerEnabled,
      diffuseMode: diffuse.mode,
      diffuseScatter: diffuse.scatter,
      diffuseGrain: diffuse.grain,
      diffuseSeed: diffuse.seed,
      diffuseDitherThreshold: diffuse.ditherThreshold,
      diffuseGrainPattern: diffuse.grainPattern,
      diffuseColorPick: diffuse.colorPick,
      diffuseLinkContrast: diffuse.linkContrast,
      diffuseAdaptiveEnabled: diffuse.adaptiveEnabled,
      diffuseLuminanceBezier: diffuse.luminanceBezier,
      diffuseAdaptiveChannel: diffuse.adaptiveChannel,
      diffuseGrainAdaptiveEnabled: diffuse.grainAdaptiveEnabled,
      diffuseGrainAdaptiveAmount: diffuse.grainAdaptiveAmount,
      diffuseGrainBezier: diffuse.grainBezier,
      diffuseHalftoneShape: diffuse.halftoneShape,
      diffuseHalftoneSize: diffuse.halftoneSize,
      diffuseAsciiCharset: diffuse.asciiCharset,
      diffuseAsciiFont: diffuse.asciiFont,
      diffuseAsciiFontSize: diffuse.asciiFontSize,
      diffuseAsciiRotation: diffuse.asciiRotation,
      diffuseBackgroundColor: diffuse.backgroundColor,
    };
    // In V2, Noise is an explicit stack layer. Other effects may reuse the
    // noise material parameters internally, but must not apply the Noise UV
    // transform implicitly or the visible result would depend on hidden order.
    const disabledStackNoise = noiseDistortion.enabled
      ? { ...noiseDistortion, enabled: false }
      : noiseDistortion;
    let presentedToScreen = false;
    // Set when the Noise pass also evaluated a later Diffuse layer.
    let composedDiffuseLayerIndex: number | null = null;
    for (let layerIndex = 0; layerIndex < mainLayerEntries.length; layerIndex++) {
      const { layer, index: planLayerIndex } = mainLayerEntries[layerIndex];
      if (planLayerIndex === composedDiffuseLayerIndex) continue;
      const composedDiffuseIndex = renderPlan.noiseDiffuseComposition.diffuseLayerIndex;
      const useNoiseDiffusePair = renderPlan.programs.noiseDiffuseStack
        && noiseDiffuseStackUsable
        && planLayerIndex === renderPlan.noiseDiffuseComposition.noiseLayerIndex
        && mainLayerEntries.some(entry => entry.index === composedDiffuseIndex);
      if (useNoiseDiffusePair) {
        const canPresentNoiseDiffuseDirectly = mainLayerEntries
          .slice(layerIndex + 1)
          .every(entry => entry.index === composedDiffuseIndex)
          && !prismRequested
          && !flowActive
          && !seamlessRequested
          && !particlesRequested
          && !datamoshActive;
        const target = canPresentNoiseDiffuseDirectly ? null : choosePostprocessTarget(ctx, currentTexture);
        const layerNoise = { ...noiseDistortion, enabled: true };
        const passRendered = drawPostprocessPass(
          ctx, currentTexture, gradient, layerNoise, v2Postprocess, 'noise',
          vpW, vpH, width, height, tileOx, tileOy, time, noiseLoopPeriod,
          animationSpeed, true,
          {
            targetFramebuffer: target?.fbo ?? null,
            slitScan,
            animDirectionDegrees: animDirection,
            slitAnimTimeOverride,
            useV2Programs: true,
            useNoiseDiffuseStack: true,
          },
        );
        if (passRendered) {
          if (canPresentNoiseDiffuseDirectly) {
            presentedToScreen = true;
          } else {
            currentTexture = target!.texture;
          }
          // The combined pass consumed both logical layers. Layers between
          // them process the composed result, so Diffuse is skipped later.
          composedDiffuseLayerIndex = composedDiffuseIndex;
          continue;
        }
        // A successful compile does not guarantee that every driver accepts
        // the draw. Keep both logical layers visible by switching to the
        // existing standalone Noise/general fallback before continuing.
        markNoiseDiffuseStackFallback(ctx);
        noiseStackReady = requestPlanFallbackProgram(
          ctx,
          renderPlan.fallbacks.noiseDiffuseStack,
          renderPlan.fallbacks.noiseStack,
        );
        if (!noiseStackReady) break;
      }
      // Noise has its own heavy shader. Keep rendering the remaining V2
      // layers while that program compiles (or if this driver rejects it),
      // rather than pinning Slit/Distort/etc. to the Base-only fallback.
      if (layer.kind === 'noise' && !noiseStackReady) continue;
      if (layer.kind === 'glass' && (glassIdentity || !glassV2Ready)) continue;
      if (layer.kind === 'glassTile' && (glassTileIdentity || !glassTileReady)) continue;
      if (layer.kind === 'datamosh') {
        // Datamosh renders into its own ping-pong history target, which the
        // following layer samples directly. Tiles skip it (no full frame).
        if (!datamoshActive) continue;
        const moshedTexture = drawDatamoshPass(ctx, currentTexture, datamosh, datamoshFrame, vpW, vpH);
        if (moshedTexture) currentTexture = moshedTexture;
        continue;
      }
      if (layer.kind === 'distortChroma') {
        // Distort Chroma has its own program; if it is unavailable the layer is skipped.
        const target = choosePostprocessTarget(ctx, currentTexture);
        if (drawDistortChromaPass(
          ctx, currentTexture, distortChroma, distortChromaImageSource,
          vpW, vpH, width, height, tileOx, tileOy, target.fbo,
        )) {
          currentTexture = target.texture;
        }
        continue;
      }
      if (layer.kind === 'ice') {
        if (!iceRequested) continue;
        const target = choosePostprocessTarget(ctx, currentTexture);
        if (drawIcePass(
          ctx, currentTexture, ice, materialField, materialPhase, iceLightPhase, iceSurfacePhase,
          vpW, vpH, width, height, tileOx, tileOy, target.fbo,
        )) {
          currentTexture = target.texture;
        }
        continue;
      }
      if (layer.kind === 'texture') {
        // Texture lights whatever the previous layers produced at this position.
        // It uses its own program; if that is unavailable the layer is skipped.
        const target = choosePostprocessTarget(ctx, currentTexture);
        if (drawTexturePass(
          ctx, currentTexture, texture, textureImageSource, textureNormalizedTime,
          vpW, vpH, width, height, tileOx, tileOy, target.fbo,
        )) {
          currentTexture = target.texture;
        }
        continue;
      }
      if (layer.kind === 'cone') {
        // The 3D layer has its own lazily compiled program. If that program
        // failed, leave the layer out instead of freezing the stack.
        if (!threeDActive) continue;
        const target = choosePostprocessTarget(ctx, currentTexture);
        if (drawThreeDPass(ctx, currentTexture, coneView, flowNormalizedTime, vpW, vpH, width, height, tileOx, tileOy, target.fbo)) {
          currentTexture = target.texture;
        }
        continue;
      }
      // A Diffuse immediately before Slit is evaluated in Slit's destination
      // space. This prevents the slit sampler from stretching the already
      // diffused grid into stripes while keeping the layer order visible.
      const deferDiffuseToSlit = layer.kind === 'diffuse'
        && mainLayerEntries[layerIndex + 1]?.layer.kind === 'slit';
      const diffuseAfterSlit = layer.kind === 'slit'
        && mainLayerEntries[layerIndex - 1]?.layer.kind === 'diffuse';
      const target = choosePostprocessTarget(ctx, currentTexture);
      let passRendered = false;
      if (layer.kind === 'stretch') {
        passRendered = drawStretchPass(ctx, currentTexture, stretch, stretchScanOverride ?? 0, stretchScanOverride != null ? stretch.seed + (1 - Math.cos((stretchScanOverride ?? 0) * Math.PI * 2)) * 0.5 : stretch.seed, vpW, vpH, target.fbo);
      } else {
        const layerNoise = layer.kind === 'noise'
          ? { ...noiseDistortion, enabled: true }
          : disabledStackNoise;
        const renderKind = layer.kind === 'glass'
          ? 'glassV2'
          : layer.kind === 'glassTile'
            ? 'glassTile'
            : layer.kind;
        passRendered = drawPostprocessPass(
          ctx, currentTexture, gradient, layerNoise, v2Postprocess, renderKind,
          vpW, vpH, width, height, tileOx, tileOy, time, noiseLoopPeriod,
          animationSpeed,
          (layer.kind === 'diffuse' && !deferDiffuseToSlit) || diffuseAfterSlit,
          {
            targetFramebuffer: target.fbo,
            slitScan,
            animDirectionDegrees: animDirection,
            slitAnimTimeOverride,
            useV2Programs: true,
            diffuseAfterSlit,
          },
        );
      }
      if (passRendered) currentTexture = target.texture;
    }

    // Prism and particles intentionally stay outside the reorderable main
    // stack. Diffuse is applied by its own layer at the requested position.
    if (prismRequested) {
      const target = choosePostprocessTarget(ctx, currentTexture);
      drawPrismPostprocessPass(ctx, currentTexture, gradient, disabledStackNoise, v2Postprocess, vpW, vpH, width, height, tileOx, tileOy, time, noiseLoopPeriod, animationSpeed, false, target.fbo, true);
      currentTexture = target.texture;
    }

    if (flowActive && normalizedFlowGradient) {
      const target = choosePostprocessTarget(ctx, currentTexture);
      if (drawFlowGradientPass(
        ctx,
        currentTexture,
        normalizedFlowGradient,
        flowNormalizedTime,
        flowLoopEnabled,
        vpW,
        vpH,
        width,
        height,
        tileOx,
        tileOy,
        target.fbo,
        flowSessionId,
      )) {
        currentTexture = target.texture;
      }
    }

    // Particles are composited into a texture when Seamless is enabled so the
    // final boundary pass has the same input as tiled CPU export.
    let seamlessSourceTexture = currentTexture;
    if (seamlessRequested && particlesRequested) {
      const particleTarget = choosePostprocessTarget(ctx, currentTexture);
      copyTextureToFramebuffer(ctx, currentTexture, particleTarget.fbo, vpW, vpH);
      drawParticleOverlay(ctx, currentTexture, gradient, postprocess, vpW, vpH, width, height, tileOx, tileOy, particleTime, particleTarget.fbo);
      seamlessSourceTexture = particleTarget.texture;
    }
    if (seamlessRequested) {
      renderSeamlessPass(ctx, seamlessSourceTexture, vpW, vpH, seamless, null);
    }
    if (particlesRequested && !seamlessRequested) {
      drawParticleOverlay(ctx, currentTexture, gradient, postprocess, vpW, vpH, width, height, tileOx, tileOy, particleTime);
    } else if (!seamlessRequested && !presentedToScreen) {
      drawPostprocessPass(
        ctx, currentTexture, gradient, disabledStackNoise, v2Postprocess, 'diffuse',
        vpW, vpH, width, height, tileOx, tileOy, time, noiseLoopPeriod,
        animationSpeed, false, { useV2Programs: true },
      );
    }
    return;
  }

  const normalMapRequested = shouldRenderNormalMap(normalMap.enabled, diffuse.enabled);
  const normalMapNeedsBlur = normalMapRequested && normalMap.blur >= 0.5;
  const normalMapReady = !normalMapRequested || (
    requestLazyProgram(ctx, 'normalMap') &&
    (!normalMapNeedsBlur || requestLazyProgram(ctx, 'blur'))
  );
  const stretchActive = stretch.enabled && requestLazyProgram(ctx, 'stretch');
  const particleRequested = postprocess.enabled && postprocess.effectMode === 'particles';
  const particleActive = particleRequested && requestLazyProgram(ctx, 'particles');
  const postprocessLayers = getActivePostprocessStackLayers(postprocess).filter(layer => (
    (layer.kind !== 'glass' && layer.kind !== 'glassV2' && layer.kind !== 'glassTile')
      || (layer.kind === 'glassTile' ? !isGlassTileOpticallyIdentity(postprocess) : !isGlassOpticallyIdentity(postprocess))
  ));
  const postprocessRequested = postprocess.enabled && postprocessLayers.length > 0;
  const prismPostprocess = postprocessRequested && postprocessLayers.some(layer => layer.kind === 'prism');
  const prismNeedsBlur = prismPostprocess && (postprocess.prismGlowRadius ?? 0) > 0.01;
  const postprocessReady = !postprocessRequested || (
    requestLazyProgram(ctx, 'postprocess') &&
    (!prismPostprocess || (
      requestLazyProgram(ctx, 'prismComposite') &&
      (!prismNeedsBlur || requestLazyProgram(ctx, 'blur'))
    ))
  );
  const normalMapActive = normalMapRequested && normalMapReady;
  const postprocessActive = postprocessRequested && postprocessReady;
  const seamlessReady = !seamlessRequested || requestLazyProgram(ctx, 'seamless');
  const seamlessActive = seamlessRequested && seamlessReady;
  const stretchScan = stretchScanOverride ?? 0;
  const stretchSeed = stretchScanOverride != null
    ? stretch.seed + (1 - Math.cos(stretchScan * Math.PI * 2)) * 0.5
    : stretch.seed;
  if (stretchActive || postprocessActive || particleActive || seamlessActive || flowActive || datamoshActive) {
    ensureRenderTargets(ctx, FULL_RENDER_TARGETS, vpW, vpH);
  }
  let particleSourceTexture: WebGLTexture | null = null;
  let seamlessSourceTexture: WebGLTexture | null = null;
  let flowSourceTexture: WebGLTexture | null = null;
  let legacyCurrentTexture: WebGLTexture = ctx.gradTexture;
  const applyPostprocessStack = (sourceTexture: WebGLTexture, renderWidth: number, renderHeight: number) => {
    const stackTexture = drawPostprocessStackOutput(
      ctx,
      sourceTexture,
      gradient,
      noiseDistortion,
      postprocess,
      renderWidth,
      renderHeight,
      width,
      height,
      tileOx,
      tileOy,
      time,
      noiseLoopPeriod,
      animationSpeed,
      particleActive || seamlessActive || flowActive || datamoshActive,
    );
    if (stackTexture) legacyCurrentTexture = stackTexture;
    if (particleActive) particleSourceTexture = stackTexture ?? sourceTexture;
    if (seamlessActive) seamlessSourceTexture = stackTexture ?? sourceTexture;
    if (flowActive) flowSourceTexture = stackTexture ?? sourceTexture;
  };

  if (normalMapActive) {
    // ノーマルマップ有効時: 3パスレンダリング
    // タイルモードでは FBO サイズを viewport サイズに合わせる（タイル境界に継ぎ目が出る可能性あり）
    const fboW = vpW;
    const fboH = vpH;
    // Pass 1: グラデーションを gradFbo にレンダリング（ノーマル計算のため）
    ensureRenderTargets(ctx, FULL_RENDER_TARGETS, fboW, fboH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.gradFbo);
    drawArrays(ctx, 'Base', gl.TRIANGLES, 0, 6);

    // Pass 2: gradFbo テクスチャからノーマルを計算
    gl.useProgram(ctx.normalMapProgram);
    // u_resolution はノーマルマップのサンプル間隔の基準。タイル時は viewport サイズで OK。
    gl.uniform2f(ctx.normalMapUniforms.u_resolution, fboW, fboH);
    gl.uniform1f(ctx.normalMapUniforms.u_normalMapStrength, normalMap.strength);
    gl.uniform1f(ctx.normalMapUniforms.u_normalMapAngle, (normalMap.angle * Math.PI) / 180);
    gl.uniform1f(ctx.normalMapUniforms.u_normalMapBevelSize, normalMap.bevelSize);
    setUniform1i(gl, ctx.normalMapUniforms.u_normalMapInvert, normalMap.invert ? 1 : 0);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, ctx.gradTexture);
    setUniform1i(gl, ctx.normalMapUniforms.u_gradientTex, 2);

    const usePostBlur = normalMap.blur >= 0.5;
    if (usePostBlur) {
      // ノーマルを normalFbo へ
      gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.normalFbo);
      drawArrays(ctx, 'Normal', gl.TRIANGLES, 0, 6);

      // Pass 3: Gaussian blur（H→V）
      gl.useProgram(ctx.blurProgram);
      const sigma = normalMap.blur;
      const radius = Math.min(Math.ceil(sigma * 3), 32);
      gl.uniform2f(ctx.blurUniforms.u_resolution, fboW, fboH);
      gl.uniform1f(ctx.blurUniforms.u_blurSigma, sigma);
      setUniform1i(gl, ctx.blurUniforms.u_blurRadius, radius);
      gl.bindTexture(gl.TEXTURE_2D, ctx.normalTexture);
      setUniform1i(gl, ctx.blurUniforms.u_tex, 2);
      gl.uniform2f(ctx.blurUniforms.u_blurDir, 1.0, 0.0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.hBlurFbo);
      drawArrays(ctx, 'Normal Blur', gl.TRIANGLES, 0, 6);
      gl.bindTexture(gl.TEXTURE_2D, ctx.hBlurTexture);
      gl.uniform2f(ctx.blurUniforms.u_blurDir, 0.0, 1.0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, (stretchActive || postprocessActive || particleActive || seamlessActive || flowActive || datamoshActive) ? ctx.gradFbo : null);
      drawArrays(ctx, 'Normal Blur', gl.TRIANGLES, 0, 6);
      if (stretchActive) {
        drawStretchPass(ctx, ctx.gradTexture, stretch, stretchScan, stretchSeed, fboW, fboH, (postprocessActive || particleActive || seamlessActive || flowActive || datamoshActive) ? ctx.normalFbo : null);
        if (postprocessActive) applyPostprocessStack(ctx.normalTexture, fboW, fboH);
        else if (particleActive) particleSourceTexture = ctx.normalTexture;
        else if (seamlessActive) seamlessSourceTexture = ctx.normalTexture;
        else if (datamoshActive) legacyCurrentTexture = ctx.normalTexture;
      } else if (postprocessActive) {
        applyPostprocessStack(ctx.gradTexture, fboW, fboH);
      } else if (particleActive) {
        particleSourceTexture = ctx.gradTexture;
      } else if (seamlessActive) {
        seamlessSourceTexture = ctx.gradTexture;
      } else if (datamoshActive) {
        legacyCurrentTexture = ctx.gradTexture;
      }
    } else {
      // ブラーなし: stretch有効時はノーマル結果をテクスチャ化してからポスト処理
      gl.bindFramebuffer(gl.FRAMEBUFFER, (stretchActive || postprocessActive || particleActive || seamlessActive || flowActive || datamoshActive) ? ctx.normalFbo : null);
      drawArrays(ctx, 'Normal', gl.TRIANGLES, 0, 6);
      if (stretchActive) {
        drawStretchPass(ctx, ctx.normalTexture, stretch, stretchScan, stretchSeed, fboW, fboH, (postprocessActive || particleActive || seamlessActive || flowActive || datamoshActive) ? ctx.gradFbo : null);
        if (postprocessActive) applyPostprocessStack(ctx.gradTexture, fboW, fboH);
        else if (particleActive) particleSourceTexture = ctx.gradTexture;
        else if (seamlessActive) seamlessSourceTexture = ctx.gradTexture;
        else if (datamoshActive) legacyCurrentTexture = ctx.gradTexture;
      } else if (postprocessActive) {
        applyPostprocessStack(ctx.normalTexture, fboW, fboH);
      } else if (particleActive) {
        particleSourceTexture = ctx.normalTexture;
      } else if (seamlessActive) {
        seamlessSourceTexture = ctx.normalTexture;
      } else if (datamoshActive) {
        legacyCurrentTexture = ctx.normalTexture;
      }
    }
    if (flowActive && flowSourceTexture == null) {
      flowSourceTexture = stretchActive
        ? (normalMapNeedsBlur ? ctx.normalTexture : ctx.gradTexture)
        : (normalMapNeedsBlur ? ctx.gradTexture : ctx.normalTexture);
    }
  } else {
    // ノーマルマップ無効: stretch有効時は一度FBOへ描いて、その画素を参照する
    gl.bindFramebuffer(gl.FRAMEBUFFER, (stretchActive || postprocessActive || particleActive || seamlessActive || flowActive || datamoshActive) ? ctx.gradFbo : null);
    drawArrays(ctx, 'Base', gl.TRIANGLES, 0, 6);
    if (stretchActive) {
      drawStretchPass(ctx, ctx.gradTexture, stretch, stretchScan, stretchSeed, vpW, vpH, (postprocessActive || particleActive || seamlessActive || flowActive || datamoshActive) ? ctx.normalFbo : null);
      if (postprocessActive) applyPostprocessStack(ctx.normalTexture, vpW, vpH);
      else if (particleActive) particleSourceTexture = ctx.normalTexture;
      else if (seamlessActive) seamlessSourceTexture = ctx.normalTexture;
      else if (datamoshActive) legacyCurrentTexture = ctx.normalTexture;
    } else if (postprocessActive) {
      applyPostprocessStack(ctx.gradTexture, vpW, vpH);
    } else if (particleActive) {
      particleSourceTexture = ctx.gradTexture;
    } else if (seamlessActive) {
      seamlessSourceTexture = ctx.gradTexture;
    } else if (datamoshActive) {
      legacyCurrentTexture = ctx.gradTexture;
    }
    if (flowActive && flowSourceTexture == null) {
      flowSourceTexture = stretchActive ? ctx.normalTexture : ctx.gradTexture;
    }
  }

  if (flowActive && normalizedFlowGradient) {
    const sourceTexture = flowSourceTexture
      ?? seamlessSourceTexture
      ?? particleSourceTexture
      ?? ctx.gradTexture;
    const flowNeedsTexture = particleActive || seamlessActive || datamoshActive;
    const target = flowNeedsTexture ? choosePostprocessTarget(ctx, sourceTexture) : null;
    const rendered = drawFlowGradientPass(
      ctx,
      sourceTexture,
      normalizedFlowGradient,
      flowNormalizedTime,
      flowLoopEnabled,
      vpW,
      vpH,
      width,
      height,
      tileOx,
      tileOy,
      target?.fbo ?? null,
      flowSessionId,
    );
    if (rendered && target) {
      if (particleActive) particleSourceTexture = target.texture;
      if (seamlessActive) seamlessSourceTexture = target.texture;
      if (datamoshActive) legacyCurrentTexture = target.texture;
    }
  }

  if (datamoshActive) {
    // Seamless/Particles track the latest texture in their own slots.
    const datamoshSource = seamlessSourceTexture ?? particleSourceTexture ?? legacyCurrentTexture;
    const moshedTexture = drawDatamoshPass(ctx, datamoshSource, datamosh, datamoshFrame, vpW, vpH);
    if (moshedTexture) {
      legacyCurrentTexture = moshedTexture;
      if (seamlessActive) seamlessSourceTexture = moshedTexture;
      if (particleActive) particleSourceTexture = moshedTexture;
      if (!seamlessActive && !particleActive) {
        copyTextureToFramebuffer(ctx, moshedTexture, null, vpW, vpH);
        ctx.hasPresentedFrame = true;
      }
    }
  }

  if (seamlessActive) {
    let sourceTexture = seamlessSourceTexture ?? particleSourceTexture ?? ctx.gradTexture;
    if (particleActive) {
      const particleTarget = choosePostprocessTarget(ctx, sourceTexture);
      copyTextureToFramebuffer(ctx, sourceTexture, particleTarget.fbo, vpW, vpH);
      drawParticleOverlay(ctx, sourceTexture, gradient, postprocess, vpW, vpH, width, height, tileOx, tileOy, particleTime, particleTarget.fbo);
      sourceTexture = particleTarget.texture;
    }
    renderSeamlessPass(ctx, sourceTexture, vpW, vpH, seamless, null);
  } else if (particleActive) {
    drawParticleOverlay(ctx, particleSourceTexture ?? ctx.gradTexture, gradient, postprocess, vpW, vpH, width, height, tileOx, tileOy, particleTime);
  }
}

export type ShapesPassInput = {
  config: ShapesConfig;
  /** Resolved mask (built-in or custom). Without one the pass is skipped. */
  mask: ShapesMask | null;
  /** Loop phase (Loop Timing applied), shared with the other loop-driven stages. */
  normalizedTime: number;
  /** False when Animation is off: the shape stays fully visible and the stripes stand still. */
  animated: boolean;
  /** Full output size; tiles place the shape in this space. */
  width: number;
  height: number;
  tile?: TileRenderOptions;
};

/** Content box, padded mask extent, and centre of the shape in global bottom-up pixels. */
export function getShapesPlacement(config: ShapesConfig, mask: Pick<ShapesMask, 'aspect' | 'contentScale'>, width: number, height: number) {
  const availableWidth = Math.max(width * config.scale, 1);
  const availableHeight = Math.max(height * config.scale, 1);
  const aspect = mask.aspect > 0 && Number.isFinite(mask.aspect) ? mask.aspect : 1;
  const contentWidth = aspect >= availableWidth / availableHeight ? availableWidth : availableHeight * aspect;
  const contentHeight = aspect >= availableWidth / availableHeight ? availableWidth / aspect : availableHeight;
  // Lengths are relative to the shorter side, so thin shapes such as text
  // strokes get the same inner depth as compact ones.
  const unit = Math.min(contentWidth, contentHeight);
  const shortSide = Math.min(width, height);
  return {
    center: [width / 2 + (config.offsetX * shortSide) / 2, height / 2 - (config.offsetY * shortSide) / 2] as [number, number],
    extent: [contentWidth / mask.contentScale[0], contentHeight / mask.contentScale[1]] as [number, number],
    contentHalf: [contentWidth / 2 / unit, contentHeight / 2 / unit] as [number, number],
    unit,
  };
}

/**
 * SANDBOX Shapes: the final stage. It runs after the whole frame (including
 * Particles and Seamless) has been drawn to the canvas, captures that frame
 * (the Render fill reads its luminance), and redraws the canvas as the
 * shape's luminance field mapped through the Gradient Ramp. Returns false when the
 * stage is off, its program is still compiling, or there is no mask.
 */
export function renderShapesPass(ctx: WebGLContext, input: ShapesPassInput): boolean {
  const config = normalizeShapesConfig(input.config);
  const { mask } = input;
  if (!config.enabled || !mask || ctx.disposed || ctx.gl.isContextLost()) return false;
  if (!requestLazyProgram(ctx, 'shapes') || !ctx.shapesProgram) return false;
  const { gl } = ctx;
  const vpW = Math.min(input.tile ? input.tile.viewport[0] : input.width, gl.drawingBufferWidth);
  const vpH = Math.min(input.tile ? input.tile.viewport[1] : input.height, gl.drawingBufferHeight);
  if (vpW <= 0 || vpH <= 0) return false;
  const uniforms = ctx.shapesUniforms;

  // Capture the finished frame; the pass then overwrites the canvas.
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, ctx.shapesFrameTexture);
  if (ctx.shapesFrameSize[0] !== vpW || ctx.shapesFrameSize[1] !== vpH) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, vpW, vpH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    ctx.shapesFrameSize = [vpW, vpH];
  }
  gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, vpW, vpH);

  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, ctx.shapesMaskTexture);
  if (ctx.shapesMaskKey !== mask.key) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask.canvas);
    // Mip levels are the pre-filtered alpha the blur kernel samples.
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    ctx.shapesMaskKey = mask.key;
  }

  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, ctx.gradientRampTexture);

  const placement = getShapesPlacement(config, mask, input.width, input.height);
  const reveal = evaluateShapesReveal(config, input.normalizedTime, input.animated);
  const degrees = Math.PI / 180;

  gl.useProgram(ctx.shapesProgram);
  gl.viewport(0, 0, vpW, vpH);
  gl.disable(gl.BLEND);
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  setUniform1i(gl, uniforms.u_frameTex, 3);
  setUniform1i(gl, uniforms.u_maskTex, 4);
  setUniform1i(gl, uniforms.u_rampTex, 5);
  gl.uniform2f(uniforms.u_resolution, vpW, vpH);
  gl.uniform2f(uniforms.u_tileOffset, input.tile ? input.tile.offset[0] : 0, input.tile ? input.tile.offset[1] : 0);
  gl.uniform2f(uniforms.u_maskSize, mask.canvas.width, mask.canvas.height);
  gl.uniform2f(uniforms.u_shapeCenter, placement.center[0], placement.center[1]);
  gl.uniform2f(uniforms.u_shapeExtent, placement.extent[0], placement.extent[1]);
  gl.uniform2f(uniforms.u_contentHalf, placement.contentHalf[0], placement.contentHalf[1]);
  gl.uniform1f(uniforms.u_shapeUnit, placement.unit);
  gl.uniform1f(uniforms.u_rotation, config.rotation * degrees);
  gl.uniform1f(uniforms.u_softness, config.softness);
  gl.uniform1f(uniforms.u_innerShadow, config.innerShadow);
  gl.uniform1f(uniforms.u_innerShadowSize, config.innerShadowSize);
  gl.uniform1f(uniforms.u_shadowOffset, config.shadowOffset);
  gl.uniform1f(uniforms.u_lightAngle, config.lightAngle * degrees);
  setUniform1i(gl, uniforms.u_colorMode, SHAPES_COLOR_MODE_INDEX[config.colorMode]);
  setUniform1i(gl, uniforms.u_fillSource, SHAPES_FILL_SOURCE_INDEX[config.fillSource]);
  gl.uniform1f(uniforms.u_fillAmount, config.fillAmount);
  gl.uniform1f(uniforms.u_fillScale, config.fillScale);
  gl.uniform1f(uniforms.u_fillWarp, config.fillWarp);
  gl.uniform1f(uniforms.u_fillAngle, config.fillAngle * degrees);
  gl.uniform1f(uniforms.u_fillPhase, resolveShapesFillPhase(config, input.normalizedTime, input.animated));
  gl.uniform1f(uniforms.u_glowRadius, config.glowRadius);
  gl.uniform1f(uniforms.u_glowIntensity, config.glowIntensity);
  gl.uniform1f(uniforms.u_contrast, config.contrast);
  gl.uniform1f(uniforms.u_grain, config.grain);
  setUniform1i(gl, uniforms.u_transparentBackground, config.transparentBackground ? 1 : 0);
  gl.uniform1f(uniforms.u_revealOpacity, reveal.opacity);
  gl.uniform1f(uniforms.u_revealGlowScale, reveal.glowScale);
  // The wipe travels in the fill direction.
  gl.uniform1f(uniforms.u_wipeAngle, config.fillAngle * degrees);
  gl.uniform2f(uniforms.u_wipeRange, reveal.wipeStart, reveal.wipeEnd);
  gl.uniform1f(uniforms.u_wipeSoftness, SHAPES_WIPE_SOFTNESS);
  drawArrays(ctx, 'Shapes', gl.TRIANGLES, 0, 6);
  return true;
}
