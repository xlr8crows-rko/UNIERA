import { SubjectAccent } from '../types/academic';

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ACCENT_OPTIONS: {
  id: SubjectAccent;
  label: string;
  hex: string;
}[] = [
  { id: 'cobalt', label: 'Cobalt', hex: '#1d4ed8' },
  { id: 'indigo', label: 'Indigo', hex: '#4338ca' },
  { id: 'navy', label: 'Navy', hex: '#1e3a8a' },
  { id: 'sky', label: 'Sky Blue', hex: '#0284c7' },
  { id: 'cyan', label: 'Cyan', hex: '#0891b2' },
  { id: 'teal', label: 'Teal', hex: '#0f766e' },
  { id: 'mint', label: 'Mint', hex: '#059669' },
  { id: 'emerald', label: 'Emerald', hex: '#047857' },
  { id: 'lime', label: 'Lime', hex: '#4d7c0f' },
  { id: 'olive', label: 'Olive', hex: '#65a30d' },
  { id: 'amber', label: 'Amber', hex: '#d97706' },
  { id: 'gold', label: 'Gold', hex: '#ca8a04' },
  { id: 'orange', label: 'Orange', hex: '#ea580c' },
  { id: 'terracotta', label: 'Terracotta', hex: '#c2410c' },
  { id: 'crimson', label: 'Crimson', hex: '#b91c1c' },
  { id: 'rose', label: 'Rose', hex: '#be123c' },
  { id: 'burgundy', label: 'Burgundy', hex: '#881337' },
  { id: 'pink', label: 'Pink', hex: '#be185d' },
  { id: 'fuchsia', label: 'Fuchsia', hex: '#a21caf' },
  { id: 'violet', label: 'Violet', hex: '#6d28d9' },
  { id: 'plum', label: 'Plum', hex: '#7e22ce' },
  { id: 'slate', label: 'Graphite', hex: '#475569' },
];

export const ACCENT_STYLES: Record<
  SubjectAccent,
  {
    dot: string;
    text: string;
    bar: string;
    subtleBg: string;
  }
