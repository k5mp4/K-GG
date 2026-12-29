// Phase 2 で実装。Phase 1 では型定義のみ。
export type PhasorDirectionMode = 'directional' | 'radial' | 'swirl';
export type VoronoiDistanceMetric = 'euclidean' | 'manhattan' | 'chebyshev' | 'minkowski';
export type VoronoiFeature = 'f1' | 'f2' | 'distance_to_edge';

export type NoiseDistortionConfig = {
  enabled: boolean;
  type: 'simplex' | 'fbm' | 'voronoi' | 'curl' | 'fast_curl' | 'domain_warp_anim' | 'seamless' | 'ridged_fbm' | 'ae_fractal' | 'caustics' | 'phasor' | 'perlin' | 'chladni' | import('../lib/surfacePatterns').SurfacePatternType;
  amount: number;
  scale: number;
  octaves: number;
  evolution: number;
  speed: number;
  curlSteps: number;     // 1–8: curl 多段階アドベクションのステップ数
  curlSpeed: number;     // Legacy Curlの時間進行速度 / Fast Curlの流れ強度
  curlEps: number;       // curl 数値微分幅 (0.001-0.1)
  curlSeed: number;      // curl 乱数シード (0-100)
  noiseSeed: number;     // 汎用乱数シード (0-100) curl 以外の全ノイズタイプに適用
  noiseLoopMode: 'legacy' | 'seamless'; // legacy=従来の直線移動, seamless=終端を始端へブレンド
  noiseLoopBlend: number; // 0.05-1.0: ループ終端補正を分散する周期割合
  // domain_warp_anim 専用パラメータ
  dwRotAngle1: number;   // 回転行列 cos 側
  dwRotAngle2: number;   // 回転行列 sin 側
  dwDist1: number;       // 第1層 (st) アニメ速度
  dwDist2: number;       // 第2層 (r) アニメ速度
  dwDist3: number;       // 第3層 (s) アニメ速度
  dwInitVal: number;     // 最終 fbm 呼び出し時の s 乗数
  dwInitAmp: number;     // q/r/s 乗数 (ワープ強度)
  dwDriftAngle: number;  // アニメーションドリフト方向 (度, 0–360)
  seamlessType: 'simplex' | 'fbm' | 'curl';
  seamlessAnimation: 'drift' | 'radial';
  seamlessTwist: number; // 渦巻きの強さ
  // Voronoi 専用パラメータ
  voronoiDistMetric: VoronoiDistanceMetric;
  voronoiRandomness: number;    // 0.0–1.0: 特徴点のランダム性（0=規則格子, 1=完全ランダム）
  voronoiFeature: VoronoiFeature; // 出力する特徴量
  voronoiMinkowskiExp: number;  // 0.5–8.0: Minkowski 指数
  // Ridged fBm 専用パラメータ
  ridgeSharpness: number;    // 0.5–6.0: 稜線の鋭さ（大きいほど細く明るい筋に）
  ridgeGain: number;         // 0.0–4.0: カスケードゲイン（明るい稜線が次オクターブを強調）
  ridgeLacunarity: number;   // 1.1–4.0: 周波数倍率（大→各オクターブが独立, 小→重畳して複雑に）
  ridgePersistence: number;  // 0.1–1.0: 振幅倍率（大→高周波が支配的で複雑, 小→低周波が支配的）
  ridgeOffset: number;       // 0.0–2.0: 稜線位置オフセット（1.0=ゼロ交差, <1=収縮, >1=太く）
  ridgeWarp: number;         // 0.0–4.0: ドメインワープ量（simplex格子の規則性を破壊してランダムに）
  // Perlin 3D 専用パラメータ (XY=画面, Z=時間。Material Maker Folded FBM → Invert → Tonality / AEにじみ相当)
  perlinRoughness: number;   // 0.0–1.0: 主レイヤーのオクターブ振幅倍率（小→なめらか, 大→細い線が増える）
  perlinSharpness: number;   // 1.0–8.0: Tonality相当のカーブ強度（大→暗部が広く光の筋が細い）
  perlinLayerMix: number;    // 0.0–1.0: 2枚目レイヤーのLighten不透明度（淡い副次的な筋）
  perlinAngle: number;       // 0–360°: UVを押し出す方向
  perlinDimension: '3d' | '4d'; // 3d=XY+時間Z, 4d=XY+時間を円周ZW（Loop Periodで完全に一周するシームレスループ）
  perlinLoopWobble: number;  // 0.0–1.0: 4D Loop軌道のうねり（0=真円, 大→場所ごとに位相がずれ速度・半径・位置が揺らぐ）
  // AE Fractal Noise 専用パラメータ
  aeFractalType: 'basic' | 'turbulent'; // basic=標準fbm, turbulent=abs()で全値正化
  aeSubInfluence: number;    // 0.01–1.0: オクターブ振幅倍率 (AE: Sub Influence)
  aeSubScaling: number;      // 1.01–4.0: 周波数倍率 (AE: Sub Scaling)
  aeSubRotation: number;     // 0–360°: オクターブごとの累積回転 (AE: Sub Rotation) ← 核心
  aeContrast: number;        // 0.5–4.0: 出力コントラスト (AE: Contrast)
  aeBrightness: number;      // -1.0–1.0: 出力明度オフセット (AE: Brightness)
  // Caustics Noise 専用パラメータ
  causticsDepth: number;       // 0.05–3.0: 仮想的な水深と集光構造の強さ
  causticsRefraction: number;  // 保存互換用。Causticsでは常に1.0
  causticsSharpness: number;   // 0.5–8.0: 集光線の細さ
  causticsComplexity: number;  // 2–8: 波面成分数
  causticsWaveSpread: number;  // 0.0–1.0: 波方向と接線方向の分散
  causticsBoundaryWidth: number; // 0.05–1.0: 境界線から変位を広げる距離
  // Phasor Lines Noise 専用パラメータ
  phasorFrequency: number;       // 0.5–20.0: カーネル内部の縞密度
  phasorBandwidth: number;       // 0.1–2.0: 局所カーネルの幅
  phasorDirection: number;       // 0–360°: 基本方向
  phasorDirectionSpread: number; // 0.0–1.0: カーネル方向の分散
  phasorSharpness: number;       // 0.5–10.0: 線の細さ
  phasorWarpStrength: number;    // 0.0–1.0: Phasor固有の変位強度
  phasorTangentMix: number;      // 0.0–1.0: 法線から接線への混合
  phasorKernelDensity: number;   // 0.25–2.0: カーネルの重なり密度
  phasorDirectionMode: PhasorDirectionMode;
  // Chladni Noise 専用パラメータ (Seed/Complexityから決まる2〜4個のPatternをLoop Periodで循環モーフィング)
  chladniPatternCount: number;   // 2–4: 1ループで巡るPattern数
  chladniComplexity: number;     // 1–8: 生成する (m, n) モードの上限（大→細かく複雑）
  chladniLineWidth: number;      // 0.01–1.0: 節線周辺の影響範囲（節線間隔に対する比）
  chladniSharpness: number;      // 0.5–8.0: 節線から離れたときの減衰の急峻さ
  chladniWarpStrength: number;   // 0.0–1.0: Chladni勾配による内部変位場の強さ
  chladniRotation: number;       // 0–360°: Pattern全体の回転
  chladniMode: ChladniMode;      // warp=節線に沿った勾配変位, map=field高さでグラデーションをマッピング
  chladniMapProfile: ChladniMapProfile; // map時の高さ: signed=±の凹凸, folded=|F|（節線が谷）
  chladniMapAngle: number;       // 0–360°: map時にUVを押し出す方向
  chladniModeMix: number;        // -1.0–1.0: 2項の結合係数（1=差, -1=和, 0=単一定在波）
  chladniEdge: number;           // 0.0–1.0: 板の端条件（0=自由端cos, 1=固定端sin）
  chladniDetune: number;         // 0.0–1.0: Seed由来の非整数モードずれ
  // 面の模様: 座標をずらす代わりに、Rampの位置を直接選ぶ。設定はタイプと同じ名前のfieldへ入れる
  flowLines?: import('../lib/flowLines').FlowLinesConfig;
  agate?: import('../lib/agate').AgateConfig;
  strata?: import('../lib/strata').StrataConfig;
  reactionDiffusion?: import('../lib/reactionDiffusion').ReactionDiffusionConfig;
  interference?: import('../lib/interference').InterferenceConfig;
  folds?: import('../lib/folds').FoldsConfig;
  veil?: import('../lib/veil').VeilConfig;
  scales?: import('../lib/scales').ScalesConfig;
  quasicrystal?: import('../lib/quasicrystal').QuasicrystalConfig;
  misregistration?: import('../lib/misregistration').MisregistrationConfig;
  thinFilm?: import('../lib/thinFilm').ThinFilmConfig;
};

