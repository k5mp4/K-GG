import { create } from 'zustand';
import type { SimulationSession, SimulationValues } from '../rendering/webgpu/preview.mjs';

// Runtime only. The GPU session belongs to GradientCanvas, not to the panel.
type SimulationState = {
  enabled: boolean;
  failed: boolean;
  editing?: boolean;
  session?: SimulationSession;
  values?: SimulationValues;
};

export const useSimulationStore = create<SimulationState>(() => ({ enabled: false, failed: false }));

export function setSimulationEnabled(enabled: boolean) {
  useSimulationStore.setState({ enabled, failed: false });
}

export function updateSimulation<K extends keyof SimulationValues>(key: K, value: SimulationValues[K]) {
  const values = useSimulationStore.getState().session?.update(key, value);
  if (values) useSimulationStore.setState({ values });
}
