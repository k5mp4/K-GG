import { useRef, useState, type DragEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGradientStore } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import { useColorRegionsSourceStore } from '../features/colorRegions/colorRegionsSourceStore';
import {
  computeRegionBoundingBox,
  createSmartRegionGradient,
  evaluateColorMatch,
  fitGradientToBounds,
  generateHarmonyGradientsForRegions,
  loadColorRegionSourceFromFile,
} from '../lib/colorRegions';
import { buildGradientPreviewStyle } from '../lib/gradientPreview';
import { hexToRgb01, rgbToOklab } from '../lib/colorSpace';
import {
  COLOR_REGION_FEATHER_DEFAULT,
  COLOR_REGION_FEATHER_MAX,
  COLOR_REGION_FEATHER_MIN,
  COLOR_REGION_FIT_MODES,
  COLOR_REGION_TOLERANCE_DEFAULT,
  COLOR_REGION_TOLERANCE_MAX,
  COLOR_REGION_TOLERANCE_MIN,
  MAX_COLOR_REGIONS,
  cloneGradientConfig,
  createColorRegion,
  type ColorRegion,
  type ColorRegionBlendMode,
  type ColorRegionFitMode,
} from '../types/colorRegions';
import { Toggle } from './Toggle';
import { CustomSelect } from './CustomSelect';
import { SliderField } from './SliderField';

