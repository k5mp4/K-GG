import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGradientStore } from '../store/gradientStore';
import { applicationCommands } from '../application/commands';
import { useColorRegionsSourceStore } from '../features/colorRegions/colorRegionsSourceStore';
import {
  computeColorRegionMask,
  computeRegionBoundingBox,
  createSmartRegionGradient,
  findRegionAtCanvasUv,
  imageUvToCanvasUv,
  sampleSourceColorAtCanvasUv,
} from '../lib/colorRegions';
import {
  COLOR_REGION_FEATHER_DEFAULT,
  COLOR_REGION_TOLERANCE_DEFAULT,
  COLOR_REGION_TOLERANCE_MAX,
  COLOR_REGION_TOLERANCE_MIN,
  MAX_REGION_EXCLUDES,
  MAX_REGION_SEEDS,
  createColorRegion,
} from '../types/colorRegions';
import type { Vec2Tuple } from '../types/gradient';

type Props = {
  active: boolean;
  width: number;
  height: number;
  canvasW: number;
  canvasH: number;
};

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  regionId: string;
  baseTolerance: number;
  draggingTolerance: boolean;
};

/**
 * Interactive canvas layer for Color Regions:
 * - Hover highlights the color region under the pointer (OKLab match preview)
 * - Click selects an existing region or creates & auto-fits a new Soft Light region
 * - Shift+Click adds a similar color to the active region
 * - Alt+Click excludes a color from the active region
 * - Click + horizontal drag adjusts the region's tolerance live
 */
