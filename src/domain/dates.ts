import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns';
import { fr } from 'date-fns/locale';

/** Clé de jour locale, « YYYY-MM-DD ». */
export function dayKey(d: Date | string): string {
  const date = typeof d === 'string' ? parseISO(d) : d;
  return format(date, 'yyyy-MM-dd');
}

/** Minuit local du jour indiqué. */
export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysKey(key: string, n: number): string {
  return dayKey(addDays(fromDayKey(key), n));
}

export function diffDaysKey(a: string, b: string): number {
  return differenceInCalendarDays(fromDayKey(a), fromDayKey(b));
}

/** Lundi de la semaine qui contient la date. */
export function weekStartKey(d: Date | string): string {
  const date = typeof d === 'string' ? (d.length === 10 ? fromDayKey(d) : parseISO(d)) : d;
  return dayKey(startOfWeek(date, { weekStartsOn: 1 }));
}

/** Combine une clé de jour et une heure « HH:mm » en Date locale. */
export function atTime(key: string, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = fromDayKey(key);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

export function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function hhmm(d: Date | string): string {
  const date = typeof d === 'string' ? parseISO(d) : d;
  return format(date, 'HH:mm');
}

export function fmt(d: Date | string, pattern: string): string {
  const date = typeof d === 'string' ? (d.length === 10 ? fromDayKey(d) : parseISO(d)) : d;
  return format(date, pattern, { locale: fr });
}

export function addMinutes(iso: string, minutes: number): Date {
  return new Date(parseISO(iso).getTime() + minutes * 60000);
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const WEEKDAY_SHORT = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
export const WEEKDAY_LABEL = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
/** Ordre d'affichage des jours, lundi d'abord. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function relativeLabel(target: Date, now: Date): string {
  const diffMin = Math.round((target.getTime() - now.getTime()) / 60000);
  const days = differenceInCalendarDays(target, now);
  if (Math.abs(diffMin) < 2) return 'maintenant';
  if (diffMin < 0) {
    const late = -diffMin;
    if (late < 60) return `il y a ${late} min`;
    if (days === 0) return `il y a ${Math.floor(late / 60)} h ${String(late % 60).padStart(2, '0')}`;
    return days === -1 ? 'hier' : `il y a ${-days} j`;
  }
  if (diffMin < 60) return `dans ${diffMin} min`;
  if (days === 0) return `dans ${Math.floor(diffMin / 60)} h ${String(diffMin % 60).padStart(2, '0')}`;
  if (days === 1) return 'demain';
  return `dans ${days} j`;
}
