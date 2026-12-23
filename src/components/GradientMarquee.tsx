import { useState } from 'react';
import { applicationCommands } from '../application/commands';
import { useGradientStore } from '../store/gradientStore';

import { enclosedAnchors, type Target } from '../lib/gradientSelection';

type Rect = { x: number; y: number; width: number; height: number };

export function GradientMarquee({
  width,
  height,
  targets,
  onAdd,
}: {
  width: number;
  height: number;
  targets: Target[];
  onAdd?: (x: number, y: number) => void;
}) {
  const [box, setBox] = useState<Rect | null>(null);
  function local(e: { clientX: number; clientY: number }, el: SVGRectElement) {
    const bounds = el.getBoundingClientRect();
    return [
      ((e.clientX - bounds.left) * width) / bounds.width,
      ((e.clientY - bounds.top) * height) / bounds.height,
    ];
  }
  return (
    <>
      <rect
        width={width}
        height={height}
        fill="transparent"
        pointerEvents="all"
        onDoubleClick={(e) => {
          if (!onAdd) return;
          e.stopPropagation();
          const [x, y] = local(e, e.currentTarget);
          onAdd(x / width, 1 - y / height);
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || e.altKey || e.pointerType === 'touch') return;
          e.stopPropagation();
          const el = e.currentTarget;
          el.ownerSVGElement?.focus();
          const [x, y] = local(e, el);
          const keep = e.shiftKey ? useGradientStore.getState().selectedGradientAnchors : [];
          el.setPointerCapture(e.pointerId);
          el.onpointermove = (ev) => {
            const [u, v] = local(ev, el);
            setBox({ x: Math.min(x, u), y: Math.min(y, v), width: Math.abs(u - x), height: Math.abs(v - y) });
          };
          el.onpointerup = (ev) => {
            const [u, v] = local(ev, el);
            applicationCommands.setSelectedGradientAnchors(enclosedAnchors(targets, x, y, u, v, keep));
          };
          el.onlostpointercapture = () => {
            el.onlostpointercapture = null;
            el.onpointermove = null;
            el.onpointerup = null;
            setBox(null);
          };
        }}
      />
      {box && <rect {...box} fill="rgba(110,141,255,.16)" stroke="white" pointerEvents="none" />}
    </>
  );
}
