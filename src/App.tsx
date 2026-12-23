import { CanvasAspect } from './components/canvasAspect';
import './App.css';
import { Activity, useEffect, useState, useSyncExternalStore } from 'react';
import { NoiseDistortionPanel } from './components/NoiseDistortionPanel';
import { DiffusePanel } from './components/BlockNoisePanel';
import { ExportPanel } from './components/ExportPanel';
import { SlitScanPanel } from './components/SlitScanPanel';
import { PresetPanel } from './components/PresetPanel';
import { SandboxPanel } from './components/SandboxPanel';
import { PostprocessPanel } from './components/PostprocessPanel';
import { GradientRamp } from './components/GradientRamp';
import { ImageGradientSourcePanel } from './components/ImageGradientSourcePanel';
import { SliderField } from './components/SliderField';
import { HelpPanel } from './components/HelpPanel';
import { FeedbackPanel } from './components/FeedbackPanel';
import { PropertyModulesSettingsPanel } from './components/PropertyModulesSettingsPanel';
import { InteractionSettingsProvider } from './components/InteractionSettingsContext';
import { DockPanel } from './components/DockPanel';
import { SidebarSection } from './components/SidebarSection';
import { EffectStackLayers } from './components/EffectStackWorkspace';
import { ColorHistogram } from './components/ColorHistogram';
import { useGradientStore } from './store/gradientStore';
import { applicationCommands } from './application/commands';
import { IconButton } from './components/IconButton';
import { useLanguage } from './i18n/LanguageProvider';
import { UpdateDialog } from './features/updater/UpdateDialog';
import { FfmpegSetupDialog } from './components/FfmpegSetupDialog';
import { LEFT_TABS, TAB_ANIMATION_PREFIX, TOP_BAR_TABS } from './features/workspace/tabs';
import { WorkspaceTopBar } from './features/workspace/WorkspaceTopBar';
import { TimelineWorkspace } from './features/workspace/TimelineWorkspace';
import { CanvasWorkspace } from './features/workspace/CanvasWorkspace';
import { useWorkspaceController } from './features/workspace/useWorkspaceController';
import { disposePresetThumbnailRenderer } from './lib/presetThumbnail';
import { ensurePresetLibraryLoaded } from './lib/presetLibraryCache';
import { startPresetShaderWarmupSync } from './lib/presetShaderWarmup';
import { getVjLayoutMode, subscribeVjSettings, updateVjSettings } from './features/vj/vjSettings';
import { useVjWindow } from './features/vj/useVjWindow';
import { VjWorkspace } from './features/vj/VjWorkspace';
import { useOscReceiverStatus } from './features/native/controllerReceiver';
import { useSpoutOutputStatus } from './features/native/useSpoutOutput';
import { getHistoryStatus, redo, subscribeHistory, undo } from './lib/history';

