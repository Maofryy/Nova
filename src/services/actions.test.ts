import { beforeEach, describe, expect, it } from 'vitest';
import { db, getSettings } from '../db/db';
import { parseImport } from '../domain/csv';
import { totalXp } from '../domain/xp';
import {
  applyImport,
  completeOnboarding,
  finishSession,
  passExam,
  rescheduleSlot,
  setModuleStatus,
  startSession,
  validateBilan,
} from './actions';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function onboard() {
  await completeOnboarding({
    obtained: ['CSA', 'CIS-DF'],
    manualPrereqs: {},
    certCode: 'CIS-ITSM',
    targetDate: '2027-03-01',
    rhythm: { days: [0, 1, 2, 3, 4, 5, 6], time: '23:59', durationMin: 45 },
    reminderMinutes: 10,
  });
}

describe('actions', () => {
  it('le référentiel est prérempli', async () => {
    expect(await db.certifications.count()).toBe(6);
    expect(await db.domains.where('certCode').equals('CIS-ITSM').count()).toBe(6);
    expect((await getSettings()).onboarded).toBe(false);
  });

  it('le démarrage crée l’objectif et les créneaux du rythme', async () => {
    await onboard();
    const s = await getSettings();
    expect(s.onboarded).toBe(true);
    expect(s.activeObjectiveId).toBeTruthy();
    expect(await db.slots.count()).toBeGreaterThanOrEqual(21);
    expect((await db.certifications.get('CIS-DF'))?.obtainedAt).toBeTruthy();
  });

  it('session → bilan : XP de présence et de module, une seule fois', async () => {
    await onboard();
    const started = await startSession();
    expect(started.moduleId).toBeTruthy();
    // Le premier module proposé : domaine le plus lourd et le moins avancé (Incident, ordre 1).
    expect(started.moduleId).toBe('d-CIS-ITSM-incident-m1');
    await db.sessions.update(started.id, { start: new Date(Date.now() - 50 * 60000).toISOString() });
    const done = await finishSession(started.id);
    expect(done?.activeMinutes).toBe(50);
    const summary = await validateBilan(started.id, 'done');
    expect(summary.presence).toBe(50);
    expect(summary.module).toBe(20);
    expect(totalXp(await db.xpEvents.toArray())).toBe(70);

    // Recocher le même module ne rapporte rien de plus.
    await setModuleStatus('d-CIS-ITSM-incident-m1', 'done');
    expect(totalXp(await db.xpEvents.toArray())).toBe(70);
    // Le décocher retire les 20 XP.
    await setModuleStatus('d-CIS-ITSM-incident-m1', 'todo');
    expect(totalXp(await db.xpEvents.toArray())).toBe(50);
  });

  it('domaine terminé : +100 XP', async () => {
    const ids = (await db.modules.where('domainId').equals('d-CIS-ITSM-cmdb').toArray()).map((m) => m.id);
    for (const id of ids) await setModuleStatus(id, 'done');
    expect(totalXp(await db.xpEvents.toArray())).toBe(ids.length * 20 + 100);
  });

  it('examen réussi : +1 000 XP et objectif atteint', async () => {
    await onboard();
    await passExam('CIS-ITSM');
    expect(totalXp(await db.xpEvents.toArray())).toBe(1000);
    expect((await db.objectives.toArray())[0].status).toBe('achieved');
    await passExam('CIS-ITSM');
    expect(totalXp(await db.xpEvents.toArray())).toBe(1000);
  });

  it('replanifier déplace le créneau et garde le lien', async () => {
    await onboard();
    const first = (await db.slots.orderBy('start').toArray())[0];
    const next = await rescheduleSlot(first.id, new Date(Date.now() + 3600000));
    expect((await db.slots.get(first.id))?.status).toBe('rescheduled');
    expect(next?.rescheduledFromId).toBe(first.id);
  });

  it('import relu : remplace les modules modèles', async () => {
    const parsed = parseImport(
      'certification,domaine,poids,module,type,duree_min,lien\nCIS-ITSM,Incident Management,25,Incident Management Fundamentals,cours,60,https://learning.servicenow.com/\n',
    );
    const out = await applyImport(parsed.rows, { replaceTemplates: true });
    expect(out.modules).toBe(1);
    expect(out.removedTemplates).toBeGreaterThan(0);
    const modules = await db.modules.where('certCode').equals('CIS-ITSM').toArray();
    expect(modules).toHaveLength(1);
    expect(await db.domains.where('certCode').equals('CIS-ITSM').count()).toBe(1);
    expect((await db.certifications.get('CIS-ITSM'))?.template).toBe(false);
  });
});
