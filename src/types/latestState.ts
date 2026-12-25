import type { AnimationConfig } from './animation';
import type {
  DiffuseConfig,
  EffectPipelineConfig,
  ManualDistortConfig,
  PostprocessConfig,
  NoiseDistortionConfig,
  NormalMapConfig,
  SlitScanConfig,
  StretchConfig,
} from './distortion';
import type { GradientConfig } from './gradient';
import type { ImageGradientConfig } from './imageGradient';
import type { ColorRegionsConfig } from './colorRegions';
import type { ColorRegionAnalysis } from '../lib/colorRegions';
import type { PropertyTrack } from './keyframe';
import type { ClothGradientConfig } from './clothGradient';
import type { ConeViewConfig } from './coneView';
import type { SeamlessConfig } from './seamless';
import type { MaterialFieldConfig } from './materialField';
import type { TextureConfig } from './texture';
import type { DistortChromaConfig } from './distortChroma';
import type { IceConfig } from './ice';
import type { FlowGradientConfig } from './flowGradient';
import type { DatamoshConfig } from './datamosh';
import type { ShapesConfig } from './shapes';
import type { AeEffectsConfig } from './aeEffects';
import type { ShapesMask } from '../lib/shapesLibrary';

export type LatestState = {
  gradient: GradientConfig;
  noiseDistortion: NoiseDistortionConfig;
  diffuse: DiffuseConfig;
  imageGradient: ImageGradientConfig;
  colorRegions?: ColorRegionsConfig;
  slitScan: SlitScanConfig;
  stretch: StretchConfig;
  normalMap: NormalMapConfig;
  clothGradient?: ClothGradientConfig;
  coneView: ConeViewConfig;
  seamless?: SeamlessConfig;
  materialField?: MaterialFieldConfig;
  texture?: TextureConfig;
  distortChroma?: DistortChromaConfig;
  ice?: IceConfig;
  flowGradient?: FlowGradientConfig;
  datamosh?: DatamoshConfig;
  shapes?: ShapesConfig;
  aeEffects?: AeEffectsConfig;
  manualDistort: ManualDistortConfig;
  postprocess: PostprocessConfig;
  effectPipeline: EffectPipelineConfig;
  animation: AnimationConfig;
  keyframeTracks: Record<string, PropertyTrack>;
  width: number;
  height: number;
  animDirection: number;
  sourceImageCanvas?: HTMLCanvasElement | null;
  imageGradientSource?: HTMLCanvasElement | null;
  imageMaskSource?: TexImageSource | null;
  imageMaskEnabled?: boolean;
  /** Session-only height map for the SANDBOX Texture stage; never saved in a Preset. */
  textureImageSource?: HTMLCanvasElement | null;
  /** Session-only Lens image for the Distort Chroma layer; never saved in a Preset. */
  distortChromaImageSource?: HTMLCanvasElement | null;
  /** Session-only rasterized custom SVG for SANDBOX Shapes; never saved in a Preset. */
  shapesCustomMask?: ShapesMask | null;
  /** Session-only source image/SVG for Color Regions; never saved in a Preset. */
  colorRegionsSource?: HTMLCanvasElement | null;
  colorRegionsSourceVersion?: number;
  colorRegionsAnalysis?: ColorRegionAnalysis | null;
  colorRegionsCompareOriginal?: boolean;
};