> = {
  cobalt: {
    dot: 'bg-blue-700 dark:bg-blue-400',
    text: 'text-blue-700 dark:text-blue-400',
    bar: 'bg-blue-700 dark:bg-blue-500',
    subtleBg: 'bg-blue-50/70 dark:bg-blue-950/40',
  },
  indigo: {
    dot: 'bg-indigo-700 dark:bg-indigo-400',
    text: 'text-indigo-700 dark:text-indigo-400',
    bar: 'bg-indigo-700 dark:bg-indigo-500',
    subtleBg: 'bg-indigo-50/70 dark:bg-indigo-950/40',
  },
  navy: {
    dot: 'bg-blue-900 dark:bg-blue-300',
    text: 'text-blue-900 dark:text-blue-300',
    bar: 'bg-blue-900 dark:bg-blue-400',
    subtleBg: 'bg-blue-50/80 dark:bg-blue-950/50',
  },
  sky: {
    dot: 'bg-sky-600 dark:bg-sky-400',
    text: 'text-sky-700 dark:text-sky-400',
    bar: 'bg-sky-600 dark:bg-sky-500',
    subtleBg: 'bg-sky-50/70 dark:bg-sky-950/40',
  },
  cyan: {
    dot: 'bg-cyan-700 dark:bg-cyan-400',
    text: 'text-cyan-700 dark:text-cyan-400',
    bar: 'bg-cyan-700 dark:bg-cyan-500',
    subtleBg: 'bg-cyan-50/70 dark:bg-cyan-950/40',
  },
  teal: {
    dot: 'bg-teal-700 dark:bg-teal-400',
    text: 'text-teal-700 dark:text-teal-400',
    bar: 'bg-teal-700 dark:bg-teal-500',
    subtleBg: 'bg-teal-50/70 dark:bg-teal-950/40',
  },
  mint: {
    dot: 'bg-emerald-500 dark:bg-emerald-300',
    text: 'text-emerald-600 dark:text-emerald-300',
    bar: 'bg-emerald-500 dark:bg-emerald-400',
    subtleBg: 'bg-emerald-50/60 dark:bg-emerald-950/30',
  },
  emerald: {
    dot: 'bg-emerald-700 dark:bg-emerald-400',
    text: 'text-emerald-700 dark:text-emerald-400',
    bar: 'bg-emerald-700 dark:bg-emerald-500',
    subtleBg: 'bg-emerald-50/70 dark:bg-emerald-950/40',
  },
  lime: {
    dot: 'bg-lime-700 dark:bg-lime-400',
    text: 'text-lime-700 dark:text-lime-400',
    bar: 'bg-lime-700 dark:bg-lime-500',
    subtleBg: 'bg-lime-50/70 dark:bg-lime-950/40',
  },
  olive: {
    dot: 'bg-lime-600 dark:bg-lime-300',
    text: 'text-lime-700 dark:text-lime-300',
    bar: 'bg-lime-600 dark:bg-lime-400',
    subtleBg: 'bg-lime-50/60 dark:bg-lime-950/30',
  },
  amber: {
    dot: 'bg-amber-600 dark:bg-amber-400',
    text: 'text-amber-700 dark:text-amber-400',
    bar: 'bg-amber-600 dark:bg-amber-500',
    subtleBg: 'bg-amber-50/70 dark:bg-amber-950/40',
  },
  gold: {
    dot: 'bg-yellow-600 dark:bg-yellow-400',
    text: 'text-yellow-700 dark:text-yellow-400',
    bar: 'bg-yellow-600 dark:bg-yellow-500',
    subtleBg: 'bg-yellow-50/70 dark:bg-yellow-950/40',
  },
  orange: {
    dot: 'bg-orange-600 dark:bg-orange-400',
    text: 'text-orange-700 dark:text-orange-400',
    bar: 'bg-orange-600 dark:bg-orange-500',
    subtleBg: 'bg-orange-50/70 dark:bg-orange-950/40',
  },
  terracotta: {
    dot: 'bg-orange-700 dark:bg-orange-300',
    text: 'text-orange-800 dark:text-orange-300',
    bar: 'bg-orange-700 dark:bg-orange-400',
    subtleBg: 'bg-orange-50/80 dark:bg-orange-950/50',
  },
  crimson: {
    dot: 'bg-red-700 dark:bg-red-400',
    text: 'text-red-700 dark:text-red-400',
    bar: 'bg-red-700 dark:bg-red-500',
    subtleBg: 'bg-red-50/70 dark:bg-red-950/40',
  },
  rose: {
    dot: 'bg-rose-700 dark:bg-rose-400',
    text: 'text-rose-700 dark:text-rose-400',
    bar: 'bg-rose-700 dark:bg-rose-500',
    subtleBg: 'bg-rose-50/70 dark:bg-rose-950/40',
  },
  burgundy: {
    dot: 'bg-rose-900 dark:bg-rose-300',
    text: 'text-rose-900 dark:text-rose-300',
    bar: 'bg-rose-900 dark:bg-rose-400',
    subtleBg: 'bg-rose-50/80 dark:bg-rose-950/50',
  },
  pink: {
    dot: 'bg-pink-700 dark:bg-pink-400',
    text: 'text-pink-700 dark:text-pink-400',
    bar: 'bg-pink-700 dark:bg-pink-500',
    subtleBg: 'bg-pink-50/70 dark:bg-pink-950/40',
  },
  fuchsia: {
    dot: 'bg-fuchsia-700 dark:bg-fuchsia-400',
    text: 'text-fuchsia-700 dark:text-fuchsia-400',
    bar: 'bg-fuchsia-700 dark:bg-fuchsia-500',
    subtleBg: 'bg-fuchsia-50/70 dark:bg-fuchsia-950/40',
  },
  violet: {
    dot: 'bg-violet-700 dark:bg-violet-400',
    text: 'text-violet-700 dark:text-violet-400',
    bar: 'bg-violet-700 dark:bg-violet-500',
    subtleBg: 'bg-violet-50/70 dark:bg-violet-950/40',
  },
  plum: {
    dot: 'bg-purple-700 dark:bg-purple-400',
    text: 'text-purple-700 dark:text-purple-400',
    bar: 'bg-purple-700 dark:bg-purple-500',
    subtleBg: 'bg-purple-50/70 dark:bg-purple-950/40',
  },
  slate: {
    dot: 'bg-slate-600 dark:bg-slate-400',
    text: 'text-slate-700 dark:text-slate-300',
    bar: 'bg-slate-600 dark:bg-slate-400',
    subtleBg: 'bg-slate-100/80 dark:bg-slate-800/50',
  },
};

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysDifference(targetISO: string, fromISO?: string): number {
  const baseStr = fromISO ?? getTodayISO();
  const [y1, m1, d1] = baseStr.split('-').map(Number);
  const [y2, m2, d2] = targetISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function formatReadableDate(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatTime12h(hhmm: string): string {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatCountdownLabel(dueDate: string): {
  label: string;
  urgency: 'overdue' | 'soon' | 'normal';
} {
  const diff = getDaysDifference(dueDate);
  if (diff < 0) {
    return {
      label: `${Math.abs(diff)}d overdue`,
      urgency: 'overdue',
    };
  }
  if (diff === 0) {
    return { label: 'Due today', urgency: 'soon' };
  }
  if (diff === 1) {
    return { label: 'Tomorrow', urgency: 'soon' };
  }
  if (diff <= 5) {
    return { label: `In ${diff} days`, urgency: 'soon' };
  }
  return { label: `In ${diff} days`, urgency: 'normal' };
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
