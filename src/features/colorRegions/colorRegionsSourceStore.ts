import { create } from 'zustand';
import type { ColorRegionAnalysis } from '../../lib/colorRegions';
import type { Vec2Tuple } from '../../types/gradient';

export type HoveredColorRegionSample = {
  hex: string;
  imageUv: Vec2Tuple;
  canvasUv: Vec2Tuple;
  matchedRegionId: string | null;
};

/**
 * Session-only source image & interactive overlay state for Color Regions.
 * Following PRESET-002, external image/SVG pixel data is never stored in
 * DocumentState, Undo/Redo history, or Presets.
 */
type ColorRegionsSourceState = {
  sourceCanvas: HTMLCanvasElement | null;
  sourceName: string;
  analysis: ColorRegionAnalysis | null;
  /** Incremented on every source load so WebGL re-uploads the source texture. */
  sourceVersion: number;
  /** Preview-only Before/After toggle (never affects exports). */
  compareOriginal: boolean;
  /** Preview-only hover sample under the pointer. */
  hoveredSample: HoveredColorRegionSample | null;
  /** Live drag-tolerance indicator shown while click-dragging horizontally on canvas. */
  dragToleranceLabel: { x: number; y: number; tolerance: number } | null;

  setSource: (canvas: HTMLCanvasElement, analysis: ColorRegionAnalysis, name: string) => void;
  clearSource: () => void;
  setCompareOriginal: (compare: boolean) => void;
  setHoveredSample: (sample: HoveredColorRegionSample | null) => void;
  setDragToleranceLabel: (label: { x: number; y: number; tolerance: number } | null) => void;
};

export const useColorRegionsSourceStore = create<ColorRegionsSourceState>()(set => ({
  sourceCanvas: null,
  sourceName: '',
  analysis: null,
  sourceVersion: 0,
  compareOriginal: false,
  hoveredSample: null,
  dragToleranceLabel: null,

  setSource: (sourceCanvas, analysis, sourceName) => set(state => ({
    sourceCanvas,
    analysis,
    sourceName,
    sourceVersion: state.sourceVersion + 1,
    hoveredSample: null,
  })),
  clearSource: () => set(state => ({
    sourceCanvas: null,
    analysis: null,
    sourceName: '',
    sourceVersion: state.sourceVersion + 1,
    compareOriginal: false,
    hoveredSample: null,
    dragToleranceLabel: null,
  })),
  setCompareOriginal: (compareOriginal) => set({ compareOriginal }),
  setHoveredSample: (hoveredSample) => set({ hoveredSample }),
  setDragToleranceLabel: (dragToleranceLabel) => set({ dragToleranceLabel }),
}));
