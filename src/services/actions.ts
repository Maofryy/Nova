import { parseISO } from 'date-fns';
import { db, getSettings, updateSettings } from '../db/db';
import type {
  Certification,
  Domain,
  Module,
  ModuleStatus,
  Objective,
  Quest,
  Rhythm,
  Session,
  SessionResult,
  Slot,
} from '../db/types';
import { dayKey, uid, weekStartKey } from '../domain/dates';
import type { ImportRow } from '../domain/csv';
import { chooseModule } from '../domain/progress';
import { questProgress, type QuestProposal } from '../domain/quests';
import { levelFromXp, RULES } from '../domain/rules';
import { planRhythm, slotToAttach } from '../domain/slots';
import { hasAward, presenceOnDay, presencePoints, totalXp } from '../domain/xp';
import { requestSync } from './google';

// ---------------------------------------------------------------------------
// Horloge d'ouverture : sert à mesurer « ouverture → début de session » (< 30 s).

export const appClock = { openedAt: Date.now() };
let hiddenAt: number | null = null;

export function trackAppOpen(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 60000) {
      appClock.openedAt = Date.now();
      hiddenAt = null;
    }
  });
}

const nowIso = () => new Date().toISOString();

// ---------------------------------------------------------------------------
// Objectif actif

export async function getActiveObjective(): Promise<Objective | undefined> {
  const s = await getSettings();
  if (s.activeObjectiveId) {
    const o = await db.objectives.get(s.activeObjectiveId);
    if (o && o.status === 'active') return o;
  }
  return db.objectives.where('status').equals('active').first();
}

export function minutesPerWeek(r: Rhythm): number {
  return r.days.length * r.durationMin;
}

export async function createObjective(input: { certCode: string; targetDate: string; rhythm: Rhythm }): Promise<Objective> {
  const objective: Objective = {
    id: uid(),
    certCode: input.certCode,
    targetDate: input.targetDate,
    rhythm: input.rhythm,
    minutesPerWeek: minutesPerWeek(input.rhythm),
    status: 'active',
    createdAt: nowIso(),
  };
  await db.transaction('rw', db.objectives, db.settings, async () => {
    await db.objectives.where('status').equals('active').modify({ status: 'paused' });
    await db.objectives.add(objective);
    await updateSettings({ activeObjectiveId: objective.id });
  });
  await ensureRhythmSlots();
  return objective;
}

export async function activateObjective(id: string): Promise<void> {
  await db.transaction('rw', db.objectives, db.settings, async () => {
    await db.objectives.where('status').equals('active').modify({ status: 'paused' });
    await db.objectives.update(id, { status: 'active' });
    await updateSettings({ activeObjectiveId: id });
  });
  await ensureRhythmSlots();
}

/** Retire les créneaux futurs générés par le rythme et pas encore entamés. */
async function clearFutureRhythmSlots(objectiveId: string): Promise<void> {
  const now = Date.now();
  const sessions = await db.sessions.toArray();
  const used = new Set(sessions.map((s) => s.slotId).filter(Boolean));
  const future = (await db.slots.where('objectiveId').equals(objectiveId).toArray()).filter(
    (s) => s.fromRhythm && s.status === 'planned' && parseISO(s.start).getTime() > now && !used.has(s.id),
  );
  for (const s of future) {
    if (s.googleEventId) await db.slots.update(s.id, { status: 'cancelled', sync: 'delete', updatedAt: nowIso() });
    else await db.slots.delete(s.id);
  }
}

export async function updateObjective(
  id: string,
  patch: { targetDate?: string; rhythm?: Rhythm },
): Promise<void> {
  const o = await db.objectives.get(id);
  if (!o) return;
  const rhythmChanged = patch.rhythm && JSON.stringify(patch.rhythm) !== JSON.stringify(o.rhythm);
  await db.objectives.update(id, {
    ...(patch.targetDate ? { targetDate: patch.targetDate } : {}),
    ...(patch.rhythm ? { rhythm: patch.rhythm, minutesPerWeek: minutesPerWeek(patch.rhythm) } : {}),
    ...(rhythmChanged ? { generatedUntil: undefined } : {}),
  });
  if (rhythmChanged) {
    await clearFutureRhythmSlots(id);
    await ensureRhythmSlots();
  }
}

