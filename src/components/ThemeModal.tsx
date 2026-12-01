import React, { useRef } from 'react';
import { Image, Monitor, Moon, Palette, RotateCcw, Sun, Trash2, Upload, X } from 'lucide-react';
import {
  BackgroundPattern,
  BodyFontId,
  HeadingFontId,
  ThemePreferences,
  ThemePreset,
} from '../types/academic';

interface ThemeModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemePreferences;
  onChangeTheme: (next: ThemePreferences) => void;
}

const PRESET_LIST: {
  id: ThemePreset;
  name: string;
  swatch: string;
  bgHint: string;
}[] = [
  { id: 'cobalt', name: 'Cobalt Paper', swatch: '#1d4ed8', bgHint: '#f8fafc' },
  { id: 'forest', name: 'Forest Sage', swatch: '#047857', bgHint: '#f6f8f7' },
  { id: 'indigo', name: 'Midnight Indigo', swatch: '#4338ca', bgHint: '#f8f8fc' },
  { id: 'crimson', name: 'Oxblood Ivory', swatch: '#9f1239', bgHint: '#faf9f7' },
  { id: 'amber', name: 'Amber Scholar', swatch: '#b45309', bgHint: '#faf9f6' },
  { id: 'teal', name: 'Teal Lab', swatch: '#0f766e', bgHint: '#f6f9fa' },
  { id: 'slate', name: 'Graphite Mono', swatch: '#334155', bgHint: '#f8fafc' },
  { id: 'rose', name: 'Rose Quartz', swatch: '#be185d', bgHint: '#fdf8fa' },
  { id: 'ocean', name: 'Nordic Ocean', swatch: '#0369a1', bgHint: '#f5f9fc' },
  { id: 'olive', name: 'Olive Parchment', swatch: '#4d7c0f', bgHint: '#f8f9f4' },
  { id: 'plum', name: 'Royal Plum', swatch: '#6d28d9', bgHint: '#f9f7fc' },
  { id: 'copper', name: 'Copper Studio', swatch: '#c2410c', bgHint: '#faf7f5' },
  { id: 'navy', name: 'Oxford Navy', swatch: '#1e3a8a', bgHint: '#f4f6fa' },
  { id: 'lavender', name: 'Lavender Dusk', swatch: '#7e22ce', bgHint: '#faf8ff' },
  { id: 'terracotta', name: 'Terracotta Clay', swatch: '#b91c1c', bgHint: '#fbf7f4' },
  { id: 'mint', name: 'Mint Studio', swatch: '#059669', bgHint: '#f4fbf8' },
  { id: 'gold', name: 'Saffron Gold', swatch: '#a16207', bgHint: '#fcfaf4' },
  { id: 'burgundy', name: 'Deep Burgundy', swatch: '#881337', bgHint: '#faf6f7' },
];

const QUICK_ACCENT_SWATCHES = [
  '#1d4ed8',
  '#4338ca',
  '#0284c7',
  '#0f766e',
  '#047857',
  '#4d7c0f',
  '#b45309',
  '#c2410c',
  '#b91c1c',
  '#be185d',
  '#7e22ce',
  '#334155',
];

const HEADING_FONTS: { id: HeadingFontId; label: string; family: string }[] = [
  { id: 'jakarta', label: 'Plus Jakarta', family: "'Plus Jakarta Sans', sans-serif" },
  { id: 'lora', label: 'Lora Serif', family: "'Lora', Georgia, serif" },
  { id: 'playfair', label: 'Playfair Editorial', family: "'Playfair Display', Georgia, serif" },
  { id: 'space', label: 'Space Grotesk', family: "'Space Grotesk', sans-serif" },
  { id: 'merriweather', label: 'Merriweather', family: "'Merriweather', Georgia, serif" },
  { id: 'mono', label: 'JetBrains Mono', family: "'JetBrains Mono', monospace" },
];

const BODY_FONTS: { id: BodyFontId; label: string; family: string }[] = [
  { id: 'dmsans', label: 'DM Sans', family: "'DM Sans', sans-serif" },
  { id: 'inter', label: 'Inter UI', family: "'Inter', sans-serif" },
  { id: 'ibmplex', label: 'IBM Plex Sans', family: "'IBM Plex Sans', sans-serif" },
  { id: 'source', label: 'Source Sans 3', family: "'Source Sans 3', sans-serif" },
  { id: 'nunito', label: 'Nunito Sans', family: "'Nunito Sans', sans-serif" },
];

const BACKGROUND_PATTERNS: { id: BackgroundPattern; label: string }[] = [
  { id: 'solid', label: 'Solid Clean' },
  { id: 'dots', label: 'Dot Grid' },
  { id: 'grid', label: 'Graph Paper' },
  { id: 'wash', label: 'Soft Gradient' },
];

