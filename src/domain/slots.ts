import { parseISO } from 'date-fns';
import type { Objective, Session, Slot } from '../db/types';
import { addDaysKey, atTime, dayKey, diffDaysKey, fromDayKey, minutesOfDay } from './dates';
import { RULES } from './rules';

export type SlotState = 'upcoming' | 'today' | 'held' | 'missed' | 'cancelled' | 'rescheduled';

export interface Interval {
  start: number;
  end: number;
}

/** Minutes actives des sessions terminées, par créneau. */
export function minutesBySlot(sessions: Session[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of sessions) {
    if (s.status !== 'finished' || !s.slotId) continue;
    map.set(s.slotId, (map.get(s.slotId) ?? 0) + s.activeMinutes);
  }
  return map;
}

/** Minutes actives des sessions terminées, par jour local. */
export function minutesByDay(sessions: Session[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of sessions) {
    if (s.status !== 'finished') continue;
    const k = dayKey(s.start);
    map.set(k, (map.get(k) ?? 0) + s.activeMinutes);
  }
  return map;
}

/**
 * État affiché d'un créneau. Un créneau est tenu dès que ses sessions totalisent la
 * session minimum ; il n'est manqué qu'une fois sa journée terminée.
 */
export function slotState(slot: Slot, linkedMinutes: number, now: Date): SlotState {
  if (slot.status === 'cancelled') return 'cancelled';
  if (slot.status === 'rescheduled') return 'rescheduled';
  if (linkedMinutes >= RULES.minSessionMinutes) return 'held';
  const d = diffDaysKey(dayKey(slot.start), dayKey(now));
  if (d < 0) return 'missed';
  if (d === 0) return 'today';
  return 'upcoming';
}

export function slotEnd(slot: Slot): Date {
  return new Date(parseISO(slot.start).getTime() + slot.durationMin * 60000);
}

