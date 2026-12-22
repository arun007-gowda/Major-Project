import React from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import type { BackgroundThemeId } from '../shared/telemetry';
import { THEME_PRESETS } from '../theme/themes';

interface BackgroundThemePickerProps {
  themeId: BackgroundThemeId;
  customColor: string;
  onChange: (themeId: BackgroundThemeId, customColor: string) => void;
  compact?: boolean;
}

export const BackgroundThemePicker: React.FC<BackgroundThemePickerProps> = ({
  themeId,
  customColor,
  onChange,
  compact = false,
}) => {
  const presets = Object.values(THEME_PRESETS);

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((preset) => {
          const active = themeId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              title={preset.label}
              aria-label={`Set background theme to ${preset.label}`}
              onClick={() => onChange(preset.id, customColor)}
              className={`h-6 w-6 rounded-md border transition-transform ${
                active
                  ? 'scale-110 border-cyan-400 ring-2 ring-cyan-400/30'
                  : 'border-sb hover:scale-105'
              }`}
              style={{ backgroundColor: preset.canvas }}
            />
          );
        })}
        <label
          title="Pick custom background color"
          className={`relative flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border transition-transform ${
            themeId === 'custom'
              ? 'scale-110 border-cyan-400 ring-2 ring-cyan-400/30'
              : 'border-sb hover:scale-105'
          }`}
          style={{ backgroundColor: themeId === 'custom' ? customColor : 'var(--sb-surface)' }}
        >
          <Palette className="h-3.5 w-3.5 text-cyan-400" />
          <input
            type="color"
            aria-label="Pick custom background color"
            value={customColor}
            onChange={(e) => onChange('custom', e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {presets.map((preset) => {
          const active = themeId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.id, customColor)}
              className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                active
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-sb bg-sb-surface-alt hover:border-cyan-500/50'
              }`}
            >
              <span
                className="h-8 w-8 shrink-0 rounded-md border border-slate-500/40"
                style={{ backgroundColor: preset.canvas }}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-sb-primary">{preset.label}</div>
                <div className="font-mono-tabular text-[11px] text-sb-muted">{preset.canvas}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-sb bg-sb-surface-alt px-4 py-3">
        <div className="flex items-center gap-3">
          <input
            id="customBgColor"
            type="color"
            value={customColor}
            onChange={(e) => onChange('custom', e.target.value)}
            className="h-9 w-12 cursor-pointer rounded border border-sb bg-transparent p-0.5"
          />
          <div>
            <label htmlFor="customBgColor" className="block text-xs font-semibold text-sb-primary">
              Custom Background Color
            </label>
            <div className="font-mono-tabular text-[11px] text-sb-muted">
              {themeId === 'custom'
                ? `Active custom hex: ${customColor.toUpperCase()} (text contrast auto-adjusted)`
                : 'Select any hex color — surfaces and text contrast adjust automatically'}
            </div>
          </div>
        </div>

        {themeId !== 'obsidian-navy' && (
          <button
            type="button"
            onClick={() => onChange('obsidian-navy', '#070B14')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sb bg-sb-surface px-3 py-1.5 text-xs font-medium text-sb-secondary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Obsidian Navy
          </button>
        )}
      </div>
    </div>
  );
};
