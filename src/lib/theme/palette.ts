import { palettes as colorPalettes } from './colors';

export type ThemeColors = Record<keyof typeof colorPalettes.dark, string>;
export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export const palettes: Record<ResolvedTheme, ThemeColors> = colorPalettes;

export function colorWithAlpha(color: string, alpha: string): string {
  const rawHex = color.slice(1);
  const hex =
    rawHex.length === 3 ? [...rawHex].map((channel) => channel + channel).join('') : rawHex;
  return `#${hex}${alpha}`;
}

export function parseThemePreference(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function resolveTheme(
  preference: ThemePreference,
  system: string | null | undefined
): ResolvedTheme {
  return preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
}

export function themeVariables(colors: ThemeColors) {
  return Object.fromEntries(
    Object.entries(colors).map(([name, color]) => {
      const hex = colorWithAlpha(color, '').slice(1);
      const rgb = [0, 2, 4].map((start) => parseInt(hex.slice(start, start + 2), 16));
      return [`--color-${name}`, rgb.join(' ')];
    })
  );
}
