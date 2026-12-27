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
  COLOR_REGION_SMOOTH_DEFAULT,
  COLOR_REGION_SMOOTH_MAX,
  COLOR_REGION_SMOOTH_MIN,
  COLOR_REGION_TOLERANCE_DEFAULT,
  COLOR_REGION_TOLERANCE_MAX,
  COLOR_REGION_TOLERANCE_MIN,
  MAX_COLOR_REGIONS,
  createColorRegion,
  type ColorRegion,
  type ColorRegionBlendMode,
  type ColorRegionFitMode,
} from '../types/colorRegions';
import { Toggle } from './Toggle';
import { CustomSelect } from './CustomSelect';
import { SliderField } from './SliderField';
import { SidebarSection } from './SidebarSection';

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
  const [showMaskDetails, setShowMaskDetails] = useState(false);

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

  function handleHarmonyShuffle() {
    if (colorRegions.regions.length === 0 && analysis && analysis.dominantColors.length > 0) {
      const created = analysis.dominantColors.slice(0, MAX_COLOR_REGIONS).map(swatch => {
        const region = createColorRegion({
          seedColor: swatch.hex,
          seedPoint: swatch.samplePoint,
          blendMode: 'softLight',
        });
        const bounds = computeRegionBoundingBox(analysis, region, canvasW, canvasH, colorRegions.fitMode);
        region.gradient = createSmartRegionGradient(swatch.hex, bounds);
        return region;
      });
      applicationCommands.setColorRegions({
        enabled: true,
        regions: created,
        activeRegionId: created[0]?.id ?? null,
      });
      return;
    }
    if (colorRegions.regions.length === 0) return;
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

  function handleClear() {
    clearSource();
    applicationCommands.setColorRegions({ enabled: false, activeRegionId: null });
  }

  return (
    <div
      className={`space-y-3 transition-colors ${dragOver ? 'ring-1 ring-k-edge bg-k-accent-line/5' : ''}`}
      data-color-regions-panel
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { void handleDrop(e); }}
    >
      {/* Clean single-row header controls matching ImageGradientSourcePanel */}
      <div className="flex items-center justify-between gap-2">
        <Toggle
          variant="switch"
          size="sm"
          checked={colorRegions.enabled}
          ariaLabel="Color Regions"
          onChange={(enabled) => applicationCommands.setColorRegions({ enabled })}
        />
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
              title="長押し または B キー長押しで元画像と比較"
              className={`px-2 py-0.5 text-[10px] transition-colors ${compareOriginal
                ? 'k-accent-face text-k-text font-semibold'
                : 'bg-k-text/10 text-k-strong hover:bg-k-text/20'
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
            className="bg-k-text/10 px-2 py-0.5 text-[10px] text-k-strong transition-all hover:bg-k-text/20 hover:text-k-text disabled:opacity-50"
          >
            {loading ? 'Loading...' : '読み込み'}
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

      {/* Compact source name / prompt */}
      {sourceCanvas ? (
        <p className="truncate text-[10px] text-k-label" title={sourceName}>
          {sourceName} · {sourceCanvas.width}×{sourceCanvas.height}
        </p>
      ) : (
        <p className={colorRegions.enabled ? 'text-[10px] text-amber-300' : 'text-[10px] text-k-faint'}>
          {colorRegions.enabled ? '画像またはSVGを再読み込みしてください' : '画像・SVG未選択（ドロップ可）'}
        </p>
      )}

      {error && <p className="text-[10px] text-red-400">{error}</p>}

      {/* Compact color swatches extracted from source */}
      {analysis && analysis.dominantColors.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-k-label">色域を選択</span>
            <button
              type="button"
              onClick={handleHarmonyShuffle}
              className="bg-k-accent-line/15 px-2 py-0.5 text-[9px] text-k-accent-text hover:bg-k-accent-line/25"
              title="主要色域へ調和グラデーションを一括適用／シャッフル"
            >
              ハーモニー
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {analysis.dominantColors.map(swatch => {
              const matched = findRegionMatchingHex(swatch.hex);
              const isActive = matched !== null && matched.id === colorRegions.activeRegionId;
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => handleSwatchClick(swatch.hex, swatch.samplePoint)}
                  title={`${swatch.hex} (${Math.round(swatch.share * 100)}%)`}
                  className={`relative h-5 w-5 border transition-transform hover:scale-105 ${isActive
                    ? 'border-k-edge ring-1 ring-k-edge'
                    : matched
                      ? 'border-k-control'
                      : 'border-white/20'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                  aria-label={`${swatch.hex} ${Math.round(swatch.share * 100)}%`}
                >
                  {matched && (
                    <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-k-accent-line" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Minimal assigned regions list */}
      {colorRegions.regions.length > 0 && (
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
                className={`flex items-center gap-1.5 border px-1.5 py-1 transition-colors ${isSelected
                  ? 'border-k-select-edge k-accent-select'
                  : 'border-panel-border/50 bg-k-bg/30 hover:border-panel-border'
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
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <span
                    className="h-3 w-3 shrink-0 border border-white/25"
                    style={{ backgroundColor: region.seedColors[0] }}
                  />
                  <span
                    className="h-2.5 flex-1 border border-white/15"
                    style={previewStyle}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => applicationCommands.removeColorRegion(region.id)}
                  title="削除"
                  aria-label="削除"
                  className="px-1 text-[10px] text-tab-inactive hover:text-red-400"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Active region primary controls (Blend Mode + Opacity) */}
      {activeRegion && (
        <div className="space-y-2.5 pt-1">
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

          {/* Mask & placement details folded cleanly inside a nested accordion */}
          <SidebarSection
            id="color-region-mask-details"
            title="マスク・配置の調整"
            open={showMaskDetails}
            onToggle={() => setShowMaskDetails(v => !v)}
            nested
          >
            <div className="space-y-2.5">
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

              <SliderField
                label="Smooth"
                min={COLOR_REGION_SMOOTH_MIN}
                max={COLOR_REGION_SMOOTH_MAX}
                step={0.5}
                defaultValue={COLOR_REGION_SMOOTH_DEFAULT}
                value={activeRegion.smooth}
                format={(v) => `${v.toFixed(1)}px`}
                onChange={(smooth) => applicationCommands.updateColorRegion(activeRegion.id, { smooth })}
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-k-label">連結領域のみ</span>
                <Toggle
                  variant="switch"
                  size="xs"
                  checked={activeRegion.contiguous}
                  ariaLabel="連結領域のみ"
                  onChange={(contiguous) => applicationCommands.updateColorRegion(activeRegion.id, { contiguous })}
                />
              </div>

              {sourceCanvas && (
                <div className="grid grid-cols-3 gap-1 border border-panel-border/60 bg-k-bg/40 p-1">
                  {COLOR_REGION_FIT_MODES.map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => applicationCommands.setColorRegions({ fitMode: mode })}
                      aria-pressed={colorRegions.fitMode === mode}
                      className={`px-1.5 py-1 text-[9px] font-display uppercase tracking-wider transition-colors ${colorRegions.fitMode === mode
                        ? 'bg-k-text text-k-bg font-semibold'
                        : 'bg-transparent text-k-label hover:bg-k-text/10 hover:text-k-text'
                      }`}
                    >
                      {FIT_MODE_LABELS[mode]}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                {analysis && (
                  <button
                    type="button"
                    onClick={handleFitActiveRegion}
                    className="bg-k-text/10 px-2 py-1 text-[10px] text-k-strong hover:bg-k-text/20"
                  >
                    範囲にフィット
                  </button>
                )}
                {colorRegions.regions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => applicationCommands.setColorRegions({ regions: [], activeRegionId: null })}
                    className="text-[10px] text-tab-inactive hover:text-red-400"
                  >
                    全クリア
                  </button>
                )}
              </div>

              {(activeRegion.seedColors.length > 1 || activeRegion.excludedColors.length > 0) && (
                <div className="space-y-1 border-t border-panel-border/50 pt-2">
                  {activeRegion.seedColors.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[9px] text-tab-inactive">追加色:</span>
                      {activeRegion.seedColors.map((hex, idx) => (
                        <button
                          key={hex}
                          type="button"
                          disabled={idx === 0}
                          onClick={() => applicationCommands.updateColorRegion(activeRegion.id, {
                            seedColors: activeRegion.seedColors.filter(c => c !== hex),
                          })}
                          title={idx === 0 ? hex : `${hex} を解除`}
                          className="flex items-center gap-1 border border-panel-border/70 bg-k-surface px-1 py-0.5 font-mono text-[9px] text-k-strong disabled:opacity-80"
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
          </SidebarSection>
        </div>
      )}

      {sourceCanvas && (
        <p className="text-[9px] text-tab-inactive">
          クリック選択 / Shift追加 / Alt除外 / B長押し比較
        </p>
      )}
    </div>
  );
}