/** Ajoute les créneaux du rythme sur l'horizon de planification. */
export async function ensureRhythmSlots(now = new Date()): Promise<number> {
  const objective = await getActiveObjective();
  if (!objective) return 0;
  const existing = await db.slots.toArray();
  const plan = planRhythm(objective, existing, now);
  const stamp = nowIso();
  const created: Slot[] = plan.starts.map((start) => ({
    id: uid(),
    objectiveId: objective.id,
    start: start.toISOString(),
    durationMin: objective.rhythm.durationMin,
    status: 'planned',
    fromRhythm: true,
    sync: 'dirty',
    createdAt: stamp,
    updatedAt: stamp,
  }));
  await db.transaction('rw', db.slots, db.objectives, async () => {
    if (created.length) await db.slots.bulkAdd(created);
    await db.objectives.update(objective.id, { generatedUntil: plan.generatedUntil });
  });
  if (created.length) requestSync();
  return created.length;
}

// ---------------------------------------------------------------------------
// Créneaux

export async function createSlot(input: {
  start: Date;
  durationMin: number;
  moduleId?: string;
  rescheduledFromId?: string;
}): Promise<Slot> {
  const objective = await getActiveObjective();
  const stamp = nowIso();
  const slot: Slot = {
    id: uid(),
    objectiveId: objective?.id,
    moduleId: input.moduleId,
    start: input.start.toISOString(),
    durationMin: input.durationMin,
    status: 'planned',
    sync: 'dirty',
    rescheduledFromId: input.rescheduledFromId,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await db.slots.add(slot);
  requestSync();
  return slot;
}

export async function updateSlot(
  id: string,
  patch: { start?: Date; durationMin?: number; moduleId?: string | null },
): Promise<void> {
  await db.slots.update(id, {
    ...(patch.start ? { start: patch.start.toISOString() } : {}),
    ...(patch.durationMin ? { durationMin: patch.durationMin } : {}),
    ...(patch.moduleId !== undefined ? { moduleId: patch.moduleId ?? undefined } : {}),
    sync: 'dirty',
    updatedAt: nowIso(),
  });
  requestSync();
}

export async function deleteSlot(id: string): Promise<void> {
  const slot = await db.slots.get(id);
  if (!slot) return;
  await db.slots.update(id, {
    status: 'cancelled',
    sync: slot.googleEventId ? 'delete' : 'synced',
    updatedAt: nowIso(),
  });
  requestSync();
}

/**
 * Replace un créneau (report avant l'heure, ou rattrapage dans les 48 heures).
 * L'ancien passe en « replanifié » : il ne compte plus comme jour prévu.
 * L'événement Google, s'il existe, est déplacé plutôt que recréé.
 */
export async function rescheduleSlot(id: string, start: Date): Promise<Slot | undefined> {
  const old = await db.slots.get(id);
  if (!old) return undefined;
  const stamp = nowIso();
  const next: Slot = {
    id: uid(),
    objectiveId: old.objectiveId,
    moduleId: old.moduleId,
    start: start.toISOString(),
    durationMin: old.durationMin,
    status: 'planned',
    googleEventId: old.googleEventId,
    sync: 'dirty',
    rescheduledFromId: old.id,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await db.transaction('rw', db.slots, async () => {
    await db.slots.update(id, { status: 'rescheduled', googleEventId: undefined, sync: 'synced', updatedAt: stamp });
    await db.slots.add(next);
  });
  requestSync();
  return next;
}

// ---------------------------------------------------------------------------
// Sessions

export function elapsedMs(session: Session, now = Date.now()): number {
  const end = session.end ? parseISO(session.end).getTime() : now;
  const paused = session.pauses.reduce((sum, p) => {
    const ps = parseISO(p.start).getTime();
    const pe = p.end ? parseISO(p.end).getTime() : end;
    return sum + Math.max(0, pe - ps);
  }, 0);
  return Math.max(0, end - parseISO(session.start).getTime() - paused);
}

export function isPaused(session: Session): boolean {
  const last = session.pauses[session.pauses.length - 1];
  return !!last && !last.end;
}

export async function getActiveSession(): Promise<Session | undefined> {
  return db.sessions.where('status').equals('active').first();
}

export async function startSession(opts: { short?: boolean } = {}): Promise<Session> {
  const existing = await getActiveSession();
  if (existing) return existing;
  const now = new Date();
  const objective = await getActiveObjective();
  const [slots, sessions] = await Promise.all([db.slots.toArray(), db.sessions.toArray()]);
  const slot = slotToAttach(slots, sessions, now);
  let moduleId: string | undefined;
  let certCode = objective?.certCode;
  if (objective) {
    const [domains, modules] = await Promise.all([
      db.domains.where('certCode').equals(objective.certCode).toArray(),
      db.modules.where('certCode').equals(objective.certCode).toArray(),
    ]);
    moduleId = chooseModule(domains, modules, now, slot?.moduleId)?.module.id;
  }
  if (moduleId) certCode = (await db.modules.get(moduleId))?.certCode ?? certCode;
  const latency = now.getTime() - appClock.openedAt;
  const session: Session = {
    id: uid(),
    slotId: slot?.id,
    moduleId,
    certCode,
    start: now.toISOString(),
    activeMinutes: 0,
    pauses: [],
    goalMin: opts.short ? RULES.minSessionMinutes : (slot?.durationMin ?? objective?.rhythm.durationMin ?? 25),
    status: 'active',
    note: '',
    startLatencyMs: latency >= 0 && latency < 3600000 ? latency : undefined,
  };
  await db.sessions.add(session);
  return session;
}

export async function pauseSession(id: string): Promise<void> {
  const s = await db.sessions.get(id);
  if (!s || isPaused(s)) return;
  await db.sessions.update(id, { pauses: [...s.pauses, { start: nowIso() }] });
}

export async function resumeSession(id: string): Promise<void> {
  const s = await db.sessions.get(id);
  if (!s || !isPaused(s)) return;
  const pauses = s.pauses.map((p, i) => (i === s.pauses.length - 1 ? { ...p, end: nowIso() } : p));
  await db.sessions.update(id, { pauses });
}

export async function setSessionNote(id: string, note: string): Promise<void> {
  await db.sessions.update(id, { note });
}

export async function setSessionModule(id: string, moduleId: string): Promise<void> {
  const m = await db.modules.get(moduleId);
  await db.sessions.update(id, { moduleId, certCode: m?.certCode });
}

export async function finishSession(id: string): Promise<Session | undefined> {
  const s = await db.sessions.get(id);
  if (!s) return undefined;
  const end = nowIso();
  const pauses = s.pauses.map((p) => (p.end ? p : { ...p, end }));
  const done: Session = { ...s, pauses, end, status: 'finished' };
  done.activeMinutes = Math.floor(elapsedMs(done) / 60000);
  await db.sessions.put(done);
  return done;
}

export async function discardSession(id: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.xpEvents, async () => {
    await db.xpEvents.where('sessionId').equals(id).delete();
    await db.sessions.delete(id);
  });
}

export interface BilanSummary {
  presence: number;
  module: number;
  domain: number;
  quest: number;
  total: number;
  levelBefore: number;
  levelAfter: number;
}

/** Bilan : enregistre le résultat, met à jour le module et attribue l'XP. */
export async function validateBilan(sessionId: string, result: SessionResult): Promise<BilanSummary> {
  const before = totalXp(await db.xpEvents.toArray());
  const s = await db.sessions.get(sessionId);
  if (!s) throw new Error('Session introuvable');

  let presence = 0;
  await db.transaction('rw', db.sessions, db.xpEvents, async () => {
    await db.sessions.update(sessionId, { result });
    await db.xpEvents.where('sessionId').equals(sessionId).and((e) => e.reason === 'presence').delete();
    const events = await db.xpEvents.toArray();
    presence = presencePoints(s.activeMinutes, presenceOnDay(events, dayKey(s.start), sessionId));
    if (presence > 0) {
      await db.xpEvents.add({
        id: uid(),
        points: presence,
        reason: 'presence',
        date: s.end ?? nowIso(),
        sessionId,
        label: `Présence · ${s.activeMinutes} min`,
      });
    }
  });

  let module = 0;
  let domain = 0;
  if (s.moduleId) {
    const status: ModuleStatus = result === 'done' ? 'done' : result === 'review' ? 'review' : 'in_progress';
    const r = await setModuleStatus(s.moduleId, status, sessionId);
    module = r.module;
    domain = r.domain;
  }
  const quest = await awardQuests();
  const after = totalXp(await db.xpEvents.toArray());
  return {
    presence,
    module,
    domain,
    quest,
    total: after - before,
    levelBefore: levelFromXp(before).level,
    levelAfter: levelFromXp(after).level,
  };
}

// ---------------------------------------------------------------------------
// Modules, domaines, certifications

/** Change le statut d'un module et tient l'XP de progression à jour (+20 module, +100 domaine). */
export async function setModuleStatus(
  moduleId: string,
  status: ModuleStatus,
  sessionId?: string,
): Promise<{ module: number; domain: number }> {
  let moduleXp = 0;
  let domainXp = 0;
  await db.transaction('rw', db.modules, db.domains, db.xpEvents, async () => {
    const m = await db.modules.get(moduleId);
    if (!m) return;
    if (m.status !== status) await db.modules.update(moduleId, { status, statusChangedAt: nowIso() });
    const events = await db.xpEvents.toArray();
    const siblings = (await db.modules.where('domainId').equals(m.domainId).toArray()).map((x) =>
      x.id === moduleId ? { ...x, status } : x,
    );
    const domainDone = siblings.length > 0 && siblings.every((x) => x.status === 'done');
    const d = await db.domains.get(m.domainId);

    if (status === 'done') {
      if (!hasAward(events, 'module', moduleId)) {
        moduleXp = RULES.xpModule;
        await db.xpEvents.add({
          id: uid(),
          points: moduleXp,
          reason: 'module',
          date: nowIso(),
          refId: moduleId,
          sessionId,
          label: `Module terminé · ${m.title}`,
        });
      }
      if (domainDone && d && !hasAward(events, 'domain', d.id)) {
        domainXp = RULES.xpDomain;
        await db.xpEvents.add({
          id: uid(),
          points: domainXp,
          reason: 'domain',
          date: nowIso(),
          refId: d.id,
          label: `Domaine terminé · ${d.name}`,
        });
      }
    } else {
      await db.xpEvents.where('refId').equals(moduleId).and((e) => e.reason === 'module').delete();
      if (d) await db.xpEvents.where('refId').equals(d.id).and((e) => e.reason === 'domain').delete();
    }
  });
  return { module: moduleXp, domain: domainXp };
}

export async function moveModule(moduleId: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.modules, async () => {
    const m = await db.modules.get(moduleId);
    if (!m) return;
    const list = (await db.modules.where('domainId').equals(m.domainId).toArray()).sort((a, b) => a.order - b.order);
    const i = list.findIndex((x) => x.id === moduleId);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((x, k) => db.modules.update(x.id, { order: k + 1 })));
  });
}