const BLEND_MODE_OPTIONS: { value: ColorRegionBlendMode; label: string }[] = [
  { value: 'softLight', label: 'Soft Light' },
  { value: 'normal', label: 'Normal' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'hardLight', label: 'Hard Light' },
  { value: 'linearLight', label: 'Linear Light' },
  { value: 'color', label: 'Color' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
];

const FIT_MODE_LABELS: Record<ColorRegionFitMode, string> = {
  contain: 'Contain',
  cover: 'Cover',
  fill: 'Fill',
};

type Props = {
  canvasW: number;
  canvasH: number;
};

export function ColorRegionsPanel({ canvasW, canvasH }: Props) {
  const colorRegions = useGradientStore(state => state.colorRegions);
  const {
    sourceCanvas,
    sourceName,
    analysis,
    compareOriginal,
    setSource,
    clearSource,
    setCompareOriginal,
  } = useColorRegionsSourceStore(useShallow(state => ({
    sourceCanvas: state.sourceCanvas,
    sourceName: state.sourceName,
    analysis: state.analysis,
    compareOriginal: state.compareOriginal,
    setSource: state.setSource,
    clearSource: state.clearSource,
    setCompareOriginal: state.setCompareOriginal,
  })));

  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [harmonyStep, setHarmonyStep] = useState(0);

  const activeRegion = colorRegions.regions.find(r => r.id === colorRegions.activeRegionId) ?? null;

  async function handleLoadFile(file: File) {
    setError(null);
    setLoading(true);
    try {
      const loaded = await loadColorRegionSourceFromFile(file);
      setSource(loaded.canvas, loaded.analysis, loaded.name);
      applicationCommands.setColorRegions({ enabled: true });
    } catch (cause) {
      console.error('ColorRegions source load failed:', cause);
      setError(cause instanceof Error ? cause.message : '画像・SVGの読み込みに失敗しました。');
    } finally {
      setLoading(false);
    }
  }

  async function handleFileInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    await handleLoadFile(file);
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await handleLoadFile(file);
  }

  function findRegionMatchingHex(hex: string): ColorRegion | null {
    const lab = rgbToOklab(hexToRgb01(hex));
    for (let i = colorRegions.regions.length - 1; i >= 0; i -= 1) {
      const region = colorRegions.regions[i];
      if (region.seedColors.includes(hex)) return region;
      const seeds = region.seedColors.map(c => rgbToOklab(hexToRgb01(c)));
      const excludes = region.excludedColors.map(c => rgbToOklab(hexToRgb01(c)));
      if (evaluateColorMatch(lab.L, lab.a, lab.b, seeds, excludes, region.tolerance, region.feather) >= 0.5) {
        return region;
      }
    }
    return null;
  }

  function handleSwatchClick(hex: string, samplePoint: [number, number]) {
    const existing = findRegionMatchingHex(hex);
    if (existing) {
      applicationCommands.selectColorRegion(existing.id);
      return;
    }
    const region = createColorRegion({
      seedColor: hex,
      seedPoint: samplePoint,
      blendMode: 'softLight',
    });
    if (analysis) {
      const bounds = computeRegionBoundingBox(analysis, region, canvasW, canvasH, colorRegions.fitMode);
      region.gradient = createSmartRegionGradient(hex, bounds);
    }
    applicationCommands.upsertColorRegion(region, true);
  }

  function handleAssignAllDominant() {
    if (!analysis || analysis.dominantColors.length === 0) return;
    const nextRegions = [...colorRegions.regions];
    for (const swatch of analysis.dominantColors) {
      if (nextRegions.length >= MAX_COLOR_REGIONS) break;
      const already = nextRegions.some(r => r.seedColors.includes(swatch.hex));
      if (already) continue;
      const region = createColorRegion({
        seedColor: swatch.hex,
        seedPoint: swatch.samplePoint,
        blendMode: 'softLight',
      });
      const bounds = computeRegionBoundingBox(analysis, region, canvasW, canvasH, colorRegions.fitMode);
      region.gradient = createSmartRegionGradient(swatch.hex, bounds);
      nextRegions.push(region);
    }
    const activeId = colorRegions.activeRegionId ?? nextRegions[0]?.id ?? null;
    applicationCommands.setColorRegions({
      enabled: true,
      regions: nextRegions,
      activeRegionId: activeId,
    });
  }

  function handleHarmonyShuffle() {
    if (colorRegions.regions.length === 0) {
      handleAssignAllDominant();
      return;
    }
    const nextStep = harmonyStep + 1;
    setHarmonyStep(nextStep);
    const map = generateHarmonyGradientsForRegions(colorRegions.regions, nextStep);
    const nextRegions = colorRegions.regions.map(region => {
      const grad = map.get(region.id);
      return grad ? { ...region, gradient: grad } : region;
    });
    applicationCommands.setColorRegions({
      regions: nextRegions,
      activeRegionId: colorRegions.activeRegionId ?? nextRegions[0]?.id ?? null,
    });
  }

  function handleFitActiveRegion() {
    if (!activeRegion || !analysis) return;
    const bounds = computeRegionBoundingBox(analysis, activeRegion, canvasW, canvasH, colorRegions.fitMode);
    if (!bounds) return;
    const fitted = fitGradientToBounds(activeRegion.gradient, bounds);
    applicationCommands.updateColorRegion(activeRegion.id, { gradient: fitted });
  }

  function handleDuplicateRegion(region: ColorRegion) {
    if (colorRegions.regions.length >= MAX_COLOR_REGIONS) return;
    const copy = createColorRegion({
      name: `${region.name} copy`,
      seedColor: region.seedColors[0] ?? '#808080',
      seedPoint: region.seedPoint,
      blendMode: region.blendMode,
      opacity: region.opacity,
      tolerance: region.tolerance,
      feather: region.feather,
      contiguous: region.contiguous,
      gradient: cloneGradientConfig(region.gradient),
    });
    copy.seedColors = [...region.seedColors];
    copy.excludedColors = [...region.excludedColors];
    applicationCommands.upsertColorRegion(copy, true);
  }

  function handleClear() {
    clearSource();
    applicationCommands.setColorRegions({ enabled: false, activeRegionId: null });
  }

  return (
    <div
      className={`space-y-3 transition-colors ${dragOver ? 'ring-1 ring-fire bg-fire/5' : ''}`}
      data-color-regions-panel
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { void handleDrop(e); }}
    >
      {/* Top toolbar: enable toggle + load / clear / compare */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Toggle
            variant="switch"
            size="sm"
            checked={colorRegions.enabled}
            ariaLabel="Color Regions"
            onChange={(enabled) => applicationCommands.setColorRegions({ enabled })}
          />
          <span className="text-[10px] font-display uppercase tracking-wider text-deep">
            {colorRegions.enabled ? 'ON' : 'OFF'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {sourceCanvas && (
            <button
              type="button"
              onPointerDown={() => setCompareOriginal(true)}
              onPointerUp={() => setCompareOriginal(false)}
              onPointerLeave={() => setCompareOriginal(false)}
              onPointerCancel={() => setCompareOriginal(false)}
              onBlur={() => setCompareOriginal(false)}
              aria-pressed={compareOriginal}
              title="長押しで元画像と比較"
              className={`px-2 py-0.5 text-[10px] transition-colors ${compareOriginal
                ? 'bg-fire text-k-bg font-semibold'
                : 'bg-cream/10 text-cream hover:bg-cream/20'
              }`}
            >
              元画像
            </button>
          )}
          {sourceCanvas && (
            <button
              type="button"
              onClick={handleClear}
              className="bg-red-900/30 px-2 py-0.5 text-[10px] text-red-400 transition-colors hover:bg-red-900/50 hover:text-red-300"
            >
              削除
            </button>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={loading}
            className="bg-cream/10 px-2 py-0.5 text-[10px] text-cream transition-all hover:bg-cream/20 hover:text-k-text disabled:opacity-50"
          >
            {loading ? 'Loading...' : '画像 / SVG'}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,.svg,image/svg+xml"
            onChange={handleFileInputChange}
            className="hidden"
          />
        </div>
      </div>

      {/* Source status / Drop hint */}
      {sourceCanvas ? (
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className="truncate text-deep" title={sourceName}>{sourceName}</span>
          <span className="shrink-0 font-mono text-tab-inactive">
            {sourceCanvas.width}×{sourceCanvas.height}
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full border border-dashed border-panel-border/80 bg-k-bg/30 px-3 py-3 text-center text-[10px] text-deep transition-colors hover:border-fire/60 hover:text-k-text"
        >
          {colorRegions.enabled && colorRegions.regions.length > 0
            ? '元画像を再読み込みしてください（ドラッグ＆ドロップ可）'
            : '画像やSVGを読み込む（クリックまたはドロップ）'}
        </button>
      )}

      {error && <p className="text-[10px] text-red-400">{error}</p>}

      {/* Fit mode */}
      {sourceCanvas && (
        <div className="grid grid-cols-3 gap-1 border border-panel-border/60 bg-k-bg/40 p-1">
          {COLOR_REGION_FIT_MODES.map(mode => (
            <button
              key={mode}
              type="button"
              onClick={() => applicationCommands.setColorRegions({ fitMode: mode })}
              aria-pressed={colorRegions.fitMode === mode}
              className={`px-2 py-1 text-[10px] font-display uppercase tracking-wider transition-colors ${colorRegions.fitMode === mode
                ? 'bg-cream text-k-bg font-semibold'
                : 'bg-transparent text-deep hover:bg-cream/10 hover:text-k-text'
              }`}
            >
              {FIT_MODE_LABELS[mode]}
            </button>
          ))}
        </div>
      )}

      {/* Auto-extracted dominant color swatches */}
      {analysis && analysis.dominantColors.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-display uppercase tracking-wider text-deep">
              抽出された色域
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAssignAllDominant}
                className="bg-cream/10 px-1.5 py-0.5 text-[9px] text-cream hover:bg-cream/20"
                title="主要な全色域へSoft Lightグラデーションを自動割り当て"
              >
                全色割当
              </button>
              <button
                type="button"
                onClick={handleHarmonyShuffle}
                className="bg-fire/15 px-1.5 py-0.5 text-[9px] text-fire hover:bg-fire/25"
                title="調和するグラデーション配色をシャッフル"
              >
                ハーモニー
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {analysis.dominantColors.map(swatch => {
              const matched = findRegionMatchingHex(swatch.hex);
              const isActive = matched !== null && matched.id === colorRegions.activeRegionId;
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => handleSwatchClick(swatch.hex, swatch.samplePoint)}
                  title={`${swatch.hex} (${Math.round(swatch.share * 100)}%) — クリックで選択/割当`}
                  className={`flex items-center gap-1.5 border px-1.5 py-1 text-[10px] transition-all ${isActive
                    ? 'border-fire bg-fire/15 text-k-text'
                    : matched
                      ? 'border-cream/40 bg-k-surface/80 text-cream hover:border-cream'
                      : 'border-panel-border/70 bg-k-bg/40 text-deep hover:border-cream/50 hover:text-k-text'
                  }`}
                >
                  <span
                    className="h-3 w-3 shrink-0 border border-white/25"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <span className="font-mono text-[9px]">{Math.round(swatch.share * 100)}%</span>
                  {matched && <span className="text-[8px] text-fire">●</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Assigned regions list */}
      {colorRegions.regions.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-display uppercase tracking-wider text-deep">
              割り当て済み ({colorRegions.regions.length}/{MAX_COLOR_REGIONS})
            </span>
            {colorRegions.regions.length > 0 && (
              <button
                type="button"
                onClick={() => applicationCommands.setColorRegions({ regions: [], activeRegionId: null })}
                className="text-[9px] text-tab-inactive hover:text-red-400"
              >
                すべてクリア
              </button>
            )}
          </div>
          <div className="space-y-1">
            {colorRegions.regions.map(region => {
              const isSelected = region.id === colorRegions.activeRegionId;
              const previewStyle = buildGradientPreviewStyle(
                region.gradient.stops,
                region.gradient.opacityStops,
                region.gradient.rampColorMode ?? 'rgb',
                region.gradient.rampInterpolation,
                region.gradient.rampVariable ?? 0,
                region.gradient.rampRepeat ?? 1,
                region.gradient.rampMirror ?? false,
              );
              return (
                <div
                  key={region.id}
                  className={`flex items-center gap-1.5 border px-2 py-1.5 transition-colors ${isSelected
                    ? 'border-fire bg-fire/10'
                    : 'border-panel-border/60 bg-k-bg/40 hover:border-panel-border'
                  }`}
                >
                  <Toggle
                    variant="switch"
                    size="xs"
                    checked={region.enabled}
                    ariaLabel={`${region.name} ${region.enabled ? 'on' : 'off'}`}
                    onChange={(enabled) => applicationCommands.updateColorRegion(region.id, { enabled })}
                  />
                  <button
                    type="button"
                    onClick={() => applicationCommands.selectColorRegion(region.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span className="flex shrink-0 -space-x-1">
                      {region.seedColors.slice(0, 3).map(hex => (
                        <span
                          key={hex}
                          className="h-3.5 w-3.5 border border-white/30"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                    <span
                      className="h-3 flex-1 border border-white/15"
                      style={previewStyle}
                    />
                    <span className="shrink-0 font-mono text-[9px] text-deep">
                      {region.blendMode === 'softLight' ? 'Soft' : region.blendMode}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateRegion(region)}
                    title="複製"
                    className="px-1 text-[10px] text-tab-inactive hover:text-k-text"
                  >
                    ⧉
                  </button>
                  <button
                    type="button"
                    onClick={() => applicationCommands.removeColorRegion(region.id)}
                    title="削除"
                    className="px-1 text-[10px] text-tab-inactive hover:text-red-400"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active region blend & mask controls */}
      {activeRegion && (
        <div className="space-y-2.5 border border-fire/40 bg-k-bg/50 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="h-3 w-3 shrink-0 border border-white/30"
                style={{ backgroundColor: activeRegion.seedColors[0] }}
              />
              <span className="truncate text-[10px] font-semibold text-cream">
                選択中の色域 ({activeRegion.seedColors[0]})
              </span>
            </div>
            {analysis && (
              <button
                type="button"
                onClick={handleFitActiveRegion}
                className="shrink-0 bg-cream/10 px-1.5 py-0.5 text-[9px] text-cream hover:bg-cream/20"
                title="この色域の外接矩形へグラデーションのアンカーを自動フィット"
              >
                範囲にフィット
              </button>
            )}
          </div>

          <p className="text-[9px] leading-relaxed text-deep">
            下の Gradient Ramp とキャンバス上のハンドルがこの色域に連動しています。
          </p>

          <CustomSelect
            label="Blend Mode"
            value={activeRegion.blendMode}
            options={BLEND_MODE_OPTIONS}
            onChange={(blendMode) => applicationCommands.updateColorRegion(activeRegion.id, {
              blendMode: blendMode as ColorRegionBlendMode,
            })}
          />

          <SliderField
            label="Opacity"
            min={0}
            max={1}
            step={0.01}
            defaultValue={1}
            value={activeRegion.opacity}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(opacity) => applicationCommands.updateColorRegion(activeRegion.id, { opacity })}
          />

          <SliderField
            label="Tolerance"
            min={COLOR_REGION_TOLERANCE_MIN}
            max={COLOR_REGION_TOLERANCE_MAX}
            step={0.005}
            defaultValue={COLOR_REGION_TOLERANCE_DEFAULT}
            value={activeRegion.tolerance}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(tolerance) => applicationCommands.updateColorRegion(activeRegion.id, { tolerance })}
          />

          <SliderField
            label="Feather"
            min={COLOR_REGION_FEATHER_MIN}
            max={COLOR_REGION_FEATHER_MAX}
            step={0.005}
            defaultValue={COLOR_REGION_FEATHER_DEFAULT}
            value={activeRegion.feather}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(feather) => applicationCommands.updateColorRegion(activeRegion.id, { feather })}
          />

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[10px] text-deep">連結領域のみ（隣接）</span>
            <Toggle
              variant="switch"
              size="xs"
              checked={activeRegion.contiguous}
              ariaLabel="連結領域のみ"
              onChange={(contiguous) => applicationCommands.updateColorRegion(activeRegion.id, { contiguous })}
            />
          </div>

          {(activeRegion.seedColors.length > 1 || activeRegion.excludedColors.length > 0) && (
            <div className="space-y-1 border-t border-panel-border/50 pt-2">
              {activeRegion.seedColors.length > 1 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[9px] text-tab-inactive">対象色:</span>
                  {activeRegion.seedColors.map((hex, idx) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={idx === 0}
                      onClick={() => applicationCommands.updateColorRegion(activeRegion.id, {
                        seedColors: activeRegion.seedColors.filter(c => c !== hex),
                      })}
                      title={idx === 0 ? hex : `${hex} を解除`}
                      className="flex items-center gap-1 border border-panel-border/70 bg-k-surface px-1 py-0.5 font-mono text-[9px] text-cream disabled:opacity-80"
                    >
                      <span className="h-2 w-2" style={{ backgroundColor: hex }} />
                      {idx > 0 && <span>×</span>}
                    </button>
                  ))}
                </div>
              )}
              {activeRegion.excludedColors.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[9px] text-tab-inactive">除外色:</span>
                  {activeRegion.excludedColors.map(hex => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => applicationCommands.updateColorRegion(activeRegion.id, {
                        excludedColors: activeRegion.excludedColors.filter(c => c !== hex),
                      })}
                      title={`${hex} の除外を解除`}
                      className="flex items-center gap-1 border border-red-500/40 bg-red-950/30 px-1 py-0.5 font-mono text-[9px] text-red-200"
                    >
                      <span className="h-2 w-2" style={{ backgroundColor: hex }} />
                      <span>×</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Subtle shortcut hint when loaded */}
      {sourceCanvas && (
        <p className="text-[9px] leading-relaxed text-tab-inactive">
          キャンバス操作: クリックで色域選択 / 横ドラッグで許容値調整 / Shift+クリックで色追加 / Alt+クリックで色除外
        </p>
      )}
    </div>
  );
}
