import type { ReactNode } from 'react';
import type { EffectStackKind } from '../types/distortion';
import { RiveIcon } from './RiveIcon';

const shapes: Record<EffectStackKind, ReactNode> = {
  diffuse: (
    <g fill="currentColor" stroke="none">
      <circle cx="5" cy="5" r="2.4" />
      <circle cx="5" cy="12" r="2.4" />
      <circle cx="5" cy="19" r="2.4" />
      <circle cx="12" cy="5" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="12" cy="19" r="1.7" />
      <circle cx="19" cy="5" r="1.1" />
      <circle cx="19" cy="12" r="1.1" />
      <circle cx="19" cy="19" r="1.1" />
    </g>
  ),
  noise: <path d="M3 6c3-5 5-4 8 0s6 5 10 0M3 12c4-4 6-4 9 0s5 4 9-1M3 18c3-4 6-3 9 0s6 3 9-1" />,
  slit: <path d="M3 4h14v4H3zM7 10h14v4H7zM4 16h14v4H4z" />,
  stretch: <path d="M4 5v14m4-13h12m-4-3 4 3-4 3M8 12h13M8 18h10" />,
  distort: <path d="M4 4c7 2 10 2 16 0-3 6-3 10 0 16-6-2-9-2-16 0 3-6 3-10 0-16ZM6 12c4 2 8 2 12 0M12 5c-2 4-2 10 0 14" />,
  mirror: <path d="M12 3v18M8 6 3 18h5ZM16 6l5 12h-5Z" />,
  kaleidoscope: <path d="m12 2.5 8 4.75v9.5l-8 4.75-8-4.75v-9.5ZM12 2.5v19M4 7.25l16 9.5M20 7.25 4 16.75" />,
  voronoi: <path d="M3 3h18v18H3zM8 3l4 7 9-3M3 14l9-4 3 6-4 5m4-5 6 2" />,
  glass: <path d="m7 3 9 2 3 16-9-2ZM7 3 4 6l3 14 3-1M10 8l4 3m-3 1 4 3" />,
  glassTile: <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />,
  datamosh: <path d="M3 9V5h18v4M3 15v4h18v-4M2 12h5m10 0h5M10 8l5 4-5 4z" />,
  cone: <path d="m5 17 7-14 7 14M19 17a7 3 0 1 1-14 0 7 3 0 1 1 14 0Z" />,
  texture: <path d="m3 14 11-11M3 20 20 3M8 21 21 8m-7 13 7-7M3 8l5-5" />,
  distortChroma: <path d="M3 12h4m0 0 6-6 5 3-5 6ZM16 5l4-2m-1 9h3m-6 4 4 4" />,
  ice: <path d="M12 2v20M3.3 7l17.4 10m0-10L3.3 17M9.5 4 12 6.5 14.5 4m-5 16 2.5-2.5 2.5 2.5" />,
};

export function EffectStackIcon({ kind, active }: { kind: EffectStackKind; active?: boolean }) {
  return (
    <span className="rive-icon h-[22px] w-[22px] shrink-0" aria-hidden="true">
    <svg
      data-rive-fallback=""
      aria-hidden="true"
      focusable="false"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shapes[kind]}
    </svg>
    <RiveIcon artboard={`Layer/${kind}`} active={active} />
    </span>
  );
}
