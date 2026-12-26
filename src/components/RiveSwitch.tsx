import { useLayoutEffect, useRef } from 'react';
import { createRiveControl, type RiveControl, type RiveUi } from '../lib/riveUi';

/** Size of the Switch artboard. The 48×24 control sits in its center, with room around it for motion. */
const ARTBOARD = { width: 96, height: 72 };

interface RiveSwitchProps {
  ui: RiveUi;
  checked: boolean;
  /** 1 draws the control at 48×24. */
  scale: number;
  onError: () => void;
}

/**
 * Draws the Rive switch over its parent button. The button owns the value and
 * all input; this only reports them to the state machine.
 */
export function RiveSwitch({ ui, checked, scale, onError }: RiveSwitchProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlRef = useRef<RiveControl | null>(null);
  const checkedRef = useRef(checked);
  const onErrorRef = useRef(onError);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const button = canvas?.closest('button');
    if (!canvas || !button) return;
    let control: RiveControl;
    try {
      const created = createRiveControl(ui, canvas, {
        artboard: 'Switch',
        stateMachine: 'SwitchMachine',
        scale,
        values: { isOn: checkedRef.current, isDisabled: false, isFocused: false, isHovered: false, isPressed: false },
      });
      if (!created) throw new Error('The Switch artboard is missing');
      control = created;
    } catch (error) {
      console.error('[rive] The switch could not be drawn.', error);
      onErrorRef.current();
      return;
    }
    controlRef.current = control;
    const listeners = new AbortController();
    const on = (type: string, handler: () => void) => button.addEventListener(type, handler, { signal: listeners.signal });
    on('pointerenter', () => control.set({ isHovered: true }));
    on('pointerleave', () => control.set({ isHovered: false, isPressed: false }));
    on('pointerdown', () => control.set({ isPressed: true }));
    on('pointerup', () => control.set({ isPressed: false }));
    on('pointercancel', () => control.set({ isHovered: false, isPressed: false }));
    on('focus', () => control.set({ isFocused: button.matches(':focus-visible') }));
    on('blur', () => control.set({ isFocused: false }));
    return () => {
      listeners.abort();
      controlRef.current = null;
      control.dispose();
    };
  }, [ui, scale]);

  useLayoutEffect(() => {
    if (checkedRef.current === checked) return;
    checkedRef.current = checked;
    controlRef.current?.set({ isOn: checked });
  }, [checked]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-rive-switch=""
      className="pointer-events-none absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
      style={{ width: ARTBOARD.width * scale, height: ARTBOARD.height * scale }}
    />
  );
}
