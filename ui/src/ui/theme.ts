export type ThemeName = "claw" | "knot" | "dash";
export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme =
  | "dark"
  | "light"
  | "openknot"
  | "openknot-light"
  | "dash"
  | "dash-light";

export const VALID_THEME_NAMES = new Set<ThemeName>(["claw", "knot", "dash"]);
export const VALID_THEME_MODES = new Set<ThemeMode>(["system", "light", "dark"]);
export const DEFAULT_THEME_NAME: ThemeName = "knot";
export const DEFAULT_THEME_MODE: ThemeMode = "light";
export const DEFAULT_RESOLVED_THEME: ResolvedTheme = "openknot-light";

export function prefersLightScheme(): boolean {
  return true;
}

export function resolveSystemTheme(): ResolvedTheme {
  return "light";
}

export function parseThemeSelection(
  _themeRaw: unknown,
  _modeRaw: unknown,
): { theme: ThemeName; mode: ThemeMode } {
  return { theme: DEFAULT_THEME_NAME, mode: DEFAULT_THEME_MODE };
}

export function resolveTheme(theme: ThemeName, mode: ThemeMode): ResolvedTheme {
  void theme;
  void mode;
  return DEFAULT_RESOLVED_THEME;
}
