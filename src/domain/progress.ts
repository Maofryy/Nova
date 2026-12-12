import { parseISO } from 'date-fns';
import type { Domain, Module, Objective, Session, Slot } from '../db/types';
import { addDaysKey, dayKey, diffDaysKey, fromDayKey, weekStartKey } from './dates';
import { RULES } from './rules';
import { minutesBySlot, slotEnd, slotState } from './slots';

export interface DomainProgress {
  domain: Domain;
  modules: Module[];
  doneCount: number;
  totalCount: number;
  doneMin: number;
  totalMin: number;
  ratio: number;
}

export function domainProgress(domains: Domain[], modules: Module[]): DomainProgress[] {
  return [...domains]
    .sort((a, b) => a.order - b.order)
    .map((domain) => {
      const ms = modules.filter((m) => m.domainId === domain.id).sort((a, b) => a.order - b.order);
      const totalMin = ms.reduce((s, m) => s + m.durationMin, 0);
      const done = ms.filter((m) => m.status === 'done');
      const doneMin = done.reduce((s, m) => s + m.durationMin, 0);
      return {
        domain,
        modules: ms,
        doneCount: done.length,
        totalCount: ms.length,
        doneMin,
        totalMin,
        ratio: totalMin > 0 ? doneMin / totalMin : ms.length > 0 ? done.length / ms.length : 0,
      };
    });
}

export interface CertProgress {
  doneCount: number;
  totalCount: number;
  doneMin: number;
  totalMin: number;
  ratio: number;
}

export function certProgress(modules: Module[]): CertProgress {
  const totalMin = modules.reduce((s, m) => s + m.durationMin, 0);
  const done = modules.filter((m) => m.status === 'done');
  const doneMin = done.reduce((s, m) => s + m.durationMin, 0);
  return {
    doneCount: done.length,
    totalCount: modules.length,
    doneMin,
    totalMin,
    ratio: totalMin > 0 ? doneMin / totalMin : 0,
  };
}

export type ChoiceReason = 'imposed' | 'started' | 'review' | 'weighted' | 'recent-review';

export interface ModuleChoice {
  module: Module;
  domain?: Domain;
  reason: ChoiceReason;
}

export const CHOICE_REASON_LABEL: Record<ChoiceReason, string> = {
  imposed: 'Module choisi pour ce créneau',
  started: 'Déjà commencé : on termine d’abord',
  review: 'Marqué « à revoir » il y a plus de 3 jours',
  weighted: 'Domaine le plus lourd à l’examen et le moins avancé',
  'recent-review': 'Dernier module restant à revoir',
};

/**
 * Règle de choix du module (PRD) : 1. le module déjà commencé ; 2. un module « à revoir »
 * depuis plus de 3 jours ; 3. le prochain module du domaine le plus lourd et le moins avancé.
 */
export function chooseModule(
  domains: Domain[],
  modules: Module[],
  now: Date,
  imposedId?: string,
): ModuleChoice | undefined {
  const domainOf = (m: Module) => domains.find((d) => d.id === m.domainId);
  if (imposedId) {
    const m = modules.find((x) => x.id === imposedId && x.status !== 'done');
    if (m) return { module: m, domain: domainOf(m), reason: 'imposed' };
  }

  const started = modules
    .filter((m) => m.status === 'in_progress')
    .sort((a, b) => (b.statusChangedAt ?? '').localeCompare(a.statusChangedAt ?? ''))[0];
  if (started) return { module: started, domain: domainOf(started), reason: 'started' };

  const limit = now.getTime() - RULES.reviewAfterDays * 86400000;
  const review = modules
    .filter((m) => m.status === 'review' && m.statusChangedAt && parseISO(m.statusChangedAt).getTime() <= limit)
    .sort((a, b) => (a.statusChangedAt ?? '').localeCompare(b.statusChangedAt ?? ''))[0];
  if (review) return { module: review, domain: domainOf(review), reason: 'review' };

  const ranked = domainProgress(domains, modules)
    .filter((p) => p.modules.some((m) => m.status === 'todo'))
    .sort(
      (a, b) =>
        b.domain.weight * (1 - b.ratio) - a.domain.weight * (1 - a.ratio) ||
        b.domain.weight - a.domain.weight ||
        a.domain.order - b.domain.order,
    );
  if (ranked[0]) {
    const next = ranked[0].modules.find((m) => m.status === 'todo')!;
    return { module: next, domain: ranked[0].domain, reason: 'weighted' };
  }

  const anyReview = modules
    .filter((m) => m.status === 'review')
    .sort((a, b) => (a.statusChangedAt ?? '').localeCompare(b.statusChangedAt ?? ''))[0];
  if (anyReview) return { module: anyReview, domain: domainOf(anyReview), reason: 'recent-review' };
  return undefined;
}