export function ColorRegionsOverlay({ active, width, height, canvasW, canvasH }: Props) {
  const { colorRegions, isGradientAnchorDragging } = useGradientStore(useShallow(state => ({
    colorRegions: state.colorRegions,
    isGradientAnchorDragging: state.isGradientAnchorDragging,
  })));
  const { analysis, compareOriginal, hoveredSample, dragToleranceLabel, setHoveredSample, setDragToleranceLabel } = useColorRegionsSourceStore(
    useShallow(state => ({
      analysis: state.analysis,
      compareOriginal: state.compareOriginal,
      hoveredSample: state.hoveredSample,
      dragToleranceLabel: state.dragToleranceLabel,
      setHoveredSample: state.setHoveredSample,
      setDragToleranceLabel: state.setDragToleranceLabel,
    })),
  );

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const enabled = active && colorRegions.enabled && analysis !== null;

  const activeRegion = useMemo(
    () => colorRegions.regions.find(r => r.id === colorRegions.activeRegionId) ?? null,
    [colorRegions.regions, colorRegions.activeRegionId],
  );

  // Draw live hover/drag mask highlight on the lightweight overlay canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!enabled || !analysis || compareOriginal || isGradientAnchorDragging) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const previewTarget = dragToleranceLabel && activeRegion
      ? activeRegion
      : hoveredSample
        ? (hoveredSample.matchedRegionId
            ? colorRegions.regions.find(r => r.id === hoveredSample.matchedRegionId) ?? null
            : {
                seedColors: [hoveredSample.hex],
                excludedColors: [] as string[],
                tolerance: COLOR_REGION_TOLERANCE_DEFAULT,
                feather: COLOR_REGION_FEATHER_DEFAULT,
                contiguous: false,
                seedPoint: hoveredSample.imageUv,
              })
        : null;

    if (!previewTarget) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const aw = analysis.width;
    const ah = analysis.height;
    const mask = computeColorRegionMask(analysis, previewTarget);

    // Draw into an offscreen image-space canvas first, then project into canvas fit coordinates.
    const offscreen = document.createElement('canvas');
    offscreen.width = aw;
    offscreen.height = ah;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return;
    const imgData = offCtx.createImageData(aw, ah);
    const out = imgData.data;

    const isMatchedExisting = Boolean(hoveredSample?.matchedRegionId || dragToleranceLabel);
    const fillR = isMatchedExisting ? 255 : 56;
    const fillG = isMatchedExisting ? 120 : 189;
    const fillB = isMatchedExisting ? 74 : 248;

    for (let y = 0; y < ah; y += 1) {
      const row = y * aw;
      for (let x = 0; x < aw; x += 1) {
        const idx = row + x;
        const m = mask[idx];
        if (m < 24) continue;
        // Edge detection for crisp contour outline around the hovered/adjusted region
        const isEdge =
          x === 0 || x === aw - 1 || y === 0 || y === ah - 1
          || mask[idx - 1] < 24
          || mask[idx + 1] < 24
          || mask[idx - aw] < 24
          || mask[idx + aw] < 24;
        const p = idx * 4;
        if (isEdge) {
          out[p] = 255;
          out[p + 1] = 255;
          out[p + 2] = 255;
          out[p + 3] = 220;
        } else {
          out[p] = fillR;
          out[p + 1] = fillG;
          out[p + 2] = fillB;
          out[p + 3] = Math.round((m / 255) * 62);
        }
      }
    }
    offCtx.putImageData(imgData, 0, 0);

    const outW = Math.max(1, Math.round(Math.min(512, width)));
    const outH = Math.max(1, Math.round(Math.min(512, height)));
    if (canvas.width !== outW || canvas.height !== outH) {
      canvas.width = outW;
      canvas.height = outH;
    }
    ctx.clearRect(0, 0, outW, outH);

    // Map image [0,0]..[1,1] into canvas rect using the exact same fitMode as WebGL
    const bl = imageUvToCanvasUv([0, 0], canvasW, canvasH, analysis.sourceWidth, analysis.sourceHeight, colorRegions.fitMode);
    const tr = imageUvToCanvasUv([1, 1], canvasW, canvasH, analysis.sourceWidth, analysis.sourceHeight, colorRegions.fitMode);
    const dx = bl[0] * outW;
    const dy = (1 - tr[1]) * outH;
    const dw = (tr[0] - bl[0]) * outW;
    const dh = (tr[1] - bl[1]) * outH;
    const previewSmooth = 'smooth' in previewTarget && typeof previewTarget.smooth === 'number'
      ? previewTarget.smooth
      : 0;
    const scaledBlurPx = previewSmooth > 0.05 ? (previewSmooth * (outW / Math.max(canvasW, 1))) * 0.5 : 0;
    ctx.imageSmoothingEnabled = true;
    ctx.save();
    if (scaledBlurPx > 0.25) {
      ctx.filter = `blur(${scaledBlurPx.toFixed(2)}px)`;
    }
    ctx.drawImage(offscreen, dx, dy, dw, dh);
    ctx.restore();
  }, [enabled, analysis, compareOriginal, isGradientAnchorDragging, hoveredSample, dragToleranceLabel, activeRegion, colorRegions.regions, colorRegions.fitMode, width, height, canvasW, canvasH]);

  if (!enabled || !analysis) return null;

  const getCanvasUvFromEvent = (e: ReactPointerEvent<HTMLDivElement>): { uv: Vec2Tuple; localX: number; localY: number } | null => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const localX = ((e.clientX - rect.left) / rect.width) * width;
    const localY = ((e.clientY - rect.top) / rect.height) * height;
    const u = Math.max(0, Math.min(1, localX / width));
    const v = Math.max(0, Math.min(1, 1 - localY / height));
    return { uv: [u, v], localX, localY };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pos = getCanvasUvFromEvent(e);
    if (!pos) return;

    const drag = dragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      const dx = e.clientX - drag.startX;
      if (!drag.draggingTolerance && Math.abs(dx) >= 6) {
        drag.draggingTolerance = true;
      }
      if (drag.draggingTolerance) {
        const nextTolerance = Math.max(
          COLOR_REGION_TOLERANCE_MIN,
          Math.min(COLOR_REGION_TOLERANCE_MAX, drag.baseTolerance + dx * 0.0022),
        );
        const rounded = Math.round(nextTolerance * 1000) / 1000;
        applicationCommands.updateColorRegion(drag.regionId, { tolerance: rounded });
        setDragToleranceLabel({ x: pos.localX, y: pos.localY, tolerance: rounded });
        return;
      }
    }

    const sampled = sampleSourceColorAtCanvasUv(analysis, pos.uv, canvasW, canvasH, colorRegions.fitMode);
    if (!sampled) {
      if (hoveredSample) setHoveredSample(null);
      return;
    }
    const matched = findRegionAtCanvasUv(analysis, colorRegions.regions, pos.uv, canvasW, canvasH, colorRegions.fitMode);
    setHoveredSample({
      hex: sampled.hex,
      imageUv: sampled.imageUv,
      canvasUv: pos.uv,
      matchedRegionId: matched?.id ?? null,
    });
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Only primary button; let middle/right/space-pan bubble to viewport pan
    if (e.button !== 0 || e.ctrlKey || e.metaKey) return;
    const pos = getCanvasUvFromEvent(e);
    if (!pos) return;
    const sampled = sampleSourceColorAtCanvasUv(analysis, pos.uv, canvasW, canvasH, colorRegions.fitMode);
    if (!sampled) return;

    e.stopPropagation();

    // Shift+Click: add clicked color to active region
    if (e.shiftKey && activeRegion) {
      if (!activeRegion.seedColors.includes(sampled.hex) && activeRegion.seedColors.length < MAX_REGION_SEEDS) {
        const nextSeeds = [...activeRegion.seedColors, sampled.hex];
        applicationCommands.updateColorRegion(activeRegion.id, { seedColors: nextSeeds });
      }
      return;
    }

    // Alt+Click: exclude clicked color from active region
    if (e.altKey && activeRegion) {
      if (!activeRegion.excludedColors.includes(sampled.hex) && activeRegion.excludedColors.length < MAX_REGION_EXCLUDES) {
        const nextExcluded = [...activeRegion.excludedColors, sampled.hex];
        applicationCommands.updateColorRegion(activeRegion.id, { excludedColors: nextExcluded });
      }
      return;
    }

    // Regular click: select matching existing region or create & auto-fit a new Soft Light region
    const existing = findRegionAtCanvasUv(analysis, colorRegions.regions, pos.uv, canvasW, canvasH, colorRegions.fitMode);
    let targetId: string;
    let baseTolerance: number;

    if (existing) {
      applicationCommands.selectColorRegion(existing.id);
      targetId = existing.id;
      baseTolerance = existing.tolerance;
    } else {
      const draftRegion = createColorRegion({
        seedColor: sampled.hex,
        seedPoint: sampled.imageUv,
        blendMode: 'softLight',
      });
      const bounds = computeRegionBoundingBox(analysis, draftRegion, canvasW, canvasH, colorRegions.fitMode);
      draftRegion.gradient = createSmartRegionGradient(sampled.hex, bounds);
      applicationCommands.upsertColorRegion(draftRegion, true);
      targetId = draftRegion.id;
      baseTolerance = draftRegion.tolerance;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      regionId: targetId,
      baseTolerance,
      draggingTolerance: false,
    };
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setDragToleranceLabel(null);
  };

  const handlePointerLeave = () => {
    if (!dragRef.current) {
      setHoveredSample(null);
    }
  };

  const pillX = hoveredSample ? hoveredSample.canvasUv[0] * width : 0;
  const pillY = hoveredSample ? (1 - hoveredSample.canvasUv[1]) * height : 0;

  return (
    <div
      ref={containerRef}
      data-color-regions-overlay
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onPointerLeave={handlePointerLeave}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 12,
        cursor: hoveredSample ? 'crosshair' : 'default',
      }}
    >
      <canvas
        ref={previewCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {compareOriginal && (
        <div className="pointer-events-none absolute left-3 top-3 z-20 border border-k-accent-edge bg-k-bg/92 px-2.5 py-1 font-display text-[10px] font-bold uppercase tracking-wider text-k-accent-text shadow-md">
          ORIGINAL · 元画像
        </div>
      )}
      {dragToleranceLabel && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full border border-k-accent-edge bg-k-bg/95 px-2 py-0.5 font-mono text-[10px] text-k-strong shadow-lg"
          style={{ left: dragToleranceLabel.x, top: Math.max(24, dragToleranceLabel.y - 12) }}
        >
          Tolerance {Math.round(dragToleranceLabel.tolerance * 100)}%
        </div>
      )}
      {!compareOriginal && !isGradientAnchorDragging && !dragToleranceLabel && hoveredSample && (
        <div
          className="pointer-events-none absolute z-20 flex items-center gap-1.5 whitespace-nowrap border border-panel-border/80 bg-k-bg/90 px-2 py-0.5 text-[10px] text-k-text shadow-md backdrop-blur-sm"
          style={{
            left: Math.min(width - 135, Math.max(8, pillX + 12)),
            top: Math.max(8, pillY - 26),
          }}
        >
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 border border-white/40"
            style={{ backgroundColor: hoveredSample.hex }}
          />
          <span className="font-mono text-[10px] text-k-strong">{hoveredSample.hex}</span>
          <span className="text-[9px] text-k-label">
            {hoveredSample.matchedRegionId ? '編集' : '+色域'}
          </span>
        </div>
      )}
    </div>
  );
}