export type ChladniMode = 'warp' | 'map';
export type ChladniMapProfile = 'signed' | 'folded';

export type DiffuseDitherMode = 'pattern_dither';
export type DiffuseMode = 'block' | 'smooth' | 'dither' | 'halftone' | 'ascii' | 'legacy';
export type DiffuseHalftoneShape = 'circle' | 'square';
/**
 * How Block/Smooth Diffuse relates to an enabled Noise layer.
 * noiseLinked: composed at the Noise position as I(N(x) + D(x)).
 * uniform: applied at its own stack position as a uniform screen-space scatter.
 */
export type DiffuseApplyMode = 'noiseLinked' | 'uniform';
export const DIFFUSE_APPLY_MODES = ['noiseLinked', 'uniform'] as const satisfies readonly DiffuseApplyMode[];

export function normalizeDiffuseApplyMode(value: unknown): DiffuseApplyMode {
  return value === 'uniform' ? value : 'noiseLinked';
}

/** Block/Smooth only. classic: uniform hash. blueNoise: normal distribution without clumps. shards: irregular pieces that move together. */
export type DiffuseGrainPattern = 'classic' | 'blueNoise' | 'shards';
export const DIFFUSE_GRAIN_PATTERNS = ['classic', 'blueNoise', 'shards'] as const satisfies readonly DiffuseGrainPattern[];

