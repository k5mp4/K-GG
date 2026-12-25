import { useGradientStore, type GradientStore } from '../store/gradientStore';

/**
 * Store-backed application commands shared by UI features and the control
 * runtime.  Validation/normalization remains in the store actions; this
 * facade only removes direct knowledge of the store from command callers.
 */
export type ApplicationCommands = Pick<GradientStore,
  | 'setGradient'
  | 'setMeshCorner'
  | 'setMeshHandle'
  | 'setMeshColorMode'
  | 'setMeshPointColor'
  | 'setMeshGridPoint'
  | 'setMeshEdgeHandle'
  | 'setMeshGridSize'
  | 'setBezierControl'
  | 'resetMeshGradient'
  | 'straightenMeshHandles'
  | 'setNoiseDistortion'
  | 'setDiffuse'
  | 'setImageGradient'
  | 'setColorRegions'
  | 'selectColorRegion'
  | 'upsertColorRegion'
  | 'updateColorRegion'
  | 'removeColorRegion'
  | 'setSlitScan'
  | 'setStretch'
  | 'setAnimation'
  | 'setNormalMap'
  | 'setClothGradient'
  | 'setConeView'
  | 'setSeamless'
  | 'setMaterialField'
  | 'setTexture'
  | 'setDistortChroma'
  | 'setIce'
  | 'setShapes'
  | 'setAeEffects'
  | 'setFlowGradient'
  | 'setDatamosh'
  | 'setManualDistort'
  | 'setPostprocess'
  | 'setEffectPipeline'
  | 'setHistogram'
  | 'setKeyframeTracks'
  | 'setTrackMode'
  | 'setKeyframe'
  | 'removeKeyframe'
  | 'addKeyframe'
  | 'setCurrentTime'
  | 'setPresetName'
  | 'setIsSlitAdjusting'
  | 'setSlitOverlayEnabled'
  | 'setSelectedStops'
  | 'setSelectedGradientAnchors'
  | 'setIsGradientAnchorDragging'
>;

const APPLICATION_COMMAND_KEYS = [
  'setGradient',
  'setMeshCorner',
  'setMeshHandle',
  'setMeshColorMode',
  'setMeshPointColor',
  'setMeshGridPoint',
  'setMeshEdgeHandle',
  'setMeshGridSize',
  'setBezierControl',
  'resetMeshGradient',
  'straightenMeshHandles',
  'setNoiseDistortion',
  'setDiffuse',
  'setImageGradient',
  'setColorRegions',
  'selectColorRegion',
  'upsertColorRegion',
  'updateColorRegion',
  'removeColorRegion',
  'setSlitScan',
  'setStretch',
  'setAnimation',
  'setNormalMap',
  'setClothGradient',
  'setConeView',
  'setSeamless',
  'setMaterialField',
  'setTexture',
  'setDistortChroma',
  'setIce',
  'setShapes',
  'setAeEffects',
  'setFlowGradient',
  'setDatamosh',
  'setManualDistort',
  'setPostprocess',
  'setEffectPipeline',
  'setHistogram',
  'setKeyframeTracks',
  'setTrackMode',
  'setKeyframe',
  'removeKeyframe',
  'addKeyframe',
  'setCurrentTime',
  'setPresetName',
  'setIsSlitAdjusting',
  'setSlitOverlayEnabled',
  'setSelectedStops',
  'setSelectedGradientAnchors',
  'setIsGradientAnchorDragging',
] as const satisfies readonly (keyof ApplicationCommands)[];

/** Binds the stable action references of a store once for hot UI paths. */
export function bindApplicationCommands(state: GradientStore): ApplicationCommands {
  return Object.fromEntries(
    APPLICATION_COMMAND_KEYS.map(key => [key, state[key]]),
  ) as ApplicationCommands;
}

/** Creates a command facade against an injected store accessor. */
export function createApplicationCommands(
  getState: () => GradientStore,
): ApplicationCommands {
  return {
    setGradient: value => getState().setGradient(value),
    setMeshCorner: (index, position) => getState().setMeshCorner(index, position),
    setMeshHandle: (edge, index, position) => getState().setMeshHandle(edge, index, position),
    setMeshColorMode: mode => getState().setMeshColorMode(mode),
    setMeshPointColor: (index, color) => getState().setMeshPointColor(index, color),
    setMeshGridPoint: (index, position) => getState().setMeshGridPoint(index, position),
    setMeshEdgeHandle: (orientation, row, col, handleIndex, position) => getState().setMeshEdgeHandle(orientation, row, col, handleIndex, position),
    setMeshGridSize: (rows, columns) => getState().setMeshGridSize(rows, columns),
    setBezierControl: (index, position) => getState().setBezierControl(index, position),
    resetMeshGradient: () => getState().resetMeshGradient(),
    straightenMeshHandles: () => getState().straightenMeshHandles(),
    setNoiseDistortion: value => getState().setNoiseDistortion(value),
    setDiffuse: value => getState().setDiffuse(value),
    setImageGradient: value => getState().setImageGradient(value),
    setColorRegions: value => getState().setColorRegions(value),
    selectColorRegion: regionId => getState().selectColorRegion(regionId),
    upsertColorRegion: (region, select) => getState().upsertColorRegion(region, select),
    updateColorRegion: (regionId, patch) => getState().updateColorRegion(regionId, patch),
    removeColorRegion: regionId => getState().removeColorRegion(regionId),
    setSlitScan: value => getState().setSlitScan(value),
    setStretch: value => getState().setStretch(value),
    setAnimation: value => getState().setAnimation(value),
    setNormalMap: value => getState().setNormalMap(value),
    setClothGradient: value => getState().setClothGradient(value),
    setConeView: value => getState().setConeView(value),
    setSeamless: value => getState().setSeamless(value),
    setMaterialField: value => getState().setMaterialField(value),
    setTexture: value => getState().setTexture(value),
    setDistortChroma: value => getState().setDistortChroma(value),
    setIce: value => getState().setIce(value),
    setShapes: value => getState().setShapes(value),
    setAeEffects: value => getState().setAeEffects(value),
    setFlowGradient: value => getState().setFlowGradient(value),
    setDatamosh: value => getState().setDatamosh(value),
    setManualDistort: value => getState().setManualDistort(value),
    setPostprocess: value => getState().setPostprocess(value),
    setEffectPipeline: value => getState().setEffectPipeline(value),
    setHistogram: value => getState().setHistogram(value),
    setKeyframeTracks: value => getState().setKeyframeTracks(value),
    setTrackMode: (trackId, mode, options) => getState().setTrackMode(trackId, mode, options),
    setKeyframe: (trackId, keyframe) => getState().setKeyframe(trackId, keyframe),
    removeKeyframe: (trackId, keyframeId) => getState().removeKeyframe(trackId, keyframeId),
    addKeyframe: (trackId, keyframe, options) => getState().addKeyframe(trackId, keyframe, options),
    setCurrentTime: value => getState().setCurrentTime(value),
    setPresetName: value => getState().setPresetName(value),
    setIsSlitAdjusting: value => getState().setIsSlitAdjusting(value),
    setSlitOverlayEnabled: value => getState().setSlitOverlayEnabled(value),
    setSelectedStops: value => getState().setSelectedStops(value),
    setSelectedGradientAnchors: value => getState().setSelectedGradientAnchors(value),
    setIsGradientAnchorDragging: value => getState().setIsGradientAnchorDragging(value),
  };
}

/** Default browser application command bus. */
export const applicationCommands = bindApplicationCommands(useGradientStore.getState());
