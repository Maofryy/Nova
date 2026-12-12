import type { XpEvent } from '../db/types';
import { dayKey } from './dates';
import { RULES } from './rules';

export function totalXp(events: XpEvent[]): number {
  return events.reduce((sum, e) => sum + e.points, 0);
}

export function xpOnDay(events: XpEvent[], key: string): number {
  return events.filter((e) => dayKey(e.date) === key).reduce((s, e) => s + e.points, 0);
}

export function presenceOnDay(events: XpEvent[], key: string, excludeSessionId?: string): number {
  return events
    .filter((e) => e.reason === 'presence' && dayKey(e.date) === key && e.sessionId !== excludeSessionId)
    .reduce((s, e) => s + e.points, 0);
}

/** XP de présence d'une session : 1 XP par minute, dans la limite du plafond du jour. */
export function presencePoints(activeMinutes: number, alreadyToday: number): number {
  const raw = Math.max(0, Math.floor(activeMinutes)) * RULES.xpPerMinute;
  return Math.max(0, Math.min(raw, RULES.dailyPresenceCap - alreadyToday));
}

export function hasAward(events: XpEvent[], reason: XpEvent['reason'], refId: string): boolean {
  return events.some((e) => e.reason === reason && e.refId === refId);
}
