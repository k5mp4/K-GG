import type { AeEffectsService } from '../aeEffects';

const unsupported = async (): Promise<never> => {
  throw new Error('After Effects effects need the K-GG desktop app for Windows.');
};

export const browserAeEffectsService: AeEffectsService = {
  supported: false,
  getCatalog: async () => ({ supported: false, sharedFolder: null, folders: [], plugins: [] }),
  addFolder: unsupported,
  removeFolder: unsupported,
  describe: unsupported,
  retry: unsupported,
  prepareFrame: unsupported,
  render: unsupported,
  releaseFrame: async () => undefined,
};
