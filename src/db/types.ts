// Modèle de données de Nova (voir PRD, « Modèle de données »).
// Le niveau et la série ne sont jamais stockés : ils sont recalculés à partir de ces tables.

export type CertKind = 'exam' | 'program';
export type PrereqType = 'certification' | 'accreditation' | 'experience';

export interface Prereq {
  type: PrereqType;
  label: string;
  /** Code d'une certification précise (type « certification »). */
  certCode?: string;
  /** Exige `count` certifications dont le code commence par ce préfixe (ex. deux « CIS- »). */
  anyOfPrefix?: string;
  count?: number;
  /** Clé de la case à cocher manuelle (accréditation, expérience). */
  key?: string;
}

export interface Certification {
  code: string;
  name: string;
  kind: CertKind;
  prerequisites: Prereq[];
  /** Version du blueprint, ex. « janvier 2026 ». */
  blueprintVersion?: string;
  /** Référence de l'article du blueprint, ex. KB0011560. */
  blueprintRef?: string;
  link?: string;
  sourceLabel?: string;
  sourceUrl?: string;
  /** Date (YYYY-MM-DD) de la dernière vérification dans ServiceNow University. */
  verifiedAt?: string;
  /** Date (YYYY-MM-DD) d'obtention si la certification est déjà acquise. */
  obtainedAt?: string;
  pathOrder: number;
  notes?: string;
  /** Les modules sont des modèles génériques à remplacer par le vrai cursus. */
  template?: boolean;
}

export interface Domain {
  id: string;
  certCode: string;
  name: string;
  /** Poids à l'examen, en %. */
  weight: number;
  order: number;
}

export type ModuleType = 'cours' | 'lab' | 'doc' | 'video' | 'autre';
export type ModuleStatus = 'todo' | 'in_progress' | 'review' | 'done';

export interface Module {
  id: string;
  domainId: string;
  certCode: string;
  title: string;
  type: ModuleType;
  durationMin: number;
  link?: string;
  order: number;
  status: ModuleStatus;
  statusChangedAt?: string;
  template?: boolean;
}

export type ObjectiveStatus = 'active' | 'paused' | 'achieved' | 'abandoned';

export interface Rhythm {
  /** Jours de la semaine, 0 = dimanche … 6 = samedi. */
  days: number[];
  /** Heure de début, « HH:mm ». */
  time: string;
  durationMin: number;
}

export interface Objective {
  id: string;
  certCode: string;
  /** Date cible de l'examen, YYYY-MM-DD. */
  targetDate: string;
  minutesPerWeek: number;
  status: ObjectiveStatus;
  createdAt: string;
  rhythm: Rhythm;
  /** Dernier jour (YYYY-MM-DD) pour lequel le rythme a déjà généré des créneaux. */
  generatedUntil?: string;
  achievedAt?: string;
}

/** Statut stocké. « Tenu » et « manqué » se déduisent des sessions. */
export type SlotStatus = 'planned' | 'cancelled' | 'rescheduled';
/** local : jamais envoyé ; dirty : à envoyer ; synced ; delete : à supprimer côté Google. */
export type SyncState = 'local' | 'dirty' | 'synced' | 'delete' | 'error';

export interface Slot {
  id: string;
  objectiveId?: string;
  /** Module imposé ; sinon la règle de choix s'applique au lancement. */
  moduleId?: string;
  /** Début, ISO 8601. */
  start: string;
  durationMin: number;
  status: SlotStatus;
  fromRhythm?: boolean;
  googleEventId?: string;
  sync: SyncState;
  rescheduledFromId?: string;
  createdAt: string;
  updatedAt: string;
}

export type SessionResult = 'done' | 'in_progress' | 'review';

export interface Pause {
  start: string;
  end?: string;
}

export interface Session {
  id: string;
  slotId?: string;
  moduleId?: string;
  certCode?: string;
  start: string;
  end?: string;
  /** Minutes actives (pauses exclues), fixées à la fin de la session. */
  activeMinutes: number;
  pauses: Pause[];
  /** Objectif en minutes (durée du créneau, ou 10 en mode court). */
  goalMin: number;
  status: 'active' | 'finished';
  result?: SessionResult;
  note: string;
  /** Temps entre l'ouverture de l'application et le lancement, en ms. */
  startLatencyMs?: number;
}

export type XpReason = 'presence' | 'module' | 'domain' | 'certification' | 'quest';

export interface XpEvent {
  id: string;
  points: number;
  reason: XpReason;
  date: string;
  sessionId?: string;
  /** Module, domaine, certification ou quête concernés : garantit qu'un gain n'est compté qu'une fois. */
  refId?: string;
  label: string;
}

export type QuestKind = 'finish_domain' | 'hold_slots' | 'minutes' | 'modules';

export interface Quest {
  id: string;
  /** Lundi de la semaine, YYYY-MM-DD. */
  weekStart: string;
  kind: QuestKind;
  target: number;
  refId?: string;
  label: string;
  chosenAt: string;
  completedAt?: string;
}

export interface Settings {
  id: 'app';
  onboarded: boolean;
  activeObjectiveId?: string;
  googleClientId?: string;
  googleCalendarId?: string;
  googleConnectedAt?: string;
  calendarName: string;
  reminderMinutes: number;
  /** Cases à cocher des prérequis non vérifiables (accréditation ArchX, admission…). */
  manualPrereqs: Record<string, boolean>;
}
