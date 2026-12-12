import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db } from '../db/db';
import { DEFAULT_SETTINGS } from '../db/seed';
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
} from '../db/types';
import { dayKey, weekStartKey } from '../domain/dates';
import { chooseModule, type ModuleChoice } from '../domain/progress';
import { levelFromXp, type LevelInfo } from '../domain/rules';
import { nextSlot } from '../domain/slots';
import { computeStreak, type StreakResult } from '../domain/streak';
import { totalXp, xpOnDay } from '../domain/xp';

export interface Store {
  ready: boolean;
  settings: Settings;
  certifications: Certification[];
  domains: Domain[];
  modules: Module[];
  objectives: Objective[];
  slots: Slot[];
  sessions: Session[];
  xpEvents: XpEvent[];
  quests: Quest[];
  objective?: Objective;
  activeSession?: Session;
  now: Date;
}

export interface Derived {
  streak: StreakResult;
  level: LevelInfo;
  xpToday: number;
  /** Domaines et modules de la certification de l'objectif actif. */
  objDomains: Domain[];
  objModules: Module[];
  objCert?: Certification;
  next?: Slot;
  choice?: ModuleChoice;
  quest?: Quest;
}

const StoreContext = createContext<(Store & Derived) | null>(null);

function useNow(intervalMs = 30000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    const onVis = () => document.visibilityState === 'visible' && setNow(new Date());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [intervalMs]);
  return now;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const now = useNow();
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const certifications = useLiveQuery(() => db.certifications.orderBy('pathOrder').toArray(), []);
  const domains = useLiveQuery(() => db.domains.toArray(), []);
  const modules = useLiveQuery(() => db.modules.toArray(), []);
  const objectives = useLiveQuery(() => db.objectives.toArray(), []);
  const slots = useLiveQuery(() => db.slots.orderBy('start').toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.orderBy('start').toArray(), []);
  const xpEvents = useLiveQuery(() => db.xpEvents.orderBy('date').toArray(), []);
  const quests = useLiveQuery(() => db.quests.toArray(), []);

  const ready =
    settings !== undefined &&
    !!certifications &&
    !!domains &&
    !!modules &&
    !!objectives &&
    !!slots &&
    !!sessions &&
    !!xpEvents &&
    !!quests;

  const value = useMemo(() => {
    const s: Store = {
      ready,
      settings: { ...DEFAULT_SETTINGS, ...(settings ?? {}) },
      certifications: certifications ?? [],
      domains: domains ?? [],
      modules: modules ?? [],
      objectives: objectives ?? [],
      slots: slots ?? [],
      sessions: sessions ?? [],
      xpEvents: xpEvents ?? [],
      quests: quests ?? [],
      now,
    };
    s.objective =
      s.objectives.find((o) => o.id === s.settings.activeObjectiveId && o.status === 'active') ??
      s.objectives.find((o) => o.status === 'active');
    s.activeSession = s.sessions.find((x) => x.status === 'active');

    const certCode = s.objective?.certCode;
    const objDomains = certCode ? s.domains.filter((d) => d.certCode === certCode) : [];
    const objModules = certCode ? s.modules.filter((m) => m.certCode === certCode) : [];
    const next = nextSlot(s.slots, s.sessions, now);
    const d: Derived = {
      streak: computeStreak(s.slots, s.sessions, now),
      level: levelFromXp(totalXp(s.xpEvents)),
      xpToday: xpOnDay(s.xpEvents, dayKey(now)),
      objDomains,
      objModules,
      objCert: s.certifications.find((c) => c.code === certCode),
      next,
      choice: chooseModule(objDomains, objModules, now, next?.moduleId),
      quest: s.quests.find((q) => q.weekStart === weekStartKey(now)),
    };
    return { ...s, ...d };
  }, [ready, settings, certifications, domains, modules, objectives, slots, sessions, xpEvents, quests, now]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store & Derived {
  const v = useContext(StoreContext);
  if (!v) throw new Error('StoreProvider manquant');
  return v;
}
