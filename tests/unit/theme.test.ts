import { describe, expect, it } from 'vitest';
import { parseThemePref } from '../../src/app/theme.ts';

describe('thème', () => {
  it('valeur stockée inconnue ou absente : Automatique', () => {
    expect(parseThemePref('cyber')).toBe('cyber');
    expect(parseThemePref('light')).toBe('light');
    expect(parseThemePref('dark')).toBe('dark');
    expect(parseThemePref(null)).toBe('auto');
    expect(parseThemePref('néon')).toBe('auto');
  });
});