export function normalizeDiffuseGrainPattern(value: unknown): DiffuseGrainPattern {
  return DIFFUSE_GRAIN_PATTERNS.find(pattern => pattern === value) ?? 'classic';
}

/**
 * Block/Smooth only: how each pixel turns scattered positions into one color.
 * single: the color at one scattered position.
 * similar: the closest color to the original among five scattered positions.
 * average: the mean of four scattered positions at growing distances.
 * beforeColor: the gradient's ramp position is shaken instead of the picture.
 * misregister: red, green, and blue each take their own scattered and shifted position.
 */
export type DiffuseColorPick = 'single' | 'similar' | 'average' | 'beforeColor' | 'misregister';
export const DIFFUSE_COLOR_PICKS = ['single', 'similar', 'average', 'beforeColor', 'misregister'] as const satisfies readonly DiffuseColorPick[];

export function normalizeDiffuseColorPick(value: unknown): DiffuseColorPick {
  return DIFFUSE_COLOR_PICKS.find(pick => pick === value) ?? 'single';
}

/** The pick that is drawn: the modes other than Block/Smooth always take one color. */
export function getEffectiveDiffuseColorPick(
  diffuse: { mode?: DiffuseMode; colorPick?: DiffuseColorPick } | undefined,
): DiffuseColorPick {
  if (!diffuse || (diffuse.mode !== 'block' && diffuse.mode !== 'smooth')) return 'single';
  return normalizeDiffuseColorPick(diffuse.colorPick);
}
export type DiffuseAdaptiveChannel = 'luminance' | 'hue' | 'saturation';
export const DEFAULT_DIFFUSE_ASCII_CHARSET = ' .:-=+*#%@';
export const DEFAULT_DIFFUSE_BACKGROUND_COLOR = '#000000';

export type DiffuseCurvePoint = {
  x: number;
  y: number;
};

export type DiffuseBezierValue = [number, number, number, number];

