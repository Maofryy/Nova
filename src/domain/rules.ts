// Règles du jeu (PRD, « Règles du jeu »). Elles sont réunies ici pour pouvoir être
// ajustées sans toucher au reste : XP et série se recalculent depuis l'historique.

export const RULES = {
  /** XP de présence : 1 XP par minute de session… */
  xpPerMinute: 1,
  /** …plafonné par jour, pour ne pas tout miser sur le dimanche soir. */
  dailyPresenceCap: 120,
  xpModule: 20,
  xpDomain: 100,
  xpCertification: 1000,
  /** Bonus d'une quête de la semaine réussie (non chiffré dans le PRD). */
  xpQuest: 50,
  /** 10 minutes suffisent pour garder la série. */
  minSessionMinutes: 10,
  /** Un joker par semaine sauve la série après un jour manqué. */
  jokersPerWeek: 1,
  /** Un palier tous les 500 XP. */
  xpPerLevel: 500,
  /** Un module « à revoir » remonte après 3 jours. */
  reviewAfterDays: 3,
  /** Un créneau manqué peut être replacé dans les 48 heures. */
  rescheduleWindowHours: 48,
  /** Le rythme génère des créneaux sur ces jours à venir. */
  planningHorizonDays: 21,
  /** Une certification non vérifiée depuis 6 mois déclenche un rappel. */
  verifyEveryMonths: 6,
  /** Plage horaire des créneaux proposés automatiquement. */
  dayStartHour: 7,
  dayEndHour: 22,
} as const;

export const LEVEL_NAMES = [
  'Admin',
  'Admin confirmé',
  'Implémenteur',
  'Développeur',
  'Consultant',
  'Spécialiste',
  'Expert',
  'Lead technique',
  'Architecte junior',
  'Architecte',
];

export interface LevelInfo {
  level: number;
  name: string;
  xpInLevel: number;
  xpForLevel: number;
  total: number;
}

export function levelFromXp(total: number): LevelInfo {
  const safe = Math.max(0, Math.floor(total));
  const level = Math.floor(safe / RULES.xpPerLevel) + 1;
  const idx = Math.min(level - 1, LEVEL_NAMES.length - 1);
  const extra = level - LEVEL_NAMES.length;
  const name = extra > 0 ? `${LEVEL_NAMES[idx]} ★${extra}` : LEVEL_NAMES[idx];
  return {
    level,
    name,
    xpInLevel: safe % RULES.xpPerLevel,
    xpForLevel: RULES.xpPerLevel,
    total: safe,
  };
}
