import type { Session, Slot } from '../db/types';
import { addDaysKey, dayKey, weekStartKey } from './dates';
import { RULES } from './rules';
import { activeSlots, minutesByDay } from './slots';

export type DayVerdict = 'held' | 'missed' | 'joker' | 'neutral' | 'pending';

export interface StreakResult {
  current: number;
  best: number;
  /** Verdict de chaque jour examiné (clé YYYY-MM-DD). */
  days: Map<string, DayVerdict>;
  /** Jokers encore disponibles cette semaine. */
  jokersLeftThisWeek: number;
  /** Jours sauvés par un joker. */
  jokerDays: string[];
}

/**
 * Série (PRD) : compte les jours prévus et tenus ; un jour sans créneau ne la casse pas ;
 * un joker par semaine sauve la série après un jour manqué ; 10 minutes suffisent.
 * Une séance faite un jour sans créneau compte aussi : c'est un jour tenu.
 * Un créneau replanifié n'est plus « prévu » ce jour-là : le replacer efface le manqué.
 */
export function computeStreak(slots: Slot[], sessions: Session[], now: Date): StreakResult {
  const today = dayKey(now);
  const plannedDays = new Set(activeSlots(slots).map((s) => dayKey(s.start)));
  const minutes = minutesByDay(sessions);
  const days = new Map<string, DayVerdict>();
  const jokersUsed = new Map<string, number>();
  const jokerDays: string[] = [];

  const keys = [...plannedDays, ...minutes.keys()].filter((k) => k <= today).sort();
  let current = 0;
  let best = 0;

  if (keys.length > 0) {
    for (let k = keys[0]; k <= today; k = addDaysKey(k, 1)) {
      const held = (minutes.get(k) ?? 0) >= RULES.minSessionMinutes;
      if (held) {
        current += 1;
        days.set(k, 'held');
      } else if (k === today) {
        days.set(k, plannedDays.has(k) ? 'pending' : 'neutral');
      } else if (plannedDays.has(k)) {
        const wk = weekStartKey(k);
        const used = jokersUsed.get(wk) ?? 0;
        if (used < RULES.jokersPerWeek) {
          jokersUsed.set(wk, used + 1);
          jokerDays.push(k);
          days.set(k, 'joker');
        } else {
          current = 0;
          days.set(k, 'missed');
        }
      } else {
        days.set(k, 'neutral');
      }
      best = Math.max(best, current);
    }
  }

  const thisWeek = weekStartKey(today);
  return {
    current,
    best,
    days,
    jokersLeftThisWeek: Math.max(0, RULES.jokersPerWeek - (jokersUsed.get(thisWeek) ?? 0)),
    jokerDays,
  };
}
