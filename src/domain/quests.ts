import { parseISO } from 'date-fns';
import type { Domain, Module, Objective, Quest, QuestKind, Session, Slot } from '../db/types';
import { weekStartKey } from './dates';
import { formatMinutes, plural } from './format';
import { domainProgress } from './progress';
import { activeSlots, minutesBySlot, slotState } from './slots';

export interface QuestProposal {
  kind: QuestKind;
  target: number;
  refId?: string;
  label: string;
  detail: string;
}

export interface QuestContext {
  domains: Domain[];
  modules: Module[];
  slots: Slot[];
  sessions: Session[];
  objective?: Objective;
  now: Date;
}

function inWeek(iso: string | undefined, week: string): boolean {
  return !!iso && weekStartKey(iso) === week;
}

/** Trois quêtes au choix pour la semaine en cours. */
export function proposeQuests(ctx: QuestContext): QuestProposal[] {
  const week = weekStartKey(ctx.now);
  const out: QuestProposal[] = [];

  const open = domainProgress(ctx.domains, ctx.modules)
    .filter((p) => p.modules.some((m) => m.status !== 'done'))
    .sort((a, b) => a.totalMin - a.doneMin - (b.totalMin - b.doneMin));
  if (open[0]) {
    const left = open[0].totalCount - open[0].doneCount;
    out.push({
      kind: 'finish_domain',
      target: open[0].totalCount,
      refId: open[0].domain.id,
      label: `Finir le domaine « ${open[0].domain.name} »`,
      detail: `${plural(left, 'module restant', 'modules restants')} · ${formatMinutes(open[0].totalMin - open[0].doneMin)}`,
    });
  }

  const weekSlots = activeSlots(ctx.slots).filter((s) => inWeek(s.start, week));
  const n = Math.max(1, weekSlots.length);
  out.push({
    kind: 'hold_slots',
    target: n,
    label: n > 1 ? `Tenir tes ${n} créneaux de la semaine` : 'Tenir ton créneau de la semaine',
    detail: 'Chaque créneau tenu compte, même en 10 minutes',
  });

  const base = ctx.objective?.minutesPerWeek ?? 120;
  const minutes = Math.max(30, Math.round(base / 15) * 15);
  out.push({
    kind: 'minutes',
    target: minutes,
    label: `Réviser ${formatMinutes(minutes)} cette semaine`,
    detail: 'Toutes les sessions terminées comptent',
  });

  if (out.length < 3) {
    const remaining = ctx.modules.filter((m) => m.status !== 'done').length;
    const t = Math.min(3, Math.max(1, remaining));
    out.push({
      kind: 'modules',
      target: t,
      label: `Terminer ${plural(t, 'module', 'modules')}`,
      detail: 'Coche-les dans le bilan ou dans Parcours',
    });
  }
  return out.slice(0, 3);
}

export interface QuestProgress {
  current: number;
  target: number;
  done: boolean;
}

export function questProgress(quest: Quest, ctx: QuestContext): QuestProgress {
  const week = quest.weekStart;
  let current = 0;
  let target = quest.target;
  switch (quest.kind) {
    case 'finish_domain': {
      const ms = ctx.modules.filter((m) => m.domainId === quest.refId);
      target = Math.max(1, ms.length);
      current = ms.filter((m) => m.status === 'done').length;
      break;
    }
    case 'hold_slots': {
      const linked = minutesBySlot(ctx.sessions);
      current = activeSlots(ctx.slots).filter(
        (s) => inWeek(s.start, week) && slotState(s, linked.get(s.id) ?? 0, ctx.now) === 'held',
      ).length;
      break;
    }
    case 'minutes': {
      current = ctx.sessions
        .filter((s) => s.status === 'finished' && inWeek(s.start, week))
        .reduce((sum, s) => sum + s.activeMinutes, 0);
      break;
    }
    case 'modules': {
      current = ctx.modules.filter(
        (m) => m.status === 'done' && !!m.statusChangedAt && weekStartKey(parseISO(m.statusChangedAt)) === week,
      ).length;
      break;
    }
  }
  return { current: Math.min(current, target), target, done: current >= target };
}
