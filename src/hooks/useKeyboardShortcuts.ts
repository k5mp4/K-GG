import { useEffect } from 'react';
import { renderBridge } from '../lib/renderBridge';
import { undo, redo } from '../lib/history';
import { useGradientStore } from '../store/gradientStore';
import { useColorRegionsSourceStore } from '../features/colorRegions/colorRegionsSourceStore';

export function useKeyboardShortcuts() {
  useEffect(() => {
    let holdingCompareKey = false;

    const releaseCompare = () => {
      if (!holdingCompareKey) return;
      holdingCompareKey = false;
      useColorRegionsSourceStore.getState().setCompareOriginal(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const inputType = target instanceof HTMLInputElement ? target.type : '';
      // range input はテキスト入力ではないので Space を通す
      const isTextInput =
        (tag === 'INPUT' && inputType !== 'range')
        || tag === 'TEXTAREA'
        || tag === 'SELECT'
        || Boolean(target?.isContentEditable);

      if (e.code === 'Space') {
        if (isTextInput) return;
        e.preventDefault();
        renderBridge.togglePause();
        return;
      }

      if (isTextInput) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (ctrl && key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }

      if (!ctrl && !e.altKey && e.code === 'KeyB' && !e.repeat) {
        const regionsEnabled = useGradientStore.getState().colorRegions.enabled;
        const hasSource = useColorRegionsSourceStore.getState().sourceCanvas !== null;
        if (regionsEnabled && hasSource) {
          e.preventDefault();
          holdingCompareKey = true;
          useColorRegionsSourceStore.getState().setCompareOriginal(true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyB') releaseCompare();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseCompare);
    return () => {
      releaseCompare();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseCompare);
    };
  }, []);
}
