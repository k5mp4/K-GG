import { useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGradientStore, STORE_DEFAULTS } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import type { SlitScanConfig } from '../types/distortion';
import { SliderField } from './SliderField';
import { Collapsible } from './Collapsible';
import { Toggle } from './Toggle';
import { imageFileToCanvas } from '../lib/applySlitToImage';
import { Icon } from './Icon';
import { CustomSelect } from './CustomSelect';
import { InputDrum, InputRadio, fromNumber } from 'tweeq';
import { ShuffleButton } from './ShuffleButton';
import { useLanguage } from '../i18n/LanguageProvider';

const D = STORE_DEFAULTS.slitScan;
const WAVE_DEFAULT_DIRECTION = 90;
const WAVE_DEFAULT_WIDTH = 250;
const WAVE_TYPE_OPTIONS = [
  { value: 'sine', label: 'Sine' },
  { value: 'sawtooth', label: 'Sawtooth' },
  { value: 'semicircle', label: 'Semicircle' },
];
const SLIT_MODES = ['linear', 'circular', 'polygon', 'wave'] as const;
const SLIT_MODE_LABELS = ['Linear', 'Circular', 'Polygon', 'Wave'] as const;
const SLIT_EDGE_SIDES = ['none', 'start', 'end', 'both', 'random'] as const;
const SLIT_EDGE_SIDE_LABELS = ['None', 'Start', 'End', 'Both', 'Random'] as const;
const SLIT_EDGE_SHAPES = ['round', 'bevel'] as const;
const SLIT_EDGE_SHAPE_LABELS = ['Round', 'Bevel'] as const;
const SLIT_MOTION_MODES =['unidirectional', 'pingpong'] as const;
const SLIT_MOTION_LABELS = ['→ Loop', '↔ PingPong'] as const;

const isSlitDirty = (value: SlitScanConfig) =>
  Object.keys(D).some((key) => {
    if (key === 'enabled') return false;
    const typedKey = key as keyof typeof D;
    return JSON.stringify(value[typedKey as keyof SlitScanConfig]) !== JSON.stringify(D[typedKey]);
  });

type Props = {
  sourceImageName: string;
  hasSourceImage: boolean;
  onSourceImageLoad: (canvas: HTMLCanvasElement, name: string) => void;
  onSourceImageClear: () => void;
};

