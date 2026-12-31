import { LANGUAGE_COLORS } from './constants';

const HEX_COLOR = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

/** Neutral gray used when a language has no usable color. */
export const FALLBACK_LANGUAGE_COLOR = '#8b949e';

export function isValidHexColor(hex: string): boolean {
  return HEX_COLOR.test(hex);
}

/**
 * Returns the chart color for a language. Unknown languages and malformed
 * entries in `colors` get the fallback, so charts never receive a bad value.
 */
export function getLanguageColor(
  language: string,
  colors: Record<string, string> = LANGUAGE_COLORS,
): string {
  const color = Object.hasOwn(colors, language) ? colors[language] : undefined;
  return color && isValidHexColor(color) ? color : FALLBACK_LANGUAGE_COLOR;
}
