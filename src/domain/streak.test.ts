import { describe, expect, it } from 'vitest';
import { computeStreak } from './streak';
import { d, session, slot } from '../test/factories';

// Décembre 2026 : le lundi 7, le lundi 14.
describe('computeStreak', () => {
  it('compte les jours prévus et tenus', () => {
    const slots = [slot(d(7)), slot(d(9)), slot(d(11))];
    const sessions = [session(d(7), 45), session(d(9), 12), session(d(11), 30)];
    expect(computeStreak(slots, sessions, d(11, 22)).current).toBe(3);
  });

  it('ne casse pas la série un jour sans créneau', () => {
    const slots = [slot(d(7)), slot(d(10))];
    const sessions = [session(d(7), 45), session(d(10), 45)];
    const r = computeStreak(slots, sessions, d(10, 22));
    expect(r.current).toBe(2);
    expect(r.days.get('2026-12-08')).toBe('neutral');
  });

  it('exige 10 minutes pour tenir un jour', () => {
    const slots = [slot(d(7)), slot(d(8)), slot(d(9))];
    const sessions = [session(d(7), 45), session(d(8), 9), session(d(9), 45)];
    const r = computeStreak(slots, sessions, d(9, 22));
    // Le 8 est manqué (9 min) mais le joker de la semaine le sauve.
    expect(r.days.get('2026-12-08')).toBe('joker');
    expect(r.current).toBe(2);
  });

  it('un seul joker par semaine', () => {
    const slots = [slot(d(7)), slot(d(8)), slot(d(9)), slot(d(10))];
    const sessions = [session(d(7), 45), session(d(10), 45)];
    const r = computeStreak(slots, sessions, d(10, 22));
    expect(r.days.get('2026-12-08')).toBe('joker');
    expect(r.days.get('2026-12-09')).toBe('missed');
    expect(r.current).toBe(1);
    expect(r.best).toBe(1);
    expect(r.jokersLeftThisWeek).toBe(0);
  });

  it('le joker revient la semaine suivante', () => {
    const slots = [slot(d(11)), slot(d(14)), slot(d(15))];
    const sessions = [session(d(15), 45)];
    const r = computeStreak(slots, sessions, d(15, 22));
    expect(r.days.get('2026-12-11')).toBe('joker');
    expect(r.days.get('2026-12-14')).toBe('joker');
    expect(r.current).toBe(1);
  });

  it("aujourd'hui n'est pas encore manqué", () => {
    const slots = [slot(d(7)), slot(d(8))];
    const sessions = [session(d(7), 45)];
    const r = computeStreak(slots, sessions, d(8, 9));
    expect(r.days.get('2026-12-08')).toBe('pending');
    expect(r.current).toBe(1);
    expect(r.jokersLeftThisWeek).toBe(1);
  });

  it('un créneau replanifié ne compte plus comme jour prévu', () => {
    const slots = [slot(d(7)), slot(d(8), { status: 'rescheduled' }), slot(d(9)), slot(d(10))];
    const sessions = [session(d(7), 45), session(d(9), 45), session(d(10), 45)];
    const r = computeStreak(slots, sessions, d(10, 22));
    expect(r.days.get('2026-12-08')).toBe('neutral');
    expect(r.current).toBe(3);
    expect(r.jokersLeftThisWeek).toBe(1);
  });

  it('une séance hors créneau compte comme jour tenu', () => {
    const r = computeStreak([], [session(d(12, 10), 20)], d(12, 22));
    expect(r.current).toBe(1);
  });
});