export type DiffuseConfig = {
  enabled: boolean;
  mode: DiffuseMode; // block=矩形ノイズ, smooth=有機的ドットノイズ, dither=ディザパターン, halftone=網点, ascii=文字組版, legacy=旧Stipple
  ditherMode: DiffuseDitherMode;
  /** Block/Smooth only. Missing values in older presets mean `noiseLinked`. */
  applyMode?: DiffuseApplyMode;
  /** Block/Smooth only. Missing values in older presets mean `classic`. */
  grainPattern?: DiffuseGrainPattern;
  /** Block/Smooth only. Missing values in older presets mean `single`. */
  colorPick?: DiffuseColorPick;
  linkContrast?: number; // -1–1  Noise Linkedの強弱（0=従来と同じ、-1=均一寄り、1=差を強調）
  scatter: number;  // 0–300  ピクセル単位の最大変位量
  grain: number;    // 0.01–5 グレインサイズ（px単位）
  seed: number;     // 0–99   ハッシュシード
  seedAnimEnabled?: boolean; // true=描画フレームごとに seed を進める
  ditherThreshold: number; // 0–1 ディザのしきい値バイアス（0.5=標準）
  halftoneShape: DiffuseHalftoneShape;
  halftoneSize: number; // 0.05–1.0 セル内の形状占有率
  asciiCharset: string; // 濃度の低い順に割り当てる文字セット
  asciiFont: string; // ASCIIグリフアトラスのフォント指定（CSS font-family）
  asciiFontSize: number; // ASCIIグリフアトラスのフォントサイズ（px）
  asciiRotation: number; // ASCIIグリフの回転角（度、0–360）
  backgroundColor: string; // Halftone / ASCII の空白部分の背景色
  adaptiveEnabled?: boolean;
  adaptiveChannel: DiffuseAdaptiveChannel;
  luminanceBezier: DiffuseBezierValue;
  grainAdaptiveEnabled?: boolean;
  grainAdaptiveAmount: number; // 0–1 粒度Bezierの影響量
  grainBezier: DiffuseBezierValue;
  /** @deprecated Legacy preset input only. New presets must omit this field. */
  luminanceCurve?: DiffuseCurvePoint[];
};

export type SlitScanConfig = {
  enabled: boolean;
  mode: 'linear' | 'circular' | 'polygon' | 'wave'; // wave=波形UVワープ
  angle: number;      // 0–360 deg, スリット方向 / wave 方向
  waveType: 'sine' | 'sawtooth' | 'semicircle';
  waveHeight: number; // px, wave モードの変位量
  polygonSides: number; // 3–32, polygon モードの頂点数
  slitWidth: number;  // 1–200 px, 平均スリット幅
  offset: number;       // 0–1.0, スリットごとの最大オフセット
  offsetSpeed: number;        // アニメーション速度 (0=静止, 正=順方向, 負=逆方向)
  animEnabled: boolean;       // スリットスキャン独自アニメーションの有効/無効
  animMode: 'off' | 'unidirectional' | 'pingpong'; // off=スリットごとの変化なし, unidirectional=一方向(fract), pingpong=往復(sin)
  variance: number;   // 0–1, 幅のランダム変化量
  seed: number;       // 0–99, ランダムシード
  slitPhase: number;       // スリット帯域の位置オフセット（px）
  selectedSlitIdx: number; // 選択中スリットのインデックス（-1=なし、UI ハイライト用）
  slitDeltas: Record<number, number>; // スリットごとの幅オフセット（px）。slit index → delta
  pixelPerfect: boolean;   // true=スリット位置・幅・移動量をキャンバス1px単位に丸める
  offsetAngle: number;     // 0–360 deg, スリットオフセット方向（スリット角度からの相対角度）
  /**
   * Linear の各帯を、帯方向に有限長のバーとして扱い、その端を角丸／面取りにする。
   * start=帯方向の小さい側のみ角丸（反対側はキャンバス端まで）、end=大きい側のみ、both=両端が角丸の浮いたバー、
   * random=帯ごとに start/end を無作為に選ぶ。Linear 以外では無効。旧Presetでは省略され none 扱い。
   */
  edgeSide?: SlitEdgeSide;
  edgeShape?: SlitEdgeShape;      // round=円弧, bevel=45度の面取り
  edgeSize?: number;              // 0–250 px, 角の半径／面取り幅（帯幅の半分で頭打ち）
  edgeLength?: number;            // 0.05–1, バー長（キャンバスの帯方向の長さに対する比）
  edgeLengthVariance?: number;    // 0–1, 帯ごとのバー長のばらつき
  edgeSpeedVariance?: number;     // 0–1, 帯ごとにバーが流れる速度のばらつき（0=全帯が同じ速度）
};

