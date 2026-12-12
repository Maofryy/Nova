import type { Session, Slot } from '../db/types';

let n = 0;
export function slot(start: Date, patch: Partial<Slot> = {}): Slot {
  n++;
  return {
    id: `slot-${n}`,
    start: start.toISOString(),
    durationMin: 45,
    status: 'planned',
    sync: 'synced',
    createdAt: start.toISOString(),
    updatedAt: start.toISOString(),
    ...patch,
  };
}

export function session(start: Date, minutes: number, patch: Partial<Session> = {}): Session {
  n++;
  return {
    id: `session-${n}`,
    start: start.toISOString(),
    end: new Date(start.getTime() + minutes * 60000).toISOString(),
    activeMinutes: minutes,
    pauses: [],
    goalMin: 45,
    status: 'finished',
    note: '',
    ...patch,
  };
}

/** Date locale : jour J (décembre 2026), heure h. */
export function d(day: number, h = 18, m = 30): Date {
  return new Date(2026, 11, day, h, m);
}
