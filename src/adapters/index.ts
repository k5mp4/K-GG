import { installAeEffectsService } from '../lib/aeEffectsRuntime';
import { browserAeEffectsService } from './browser/aeEffectsService';
import { browserColorPaletteRepository } from './browser/colorPaletteRepository';
import { browserAfterEffectsService } from './browser/afterEffectsService';
import { browserExportService } from './browser/exportService';
import { browserPresetRepository } from './browser/presetRepository';
import { browserVideoExportService } from './browser/videoExportService';
import { tauriAeEffectsService } from './tauri/aeEffectsService';
import { tauriAfterEffectsService } from './tauri/afterEffectsService';
import { isTauriRuntime, tauriExportService } from './tauri/exportService';
import { tauriPresetRepository } from './tauri/presetRepository';
import { tauriVideoExportService } from './tauri/videoExportService';
import type { AppAdapters } from './types';

export const browserAdapters: AppAdapters = {
  presetRepository: browserPresetRepository,
  colorPaletteRepository: browserColorPaletteRepository,
  exportService: browserExportService,
  videoExportService: browserVideoExportService,
  afterEffectsService: browserAfterEffectsService,
  aeEffectsService: browserAeEffectsService,
};

export const tauriAdapters: AppAdapters = {
  ...browserAdapters,
  presetRepository: tauriPresetRepository,
  exportService: tauriExportService,
  videoExportService: tauriVideoExportService,
  afterEffectsService: tauriAfterEffectsService,
  aeEffectsService: tauriAeEffectsService,
};

export const adapters = isTauriRuntime() ? tauriAdapters : browserAdapters;
installAeEffectsService(adapters.aeEffectsService);

export type {
  AppAdapters,
  AeRuntime,
  AeSaveDirStatus,
  AeStatus,
  AeVideoImportOptions,
  AfterEffectsService,
  ColorPaletteRepository,
  ExportDirectoryHandle,
  ExportStage,
  ExportService,
  Mp4QualityPreset,
  MovCodec,
  NativeVideoArtifact,
  NativeVideoFormat,
  NativeFfmpegStatus,
  PresetRepository,
  VideoExportConfig,
  VideoExportFrameRenderer,
  VideoExportService,
} from './types';
export { GIF_MAX_FILE_MB, MP4_QUALITY_PRESETS } from './types';
