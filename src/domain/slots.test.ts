import { describe, expect, it } from 'vitest';
import type { Objective } from '../db/types';
import { missedSlotsToReschedule, planRhythm, proposeSlots, slotState, slotToAttach } from './slots';
import { d, session, slot } from '../test/factories';

const objective = (patch: Partial<Objective> = {}): Objective => ({
  id: 'o1',
  certCode: 'CIS-ITSM',
  targetDate: '2027-03-01',
  minutesPerWeek: 135,
  status: 'active',
  createdAt: d(1).toISOString(),
  rhythm: { days: [1, 3, 5], time: '18:30', durationMin: 45 },
  ...patch,
});

describe('slotState', () => {
  it('tenu, manqué, du jour, à venir', () => {
    const now = d(10, 12);
    expect(slotState(slot(d(9)), 10, now)).toBe('held');
    expect(slotState(slot(d(9)), 5, now)).toBe('missed');
    expect(slotState(slot(d(10, 8)), 0, now)).toBe('today');
    expect(slotState(slot(d(11)), 0, now)).toBe('upcoming');
    expect(slotState(slot(d(9), { status: 'rescheduled' }), 0, now)).toBe('rescheduled');
  });
});

describe('planRhythm', () => {
  it('génère les jours du rythme sur l’horizon, sans le passé', () => {
    // Jeudi 10 décembre, 20 h : le prochain créneau est vendredi 11.
    const plan = planRhythm(objective(), [], d(10, 20), 7);
    expect(plan.starts.map((s) => s.getDate())).toEqual([11, 14, 16]);
    expect(plan.generatedUntil).toBe('2026-12-17');
  });

  it('ne recrée pas ce qui a déjà été généré ni un jour déjà occupé', () => {
    const plan = planRhythm(objective({ generatedUntil: '2026-12-14' }), [slot(d(16, 7))], d(10, 20), 7);
    expect(plan.starts.map((s) => s.getDate())).toEqual([]);
  });

  it("inclut aujourd'hui si l'heure n'est pas passée", () => {
    const plan = planRhythm(objective(), [], d(11, 9), 3);
    expect(plan.starts[0].getDate()).toBe(11);
  });
});

describe('slotToAttach', () => {
  it('rattache au premier créneau du jour pas encore tenu, même passé', () => {
    const morning = slot(d(10, 7));
    const evening = slot(d(10, 19));
    expect(slotToAttach([evening, morning], [], d(10, 21))?.id).toBe(morning.id);
    const held = session(d(10, 7), 30, { slotId: morning.id });
    expect(slotToAttach([evening, morning], [held], d(10, 21))?.id).toBe(evening.id);
  });
});

describe('missedSlotsToReschedule', () => {
  it('garde les créneaux manqués depuis moins de 48 heures', () => {
    const recent = slot(d(9));
    const old = slot(d(6));
    const ids = missedSlotsToReschedule([recent, old], [], d(10, 12)).map((s) => s.id);
    expect(ids).toEqual([recent.id]);
  });
});

describe('proposeSlots', () => {
  it("propose l'heure habituelle les jours suivants, en évitant les conflits", () => {
    const now = d(10, 20);
    const busy = [{ start: d(11, 18, 0).getTime(), end: d(11, 20, 0).getTime() }];
    const out = proposeSlots({
      now,
      windowEnd: new Date(now.getTime() + 48 * 3600000),
      durationMin: 45,
      preferredTime: '18:30',
      busy,
    });
    expect(out).toHaveLength(3);
    // Le 11 à 18 h 30 est occupé : l'horaire libre le plus proche est 17 h 00 ou 20 h 00.
    const eleventh = out.find((x) => x.getDate() === 11)!;
    expect([17 * 60, 20 * 60]).toContain(eleventh.getHours() * 60 + eleventh.getMinutes());
    expect(out.some((x) => x.getDate() === 12 && x.getHours() === 18 && x.getMinutes() === 30)).toBe(true);
    for (const x of out) expect(x.getTime()).toBeGreaterThan(now.getTime());
  });
});

describe('proposeSlots · reporter', () => {
  it("ne propose que des horaires après le créneau d'origine", () => {
    const now = d(12, 16);
    const original = d(14, 18, 30);
    const out = proposeSlots({
      now,
      from: new Date(original.getTime() + 60000),
      windowEnd: new Date(original.getTime() + 48 * 3600000),
      durationMin: 45,
      preferredTime: '18:30',
      busy: [],
    });
    expect(out.length).toBeGreaterThan(0);
    for (const x of out) expect(x.getTime()).toBeGreaterThan(original.getTime());
    expect(out.some((x) => x.getDate() === 15 && x.getHours() === 18)).toBe(true);
  });
});
