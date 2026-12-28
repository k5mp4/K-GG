import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useDisclosureAnimation } from '../hooks/useDisclosureAnimation';

interface CollapsibleProps {
  isOpen: boolean;
  children: ReactNode;
  duration?: number;
  /** Unmount children while closed (for lazy or heavy disclosure panels). */
  unmountOnClose?: boolean;
}

export function Collapsible({ isOpen, children, duration = 0.3, unmountOnClose = false }: CollapsibleProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(isOpen);
  if (isOpen && !rendered) setRendered(true);
  const handleClosed = useCallback(() => {
    if (unmountOnClose) setRendered(false);
  }, [unmountOnClose]);
  useDisclosureAnimation(containerRef, isOpen, duration * 1000, 0, unmountOnClose ? handleClosed : undefined);
  return <div ref={containerRef} inert={!isOpen}>{!unmountOnClose || rendered ? children : null}</div>;
}