export async function saveModule(input: Omit<Module, 'id' | 'order' | 'status'> & Partial<Pick<Module, 'id' | 'order' | 'status'>>): Promise<string> {
  if (input.id) {
    const current = await db.modules.get(input.id);
    if (current) {
      const domainChanged = current.domainId !== input.domainId;
      let order = current.order;
      if (domainChanged) order = (await db.modules.where('domainId').equals(input.domainId).count()) + 1;
      await db.modules.put({ ...current, ...input, id: current.id, order, template: false });
      return current.id;
    }
  }
  const order = (await db.modules.where('domainId').equals(input.domainId).count()) + 1;
  const id = uid();
  await db.modules.add({ ...input, id, order, status: input.status ?? 'todo', template: false });
  return id;
}

export async function deleteModule(id: string): Promise<void> {
  await db.transaction('rw', db.modules, db.xpEvents, db.slots, async () => {
    await db.modules.delete(id);
    await db.xpEvents.where('refId').equals(id).delete();
    await db.slots.where('status').equals('planned').and((s) => s.moduleId === id).modify({ moduleId: undefined });
  });
}

export async function saveDomain(input: Omit<Domain, 'id' | 'order'> & Partial<Pick<Domain, 'id' | 'order'>>): Promise<string> {
  if (input.id) {
    const current = await db.domains.get(input.id);
    if (current) {
      await db.domains.put({ ...current, ...input, id: current.id, order: current.order });
      return current.id;
    }
  }
  const order = (await db.domains.where('certCode').equals(input.certCode).count()) + 1;
  const id = uid();
  await db.domains.add({ ...input, id, order });
  return id;
}