export function SlitScanPanel({ sourceImageName, hasSourceImage, onSourceImageLoad, onSourceImageClear }: Props) {
  const { t } = useLanguage();
  const { slitScan, slitOverlayEnabled } = useGradientStore(useShallow(state => ({
    slitScan: state.slitScan,
    slitOverlayEnabled: state.slitOverlayEnabled,
  })));
  const { setSlitScan, setSlitOverlayEnabled } = applicationCommands;
  const canReset = isSlitDirty(slitScan);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isLoadingImage, setIsLoadingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  async function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    document.body.style.cursor = '';
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;

    setImageError(null);
    setIsLoadingImage(true);
    try {
      const canvas = await imageFileToCanvas(file);
      onSourceImageLoad(canvas, file.name);
    } catch (err) {
      console.error('Slit source image load failed:', err);
      setImageError('画像の読み込みに失敗しました。');
    } finally {
      setIsLoadingImage(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-sm">{t('effect.slit')}</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSlitScan({ ...D, enabled: slitScan.enabled })}
            disabled={!canReset}
            className={`w-6 h-6 inline-flex items-center justify-center bg-transparent hover:bg-k-muted text-tab-inactive hover:text-k-text rounded-none transition-all ${
              canReset ? 'opacity-100 cursor-pointer' : 'opacity-0 pointer-events-none'
            }`}
            title={t('common.reset')}
          >
            <Icon name="restart" className="text-[14px]" />
          </button>
          <Toggle variant="switch" checked={slitScan.enabled} onChange={(v) => setSlitScan({ enabled: v })} />
        </div>
      </div>

      <Collapsible isOpen={slitScan.enabled}>
        <div className="space-y-4 pt-2">
          {/* Overlay ON/OFF */}
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-k-label">Overlay Edit</p>
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="text-[10px] text-k-text/40">PixelPerfect</span>
              <Toggle
                variant="switch"
                size="xs"
                checked={slitScan.pixelPerfect}
                onChange={(v) => {
                  if (v) {
                    // ON 切り替え時: 既存の全値を整数に丸めてシェーダーと完全一致させる
                    setSlitScan({
                      pixelPerfect: true,
                      slitWidth: Math.round(slitScan.slitWidth),
                      slitPhase: Math.round(slitScan.slitPhase ?? 0),
                      slitDeltas: Object.fromEntries(
                        Object.entries(slitScan.slitDeltas ?? {})
                          .map(([k, d]) => [k, Math.round(d)])
                          .filter(([, d]) => (d as number) !== 0)
                      ),
                    });
                  } else {
                    setSlitScan({ pixelPerfect: false });
                  }
                }}
              />
              <div className="w-[1px] h-3 bg-k-text/10 mx-1" />
              {slitOverlayEnabled && Object.values(slitScan.slitDeltas ?? {}).some(v => v !== 0) && (
                <button
                  onClick={() => setSlitScan({ slitDeltas: {}, selectedSlitIdx: -1 })}
                  className="text-[10px] leading-tight text-amber-400 hover:text-amber-200 transition-colors"
                >
                  Reset Edit
                </button>
              )}
              <Toggle variant="switch" size="xs" checked={slitOverlayEnabled} onChange={setSlitOverlayEnabled} />
            </div>
          </div>

          <SliderField
            label="Offset"
            value={slitScan.offset}
            onChange={(v) => setSlitScan({ offset: v })}
            format={(v) => v.toFixed(3)}
            trackId="slitScan.offset"
            limitKey="slit.offset"
          />

          {/* Mode toggle */}
          <div>
            <p className="text-xs text-k-label mb-1">Mode</p>
            <InputDrum
              value={slitScan.mode}
              options={SLIT_MODES}
              labels={SLIT_MODE_LABELS}
              onChange={(mode) => setSlitScan(
                mode === 'wave'
                  ? { mode, angle: WAVE_DEFAULT_DIRECTION, slitWidth: WAVE_DEFAULT_WIDTH }
                  : { mode },
              )}
              aria-label="Slit mode"
              className="w-full"
            />
          </div>

          {/* Angle / Twist */}
          <SliderField
            label={slitScan.mode === 'linear' ? 'Angle' : slitScan.mode === 'polygon' ? 'Rotation / Twist' : slitScan.mode === 'wave' ? 'Direction' : 'Twist'}
            value={slitScan.angle}
            onChange={(v) => setSlitScan({ angle: v })}
            format={(v) => v + '°'}
            defaultValue={slitScan.mode === 'wave' ? WAVE_DEFAULT_DIRECTION : D.angle}
            trackId="slitScan.angle"
            control="angle"
            limitKey="slit.angle"
          />

          {slitScan.mode === 'polygon' && (
            <SliderField
              label="Sides"
              value={slitScan.polygonSides ?? D.polygonSides}
              onChange={(v) => setSlitScan({ polygonSides: Math.round(v) })}
              format={(v) => `${Math.round(v)}`}
              trackId="slitScan.polygonSides"
              limitKey="slit.polygonSides"
            />
          )}

          {slitScan.mode === 'wave' && (
            <>
              <CustomSelect
                label="Wave Type"
                value={slitScan.waveType ?? D.waveType}
                options={WAVE_TYPE_OPTIONS}
                onChange={(value) => setSlitScan({ waveType: value as SlitScanConfig['waveType'] })}
              />
              <SliderField
                label="Wave Height"
                value={slitScan.waveHeight ?? D.waveHeight}
                onChange={(v) => setSlitScan({ waveHeight: v })}
                format={(v) => `${Math.round(v)}px`}
                trackId="slitScan.waveHeight"
                limitKey="slit.waveHeight"
              />
            </>
          )}

          {slitScan.mode === 'linear' && (
            <SliderField
              label="Offset Angle"
              value={slitScan.offsetAngle ?? 90}
              onChange={(v) => setSlitScan({ offsetAngle: v })}
              format={(v) => v + '°'}
              trackId="slitScan.offsetAngle"
              control="angle"
              limitKey="slit.offsetAngle"
            />
          )}

          <SliderField
            label={slitScan.mode === 'wave' ? 'Wave Width' : 'Width'}
            value={slitScan.slitWidth}
            onChange={(v) => setSlitScan({ slitWidth: v })}
            format={(v) => v + 'px'}
            defaultValue={slitScan.mode === 'wave' ? WAVE_DEFAULT_WIDTH : D.slitWidth}
            trackId="slitScan.slitWidth"
            limitKey="slit.slitWidth"
          />

          {slitScan.mode === 'linear' && (
            <div className="space-y-3 border-t border-panel-border/30 pt-3">
              <p className="text-[9px] font-display font-semibold uppercase tracking-widest text-tab-inactive">Rounded Ends</p>
              <InputDrum
                value={slitScan.edgeSide ?? D.edgeSide}
                options={SLIT_EDGE_SIDES}
                labels={SLIT_EDGE_SIDE_LABELS}
                onChange={(edgeSide) => setSlitScan({ edgeSide })}
                aria-label="Slit edge side"
                className="w-full"
              />
              {(slitScan.edgeSide ?? D.edgeSide) !== 'none' && (
                <>
                  <InputRadio
                    value={slitScan.edgeShape ?? D.edgeShape}
                    options={SLIT_EDGE_SHAPES}
                    labels={SLIT_EDGE_SHAPE_LABELS}
                    onChange={(edgeShape) => edgeShape !== undefined && setSlitScan({ edgeShape })}
                    aria-label="Slit edge shape"
                    className="w-full"
                  />
                  <SliderField
                    label="Radius"
                    value={slitScan.edgeSize ?? D.edgeSize}
                    onChange={(v) => setSlitScan({ edgeSize: v })}
                    format={(v) => `${Math.round(v)}px`}
                    trackId="slitScan.edgeSize"
                    limitKey="slit.edgeSize"
                  />
                  <SliderField
                    label="Bar Length"
                    value={slitScan.edgeLength ?? D.edgeLength}
                    onChange={(v) => setSlitScan({ edgeLength: v })}
                    format={(v) => v.toFixed(2)}
                    trackId="slitScan.edgeLength"
                    limitKey="slit.edgeLength"
                  />
                  <SliderField
                    label="Length Variance"
                    value={slitScan.edgeLengthVariance ?? D.edgeLengthVariance}
                    onChange={(v) => setSlitScan({ edgeLengthVariance: v })}
                    format={(v) => v.toFixed(2)}
                    trackId="slitScan.edgeLengthVariance"
                    limitKey="slit.edgeLengthVariance"
                  />
                  <SliderField
                    label="Speed Variance"
                    value={slitScan.edgeSpeedVariance ?? D.edgeSpeedVariance}
                    onChange={(v) => setSlitScan({ edgeSpeedVariance: v })}
                    format={(v) => v.toFixed(2)}
                    trackId="slitScan.edgeSpeedVariance"
                    limitKey="slit.edgeSpeedVariance"
                  />
                </>
              )}
            </div>
          )}

          {/* Slit motion settings. The speed values are also used by export. */}
          <div className="space-y-3 border-t border-panel-border/30 pt-3">
            <p className="text-[9px] font-display font-semibold uppercase tracking-widest text-tab-inactive">Motion</p>
            <InputRadio
              value={slitScan.animMode}
              options={SLIT_MOTION_MODES}
              labels={SLIT_MOTION_LABELS}
              onChange={(animMode) => animMode !== undefined && setSlitScan({ animMode })}
              aria-label="Slit motion mode"
              className="w-full"
            />
            <SliderField
              label="Offset Speed"
              value={slitScan.offsetSpeed}
              onChange={(v) => setSlitScan({ offsetSpeed: v })}
              format={(v) => v.toFixed(2)}
              trackId="slitScan.offsetSpeed"
              limitKey="slit.offsetSpeed"
            />
          </div>

          {slitScan.mode === 'linear' && (
            <SliderField
              label="Variance"
              value={slitScan.variance}
              onChange={(v) => setSlitScan({ variance: v })}
              format={(v) => v.toFixed(2)}
              trackId="slitScan.variance"
              limitKey="slit.variance"
            />
          )}

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <SliderField
                label="Seed"
                value={slitScan.seed}
                onChange={(v) => setSlitScan({ seed: v })}
                trackId="slitScan.seed"
                limitKey="slit.seed"
              />
            </div>
            <ShuffleButton
              value={slitScan.seed}
              onChange={(seed) => setSlitScan({ seed })}
              generate={fromNumber(0, 100, 1)}
              className="shrink-0"
              aria-label={t('common.shuffle')}
              title={t('common.shuffle')}
            />
          </div>

          <div className="border border-panel-border border-panel bg-k-bg/40 p-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-k-label">Source Image</p>
              <div className="flex items-center gap-1">
                {hasSourceImage && (
                  <button
                    onClick={() => {
                      setImageError(null);
                      onSourceImageClear();
                    }}
                    className="text-[10px] text-red-400 hover:text-red-300 px-2 py-0.5 bg-red-900/30 hover:bg-red-900/50 transition-colors"
                  >
                    削除
                  </button>
                )}
                <button
                  onClick={() => imageInputRef.current?.click()}
                  disabled={isLoadingImage}
                  className="text-[10px] text-k-strong hover:text-k-text px-2 py-0.5 bg-k-text/10 hover:bg-k-text/20 transition-all"
                >
                  {isLoadingImage ? 'Loading...' : '読み込み'}
                </button>
                <input ref={imageInputRef} type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
              </div>
            </div>

            {hasSourceImage ? (
              <p className="text-[10px] text-k-text/60 truncate">{sourceImageName}</p>
            ) : (
              <p className="text-[10px] text-k-faint">画像未選択</p>
            )}
            <p className="text-[10px] text-tab-inactive">読み込んだ画像をメインキャンバスに表示し、現在のSlit設定を適用します</p>
            {imageError && <p className="text-[10px] text-red-400">{imageError}</p>}
          </div>
        </div>
      </Collapsible>
    </div>
  );
}
