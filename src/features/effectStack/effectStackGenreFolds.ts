import { useSyncExternalStore } from 'react';
import { EFFECT_STACK_GENRES, type EffectStackGenreId } from './effectStackGenres';

const STORAGE_KEY = 'kgg.effect-stack-closed-genres';
const listeners = new Set<() => void>();

/** Reads the comma-separated ids of the closed genres, without the unknown ones. */
function parse(value: string | null): readonly EffectStackGenreId[] {
  const ids = (value ?? '').split(',');
  return EFFECT_STACK_GENRES.map(genre => genre.id).filter(id => ids.includes(id));
}

function readSaved(): readonly EffectStackGenreId[] {
  try { return parse(window.localStorage.getItem(STORAGE_KEY)); } catch { return []; }
}

let closed = readSaved();

function apply(next: readonly EffectStackGenreId[]) {
  closed = next;
  listeners.forEach(listener => listener());
}

/** A view setting of this computer: it is not part of the document, its presets or undo. */
export function setEffectStackGenreClosed(id: EffectStackGenreId, isClosed: boolean): void {
  const others = closed.filter(other => other !== id);
  apply(isClosed ? [...others, id] : others);
  try { window.localStorage.setItem(STORAGE_KEY, closed.join(',')); } catch { /* keep the in-memory setting */ }
}

/** Follows changes made in the other K-GG windows. The key is null when the whole storage was cleared. */
function handleStorage(event: StorageEvent) {
  if (event.key === STORAGE_KEY || event.key === null) apply(parse(event.newValue));
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener('storage', handleStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', handleStorage);
  };
}

const getClosed = () => closed;

export const useClosedEffectStackGenres = (): readonly EffectStackGenreId[] => useSyncExternalStore(subscribe, getClosed, getClosed);
