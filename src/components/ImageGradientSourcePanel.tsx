import { useRef, useState } from 'react';
import { imageFileToCanvas } from '../lib/applySlitToImage';
import { useGradientStore } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import type { ImageGradientChannel } from '../types/imageGradient';
import { Toggle } from './Toggle';
import { CustomSelect } from './CustomSelect';
import { SliderField } from './SliderField';
import { getParameterDefault } from '../lib/parameterLimits';

type Props = {
  sourceImageCanvas: HTMLCanvasElement | null;
  sourceImageName: string;
  onSourceImageLoad: (canvas: HTMLCanvasElement, name: string) => void;
  onSourceImageClear: () => void;
  embedded?: boolean;
};

export function ImageGradientSourcePanel({ sourceImageCanvas, sourceImageName, onSourceImageLoad, onSourceImageClear, embedded = false }: Props) {
  const imageGradient = useGradientStore(state => state.imageGradient);
  const { setImageGradient } = applicationCommands;
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setError(null);
    setLoading(true);
    try {
      const canvas = await imageFileToCanvas(file);
      onSourceImageLoad(canvas, file.name);
      setImageGradient({ enabled: true, anchorInfluence: getParameterDefault('imageGradient.anchorInfluence') });
    } catch (cause) {
      console.error('Image gradient source load failed:', cause);
      setError('画像の読み込みに失敗しました。');
    } finally {
      setLoading(false);
    }
  }

  const controls = (
    <div className="flex items-center justify-end gap-2">
      <Toggle variant="switch" size="sm" checked={imageGradient.enabled} onChange={(enabled) => setImageGradient({ enabled })} />
      {sourceImageCanvas && (
        <button
          type="button"
          onClick={onSourceImageClear}
          className="text-[10px] text-red-400 hover:text-red-300 px-2 py-0.5 bg-red-900/30 hover:bg-red-900/50 transition-colors"
        >
          削除
        </button>
      )}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={loading}
        className="text-[10px] text-k-strong hover:text-k-text px-2 py-0.5 bg-k-text/10 hover:bg-k-text/20 transition-all disabled:opacity-50"
      >
        {loading ? 'Loading...' : '読み込み'}
      </button>
      <input ref={inputRef} type="file" accept="image/*" onChange={handleChange} className="hidden" />
    </div>
  );

  return (
    <div className={`${embedded ? 'space-y-3' : 'border-t border-panel-border border-t-panel pt-4 space-y-3'}`}>
      {embedded ? controls : (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-display font-semibold uppercase tracking-wider text-k-text">Image Gradient Source</h2>
          {controls}
        </div>
      )}
      {sourceImageCanvas ? (
        <p className="text-[10px] text-k-label truncate">{sourceImageName}</p>
      ) : (
        <p className={imageGradient.enabled ? 'text-[10px] text-amber-300' : 'text-[10px] text-k-faint'}>
          {imageGradient.enabled ? '画像を再読み込みしてください' : '画像未選択'}
        </p>
      )}
      <CustomSelect
        label="Channel"
        value={imageGradient.channel}
        options={[
          { value: 'luminance', label: 'Luminance' },
          { value: 'red', label: 'Red' },
          { value: 'green', label: 'Green' },
          { value: 'blue', label: 'Blue' },
        ]}
        onChange={(channel) => setImageGradient({ channel: channel as ImageGradientChannel })}
      />
      <SliderField
        label="Anchor Influence"
        value={imageGradient.anchorInfluence}
        onChange={(value) => setImageGradient({ anchorInfluence: value })}
        format={(value) => `${Math.round(value * 100)}%`}
        limitKey="imageGradient.anchorInfluence"
      />
      <p className="text-[10px] text-tab-inactive">画像は固定し、アンカー配色のみを歪ませます。中央基準のCoverで配置されます。</p>
      {error && <p className="text-[10px] text-red-400">{error}</p>}
    </div>
  );
}
