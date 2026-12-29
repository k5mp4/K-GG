import { InputRadio } from 'tweeq';
import { applicationCommands } from '../application/commands';
import { useDiffuseCompareStore } from '../features/diffuse/diffuseCompareStore';
import {
  DIFFUSE_COLOR_PICKS,
  DIFFUSE_GRAIN_PATTERNS,
  normalizeDiffuseApplyMode,
  normalizeDiffuseColorPick,
  normalizeDiffuseGrainPattern,
  type DiffuseConfig,
} from '../types/distortion';
import { SliderField } from './SliderField';
import { Toggle } from './Toggle';

const GRAIN_PATTERN_LABELS = ['Classic', 'Blue Noise', 'Shards'] as const;

const COLOR_PICK_LABELS = ['Single', 'Similar', 'Average', 'Pre-color', 'RGB'] as const;
const COLOR_PICK_HINTS: Record<(typeof DIFFUSE_COLOR_PICKS)[number], string> = {
  single: 'Takes one scattered color',
  similar: 'Takes the closest of five scattered colors',
  average: 'Averages four scattered colors, like frosted glass',
  beforeColor: 'Shakes the ramp position. Meshes and images scatter instead',
  misregister: 'Scatters and shifts red, green, and blue separately',
};

/** Block/Smooth settings: grain distribution, color pick, spread contrast, and the split comparison. */
export function DiffuseScatterControls({ diffuse }: { diffuse: DiffuseConfig }) {
  const { setDiffuse } = applicationCommands;
  const comparing = useDiffuseCompareStore(state => state.enabled);
  const setComparing = useDiffuseCompareStore(state => state.setEnabled);
  const applyMode = normalizeDiffuseApplyMode(diffuse.applyMode);
  const colorPick = normalizeDiffuseColorPick(diffuse.colorPick);
  return (
    <>
      <div className="flex items-center justify-between">
        <p className="hint-label text-xs text-k-label" title="Left: Classic Noise Linked. Right: current settings. Preview only">
          Compare with Noise Linked
        </p>
        <Toggle checked={comparing} onChange={setComparing} ariaLabel="Compare with Noise Linked" />
      </div>
      <div>
        <p className="mb-1 text-xs text-k-label">Grain Pattern</p>
        <InputRadio
          value={normalizeDiffuseGrainPattern(diffuse.grainPattern)}
          options={DIFFUSE_GRAIN_PATTERNS}
          labels={GRAIN_PATTERN_LABELS}
          onChange={grainPattern => grainPattern !== undefined && setDiffuse({ grainPattern })}
          aria-label="Diffuse grain pattern"
          className="w-full"
        />
      </div>
      <div>
        <p className="mb-1 text-xs text-k-label">Color Pick</p>
        <InputRadio
          value={colorPick}
          options={DIFFUSE_COLOR_PICKS}
          labels={COLOR_PICK_LABELS}
          onChange={value => value !== undefined && setDiffuse({ colorPick: value })}
          aria-label="Diffuse color pick"
          className="w-full"
        />
        <p className="mt-1 text-[9px] text-tab-inactive">{COLOR_PICK_HINTS[colorPick]}</p>
      </div>
      {applyMode === 'noiseLinked' && (
        <SliderField
          label="Link Contrast"
          value={diffuse.linkContrast ?? 0}
          onChange={linkContrast => setDiffuse({ linkContrast })}
          format={value => `${Math.round(value * 100)}%`}
          limitKey="diffuse.linkContrast"
        />
      )}
    </>
  );
}
