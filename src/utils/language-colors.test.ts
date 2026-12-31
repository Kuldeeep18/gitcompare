import { describe, expect, it } from 'vitest';
import { LANGUAGE_COLORS } from './constants';
import { FALLBACK_LANGUAGE_COLOR, getLanguageColor, isValidHexColor } from './language-colors';

describe('isValidHexColor', () => {
  it('accepts 3 and 6 digit hex colors in any case', () => {
    for (const hex of ['#fff', '#A1B', '#3178c6', '#DA5B0B']) {
      expect(isValidHexColor(hex)).toBe(true);
    }
  });

  it('rejects malformed values', () => {
    for (const hex of ['', '#', '3178c6', '#12', '#1234', '#12345', '#1234567', '#ggg', 'red', ' #fff', '#fff\n']) {
      expect(isValidHexColor(hex)).toBe(false);
    }
  });
});

describe('getLanguageColor', () => {
  it('returns the mapped color for known languages', () => {
    expect(getLanguageColor('TypeScript')).toBe('#3178c6');
    expect(getLanguageColor('Kotlin')).toBe('#A97BFF');
    expect(getLanguageColor('Elixir')).toBe('#6e4a7e');
    expect(getLanguageColor('Zig')).toBe('#ec915c');
    expect(getLanguageColor('Gleam')).toBe('#ffaff3');
  });

  it('returns the fallback for unknown languages', () => {
    expect(getLanguageColor('UnknownLang')).toBe('#8b949e');
    expect(getLanguageColor('')).toBe('#8b949e');
  });

  it('does not pick up inherited object properties', () => {
    expect(getLanguageColor('constructor')).toBe('#8b949e');
    expect(getLanguageColor('toString')).toBe('#8b949e');
  });

  it('returns the fallback when the mapped color is invalid', () => {
    const colors = { Broken: 'not-a-color', Short: '#12', Good: '#abc' };
    expect(getLanguageColor('Broken', colors)).toBe('#8b949e');
    expect(getLanguageColor('Short', colors)).toBe('#8b949e');
    expect(getLanguageColor('Good', colors)).toBe('#abc');
  });
});

describe('LANGUAGE_COLORS', () => {
  it('contains only valid hex colors', () => {
    const invalid = Object.entries(LANGUAGE_COLORS).filter(([, color]) => !isValidHexColor(color));
    expect(invalid).toEqual([]);
  });

  it('uses the shared fallback as its default', () => {
    expect(LANGUAGE_COLORS.default).toBe(FALLBACK_LANGUAGE_COLOR);
  });
});
