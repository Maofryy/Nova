import Dexie, { type EntityTable } from 'dexie';
import type {
  Certification,
  Domain,
  Module,
  Objective,
  Quest,
  Session,
  Settings,
  Slot,
  XpEvent,
} from './types';
import { buildSeed, DEFAULT_SETTINGS } from './seed';

export class NovaDB extends Dexie {
  certifications!: EntityTable<Certification, 'code'>;
  domains!: EntityTable<Domain, 'id'>;
  modules!: EntityTable<Module, 'id'>;
  objectives!: EntityTable<Objective, 'id'>;
  slots!: EntityTable<Slot, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  xpEvents!: EntityTable<XpEvent, 'id'>;
  quests!: EntityTable<Quest, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor(name = 'nova') {
    super(name);
    this.version(1).stores({
      certifications: 'code, pathOrder',
      domains: 'id, certCode, order',
      modules: 'id, domainId, certCode, status, order',
      objectives: 'id, certCode, status',
      slots: 'id, start, status, objectiveId, sync, googleEventId',
      sessions: 'id, start, status, slotId, moduleId',
      xpEvents: 'id, date, reason, sessionId, refId',
      quests: 'id, weekStart',
      settings: 'id',
    });

    this.on('populate', (tx) => {
      const seed = buildSeed();
      void tx.table('certifications').bulkAdd(seed.certifications);
      void tx.table('domains').bulkAdd(seed.domains);
      void tx.table('modules').bulkAdd(seed.modules);
      void tx.table('settings').add({ ...DEFAULT_SETTINGS });
    });
  }
}

export const db = new NovaDB();

export const TABLES = [
  'certifications',
  'domains',
  'modules',
  'objectives',
  'slots',
  'sessions',
  'xpEvents',
  'quests',
  'settings',
] as const;

export type TableName = (typeof TABLES)[number];

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('app');
  if (s) return { ...DEFAULT_SETTINGS, ...s };
  await db.settings.put({ ...DEFAULT_SETTINGS });
  return { ...DEFAULT_SETTINGS };
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const current = await getSettings();
  await db.settings.put({ ...current, ...patch, id: 'app' });
}
