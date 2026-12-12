import type { ModuleType } from '../db/types';

export const CSV_HEADER = ['certification', 'domaine', 'poids', 'module', 'type', 'duree_min', 'lien'] as const;

export const CSV_TEMPLATE = `${CSV_HEADER.join(',')}
CIS-ITSM,Incident Management,25,Titre du cours,cours,45,https://learning.servicenow.com/
CIS-ITSM,Problem Management,15,Titre du lab,lab,30,https://learning.servicenow.com/
`;

/** Analyse un CSV simple (séparateur virgule ou point-virgule, guillemets doubles). */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
}

const TYPE_ALIASES: Record<string, ModuleType> = {
  cours: 'cours',
  course: 'cours',
  'cours en ligne': 'cours',
  elearning: 'cours',
  'e-learning': 'cours',
  formation: 'cours',
  lab: 'lab',
  labo: 'lab',
  tp: 'lab',
  doc: 'doc',
  documentation: 'doc',
  page: 'doc',
  'page de documentation': 'doc',
  lecture: 'doc',
  video: 'video',
  vidéo: 'video',
  webinar: 'video',
  autre: 'autre',
  other: 'autre',
};

export function normalizeType(raw: string): ModuleType | undefined {
  const k = raw.trim().toLowerCase();
  if (!k) return 'cours';
  return TYPE_ALIASES[k];
}

export interface ImportRow {
  line: number;
  certCode: string;
  domainName: string;
  weight?: number;
  title: string;
  type: ModuleType;
  durationMin: number;
  link?: string;
  errors: string[];
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z_]/g, '');
}

const HEADER_ALIASES: Record<string, (typeof CSV_HEADER)[number]> = {
  certification: 'certification',
  cert: 'certification',
  code: 'certification',
  domaine: 'domaine',
  domain: 'domaine',
  poids: 'poids',
  weight: 'poids',
  module: 'module',
  titre: 'module',
  title: 'module',
  type: 'type',
  duree_min: 'duree_min',
  duree: 'duree_min',
  dureemin: 'duree_min',
  duration: 'duree_min',
  minutes: 'duree_min',
  lien: 'lien',
  link: 'lien',
  url: 'lien',
};

export interface ParsedImport {
  rows: ImportRow[];
  headerError?: string;
}

/** Transforme le texte collé en lignes à relire. Rien n'est écrit ici. */
export function parseImport(text: string): ParsedImport {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], headerError: 'Le fichier est vide.' };
  const header = table[0].map((h) => HEADER_ALIASES[normalizeHeader(h)]);
  const idx = (k: (typeof CSV_HEADER)[number]) => header.indexOf(k);
  const missing = (['certification', 'domaine', 'module'] as const).filter((k) => idx(k) < 0);
  if (missing.length > 0) {
    return {
      rows: [],
      headerError: `Colonnes manquantes : ${missing.join(', ')}. En-tête attendu : ${CSV_HEADER.join(',')}`,
    };
  }
  const get = (r: string[], k: (typeof CSV_HEADER)[number]) => (idx(k) >= 0 ? (r[idx(k)] ?? '').trim() : '');

  const rows = table.slice(1).map((r, i): ImportRow => {
    const errors: string[] = [];
    const certCode = get(r, 'certification').toUpperCase();
    const domainName = get(r, 'domaine');
    const title = get(r, 'module');
    if (!certCode) errors.push('certification vide');
    if (!domainName) errors.push('domaine vide');
    if (!title) errors.push('titre vide');

    const rawWeight = get(r, 'poids').replace('%', '').replace(',', '.');
    let weight: number | undefined;
    if (rawWeight) {
      weight = Number(rawWeight);
      if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
        errors.push(`poids invalide « ${rawWeight} »`);
        weight = undefined;
      }
    }

    const rawType = get(r, 'type');
    const type = normalizeType(rawType);
    if (!type) errors.push(`type inconnu « ${rawType} »`);

    const rawDur = get(r, 'duree_min');
    let durationMin = 30;
    if (rawDur) {
      const n = Number(rawDur.replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0 || n > 1440) errors.push(`durée invalide « ${rawDur} »`);
      else durationMin = Math.round(n);
    }

    const rawLink = get(r, 'lien');
    let link: string | undefined;
    if (rawLink) {
      try {
        const u = new URL(rawLink);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('protocole');
        link = u.toString();
      } catch {
        errors.push('lien invalide');
      }
    }

    return {
      line: i + 2,
      certCode,
      domainName,
      weight,
      title,
      type: type ?? 'autre',
      durationMin,
      link,
      errors,
    };
  });
  return { rows };
}

function esc(v: string | number | undefined): string {
  const s = v === undefined ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(
  rows: Array<{ certCode: string; domainName: string; weight: number; title: string; type: string; durationMin: number; link?: string }>,
): string {
  const lines = [CSV_HEADER.join(',')];
  for (const r of rows) {
    lines.push([r.certCode, r.domainName, r.weight, r.title, r.type, r.durationMin, r.link].map(esc).join(','));
  }
  return `${lines.join('\n')}\n`;
}
