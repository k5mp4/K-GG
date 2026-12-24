import { useSyncExternalStore } from 'react';
import { applicationCommands } from '../application/commands';
import { getKeyframeEditTime, interpolateKeyframesWithLoop } from '../lib/loopKeyframes';
import { getTimelineTime, getTimelineTimeSnapshot, subscribeTimelineTime } from '../lib/timelineClock';
import { useGradientStore } from '../store/gradientStore';
import { getTrackMode } from '../types/keyframe';

const noopSubscribe = () => () => {};
const zeroSnapshot = () => 0;

/** Value shown by an input: the interpolated key value while the track is keyed, otherwise the base value. */
export function useKeyframedValue(trackId: string | undefined, value: number): number {
  const track = useGradientStore(state => (trackId ? state.keyframeTracks[trackId] : undefined));
  const keyed = getTrackMode(track) === 'keys' && Boolean(track?.keyframes.length);
  const currentTime = useGradientStore(state => (keyed ? state.currentTime : 0));
  const loopEnabled = useGradientStore(state => state.animation.previewLoop ?? true);
  const snapshot = keyed ? getTimelineTimeSnapshot : zeroSnapshot;
  useSyncExternalStore(keyed ? subscribeTimelineTime : noopSubscribe, snapshot, snapshot);
  return keyed && track
    ? interpolateKeyframesWithLoop(getTimelineTime(currentTime), track.keyframes, loopEnabled)
    : value;
}

/** Writes `value` at the edit time when the track is keyed. Returns false when the base value should be edited. */
export function writeAutoKeyframe(trackId: string | undefined, value: number): boolean {
  if (!trackId) return false;
  const state = useGradientStore.getState();
  const track = state.keyframeTracks[trackId];
  if (getTrackMode(track) !== 'keys') return false;
  const time = getKeyframeEditTime(getTimelineTime(state.currentTime), state.animation.previewLoop ?? true);
  const existing = track?.keyframes.find(keyframe => Math.abs(keyframe.time - time) < 0.005);
  if (existing) applicationCommands.setKeyframe(trackId, { id: existing.id, value });
  else applicationCommands.addKeyframe(trackId, { time, value, interpolation: 'linear' });
  return true;
}
