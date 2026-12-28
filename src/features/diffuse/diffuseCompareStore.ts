import { create } from 'zustand';

type DiffuseCompareState = {
  /** Shows the current Noise Linked Diffuse on the left of the preview. Never saved or exported. */
  enabled: boolean;
  /** Divider position across the canvas, 0–1. */
  split: number;
  /** The overlay canvas that holds the reference picture. */
  target: HTMLCanvasElement | null;
  setEnabled: (enabled: boolean) => void;
  setSplit: (split: number) => void;
  setTarget: (target: HTMLCanvasElement | null) => void;
};

export const useDiffuseCompareStore = create<DiffuseCompareState>()(set => ({
  enabled: false,
  split: 0.5,
  target: null,
  setEnabled: enabled => set({ enabled }),
  setSplit: split => set({ split: Math.min(1, Math.max(0, split)) }),
  setTarget: target => set({ target }),
}));
