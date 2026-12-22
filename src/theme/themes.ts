import type { BackgroundThemeId } from '../shared/telemetry';

export interface ThemePalette {
  id: BackgroundThemeId;
  label: string;
  isDark: boolean;
  canvas: string;
  surface: string;
  surfaceAlt: string;
  input: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  chartGrid: string;
}

export const THEME_PRESETS: Record<Exclude<BackgroundThemeId, 'custom'>, ThemePalette> = {
  'obsidian-navy': {
    id: 'obsidian-navy',
    label: 'Obsidian Navy',
    isDark: true,
    canvas: '#070B14',
    surface: '#0D1424',
    surfaceAlt: '#0A101E',
    input: '#070B14',
    border: '#1E293B',
    textPrimary: '#F1F5F9',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    chartGrid: '#1E293B',
  },
  'deep-charcoal': {
    id: 'deep-charcoal',
    label: 'Deep Charcoal',
    isDark: true,
    canvas: '#0A0C10',
    surface: '#12151C',
    surfaceAlt: '#0E1117',
    input: '#0A0C10',
    border: '#262B36',
    textPrimary: '#F3F4F6',
    textSecondary: '#D1D5DB',
    textMuted: '#9CA3AF',
    chartGrid: '#262B36',
  },
  'midnight-slate': {
    id: 'midnight-slate',
    label: 'Midnight Blue',
    isDark: true,
    canvas: '#091526',
    surface: '#0F2038',
    surfaceAlt: '#0C1A2E',
    input: '#081220',
    border: '#1F3656',
    textPrimary: '#F1F5F9',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    chartGrid: '#1F3656',
  },
  'clinical-light': {
    id: 'clinical-light',
    label: 'Clinical Light',
    isDark: false,
    canvas: '#F1F5F9',
    surface: '#FFFFFF',
    surfaceAlt: '#F8FAFC',
    input: '#FFFFFF',
    border: '#CBD5E1',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    chartGrid: '#E2E8F0',
  },
};

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}

function shiftColor(rgb: [number, number, number], delta: number): string {
  return toHex(rgb[0] + delta, rgb[1] + delta, rgb[2] + delta);
}

function getRelativeLuminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function resolveThemePalette(
  themeId: BackgroundThemeId,
  customHex: string
): ThemePalette {
  if (themeId !== 'custom') {
    return THEME_PRESETS[themeId] ?? THEME_PRESETS['obsidian-navy'];
  }

  const rgb = parseHexRgb(customHex) ?? [7, 11, 20];
  const lum = getRelativeLuminance(rgb);
  const isDark = lum < 0.35;

  if (isDark) {
    return {
      id: 'custom',
      label: 'Custom',
      isDark: true,
      canvas: toHex(rgb[0], rgb[1], rgb[2]),
      surface: shiftColor(rgb, 12),
      surfaceAlt: shiftColor(rgb, 7),
      input: shiftColor(rgb, -4),
      border: shiftColor(rgb, 28),
      textPrimary: '#F1F5F9',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      chartGrid: shiftColor(rgb, 28),
    };
  }

  return {
    id: 'custom',
    label: 'Custom',
    isDark: false,
    canvas: toHex(rgb[0], rgb[1], rgb[2]),
    surface: shiftColor(rgb, 14),
    surfaceAlt: shiftColor(rgb, -6),
    input: '#FFFFFF',
    border: shiftColor(rgb, -32),
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#475569',
    chartGrid: shiftColor(rgb, -24),
  };
}

export function applyThemeToDocument(themeId: BackgroundThemeId, customHex: string): ThemePalette {
  const palette = resolveThemePalette(themeId, customHex);
  const root = document.documentElement;
  root.classList.toggle('dark', palette.isDark);
  root.style.colorScheme = palette.isDark ? 'dark' : 'light';
  root.style.setProperty('--sb-bg', palette.canvas);
  root.style.setProperty('--sb-surface', palette.surface);
  root.style.setProperty('--sb-surface-alt', palette.surfaceAlt);
  root.style.setProperty('--sb-input', palette.input);
  root.style.setProperty('--sb-border', palette.border);
  root.style.setProperty('--sb-text-primary', palette.textPrimary);
  root.style.setProperty('--sb-text-secondary', palette.textSecondary);
  root.style.setProperty('--sb-text-muted', palette.textMuted);
  root.style.setProperty('--sb-chart-grid', palette.chartGrid);
  return palette;
}