export function slotInterval(slot: Pick<Slot, 'start' | 'durationMin'>): Interval {
  const start = parseISO(slot.start).getTime();
  return { start, end: start + slot.durationMin * 60000 };
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Créneaux actifs (ni annulés ni reportés). */
export function activeSlots(slots: Slot[]): Slot[] {
  return slots.filter((s) => s.status === 'planned');
}

/**
 * Créneau auquel rattacher une session lancée maintenant : le premier créneau du jour
 * pas encore tenu, même s'il est passé (on peut rattraper le soir un créneau du matin).
 */
export function slotToAttach(slots: Slot[], sessions: Session[], now: Date): Slot | undefined {
  const today = dayKey(now);
  const linked = minutesBySlot(sessions);
  return activeSlots(slots)
    .filter((s) => dayKey(s.start) === today && (linked.get(s.id) ?? 0) < RULES.minSessionMinutes)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
}

/** Prochain créneau à afficher sur Aujourd'hui : celui du jour à tenir, sinon le prochain à venir. */
export function nextSlot(slots: Slot[], sessions: Session[], now: Date): Slot | undefined {
  const attach = slotToAttach(slots, sessions, now);
  if (attach) return attach;
  const t = now.getTime();
  return activeSlots(slots)
    .filter((s) => parseISO(s.start).getTime() > t)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
}

/** Créneaux manqués encore replaçables (fenêtre de 48 heures après leur fin). */
export function missedSlotsToReschedule(slots: Slot[], sessions: Session[], now: Date): Slot[] {
  const linked = minutesBySlot(sessions);
  const windowMs = RULES.rescheduleWindowHours * 3600000;
  return slots
    .filter((s) => slotState(s, linked.get(s.id) ?? 0, now) === 'missed')
    .filter((s) => now.getTime() - slotEnd(s).getTime() <= windowMs)
    .sort((a, b) => b.start.localeCompare(a.start));
}

export interface RhythmPlan {
  starts: Date[];
  generatedUntil: string;
}

/**
 * Créneaux que le rythme doit ajouter, de la veille de l'horizon jusqu'à `horizonDays`.
 * `generatedUntil` évite de recréer un créneau que l'utilisateur a supprimé.
 */
export function planRhythm(
  objective: Objective,
  existing: Slot[],
  now: Date,
  horizonDays: number = RULES.planningHorizonDays,
): RhythmPlan {
  const today = dayKey(now);
  const last = addDaysKey(today, horizonDays);
  const from =
    objective.generatedUntil && objective.generatedUntil >= today
      ? addDaysKey(objective.generatedUntil, 1)
      : today;
  const busyDays = new Set(
    existing.filter((s) => s.status !== 'cancelled').map((s) => dayKey(s.start)),
  );
  const starts: Date[] = [];
  if (objective.rhythm.days.length === 0) return { starts, generatedUntil: last };
  for (let k = from; k <= last; k = addDaysKey(k, 1)) {
    const weekday = fromDayKey(k).getDay();
    if (!objective.rhythm.days.includes(weekday)) continue;
    if (busyDays.has(k)) continue;
    const start = atTime(k, objective.rhythm.time);
    if (start.getTime() <= now.getTime()) continue;
    starts.push(start);
  }
  return { starts, generatedUntil: last < from ? (objective.generatedUntil ?? last) : last };
}

export interface ProposalInput {
  now: Date;
  /** Dernier début autorisé. */
  windowEnd: Date;
  durationMin: number;
  /** Heure préférée « HH:mm » (celle du rythme). */
  preferredTime: string;
  /** Intervalles déjà pris (autres créneaux Nova, agenda Google). */
  busy: Interval[];
  count?: number;
  /** Premier début autorisé (par défaut : maintenant + 15 min). */
  from?: Date;
}

/** Propose jusqu'à trois horaires libres, au plus près de l'heure habituelle, jour après jour. */
export function proposeSlots(input: ProposalInput): Date[] {
  const { now, windowEnd, durationMin, preferredTime, busy, count = 3, from } = input;
  const earliest = Math.max(now.getTime() + 15 * 60000, from?.getTime() ?? 0);
  const [ph, pm] = preferredTime.split(':').map(Number);
  const preferred = (ph || 18) * 60 + (pm || 0);
  const durMs = durationMin * 60000;

  const free = (d: Date) => {
    const iv = { start: d.getTime(), end: d.getTime() + durMs };
    if (iv.start < earliest || iv.start > windowEnd.getTime()) return false;
    const startMin = minutesOfDay(d);
    if (startMin < RULES.dayStartHour * 60) return false;
    if (startMin + durationMin > RULES.dayEndHour * 60 + 30) return false;
    return !busy.some((b) => overlaps(iv, b));
  };

  const perDay: Date[][] = [];
  for (let k = dayKey(new Date(earliest)); k <= dayKey(windowEnd); k = addDaysKey(k, 1)) {
    const candidates: Date[] = [];
    for (let m = RULES.dayStartHour * 60; m <= RULES.dayEndHour * 60; m += 30) {
      const d = atTime(k, `${Math.floor(m / 60)}:${m % 60}`);
      if (free(d)) candidates.push(d);
    }
    const exact = atTime(k, preferredTime);
    if (free(exact) && !candidates.some((c) => c.getTime() === exact.getTime())) candidates.push(exact);
    candidates.sort(
      (a, b) => Math.abs(minutesOfDay(a) - preferred) - Math.abs(minutesOfDay(b) - preferred),
    );
    perDay.push(candidates);
  }

  const picked: Date[] = [];
  // Premier tour : le meilleur horaire de chaque jour.
  for (const day of perDay) {
    if (picked.length >= count) break;
    if (day[0]) picked.push(day[0]);
  }
  // Second tour si la fenêtre compte moins de jours que de propositions.
  for (const day of perDay) {
    for (const c of day.slice(1)) {
      if (picked.length >= count) break;
      if (picked.every((p) => Math.abs(p.getTime() - c.getTime()) >= 2 * 3600000)) picked.push(c);
    }
  }
  return picked.sort((a, b) => a.getTime() - b.getTime());
}