export type SlitEdgeSide = 'none' | 'start' | 'end' | 'both' | 'random';
export type SlitEdgeShape = 'round' | 'bevel';

type LegacySlitPhaseMotionFields = {
  phaseAnimEnabled?: unknown;
  phaseSpeed?: unknown;
};

/** Remove the phase-motion fields used by presets before offset-only Slit motion. */
export function stripSlitPhaseMotionFields<T extends object>(value: T): Omit<T, keyof LegacySlitPhaseMotionFields> {
  const legacyValue = value as T & LegacySlitPhaseMotionFields;
  const { phaseAnimEnabled: _phaseAnimEnabled, phaseSpeed: _phaseSpeed, ...withoutPhaseMotion } = legacyValue;
  return withoutPhaseMotion as Omit<T, keyof LegacySlitPhaseMotionFields>;
}

export type StretchConfig = {
  enabled: boolean;
  bandHeight: number;  // 1-600 px, 横方向に引き伸ばす走査ラインの高さ
  bandHeightVariance: number; // 0-1, バンド高さ自体のランダム量
  variation: number;   // 0-1, ラインごとの走査位置ランダム量
  seed: number;        // 0-99, ライン分布のシード
  glowEnabled: boolean; // Stretch 後の発光ポストプロセス
  glowIntensity: number; // 0-3, 発光の加算量
  glowRadius: number;   // 1-80 px, サンプル半径
  glowThreshold: number; // 0-1, 発光対象の明度しきい値
  glowTint: string;      // #RRGGBB, 発光色
};

export type NormalMapConfig = {
  enabled: boolean;
  strength: number;  // 0.1–10.0  バンプの強さ
  blur: number;      // 0.5–100.0  ブラー半径（ピクセル）: 大きいほど高周波成分を除去
  angle: number;     // 0–360  法線マップの回転方向（度）
  bevelSize: number; // 0.1–5.0  エッジ幅（ベベルサイズ）
  invert: boolean;   // true=凹凸反転
};

export type ManualDistortConfig = {
  enabled: boolean;
  mode: 'warp' | 'swirl' | 'spiky';
  brushSize: number;      // px, canvas-space brush radius
  strength: number;       // drag multiplier
  falloff: number;        // influence curve exponent
  showOverlay: boolean;
  mapResolution: number;
  displacement: number[]; // normalized signed XY pairs, length = mapResolution * mapResolution * 2
  smoothMask: number[];   // 0-8 accumulated smoothing passes, length = mapResolution * mapResolution
  smoothStrength: number; // mix amount for local color averaging
  smoothRadius: number;   // px sampling radius for color averaging
  maxDisplacement: number; // max UV displacement represented by +/-1 in the map
};

