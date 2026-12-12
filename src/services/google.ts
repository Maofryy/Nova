import { parseISO } from 'date-fns';
import { db, getSettings, updateSettings } from '../db/db';
import type { Slot } from '../db/types';
import { uid } from '../domain/dates';
import type { Interval } from '../domain/slots';

// Google Agenda, sans serveur : jeton OAuth obtenu dans le navigateur (Google Identity
// Services) et appels directs à l'API Calendar. Nova n'écrit que dans son agenda dédié
// « Révisions » (portée calendar.app.created) : les rendez-vous existants ne sont jamais
// modifiés. La portée freebusy sert seulement à éviter les conflits quand Nova propose un horaire.

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.freebusy',
].join(' ');
const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN_KEY = 'nova.google.token';

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

type Listener = () => void;
const listeners = new Set<Listener>();

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'error';
  lastSyncAt?: string;
  message?: string;
}

let status: SyncStatus = { state: 'idle' };

export function getSyncStatus(): SyncStatus {
  return status;
}

export function subscribeGoogle(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function setStatus(next: SyncStatus) {
  status = next;
  listeners.forEach((l) => l());
}

export function envClientId(): string | undefined {
  const v = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  return v && v.trim() ? v.trim() : undefined;
}

export async function resolveClientId(): Promise<string | undefined> {
  const s = await getSettings();
  return s.googleClientId?.trim() || envClientId();
}

function readToken(): StoredToken | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as StoredToken;
    return t.expiresAt > Date.now() + 30000 ? t : null;
  } catch {
    return null;
  }
}

export function hasValidToken(): boolean {
  return readToken() !== null;
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  listeners.forEach((l) => l());
}

// --- Google Identity Services -------------------------------------------------

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken(opts?: { prompt?: string }): void;
}

interface GoogleOAuth2 {
  initTokenClient(cfg: {
    client_id: string;
    scope: string;
    callback: (r: TokenResponse) => void;
    error_callback?: (e: { type: string; message?: string }) => void;
  }): TokenClient;
  revoke(token: string, done?: () => void): void;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  }
}

let gisPromise: Promise<GoogleOAuth2> | null = null;

function loadGis(): Promise<GoogleOAuth2> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => {
      const o = window.google?.accounts?.oauth2;
      if (o) resolve(o);
      else reject(new Error('Google Identity Services indisponible'));
    };
    s.onerror = () => {
      gisPromise = null;
      reject(new Error('Impossible de charger Google (hors ligne ?)'));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** Ouvre la fenêtre Google. À appeler depuis un geste de l'utilisateur (sinon le popup est bloqué). */
export async function connectGoogle(): Promise<void> {
  const clientId = await resolveClientId();
  if (!clientId) throw new Error('Renseigne d’abord l’identifiant client OAuth dans Réglages.');
  const oauth2 = await loadGis();
  const settings = await getSettings();
  await new Promise<void>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: (r) => {
        if (r.error || !r.access_token) {
          reject(new Error(r.error_description || r.error || 'Connexion refusée'));
          return;
        }
        const token: StoredToken = {
          accessToken: r.access_token,
          expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000,
        };
        localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
        resolve();
      },
      error_callback: (e) => reject(new Error(e.message || 'Fenêtre Google fermée')),
    });
    client.requestAccessToken({ prompt: settings.googleConnectedAt ? '' : 'consent' });
  });
  await updateSettings({ googleConnectedAt: new Date().toISOString() });
  listeners.forEach((l) => l());
  await syncNow();
}

export async function disconnectGoogle(): Promise<void> {
  const t = readToken();
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t.accessToken);
  clearToken();
  await updateSettings({ googleConnectedAt: undefined });
  setStatus({ state: 'idle' });
}

// --- API Calendar ---------------------------------------------------------------