export const ThemeModal: React.FC<ThemeModalProps> = ({
  isOpen,
  onClose,
  theme,
  onChangeTheme,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const normalizedHeadingFont: HeadingFontId =
    theme.headingFont === 'sans'
      ? 'jakarta'
      : theme.headingFont === 'serif'
      ? 'lora'
      : theme.headingFont;

  const activeBodyFont: BodyFontId = theme.bodyFont ?? 'dmsans';

  const handleUploadBackground = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.78);
          onChangeTheme({
            ...theme,
            backgroundPattern: 'custom',
            backgroundImage: compressed,
            backgroundScrimOpacity: theme.backgroundScrimOpacity ?? 0.82,
          });
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-3xl p-5 sm:p-6 max-h-[90dvh] overflow-y-auto pb-safe mobile-sheet-enter">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Palette className="w-4 h-4 text-accent shrink-0" />
            <h3
              id="theme-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
            >
              Appearance, Typography &amp; Background
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            aria-label="Close theme studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* Color Mode */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Color Mode
              </span>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(theme.oledDark)}
                  onChange={(e) => onChangeTheme({ ...theme, oledDark: e.target.checked })}
                  className="rounded border-slate-300 dark:border-slate-700"
                />
                Pure Black Dark Canvas (OLED)
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: 'Light Mode', icon: Sun },
                  { id: 'dark', label: 'Dark Mode', icon: Moon },
                  { id: 'system', label: 'System Sync', icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeTheme({ ...theme, mode: id })}
                  className={`py-2.5 px-2 sm:px-3 text-[11px] sm:text-xs font-medium rounded-md border flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-colors ${
                    theme.mode === id
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 18 Accent & Canvas Presets */}
          <div>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Theme Palette ({PRESET_LIST.length} Presets)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PRESET_LIST.map((p) => {
                const selected = theme.preset === p.id && !theme.customAccentHex;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onChangeTheme({ ...theme, preset: p.id, customAccentHex: undefined })
                    }
                    className={`p-2 rounded-md border text-left flex items-center gap-2.5 transition-colors ${
                      selected
                        ? 'border-accent bg-accent-soft'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded border border-black/10 shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: p.bgHint }}
                    >
                      <span
                        className="w-3 h-3 rounded-xs"
                        style={{ backgroundColor: p.swatch }}
                      />
                    </span>
                    <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {p.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Accent Color Picker */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Custom Accent Color Override
              </span>
              {theme.customAccentHex ? (
                <button
                  type="button"
                  onClick={() => onChangeTheme({ ...theme, customAccentHex: undefined })}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset to preset
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_ACCENT_SWATCHES.map((hex) => {
                const active = theme.customAccentHex?.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onChangeTheme({ ...theme, customAccentHex: hex })}
                    aria-label={`Set custom accent ${hex}`}
                    className={`w-8 h-8 sm:w-6 sm:h-6 rounded border transition-transform ${
                      active
                        ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110 border-transparent'
                        : 'border-black/10 dark:border-white/10 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
              <label className="inline-flex items-center gap-2 ml-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="color"
                  value={theme.customAccentHex ?? '#1d4ed8'}
                  onChange={(e) => onChangeTheme({ ...theme, customAccentHex: e.target.value })}
                  className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer"
                  aria-label="Pick any custom hex color"
                />
                <span className="font-mono text-[11px]">
                  {theme.customAccentHex ?? 'Custom hex'}
                </span>
              </label>
            </div>
          </div>

          {/* Typography Fonts (6 Heading + 5 Body Fonts) */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Heading Typography ({HEADING_FONTS.length} Fonts)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {HEADING_FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeTheme({ ...theme, headingFont: f.id })}
                    className={`py-2 px-3 text-xs font-medium rounded border text-left ${
                      normalizedHeadingFont === f.id
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                    style={{ fontFamily: f.family }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Body &amp; UI Font ({BODY_FONTS.length} Fonts)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {BODY_FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeTheme({ ...theme, bodyFont: f.id })}
                    className={`py-2 px-2.5 text-xs font-medium rounded border text-center ${
                      activeBodyFont === f.id
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                    style={{ fontFamily: f.family }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Workspace Background Option */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Workspace Background
              </span>
              {theme.backgroundImage ? (
                <button
                  type="button"
                  onClick={() =>
                    onChangeTheme({
                      ...theme,
                      backgroundPattern: 'solid',
                      backgroundImage: undefined,
                    })
                  }
                  className="text-xs text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Remove Custom Image
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {BACKGROUND_PATTERNS.map((pat) => (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => onChangeTheme({ ...theme, backgroundPattern: pat.id })}
                  className={`py-2 px-2.5 text-xs font-medium rounded border transition-colors ${
                    theme.backgroundPattern === pat.id
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {pat.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className={`py-2 px-2.5 text-xs font-medium rounded border transition-colors inline-flex items-center justify-center gap-1.5 ${
                  theme.backgroundPattern === 'custom'
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Upload className="w-3.5 h-3.5" /> Photo
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleUploadBackground}
                className="hidden"
              />
            </div>

            {theme.backgroundPattern === 'custom' && theme.backgroundImage ? (
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <Image className="w-4 h-4 text-accent shrink-0" />
                  <span>Custom wallpaper active · Readability overlay:</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0.45}
                    max={0.95}
                    step={0.05}
                    value={theme.backgroundScrimOpacity ?? 0.82}
                    onChange={(e) =>
                      onChangeTheme({
                        ...theme,
                        backgroundScrimOpacity: Number(e.target.value),
                      })
                    }
                    className="w-32"
                    aria-label="Background overlay opacity"
                  />
                  <span className="font-mono text-xs w-10 text-right">
                    {Math.round((theme.backgroundScrimOpacity ?? 0.82) * 100)}%
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          {/* Layout Spacing */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Layout Spacing
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeTheme({ ...theme, compactMode: false })}
                className={`py-1.5 px-3 text-xs font-medium rounded border ${
                  !theme.compactMode
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Comfortable
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme({ ...theme, compactMode: true })}
                className={`py-1.5 px-3 text-xs font-medium rounded border ${
                  theme.compactMode
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Compact
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
