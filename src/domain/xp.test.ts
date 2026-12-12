import { describe, expect, it } from 'vitest';
import { presencePoints } from './xp';
import { levelFromXp } from './rules';

describe('XP', () => {
  it('1 XP par minute, plafonné à 120 par jour', () => {
    expect(presencePoints(45, 0)).toBe(45);
    expect(presencePoints(90, 60)).toBe(60);
    expect(presencePoints(30, 120)).toBe(0);
  });

  it('un palier tous les 500 XP, d’Admin à Architecte', () => {
    expect(levelFromXp(0)).toMatchObject({ level: 1, name: 'Admin', xpInLevel: 0 });
    expect(levelFromXp(1240)).toMatchObject({ level: 3, name: 'Implémenteur', xpInLevel: 240 });
    expect(levelFromXp(4600).name).toBe('Architecte');
    expect(levelFromXp(5100).name).toBe('Architecte ★1');
  });
});