class AuthError extends Error {}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const t = readToken();
  if (!t) throw new AuthError('Session Google expirée');
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${t.accessToken}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  if (res.status === 401) {
    clearToken();
    throw new AuthError('Session Google expirée');
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((body as { error?: { message?: string } }).error?.message || `Erreur Google ${res.status}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return body as T;
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

async function ensureCalendar(): Promise<string> {
  const s = await getSettings();
  if (s.googleCalendarId) return s.googleCalendarId;
  const cal = await api<{ id: string }>('/calendars', {
    method: 'POST',
    body: JSON.stringify({
      summary: s.calendarName || 'Révisions',
      description: 'Créneaux de révision planifiés par Nova.',
      timeZone: timeZone(),
    }),
  });
  await updateSettings({ googleCalendarId: cal.id });
  return cal.id;
}

interface GEvent {
  id: string;
  status?: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> };
}

export function appUrl(): string {
  return `${location.origin}${import.meta.env.BASE_URL}`;
}

async function eventBody(slot: Slot, reminderMinutes: number) {
  const [objective, module] = await Promise.all([
    slot.objectiveId ? db.objectives.get(slot.objectiveId) : undefined,
    slot.moduleId ? db.modules.get(slot.moduleId) : undefined,
  ]);
  const cert = module?.certCode ?? objective?.certCode;
  const start = parseISO(slot.start);
  const end = new Date(start.getTime() + slot.durationMin * 60000);
  const lines = ['Créneau de révision planifié par Nova.', `Ouvrir Nova : ${appUrl()}`];
  if (module?.link) lines.push(`Cours : ${module.link}`);
  return {
    summary: `Nova · ${cert ? `${cert} · ` : ''}${module?.title ?? 'Révision'}`,
    description: lines.join('\n'),
    start: { dateTime: start.toISOString(), timeZone: timeZone() },
    end: { dateTime: end.toISOString(), timeZone: timeZone() },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: reminderMinutes }] },
    extendedProperties: { private: { novaSlotId: slot.id } },
  };
}

async function push(calendarId: string, reminderMinutes: number): Promise<void> {
  const horizon = Date.now() - 86400000;
  const slots = await db.slots.where('sync').anyOf(['dirty', 'delete', 'error']).toArray();
  for (const slot of slots) {
    const cal = encodeURIComponent(calendarId);
    try {
      if (slot.sync === 'delete' || slot.status !== 'planned') {
        if (slot.googleEventId) {
          await api(`/calendars/${cal}/events/${encodeURIComponent(slot.googleEventId)}`, { method: 'DELETE' }).catch((e) => {
            const st = (e as { status?: number }).status;
            if (st !== 404 && st !== 410) throw e;
          });
        }
        await db.slots.update(slot.id, { sync: 'synced', googleEventId: undefined });
        continue;
      }
      // Les créneaux passés ne sont pas envoyés après coup.
      if (!slot.googleEventId && parseISO(slot.start).getTime() < horizon) {
        await db.slots.update(slot.id, { sync: 'synced' });
        continue;
      }
      const body = await eventBody(slot, reminderMinutes);
      if (slot.googleEventId) {
        try {
          await api(`/calendars/${cal}/events/${encodeURIComponent(slot.googleEventId)}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          });
          await db.slots.update(slot.id, { sync: 'synced' });
          continue;
        } catch (e) {
          const st = (e as { status?: number }).status;
          if (st !== 404 && st !== 410) throw e;
        }
      }
      const created = await api<GEvent>(`/calendars/${cal}/events`, { method: 'POST', body: JSON.stringify(body) });
      await db.slots.update(slot.id, { sync: 'synced', googleEventId: created.id });
    } catch (e) {
      if (e instanceof AuthError) throw e;
      const st = (e as { status?: number }).status;
      // Agenda supprimé côté Google : on le recrée au prochain passage.
      if (st === 404) await updateSettings({ googleCalendarId: undefined });
      await db.slots.update(slot.id, { sync: 'error' });
      throw e;
    }
  }
}