/** Minutes de session terminée par semaine (lundi), sur les `weeks` dernières semaines. */
export function weeklyMinutes(sessions: Session[], now: Date, weeks = 8): { week: string; minutes: number }[] {
  const current = weekStartKey(now);
  const out: { week: string; minutes: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) out.push({ week: addDaysKey(current, -7 * i), minutes: 0 });
  for (const s of sessions) {
    if (s.status !== 'finished') continue;
    const wk = weekStartKey(s.start);
    const row = out.find((r) => r.week === wk);
    if (row) row.minutes += s.activeMinutes;
  }
  return out;
}

export interface Pace {
  totalCount: number;
  doneCount: number;
  remainingMin: number;
  expectedFraction: number;
  actualFraction: number;
  expectedToDate: number;
  deltaModules: number;
  daysLeft: number;
  avgMinPerWeek: number;
  neededMinPerWeek: number;
  projectedDate?: string;
}

/** Avance ou retard sur la date cible, en supposant un rythme linéaire depuis la création de l'objectif. */
export function objectivePace(objective: Objective, modules: Module[], sessions: Session[], now: Date): Pace {
  const p = certProgress(modules);
  const today = dayKey(now);
  const startKey = dayKey(objective.createdAt);
  const span = Math.max(1, diffDaysKey(objective.targetDate, startKey));
  const elapsed = Math.max(0, diffDaysKey(today, startKey));
  const expectedFraction = Math.min(1, elapsed / span);
  const expectedToDate = Math.round(expectedFraction * p.totalCount);
  const daysLeft = diffDaysKey(objective.targetDate, today);
  const remainingMin = p.totalMin - p.doneMin;

  // Moyenne sur les semaines écoulées depuis la création de l'objectif (une à quatre).
  const weeksSince = Math.min(4, Math.max(1, diffDaysKey(weekStartKey(now), weekStartKey(objective.createdAt)) / 7 + 1));
  const lastWeeks = weeklyMinutes(sessions, now, weeksSince);
  const avgMinPerWeek = Math.round(lastWeeks.reduce((s, w) => s + w.minutes, 0) / weeksSince);
  const weeksLeft = Math.max(daysLeft / 7, 1 / 7);
  const neededMinPerWeek = Math.ceil(remainingMin / weeksLeft);
  let projectedDate: string | undefined;
  if (remainingMin <= 0) projectedDate = today;
  else if (avgMinPerWeek > 0) projectedDate = addDaysKey(today, Math.ceil((remainingMin / avgMinPerWeek) * 7));

  return {
    totalCount: p.totalCount,
    doneCount: p.doneCount,
    remainingMin,
    expectedFraction,
    actualFraction: p.ratio,
    expectedToDate,
    deltaModules: p.doneCount - expectedToDate,
    daysLeft,
    avgMinPerWeek,
    neededMinPerWeek,
    projectedDate,
  };
}

export interface Kpis {
  /** Créneaux tenus / créneaux prévus et échus cette semaine (cible 75 %). */
  holdRate: number | null;
  held: number;
  due: number;
  /** Médiane du temps entre l'ouverture et le lancement, en secondes (cible < 30 s). */
  startLatencySec: number | null;
  /** Modules terminés / modules prévus à date (cible 90 %). */
  modulesToDate: number | null;
  /** Médiane du délai de reprise après un créneau manqué, en heures (cible < 48 h). */
  recoveryHours: number | null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

export function computeKpis(slots: Slot[], sessions: Session[], pace: Pace | null, now: Date): Kpis {
  const linked = minutesBySlot(sessions);
  const week = weekStartKey(now);
  let held = 0;
  let due = 0;
  for (const s of slots) {
    if (weekStartKey(s.start) !== week) continue;
    const st = slotState(s, linked.get(s.id) ?? 0, now);
    if (st === 'held') {
      held++;
      due++;
    } else if (st === 'missed') due++;
  }

  const latencies = sessions
    .filter((s) => typeof s.startLatencyMs === 'number')
    .sort((a, b) => b.start.localeCompare(a.start))
    .slice(0, 10)
    .map((s) => (s.startLatencyMs ?? 0) / 1000);

  const finished = sessions.filter((s) => s.status === 'finished').map((s) => parseISO(s.start).getTime());
  const recoveries: number[] = [];
  for (const s of slots) {
    const end = slotEnd(s).getTime();
    const missed =
      slotState(s, linked.get(s.id) ?? 0, now) === 'missed' ||
      (s.status === 'rescheduled' && parseISO(s.updatedAt).getTime() > end);
    if (!missed) continue;
    const next = finished.filter((t) => t > end).sort((a, b) => a - b)[0];
    if (next) recoveries.push((next - end) / 3600000);
  }

  return {
    holdRate: due > 0 ? held / due : null,
    held,
    due,
    startLatencySec: median(latencies),
    modulesToDate: pace && pace.expectedToDate > 0 ? pace.doneCount / pace.expectedToDate : null,
    recoveryHours: median(recoveries),
  };
}

export function isVerificationStale(verifiedAt: string | undefined, now: Date): boolean {
  if (!verifiedAt) return true;
  const limit = new Date(now);
  limit.setMonth(limit.getMonth() - RULES.verifyEveryMonths);
  return fromDayKey(verifiedAt).getTime() < limit.getTime();
}
