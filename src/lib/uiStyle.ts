import { useSyncExternalStore } from 'react';

/** kagaribi: the default red look. ink: black, white and blue, with parts drawn in Rive. */
export const UI_STYLES = ['kagaribi', 'ink'] as const;
export type UiStyle = (typeof UI_STYLES)[number];

/** public/ui-style.js reads the same key before the bundle loads. */
export const UI_STYLE_STORAGE_KEY = 'kgg.ui-style';

const listeners = new Set<() => void>();
let current: UiStyle = 'kagaribi';

export const normalizeUiStyle = (value: unknown): UiStyle => value === 'ink' ? 'ink' : 'kagaribi';

function apply(style: UiStyle) {
  if (style === 'ink') document.documentElement.dataset.uiStyle = 'ink';
  else delete document.documentElement.dataset.uiStyle;
  if (style === current) return;
  current = style;
  listeners.forEach(listener => listener());
}

/** Applies the saved style, and follows changes made in the other K-GG windows. */
export function installUiStyle(): void {
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(UI_STYLE_STORAGE_KEY); } catch { /* storage may be unavailable */ }
  apply(normalizeUiStyle(saved));
  window.addEventListener('storage', event => {
    // The key is null when the whole storage was cleared.
    if (event.key === UI_STYLE_STORAGE_KEY || event.key === null) apply(normalizeUiStyle(event.newValue));
  });
}

export function setUiStyle(style: UiStyle): void {
  apply(style);
  try { window.localStorage.setItem(UI_STYLE_STORAGE_KEY, style); } catch { /* keep the in-memory setting */ }
}

export const getUiStyle = (): UiStyle => current;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useUiStyle = (): UiStyle => useSyncExternalStore(subscribe, getUiStyle, getUiStyle);

/** Current value of a color token, for 2D canvases, which cannot read CSS variables. */
export const readColorToken = (element: Element, token: `--color-${string}`): string => getComputedStyle(element).getPropertyValue(token).trim();