/** Reprend dans Nova les déplacements et suppressions faits dans l'agenda « Révisions ». */
async function pull(calendarId: string): Promise<void> {
  const timeMin = new Date(Date.now() - 7 * 86400000).toISOString();
  const timeMax = new Date(Date.now() + 90 * 86400000).toISOString();
  const params = new URLSearchParams({ timeMin, timeMax, showDeleted: 'true', singleEvents: 'true', maxResults: '500' });
  const res = await api<{ items?: GEvent[] }>(`/calendars/${encodeURIComponent(calendarId)}/events?${params}`);
  const slots = await db.slots.toArray();
  const byEvent = new Map(slots.filter((s) => s.googleEventId).map((s) => [s.googleEventId!, s]));
  const objectiveId = (await getSettings()).activeObjectiveId;
  for (const ev of res.items ?? []) {
    const slot = byEvent.get(ev.id) ?? slots.find((s) => s.id === ev.extendedProperties?.private?.novaSlotId);
    const startIso = ev.start?.dateTime;
    const endIso = ev.end?.dateTime;
    if (slot) {
      if (slot.sync !== 'synced') continue; // modification locale prioritaire
      if (ev.status === 'cancelled') {
        if (slot.status === 'planned') await db.slots.update(slot.id, { status: 'cancelled', googleEventId: undefined, updatedAt: new Date().toISOString() });
        continue;
      }
      if (!startIso || !endIso) continue;
      const start = parseISO(startIso);
      const durationMin = Math.round((parseISO(endIso).getTime() - start.getTime()) / 60000);
      if (start.toISOString() !== parseISO(slot.start).toISOString() || durationMin !== slot.durationMin) {
        await db.slots.update(slot.id, { start: start.toISOString(), durationMin, updatedAt: new Date().toISOString() });
      }
    } else if (ev.status !== 'cancelled' && startIso && endIso) {
      // Événement ajouté directement dans l'agenda « Révisions » : il devient un créneau.
      const start = parseISO(startIso);
      const stamp = new Date().toISOString();
      await db.slots.add({
        id: uid(),
        objectiveId,
        start: start.toISOString(),
        durationMin: Math.max(10, Math.round((parseISO(endIso).getTime() - start.getTime()) / 60000)),
        status: 'planned',
        googleEventId: ev.id,
        sync: 'synced',
        createdAt: stamp,
        updatedAt: stamp,
      });
    }
  }
}

let syncing: Promise<void> | null = null;

export async function syncNow(): Promise<void> {
  if (syncing) return syncing;
  if (!hasValidToken()) return;
  syncing = (async () => {
    setStatus({ ...status, state: 'syncing', message: undefined });
    try {
      const s = await getSettings();
      const calendarId = await ensureCalendar();
      await push(calendarId, s.reminderMinutes);
      await pull(calendarId);
      setStatus({ state: 'idle', lastSyncAt: new Date().toISOString() });
    } catch (e) {
      setStatus({ state: 'error', lastSyncAt: status.lastSyncAt, message: (e as Error).message });
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Synchronisation différée après une modification, si un jeton est disponible. */
export function requestSync(): void {
  if (typeof window === 'undefined') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (hasValidToken() && navigator.onLine) void syncNow();
  }, 800);
}

/** Plages occupées de l'agenda principal (pour proposer un horaire libre). Vide si non relié. */
export async function busyIntervals(from: Date, to: Date): Promise<Interval[]> {
  if (!hasValidToken() || !navigator.onLine) return [];
  try {
    const res = await api<{ calendars?: Record<string, { busy?: { start: string; end: string }[] }> }>('/freeBusy', {
      method: 'POST',
      body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: 'primary' }] }),
    });
    return Object.values(res.calendars ?? {}).flatMap((c) =>
      (c.busy ?? []).map((b) => ({ start: parseISO(b.start).getTime(), end: parseISO(b.end).getTime() })),
    );
  } catch {
    return [];
  }
}

/** Repousse le rappel de tous les créneaux à venir après un changement de réglage. */
export async function markFutureSlotsDirty(): Promise<void> {
  const now = new Date().toISOString();
  await db.slots
    .where('start')
    .above(now)
    .and((s) => s.status === 'planned' && !!s.googleEventId)
    .modify({ sync: 'dirty' });
  requestSync();
}
