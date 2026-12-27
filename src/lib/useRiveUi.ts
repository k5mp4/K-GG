import { useEffect, useSyncExternalStore } from 'react';
import { getRiveControls, getRiveHandles, getRiveIcons, loadRiveUi, subscribeRiveUi, type RiveUi } from './riveUi';
import { useUiStyle } from './uiStyle';

const FILES = { controls: getRiveControls, icons: getRiveIcons, handles: getRiveHandles };

/** The Rive file for parts of the ink style, or null while it loads, when it failed, and in the default style. */
export function useRiveUi(name: keyof typeof FILES): RiveUi | null {
  const ink = useUiStyle() === 'ink';
  const file = useSyncExternalStore(subscribeRiveUi, FILES[name], FILES[name]);
  useEffect(() => { if (ink) void loadRiveUi(); }, [ink]);
  return ink ? file : null;
}
