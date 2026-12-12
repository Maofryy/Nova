import { useSyncExternalStore } from 'react';

/**
 * Thème clair ou sombre. Le choix reste sur l'appareil (localStorage) : il est lu par un petit
 * script dans index.html avant le premier affichage, pour éviter un flash de la mauvaise couleur.
 * Sans choix enregistré, l'app reste en sombre.
 */
export type ThemePref = 'dark' | 'light' | 'system';
export type Theme = 'dark' | 'light';

export const THEME_KEY = 'nova.theme';
const BAR_COLOR: Record<Theme, string> = { dark: '#05070F', light: '#EEF2FB' };

const listeners = new Set<() => void>();

function systemPrefersLight(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;
}

export function parseThemePref(value: string | null): ThemePref {
  return value === 'light' || value === 'system' ? value : 'dark';
}

export function resolveTheme(pref: ThemePref, systemLight: boolean): Theme {
  if (pref === 'system') return systemLight ? 'light' : 'dark';
  return pref;
}

export function getThemePref(): ThemePref {
  try {
    return parseThemePref(localStorage.getItem(THEME_KEY));
  } catch {
    return 'dark';
  }
}

export function applyTheme(pref: ThemePref = getThemePref()): void {
  const theme = resolveTheme(pref, systemPrefersLight());
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOR[theme]);
}

export function setThemePref(pref: ThemePref): void {
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {
    // Stockage indisponible (navigation privée) : le choix vaut pour la session.
  }
  applyTheme(pref);
  listeners.forEach((l) => l());
}

/** Suit le réglage du téléphone quand le choix est « Système ». */
export function watchSystemTheme(): void {
  if (typeof matchMedia !== 'function') return;
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (getThemePref() === 'system') applyTheme('system');
  });
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getThemePref,
    () => 'dark',
  );
}