export type GlassTilePattern = 'square' | 'diamond' | 'hexagon' | 'triangle' | 'brick' | 'faceted';
export type GlassTileEdgeMode = 'clamp' | 'tile' | 'mirror' | 'transparent';
export type GlassSurfaceType = 'organic' | 'ripple' | 'flow' | 'melt' | 'slab' | 'fluted' | 'liquid' | 'sheets' | 'cellophane';
export type PostprocessEffectMode = 'distort' | 'mirror' | 'kaleidoscope' | 'prism' | 'voronoi' | 'glass' | 'glassV2' | 'glassTile' | 'particles';
export type PostprocessMirrorMode = 'horizontal' | 'vertical' | 'quad';
/** UI order of the Kaleidoscope mirroring types. */
export const POSTPROCESS_KALEIDOSCOPE_TYPES = [
  'unfold', 'fold', 'wheel', 'flower', 'starlish', 'flipper', 'tunnel', 'flip', 'flipFlop', 'diaCross', 'triangle',
] as const;
export type PostprocessKaleidoscopeType = typeof POSTPROCESS_KALEIDOSCOPE_TYPES[number];
/** `u_kaleidoscopeType` values. Existing ids stay fixed so saved presets render unchanged. */
export const POSTPROCESS_KALEIDOSCOPE_SHADER_IDS: Record<PostprocessKaleidoscopeType, number> = {
  unfold: 0, flower: 1, starlish: 2, fold: 3, wheel: 4, flip: 5, flipFlop: 6, diaCross: 7, flipper: 8, triangle: 9, tunnel: 10,
};
/** Types that tile the frame with mirror cells instead of polar wedges. */
export const POSTPROCESS_KALEIDOSCOPE_LATTICE_TYPES = ['flip', 'flipFlop', 'diaCross', 'triangle'] as const satisfies readonly PostprocessKaleidoscopeType[];

export function isKaleidoscopeLatticeType(type: PostprocessKaleidoscopeType): boolean {
  return (POSTPROCESS_KALEIDOSCOPE_LATTICE_TYPES as readonly PostprocessKaleidoscopeType[]).includes(type);
}
export type PostprocessParticleBlendMode = 'alpha' | 'add';
export type PostprocessParticleColorOverLifeMode = 'hue' | 'ramp';
export type PostprocessParticleEmitterType = 'field' | 'line' | 'burst' | 'point' | 'perlin3d';
export type PostprocessParticlePerlinMode = 'waves' | 'persistent';
export type PostprocessStackKind = Exclude<PostprocessEffectMode, 'particles'>;
export type PostprocessStackLayer = {
  kind: PostprocessStackKind;
  enabled: boolean;
};

/**
 * Unified Effect Stack V2 の主スタックに含める効果。
 *
 * Surface (Normal)、Prism、Particles は主スタック外の固定段階なので、
 * ここには含めない。
 */
export type EffectStackKind =
  | 'diffuse'
  | 'noise'
  | 'slit'
  | 'stretch'
  | 'distort'
  | 'mirror'
  | 'kaleidoscope'
  | 'voronoi'
  | 'glass'
  | 'glassTile'
  | 'datamosh'
  | 'cone'
  | 'texture'
  | 'distortChroma'
  | 'ice';

export type EffectStackLayer = {
  kind: EffectStackKind;
  enabled: boolean;
};

export type EffectPipelineVersion = 'legacy-v1' | 'stack-v2';

/**
 * 描画経路の選択と Unified Effect Stack V2 の永続状態。
 * V2 では effectStack の enabled が主スタックの有効状態の唯一の一次情報となる。
 */
export type EffectPipelineConfig = {
  version: EffectPipelineVersion;
  effectStack: EffectStackLayer[];
  selectedKind: EffectStackKind;
  prismEnabled: boolean;
  particlesEnabled: boolean;
  /** Fixed SANDBOX Flow Gradient stage. Optional for legacy snapshots. */
  flowGradientEnabled?: boolean;
};