export async function deleteDomain(id: string): Promise<void> {
  await db.transaction('rw', db.domains, db.modules, db.xpEvents, async () => {
    const ids = (await db.modules.where('domainId').equals(id).toArray()).map((m) => m.id);
    await db.modules.bulkDelete(ids);
    await db.xpEvents.where('refId').anyOf([...ids, id]).delete();
    await db.domains.delete(id);
  });
}

export async function saveCertification(cert: Certification): Promise<void> {
  await db.certifications.put(cert);
}

export async function createCertification(code: string, name: string): Promise<void> {
  const max = (await db.certifications.toArray()).reduce((m, c) => Math.max(m, c.pathOrder), 0);
  await db.certifications.add({ code, name, kind: 'exam', prerequisites: [], pathOrder: max + 1 });
}

export async function markVerified(code: string): Promise<void> {
  await db.certifications.update(code, { verifiedAt: dayKey(new Date()) });
}

export async function setObtained(code: string, obtained: boolean): Promise<void> {
  await db.certifications.update(code, { obtainedAt: obtained ? dayKey(new Date()) : undefined });
}

/** Examen réussi : +1 000 XP, certification obtenue, objectif atteint. */
export async function passExam(code: string): Promise<void> {
  await db.transaction('rw', db.certifications, db.objectives, db.xpEvents, async () => {
    await db.certifications.update(code, { obtainedAt: dayKey(new Date()) });
    await db.objectives
      .where('certCode')
      .equals(code)
      .and((o) => o.status === 'active' || o.status === 'paused')
      .modify({ status: 'achieved', achievedAt: nowIso() });
    const events = await db.xpEvents.toArray();
    if (!hasAward(events, 'certification', code)) {
      await db.xpEvents.add({
        id: uid(),
        points: RULES.xpCertification,
        reason: 'certification',
        date: nowIso(),
        refId: code,
        label: `Certification réussie · ${code}`,
      });
    }
  });
  // Les créneaux futurs de l'objectif atteint n'ont plus lieu d'être.
  const achieved = await db.objectives.where('certCode').equals(code).toArray();
  for (const o of achieved) if (o.status === 'achieved') await clearFutureRhythmSlots(o.id);
  requestSync();
}

