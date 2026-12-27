import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InputDropdown } from 'tweeq';

interface TextDropdownProps {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  ariaLabel?: string;
}

/**
 * Tweeq's InputDropdown for K-GG settings. Tweeq reports every option the
 * pointer or an arrow key passes over; here that would recompile shaders and
 * fill the undo history, so the passed-over option stays a draft and only a
 * clicked option or Enter changes the setting. Escape, a click elsewhere and
 * Tab leave the setting as it was.
 */
export function TextDropdown({ value, options, onChange, ariaLabel }: TextDropdownProps) {
  const known = options.some(option => option.value === value);
  const current = known ? value : options[0]?.value ?? value;
  const [draft, setDraft] = useState<string | null>(null);
  const [instance, setInstance] = useState(0);
  // Tweeq keeps the handlers of the render in which its list opened.
  const latest = useRef({ draft, value, onChange });
  const releasedOutsideOptions = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    latest.current.value = value;
    latest.current.onChange = onChange;
  }, [value, onChange]);

  const updateDraft = useCallback((next: string | null) => {
    latest.current.draft = next;
    setDraft(next);
  }, []);

  // Capture runs before Tweeq's own pointerup listener, which closes the list.
  useEffect(() => {
    const onPointerUp = (event: PointerEvent) => {
      releasedOutsideOptions.current = !(event.target instanceof Element && event.target.closest('[role="option"]'));
    };
    window.addEventListener('pointerup', onPointerUp, true);
    return () => window.removeEventListener('pointerup', onPointerUp, true);
  }, []);

  const confirm = useCallback(() => {
    const { draft: next, value: previous, onChange: commit } = latest.current;
    updateDraft(null);
    if (next !== null && next !== previous && !releasedOutsideOptions.current) commit(next);
    // Tweeq's field keeps its old text while focused, and an option clicked
    // soon after opening leaves it focused.
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && root.current?.contains(focused)) focused.blur();
  }, [updateDraft]);

  const values = useMemo(() => options.map(option => option.value), [options]);
  const labels = useMemo(() => options.map(option => option.label), [options]);

  return (
    <div
      ref={root}
      onKeyDownCapture={() => { releasedOutsideOptions.current = false; }}
      onBlurCapture={event => {
        // Tweeq leaves its list open when Tab moves the focus away.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          updateDraft(null);
          setInstance(count => count + 1);
        }
      }}
    >
      <InputDropdown
        key={instance}
        value={draft ?? current}
        options={values}
        labels={labels}
        onChange={next => updateDraft(next === undefined || next === value ? null : next)}
        onConfirm={confirm}
        aria-label={ariaLabel}
        title={options.find(option => option.value === current)?.label}
        className="w-full"
      />
    </div>
  );
}