export default function App() {
  useEffect(() => () => {
    void disposePresetThumbnailRenderer();
  }, []);

  // Preset一覧は起動時に一括で読み込み、Thumbnailもデコードしておく。
  useEffect(() => { void ensurePresetLibraryLoaded(); }, []);

  // 全Presetが使うShaderを、起動後のアイドル時間に先にコンパイルしておく。
  useEffect(() => startPresetShaderWarmupSync(), []);

  const { t } = useLanguage();
  const layoutMode = useSyncExternalStore(subscribeVjSettings, getVjLayoutMode, getVjLayoutMode);
  const vjEnabled = layoutMode === 'vj';
  const vjWindowFailed = useVjWindow(vjEnabled);
  const {
    updater,
    animation,
    canvasSizePresets: CANVAS_SIZE_PRESETS,
    canvasPresetValue,
    applyCanvasPreset,
    swapCanvasSize,
    commitW,
    commitH,
    canvasW,
    setCanvasW,
    canvasH,
    setCanvasH,
    lockAspect,
    setLockAspect,
    aspectRatioRef,
    wInputRef,
    hInputRef,
    wDraft,
    setWDraft,
    hDraft,
    setHDraft,
    cancelResRef,
    leftTab,
    tabHoverSwitchEnabled,
    setTabHoverSwitchMode,
    isHoverLocked,
    showTimeline,
    showTimeRemap,
    timelineHeight,
    workspaceRef,
    layout,
    leftPanelOpen,
    setLeftPanelOpen,
    rightPanelOpen,
    setRightPanelOpen,
    showGradientRamp,
    setShowGradientRamp,
    showOverlaySettings,
    setShowOverlaySettings,
    showImageGradientSource,
    setLayersCollapsed,
    leftOverlaySection,
    setLeftOverlaySection,
    effectStackWindow,
    handleEffectStackSelection,
    setShowImageGradientSource,
    showLeftSidebar,
    setShowLeftSidebar,
    showRightSidebar,
    setShowRightSidebar,
    showHelp,
    setShowHelp,
    showFeedback,
    setShowFeedback,
    showPropertyModulesSettings,
    setShowPropertyModulesSettings,
    renderViewMode,
    clothReady,
    activeResizeSide,
    overlayImageSrc,
    overlayImageName,
    overlayImageElement,
    overlayImageMode,
    setOverlayImageMode,
    overlayOpacity,
    setOverlayOpacity,
    overlayImageInputRef,
    handleOverlayImageChange,
    clearOverlayImage,
    canvasRef,
    clothCanvasRef,
    clothExportFrameRendererRef,
    slitSourceImageCanvas,
    slitSourceImageName,
    imageGradientSource,
    imageGradientSourceName,
    textureImageSource,
    textureImageSourceName,
    distortChromaImageSource,
    distortChromaImageSourceName,
    ffmpegStatus,
    ffmpegChecking,
    ffmpegDialogOpen,
    refreshFfmpegStatus,
    closeFfmpegDialog,
    handleOpenBuildsPage,
    handleOpenFolder,
    gpuInfo,
    animLoopRef,
    exportProgress,
    setExportProgress,
    exportStage,
    setExportStage,
    panelsContainerRef,
    canvasWorkspaceProps,
    getTabEnabled,
    editingLayer,
    handleTabClick,
    handleTabMouseEnter,
    handlePanelResizeStart,
    handleTimelineResizeStart,
    handleRenderViewModeChange,
    handlePresetLoad,
    handleCanvasResize,
    handleToggleRightSidebar,
    handleSlitSourceImageLoad,
    handleSlitSourceImageClear,
    handleImageGradientSourceLoad,
    handleImageGradientSourceClear,
    handleTextureImageLoad,
    handleTextureImageClear,
    handleDistortChromaImageLoad,
    handleDistortChromaImageClear,
    handleSeek,
    handleTogglePlayback,
    isAnimationPlaying,
    zoom,
    pan,
    resetViewport,
    quickExportFeedback,
    canCopyPng,
    handleQuickSavePng,
    handleQuickCopyPng,
    handleTimelineToggle,
    handleTimeRemapToggle,
    handleShowHelp,
    handleShowFeedback,
  } = useWorkspaceController({ translate: t, compact: vjEnabled });
  const histogramEnabled = useGradientStore(state => state.histogram.enabled);
  const presetName = useGradientStore(state => state.presetName);
  const historyStatus = useSyncExternalStore(subscribeHistory, getHistoryStatus, getHistoryStatus);
  const spoutStatus = useSpoutOutputStatus();
  const oscStatus = useOscReceiverStatus();
  const spoutActive = spoutStatus.enabled && (spoutStatus.status === 'sending' || spoutStatus.status === 'ready' || spoutStatus.status === 'starting');
  const oscPort = oscStatus.listening ? oscStatus.port : null;
  const viewportModified = Math.abs(zoom - 1) > 0.005 || Math.abs(pan.x) > 1 || Math.abs(pan.y) > 1;
  const [showHistogramSection, setShowHistogramSection] = useState(true);
  const popOutEffectStack = effectStackWindow.supported ? effectStackWindow.open : undefined;
  const layersSegment = layout.panels === 'overlay';
  const showLayersSegment = layersSegment && leftOverlaySection === 'layers' && !effectStackWindow.isOpen;

  return (
    <InteractionSettingsProvider value={{ hoverInteractionsEnabled: tabHoverSwitchEnabled }}>
      <div ref={workspaceRef} data-workspace-layout={layout.panels} data-layout-mode={layoutMode} className={`h-[100dvh] min-w-0 text-k-text flex flex-col overflow-hidden relative${vjEnabled ? ' kgg-vj-workspace' : ''}`}>
        <Activity mode={vjEnabled ? 'hidden' : 'visible'}>
        <div className="workspace-topbar" inert={vjEnabled}>
        <WorkspaceTopBar
          leftTab={leftTab}
          panelsPresentation={layout.panels}
          tabHoverSwitchEnabled={tabHoverSwitchEnabled}
          isHoverLocked={isHoverLocked}
          showRightSidebar={showRightSidebar}
          tabs={TOP_BAR_TABS}
          editingLayer={editingLayer}
          presetName={presetName}
          isDirty={historyStatus.isDirty}
          canUndo={historyStatus.canUndo}
          canRedo={historyStatus.canRedo}
          animationEnabled={animation.enabled}
          isAnimationPlaying={isAnimationPlaying}
          exportProgress={exportProgress}
          spoutActive={spoutActive}
          oscPort={oscPort}
          zoom={zoom}
          viewportModified={viewportModified}
          canCopyPng={canCopyPng}
          quickExportFeedback={quickExportFeedback}
          layoutMode={layoutMode}
          gpuInfo={gpuInfo}
          updater={updater}
          translate={t}
          getTabEnabled={getTabEnabled}
          onTabClick={handleTabClick}
          onTabMouseEnter={handleTabMouseEnter}
          onUndo={undo}
          onRedo={redo}
          onTogglePlayback={handleTogglePlayback}
          onResetViewport={resetViewport}
          onQuickSavePng={() => { void handleQuickSavePng(); }}
          onQuickCopyPng={() => { void handleQuickCopyPng(); }}
          onLayoutModeChange={nextMode => updateVjSettings({ layoutMode: nextMode })}
          onOpenFeedback={handleShowFeedback}
          onOpenHelp={handleShowHelp}
          onOpenSettings={() => setShowPropertyModulesSettings(true)}
          onToggleRightSidebar={handleToggleRightSidebar}
        />
        </div>

        </Activity>
        <div className="workspace-body min-h-0 flex-1 flex flex-row overflow-hidden relative">
          {/* モバイル用左サイドバー開閉オーバーレイ */}
          {!vjEnabled && layout.panels === 'overlay' && (showLeftSidebar || showRightSidebar) && (
            <button type="button" tabIndex={-1} className="absolute inset-0 bg-k-bg/50 z-30 !border-0" aria-label={t('common.close')} onClick={() => { setShowLeftSidebar(false); setShowRightSidebar(false); }} />
          )}

          {/* Layers: Effect Stackはプレビューへ重ねず、左パネルの外側に常設する */}
          {(layout.layers === 'column' || layout.layers === 'rail') && (
            <Activity mode={vjEnabled ? 'hidden' : 'visible'}>
            <div className="editor-only flex min-h-0" inert={vjEnabled}>
              <EffectStackLayers
                presentation={layout.layers}
                width={layout.layersWidth}
                onSelectEffectStack={handleEffectStackSelection}
                onPopOut={popOutEffectStack}
                onCollapsedChange={setLayersCollapsed}
              />
            </div>
            </Activity>
          )}

          {/* 詳細プロパティ表示用の左サイドバー */}
          <Activity mode={vjEnabled ? 'hidden' : 'visible'}>
          <div className="editor-only flex min-h-0" inert={vjEnabled}>
          <DockPanel
            id="property-modules-panel"
            side="left"
            presentation={layout.panels}
            title={t('settings.title')}
            open={leftPanelOpen}
            mobileOpen={showLeftSidebar}
            width={layout.leftWidth}
            onOpenChange={setLeftPanelOpen}
            onMobileOpenChange={setShowLeftSidebar}
            resizing={activeResizeSide === 'left'}
            bodyClassName="flex flex-col overflow-hidden"
            onResizeStart={(event) => handlePanelResizeStart('left', event)}
          >
            {layersSegment && (
              <div className="grid shrink-0 grid-cols-2 gap-1 border-b border-panel-border p-2" role="radiogroup" aria-label={t('workspace.panelSection')}>
                {(['layers', 'properties'] as const).map(section => (
                  <button
                    key={section}
                    type="button"
                    role="radio"
                    aria-checked={leftOverlaySection === section}
                    onClick={() => setLeftOverlaySection(section)}
                    className={`min-h-9 border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-fire ${leftOverlaySection === section ? 'border-fire bg-fire/15 text-cream' : 'border-cream/20 bg-k-surface text-tab-inactive hover:text-k-text'}`}
                  >
                    {t(section === 'layers' ? 'workspace.layers' : 'workspace.properties')}
                  </button>
                ))}
              </div>
            )}
            {showLayersSegment && (
              <div className="min-h-0 flex-1">
                <EffectStackLayers presentation="column" onSelectEffectStack={handleEffectStackSelection} onPopOut={popOutEffectStack} openPropertiesOnDrag={false} />
              </div>
            )}
            <div className={`relative min-h-0 flex-1 overflow-hidden${showLayersSegment ? ' hidden' : ''}`}>
              <div
                ref={panelsContainerRef}
                className="flex flex-row h-full w-full"
                style={{ width: '100%' }}
              >
                {LEFT_TABS.map(({ value }) => (
                  <div key={value} data-module={value} inert={value !== leftTab} aria-hidden={value !== leftTab} className="w-full h-full shrink-0 p-4 overflow-y-auto scrollbar-thin">
                    {value === 'diffuse' && <DiffusePanel />}
                    {value === 'noise' && <NoiseDistortionPanel />}
                    {value === 'slit' && (
                      <SlitScanPanel
                        sourceImageName={slitSourceImageName}
                        hasSourceImage={!!slitSourceImageCanvas}
                        onSourceImageLoad={handleSlitSourceImageLoad}
                        onSourceImageClear={handleSlitSourceImageClear}
                      />
                    )}
                    {value === 'sandbox' && (
                      <SandboxPanel
                        onRenderViewModeChange={handleRenderViewModeChange}
                      />
                    )}
                    {value === 'postprocess' && (
                      <PostprocessPanel
                        textureImageSource={textureImageSource}
                        textureImageName={textureImageSourceName}
                        onTextureImageLoad={handleTextureImageLoad}
                        onTextureImageClear={handleTextureImageClear}
                        distortChromaImageSource={distortChromaImageSource}
                        distortChromaImageName={distortChromaImageSourceName}
                        onDistortChromaImageLoad={handleDistortChromaImageLoad}
                        onDistortChromaImageClear={handleDistortChromaImageClear}
                      />
                    )}
                    {value === 'export' && (
                      <ExportPanel
                        onExportProgress={setExportProgress}
                        onExportStage={setExportStage}
                        onResizeCanvas={handleCanvasResize}
                        canvasRef={canvasRef}
                        previewCanvasRef={
                          renderViewMode === 'cloth' && clothReady
                            ? clothCanvasRef
                            : canvasRef
                        }
                        exportFrameRendererRef={
                          renderViewMode === 'cloth' && clothReady
                            ? clothExportFrameRendererRef
                            : undefined
                        }
                        ffmpegStatus={ffmpegStatus}
                        ffmpegChecking={ffmpegChecking}
                        onCheckFfmpeg={refreshFfmpegStatus}
                      />
                    )}
                    {value === 'preset' && (
                      <PresetPanel
                        canvasW={canvasW}
                        canvasH={canvasH}
                        setCanvasW={setCanvasW}
                        setCanvasH={setCanvasH}
                        aspectRatioRef={aspectRatioRef}
                        onPresetLoad={handlePresetLoad}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </DockPanel>
          </div>

          </Activity>
          {/* プレビューエリア */}
          <CanvasAspect.Provider value={canvasW / canvasH}><CanvasWorkspace {...canvasWorkspaceProps} compact={vjEnabled} /></CanvasAspect.Provider>

          {/* 右サイドバー: グラデーション設定 */}
          <Activity mode={vjEnabled ? 'hidden' : 'visible'}>
          <div className="editor-only flex min-h-0" inert={vjEnabled}>
          <DockPanel
            id="gradient-settings-panel"
            side="right"
            presentation={layout.panels}
            title="K-GG"
            open={rightPanelOpen}
            mobileOpen={showRightSidebar}
            width={layout.rightWidth}
            onOpenChange={setRightPanelOpen}
            onMobileOpenChange={setShowRightSidebar}
            resizing={activeResizeSide === 'right'}
            bodyClassName="flex flex-col overflow-y-auto px-6 pb-8 scrollbar-thin"
            onResizeStart={(event) => handlePanelResizeStart('right', event)}
          >
            <div className="space-y-6 pt-6">
              <div className="min-w-0">
                <h2 className="text-2xl font-display font-bold uppercase tracking-[0.18em] leading-none text-k-text">K-GG</h2>
                <p className="mt-3 text-[10px] font-body tracking-normal leading-tight text-tab-inactive">© 2026 ke-go. All rights reserved.</p>
              </div>

              <div className="space-y-2">
                <label htmlFor="canvas-size-preset" className="block text-xs font-display font-semibold uppercase tracking-wider text-k-text hint-label w-fit" title={t('canvas.customHint')}>{t('canvas.size')}</label>
                <div className="relative">
                  <select
                    id="canvas-size-preset"
                    value={canvasPresetValue}
                    onChange={(e) => applyCanvasPreset(e.target.value)}
                    className="w-full appearance-none bg-k-bg/60 border border-transparent text-k-text text-sm rounded-none px-3 py-2 pr-9 hover:bg-k-bg focus:border-fire focus:outline-none focus-visible:ring-1 focus-visible:ring-fire"
                  >
                    {CANVAS_SIZE_PRESETS.map((preset) => (
                      <option key={preset.value} value={preset.value}>
                        {preset.label} · {preset.width}×{preset.height}
                      </option>
                    ))}
                    <option value="custom">{t('common.custom')} · {canvasW}×{canvasH}</option>
                  </select>
                  <svg className="pointer-events-none absolute right-3 top-1/2 h-3 w-3 -translate-y-1/2 text-tab-inactive" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m4 6 4 4 4-4" />
                  </svg>
                </div>
              <div className="flex items-end gap-1">
                <div className="grid flex-1 grid-cols-2 gap-2">
                  <div>
                    <p className="text-[10px] text-tab-inactive mb-0.5">W</p>
                    <input
                      ref={wInputRef}
                      title={t('canvas.wheelHint')}
                      type="number" min={1} max={15000}
                      value={wDraft}
                      onChange={(e) => setWDraft(e.target.value)}
                      onBlur={commitW}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { commitW(); e.currentTarget.blur(); }
                        if (e.key === 'Escape') { cancelResRef.current = true; setWDraft(String(canvasW)); e.currentTarget.blur(); }
                      }}
                      className="w-full bg-k-bg/60 border border-transparent text-k-text text-xs rounded-none px-2 py-1 focus:border-fire focus:outline-none"
                    />
                  </div>
                  <div>
                    <p className="text-[10px] text-tab-inactive mb-0.5">H</p>
                    <input
                      ref={hInputRef}
                      title={t('canvas.wheelHint')}
                      type="number" min={1} max={15000}
                      value={hDraft}
                      onChange={(e) => setHDraft(e.target.value)}
                      onBlur={commitH}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { commitH(); e.currentTarget.blur(); }
                        if (e.key === 'Escape') { cancelResRef.current = true; setHDraft(String(canvasH)); e.currentTarget.blur(); }
                      }}
                      className="w-full bg-k-bg/60 border border-transparent text-k-text text-xs rounded-none px-2 py-1 focus:border-fire focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex gap-0.5">
                  <button
                    type="button"
                    onClick={swapCanvasSize}
                    className="p-1.5 rounded-none transition-colors duration-150 text-tab-inactive hover:text-k-text"
                    title={t('canvas.swap')}
                    aria-label={t('canvas.swap')}
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 3h6l-2-2" />
                      <path d="M11 3 9 5" />
                      <path d="M11 13H5l2 2" />
                      <path d="M5 13 7 11" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => { if (!lockAspect) aspectRatioRef.current = canvasW / canvasH; setLockAspect(!lockAspect); }}
                    className={`p-1.5 rounded-none transition-colors duration-150 ${lockAspect ? 'text-fire hover:text-cream' : 'text-k-muted hover:text-k-text'}`}
                    title={t('canvas.lockAspect')}
                    aria-label={t('canvas.lockAspect')}
                  >
                    {lockAspect ? (
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                        <rect x="3" y="7" width="10" height="7" rx="1.5" />
                        <path d="M5 7V5a3 3 0 0 1 6 0v2" />
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                        <rect x="3" y="7" width="10" height="7" rx="1.5" />
                        <path d="M5 7V5a3 3 0 0 1 6 0" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            </div>
              <SidebarSection
                id="gradient-ramp"
                title={t('gradient.title')}
                description={t('workspace.primaryColorControl')}
                open={showGradientRamp}
                onToggle={() => setShowGradientRamp(value => !value)}
              >
                <CanvasAspect.Provider value={canvasW / canvasH}><GradientRamp showHeader={false} /></CanvasAspect.Provider>
              </SidebarSection>

              {histogramEnabled && (
                <SidebarSection
                  id="color-histogram"
                  title={t('settings.histogram')}
                  open={showHistogramSection}
                  onToggle={() => setShowHistogramSection(value => !value)}
                >
                  <div className="overflow-x-auto scrollbar-thin">
                    <ColorHistogram sourceCanvasRef={canvasRef} active={showHistogramSection && !vjEnabled} />
                  </div>
                </SidebarSection>
              )}

              <SidebarSection
                id="image-overlay"
                title={t('workspace.imageOverlay')}
                description={t('workspace.imageOverlayDescription')}
                open={showOverlaySettings}
                onToggle={() => setShowOverlaySettings(value => !value)}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-end gap-2">
                  {overlayImageSrc && (
                    <IconButton
                      icon="delete"
                      label={t('common.delete')}
                      onClick={clearOverlayImage}
                      className="text-red-400 hover:text-red-300 px-2 py-0.5 bg-red-900/30 hover:bg-red-900/50"
                    />
                  )}
                  <IconButton
                    icon="upload"
                    label={t('common.load')}
                    onClick={() => overlayImageInputRef.current?.click()}
                    className="text-cream hover:text-k-text px-2 py-0.5 bg-cream/10 hover:bg-cream/20"
                  />
                  <input ref={overlayImageInputRef} type="file" accept="image/*" onChange={handleOverlayImageChange} className="hidden" />
                  </div>
                  {overlayImageSrc ? (
                    <p className="text-[10px] text-deep truncate">{overlayImageName}</p>
                  ) : (
                    <p className="text-[10px] text-k-muted">{t('workspace.noImage')}</p>
                  )}
                  <div className="grid grid-cols-2 gap-1 border border-panel-border/60 bg-k-bg/40 p-1">
                    {(['overlay', 'mask'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setOverlayImageMode(current => current === mode ? 'off' : mode)}
                        aria-pressed={overlayImageMode === mode}
                        className={`px-2 py-1 text-[10px] font-display uppercase tracking-wider transition-colors duration-150 ${overlayImageMode === mode
                          ? 'bg-cream text-k-bg border-cream'
                          : 'bg-transparent text-deep hover:text-k-text hover:bg-cream/10'
                          }`}
                      >
                        {t(mode === 'overlay' ? 'workspace.overlay' : 'workspace.mask')}
                      </button>
                    ))}
                  </div>
                  {overlayImageMode === 'overlay' ? (
                    <SliderField
                      label={t('workspace.opacity')}
                      min={0} max={1} step={0.01}
                      value={overlayOpacity}
                      onChange={setOverlayOpacity}
                      format={(v) => v.toFixed(2)}
                      defaultValue={0.5}
                    />
                  ) : overlayImageMode === 'mask' ? (
                    <div className="flex items-center justify-between text-[10px] text-deep">
                      <span>{t('workspace.maskSource')}</span>
                      <span className={overlayImageElement ? 'text-cream' : 'text-k-muted'}>
                        {overlayImageElement ? t('workspace.alphaReady') : t('workspace.noImage')}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[10px] text-deep">
                      <span>{t('workspace.mode')}</span>
                      <span className="text-k-muted">{t('common.off')}</span>
                    </div>
                  )}
                </div>
              </SidebarSection>

              <SidebarSection
                id="image-gradient-source"
                title={t('effect.imageGradient')}
                description={t('workspace.imageGradientDescription')}
                open={showImageGradientSource}
                onToggle={() => setShowImageGradientSource(value => !value)}
              >
                <ImageGradientSourcePanel
                  sourceImageCanvas={imageGradientSource}
                  sourceImageName={imageGradientSourceName}
                  embedded
                  onSourceImageLoad={handleImageGradientSourceLoad}
                  onSourceImageClear={handleImageGradientSourceClear}
                />
              </SidebarSection>
            </div>
          </DockPanel>
          </div>
          </Activity>
          <VjWorkspace canvasW={canvasW} canvasH={canvasH} windowFailed={vjWindowFailed} canvasRef={canvasRef} />
        </div>
        {/* TimelineWorkspace sits below the sidebars so sidebar resizing does not change its footprint. */}
        <Activity mode={vjEnabled ? 'hidden' : 'visible'}>
        <div className="workspace-timeline" inert={vjEnabled}>
        <TimelineWorkspace
          isOpen={showTimeline}
          height={timelineHeight}
          animationEnabled={animation.enabled}
          showTimeRemap={showTimeRemap}
          exportProgress={exportProgress}
          exportStage={exportStage}
          selectedEffectPrefix={TAB_ANIMATION_PREFIX[leftTab]}
          animLoopRef={animLoopRef}
          translate={t}
          onSeek={handleSeek}
          onToggleTimeRemap={handleTimeRemapToggle}
          onToggle={handleTimelineToggle}
          onResizeStart={handleTimelineResizeStart}
        />
        </div>
        </Activity>
        {showHelp && (
          <HelpPanel
            onClose={() => setShowHelp(false)}
            appVersion={updater.appVersion}
            updateSupported={updater.supported}
            updateStatus={updater.state.status}
            onCheckForUpdates={() => {
              setShowHelp(false);
              updater.openDialog();
            }}
          />
        )}
        {showFeedback && <FeedbackPanel onClose={() => setShowFeedback(false)} />}
        {showPropertyModulesSettings && (
          <PropertyModulesSettingsPanel
            hoverSwitchEnabled={tabHoverSwitchEnabled}
            onHoverSwitchChange={setTabHoverSwitchMode}
            histogramEnabled={histogramEnabled}
            onHistogramEnabledChange={enabled => applicationCommands.setHistogram({ enabled })}
            onRefreshApp={() => window.location.reload()}
            onClose={() => setShowPropertyModulesSettings(false)}
            layoutMode={layoutMode}
            onLayoutModeChange={layoutMode => {
              updateVjSettings({ layoutMode });
              setShowPropertyModulesSettings(false);
            }}
          />
        )}
        <UpdateDialog
          open={updater.dialogOpen}
          state={updater.state}
          appVersion={updater.appVersion}
          onClose={updater.closeDialog}
          onRetry={updater.checkForUpdates}
          onInstall={updater.installUpdate}
        />
        <FfmpegSetupDialog
          open={ffmpegDialogOpen}
          checking={ffmpegChecking}
          status={ffmpegStatus}
          onClose={closeFfmpegDialog}
          onCheckAgain={() => void refreshFfmpegStatus(true)}
          onOpenBuildsPage={handleOpenBuildsPage}
          onOpenFolder={handleOpenFolder}
        />
      </div>
    </InteractionSettingsProvider>
  );
}