// ---------------------------------------------------------------------------
// Quêtes

export async function currentQuest(now = new Date()): Promise<Quest | undefined> {
  return db.quests.where('weekStart').equals(weekStartKey(now)).first();
}

export async function chooseQuest(p: QuestProposal, now = new Date()): Promise<void> {
  const week = weekStartKey(now);
  await db.transaction('rw', db.quests, async () => {
    const existing = await db.quests.where('weekStart').equals(week).toArray();
    await db.quests.bulkDelete(existing.filter((q) => !q.completedAt).map((q) => q.id));
    if (existing.some((q) => q.completedAt)) return;
    await db.quests.add({
      id: uid(),
      weekStart: week,
      kind: p.kind,
      target: p.target,
      refId: p.refId,
      label: p.label,
      chosenAt: nowIso(),
    });
  });
  await awardQuests();
}

/** Attribue le bonus des quêtes atteintes (une seule fois par quête). */
export async function awardQuests(now = new Date()): Promise<number> {
  const quest = await currentQuest(now);
  if (!quest || quest.completedAt) return 0;
  const objective = await getActiveObjective();
  const certCode = objective?.certCode;
  const [domains, modules, slots, sessions] = await Promise.all([
    certCode ? db.domains.where('certCode').equals(certCode).toArray() : db.domains.toArray(),
    certCode ? db.modules.where('certCode').equals(certCode).toArray() : db.modules.toArray(),
    db.slots.toArray(),
    db.sessions.toArray(),
  ]);
  const progress = questProgress(quest, { domains, modules, slots, sessions, objective, now });
  if (!progress.done) return 0;
  let points = 0;
  await db.transaction('rw', db.quests, db.xpEvents, async () => {
    await db.quests.update(quest.id, { completedAt: nowIso() });
    const events = await db.xpEvents.toArray();
    if (!hasAward(events, 'quest', quest.id)) {
      points = RULES.xpQuest;
      await db.xpEvents.add({
        id: uid(),
        points,
        reason: 'quest',
        date: nowIso(),
        refId: quest.id,
        label: `Quête réussie · ${quest.label}`,
      });
    }
  });
  return points;
}

