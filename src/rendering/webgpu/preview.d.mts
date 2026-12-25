export type SimulationValues = {
  grid: number; viscosity: number; diffusion: number; retention: number;
  speed: number; vorticity: number; dye: number; iterations: number;
  mode: number; auto: boolean; paused: boolean; radius: number; opacity: number;
  colorMode: number; lifetime: number;
  count: number; size: number; inertia: number; coupling: number;
};
export type SimulationSession = {
  values: SimulationValues;
  reset(): void;
  update<K extends keyof SimulationValues>(key: K, value: SimulationValues[K]): SimulationValues | undefined;
};
export function startSimulation(input: HTMLCanvasElement, present: (canvas: HTMLCanvasElement) => void, signal: AbortSignal, fail: (error: unknown) => void): Promise<SimulationSession | undefined>;
