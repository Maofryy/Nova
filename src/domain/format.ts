export function formatMinutes(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m}\u00a0min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h}\u00a0h` : `${h}\u00a0h\u00a0${String(r).padStart(2, '0')}`;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function pct(ratio: number): string {
  return `${Math.round(ratio * 100)} %`;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

/** « demain » → « Demain ». */
export function capitalize(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

/** Ligne de détail d'un module, sans répéter le domaine s'il est déjà dans le titre. */
export function moduleMeta(title: string, domainName: string | undefined, typeLabel: string, durationMin?: number): string {
  const parts = durationMin ? [typeLabel, `${durationMin}\u00a0min`] : [typeLabel];
  if (domainName && !title.toLowerCase().includes(domainName.toLowerCase())) parts.unshift(domainName);
  return parts.join(' · ');
}
