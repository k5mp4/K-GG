import { useState } from 'react';
import { REPRESENTATIVE_RENDER_GOLDEN } from '../lib/renderGolden';

const DEFAULT_CANVAS_SIZE = import.meta.env.DEV && import.meta.env.VITE_KGG_E2E === '1'
  ? REPRESENTATIVE_RENDER_GOLDEN.resolution
  : { width: 1920, height: 1080 };

export function useCanvasSize(defaultW = DEFAULT_CANVAS_SIZE.width, defaultH = DEFAULT_CANVAS_SIZE.height) {
  const [canvasW, setCanvasW] = useState(defaultW);
  const [canvasH, setCanvasH] = useState(defaultH);
  const [lockAspect, setLockAspect] = useState(true);
  return { canvasW, setCanvasW, canvasH, setCanvasH, lockAspect, setLockAspect };
}
