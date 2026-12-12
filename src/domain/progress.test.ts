import { describe, expect, it } from 'vitest';
import type { Domain, Module } from '../db/types';
import { chooseModule, objectivePace } from './progress';
import { d } from '../test/factories';

const domains: Domain[] = [
  { id: 'inc', certCode: 'X', name: 'Incident', weight: 25, order: 1 },
  { id: 'chg', certCode: 'X', name: 'Change', weight: 25, order: 2 },
  { id: 'prb', certCode: 'X', name: 'Problem', weight: 15, order: 3 },
];

function mod(id: string, domainId: string, order: number, patch: Partial<Module> = {}): Module {
  return { id, domainId, certCode: 'X', title: id, type: 'cours', durationMin: 30, order, status: 'todo', ...patch };
}

describe('chooseModule', () => {
  const now = d(10, 12);

  it('1. le module déjà commencé', () => {
    const modules = [mod('a', 'inc', 1), mod('b', 'prb', 1, { status: 'in_progress', statusChangedAt: d(9).toISOString() })];
    expect(chooseModule(domains, modules, now)?.module.id).toBe('b');
  });

  it('2. un module à revoir depuis plus de 3 jours', () => {
    const modules = [
      mod('a', 'inc', 1),
      mod('r1', 'prb', 1, { status: 'review', statusChangedAt: d(8).toISOString() }),
      mod('r2', 'prb', 2, { status: 'review', statusChangedAt: d(5).toISOString() }),
    ];
    const c = chooseModule(domains, modules, now);
    expect(c?.module.id).toBe('r2');
    expect(c?.reason).toBe('review');
  });

  it('3. le domaine le plus lourd et le moins avancé', () => {
    const modules = [
      mod('i1', 'inc', 1, { status: 'done' }),
      mod('i2', 'inc', 2),
      mod('c1', 'chg', 1),
      mod('c2', 'chg', 2),
      mod('p1', 'prb', 1),
    ];
    const c = chooseModule(domains, modules, now);
    expect(c?.module.id).toBe('c1');
    expect(c?.reason).toBe('weighted');
  });

  it('respecte le module imposé par le créneau', () => {
    const modules = [mod('a', 'inc', 1), mod('b', 'prb', 1)];
    expect(chooseModule(domains, modules, now, 'b')?.reason).toBe('imposed');
  });

  it('rien à proposer quand tout est terminé', () => {
    expect(chooseModule(domains, [mod('a', 'inc', 1, { status: 'done' })], now)).toBeUndefined();
  });
});

describe('objectivePace', () => {
  it('calcule avance et retard', () => {
    const modules = Array.from({ length: 10 }, (_, i) => mod(`m${i}`, 'inc', i, { status: i < 3 ? 'done' : 'todo' }));
    const pace = objectivePace(
      {
        id: 'o',
        certCode: 'X',
        targetDate: '2026-12-31',
        createdAt: new Date(2026, 11, 1).toISOString(),
        minutesPerWeek: 90,
        status: 'active',
        rhythm: { days: [1], time: '18:00', durationMin: 90 },
      },
      modules,
      [],
      new Date(2026, 11, 16, 12),
    );
    expect(pace.expectedToDate).toBe(5);
    expect(pace.deltaModules).toBe(-2);
    expect(pace.daysLeft).toBe(15);
  });
});