/** À l'ouverture : compléter le planning et vérifier les quêtes. */
export async function reconcile(): Promise<void> {
  await ensureRhythmSlots();
  await awardQuests();
}

// ---------------------------------------------------------------------------
// Démarrage

export async function completeOnboarding(input: {
  obtained: string[];
  manualPrereqs: Record<string, boolean>;
  certCode: string;
  targetDate: string;
  rhythm: Rhythm;
  reminderMinutes: number;
}): Promise<void> {
  const today = dayKey(new Date());
  await db.transaction('rw', db.certifications, db.settings, async () => {
    const certs = await db.certifications.toArray();
    for (const c of certs) {
      const has = input.obtained.includes(c.code);
      if (has && !c.obtainedAt) await db.certifications.update(c.code, { obtainedAt: today });
      if (!has && c.obtainedAt) await db.certifications.update(c.code, { obtainedAt: undefined });
    }
    await updateSettings({ manualPrereqs: input.manualPrereqs, reminderMinutes: input.reminderMinutes });
  });
  await createObjective({ certCode: input.certCode, targetDate: input.targetDate, rhythm: input.rhythm });
  await updateSettings({ onboarded: true });
}

// ---------------------------------------------------------------------------
// Import relu (CSV)

export interface ImportOutcome {
  certs: number;
  domains: number;
  modules: number;
  removedTemplates: number;
}

export async function applyImport(rows: ImportRow[], opts: { replaceTemplates: boolean }): Promise<ImportOutcome> {
  const outcome: ImportOutcome = { certs: 0, domains: 0, modules: 0, removedTemplates: 0 };
  const valid = rows.filter((r) => r.errors.length === 0);
  await db.transaction('rw', [db.certifications, db.domains, db.modules, db.xpEvents, db.slots], async () => {
    const certCodes = [...new Set(valid.map((r) => r.certCode))];
    let maxOrder = (await db.certifications.toArray()).reduce((m, c) => Math.max(m, c.pathOrder), 0);
    for (const code of certCodes) {
      const cert = await db.certifications.get(code);
      if (!cert) {
        maxOrder += 1;
        await db.certifications.add({ code, name: code, kind: 'exam', prerequisites: [], pathOrder: maxOrder });
        outcome.certs++;
      }
      if (opts.replaceTemplates) {
        const templates = await db.modules.where('certCode').equals(code).and((m) => !!m.template).toArray();
        const ids = templates.map((m) => m.id);
        await db.modules.bulkDelete(ids);
        await db.xpEvents.where('refId').anyOf(ids.length ? ids : ['-']).delete();
        await db.slots.where('status').equals('planned').and((s) => !!s.moduleId && ids.includes(s.moduleId)).modify({ moduleId: undefined });
        outcome.removedTemplates += ids.length;
        const domains = await db.domains.where('certCode').equals(code).toArray();
        for (const d of domains) {
          if ((await db.modules.where('domainId').equals(d.id).count()) === 0) await db.domains.delete(d.id);
        }
        await db.certifications.update(code, { template: false });
      }
    }

    for (const r of valid) {
      const domains = await db.domains.where('certCode').equals(r.certCode).toArray();
      let domain = domains.find((d) => d.name.trim().toLowerCase() === r.domainName.trim().toLowerCase());
      if (!domain) {
        domain = {
          id: uid(),
          certCode: r.certCode,
          name: r.domainName,
          weight: r.weight ?? 0,
          order: domains.length + 1,
        };
        await db.domains.add(domain);
        outcome.domains++;
      } else if (r.weight !== undefined && r.weight !== domain.weight) {
        await db.domains.update(domain.id, { weight: r.weight });
      }
      const order = (await db.modules.where('domainId').equals(domain.id).count()) + 1;
      await db.modules.add({
        id: uid(),
        domainId: domain.id,
        certCode: r.certCode,
        title: r.title,
        type: r.type,
        durationMin: r.durationMin,
        link: r.link,
        order,
        status: 'todo',
      });
      outcome.modules++;
    }
  });
  return outcome;
}

export async function resetEverything(): Promise<void> {
  await db.delete();
  localStorage.clear();
  location.reload();
}
