import { describe, expect, it } from 'vitest';
import { parseThemePref, resolveTheme } from './theme';

describe('thème', () => {
  it('reste en sombre sans choix enregistré ou avec une valeur inconnue', () => {
    expect(parseThemePref(null)).toBe('dark');
    expect(parseThemePref('bleu')).toBe('dark');
    expect(parseThemePref('light')).toBe('light');
    expect(parseThemePref('system')).toBe('system');
  });

  it('suit le téléphone seulement en mode Auto', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
  });
});