export type PostprocessConfig = ManualDistortConfig & {
  effectMode: PostprocessEffectMode;
  effectStack: PostprocessStackLayer[];
  /** Diffuse parameters mirrored into the V2 postprocess boundary. */
  diffuseGrainPattern?: DiffuseGrainPattern;
  diffuseColorPick?: DiffuseColorPick;
  diffuseLinkContrast?: number;
  diffuseAdaptiveEnabled?: boolean;
  diffuseLuminanceBezier?: DiffuseBezierValue;
  diffuseAdaptiveChannel?: DiffuseAdaptiveChannel;
  diffuseGrainAdaptiveEnabled?: boolean;
  diffuseGrainAdaptiveAmount?: number;
  diffuseGrainBezier?: DiffuseBezierValue;
  diffuseHalftoneShape?: DiffuseHalftoneShape;
  diffuseHalftoneSize?: number;
  diffuseAsciiCharset?: string;
  diffuseAsciiFont?: string;
  diffuseAsciiFontSize?: number;
  diffuseAsciiRotation?: number;
  diffuseBackgroundColor?: string;
  mirrorMode: PostprocessMirrorMode;
  kaleidoscopeType: PostprocessKaleidoscopeType;
  kaleidoscopeSlices: number;
  kaleidoscopeRotation: number;
  kaleidoscopeZoom: number;
  prismCenter: [number, number];
  prismRayCount: number;
  prismLength: number;
  prismLengthRandomness: number;
  prismWidth: number;
  prismRandomness: number;
  prismBlur: number;
  prismIntensity: number;
  prismGlowRadius: number;
  prismChromaticAberration: number;
  prismSeed: number;
  prismInnerRadius: number;
  voronoiScale: number;
  voronoiRandomness: number;
  voronoiDistMetric: VoronoiDistanceMetric;
  voronoiFeature: VoronoiFeature;
  voronoiMinkowskiExp: number;
  voronoiAngle: number;
  voronoiGradientScale: number;
  voronoiEdgeWidth: number;
  voronoiSeed: number;
  glassScale: number;
  glassStretch: number;
  glassRotation: number;
  glassComplexity: number;
  glassWarp: number;
  glassSeed: number;
  glassNoiseInfluence: number;
  glassSurfaceType: GlassSurfaceType;
  glassRippleFrequency: number;
  glassRippleDepth: number;
  glassRippleSpeed: number;
  glassRefraction: number;
  glassIor: number;
  glassChromaticAberration: number;
  glassChromaticSteps: number;
  glassRoughness: number;
  glassHighlight: number;
  glassMix: number;
  glassEvolution: number;
  glassMotion: number;
  glassCycles: number;
  glassLightMotion: number;
  glassCaustics: number;
  glassThickness: number;
  glassIridescence: number;
  glassV2ChromaticHue: number;
  glassV2ChromaticSaturation: number;
  glassV2TransmissionTint: string;
  glassV2HighlightTint: string;
  glassTilePattern: GlassTilePattern;
  glassTileFacetDensity: number;
  glassTileFacetDepth: number;
  glassTileSize: number;
  glassTileBevel: number;
  glassTileSurfaceHeight: number;
  glassTileCurvature: number;
  glassTileRefraction: number;
  glassTileDispersion: number;
  glassTileRoughness: number;
  glassTileDetailScale: number;
  glassTileRotation: number;
  glassTileMix: number;
  glassTileEdgeMode: GlassTileEdgeMode;
  glassTileSeed: number;
  particleCount: number;
  particleEmitterType: PostprocessParticleEmitterType;
  particlePerlinMode: PostprocessParticlePerlinMode;
  particleEmitterPoint: [number, number];
  particleSize: number;
  particleSizeRandomness: number;
  particleLifeCycle: number;
  particleLifeRandom: number;
  particleSizeOverLife: number;
  particleFeather: number;
  particleCore: number;
  particleBrightness: number;
  particleEdgeFade: number;
  particleSpeed: number;
  particleSpread: number;
  particleTurbulence: number;
  particleCurlScale: number;
  particleCurlStrength: number;
  particleCurlSpeed: number;
  particleCurlEvolution: number;
  particleRadialForce: number;
  particleRadialFalloff: number;
  particleDepth: number;
  particleOpacity: number;
  particleColorVariance: number;
  particleColorOverLifeMode: PostprocessParticleColorOverLifeMode;
  particleColorOverLife: number;
  particleDirection: number;
  particleSeed: number;
  particleBlendMode: PostprocessParticleBlendMode;
  diffuseEnabled: boolean;
  diffuseMode: DiffuseConfig['mode'];
  diffuseScatter: number;
  diffuseGrain: number;
  diffuseSeed: number;
  diffuseDitherThreshold: number;
};

export type HistogramConfig = {
  enabled: boolean;
  showRampDistribution: boolean;
  scale: number; // 0.5 - 2.0
};
