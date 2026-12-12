import type { Certification, Domain, Module, Settings } from './types';

// Base préremplie du référentiel (PRD, « Premier contenu à charger »).
// Ces données viennent de sites tiers consultés le 10 décembre 2026 : elles sont à
// confirmer dans ServiceNow University avant usage, d'où l'absence de date de vérification.

export const LINKS = {
  university: 'https://learning.servicenow.com/',
  pdi: 'https://developer.servicenow.com/',
  docs: 'https://www.servicenow.com/docs/',
  kb: (ref: string) =>
    `https://support.servicenow.com/kb?id=kb_article_view&sysparm_article=${encodeURIComponent(ref)}`,
};

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  onboarded: false,
  calendarName: 'Révisions',
  reminderMinutes: 10,
  manualPrereqs: {},
};

const SOURCES = {
  snready: { label: 'SNReady', url: 'https://snready.com/certification-paths' },
  examcrest: {
    label: 'ExamCrest',
    url: 'https://dev.to/sajeevsebastian/cis-itsm-exam-guide-2026-prerequisite-domains-and-how-to-prepare-27la',
  },
  n2: { label: 'n2.help', url: 'https://n2.help/servicenow-certification-guide-2025' },
};

export const SEED_CERTIFICATIONS: Certification[] = [
  {
    code: 'CSA',
    name: 'Certified System Administrator',
    kind: 'exam',
    prerequisites: [],
    link: LINKS.university,
    pathOrder: 1,
    notes: 'Socle de tous les parcours. Ajoute ses modules par import CSV si tu la prépares.',
  },
  {
    code: 'CIS-DF',
    name: 'CIS – Data Foundations',
    kind: 'exam',
    prerequisites: [{ type: 'certification', label: 'CSA (à vérifier)', certCode: 'CSA' }],
    blueprintRef: 'KB0012913',
    link: LINKS.kb('KB0012913'),
    sourceLabel: SOURCES.snready.label,
    sourceUrl: SOURCES.snready.url,
    pathOrder: 2,
    notes:
      'Exigée avant CIS-ITSM depuis janvier 2026. Domaines et poids à relever dans le blueprint, puis à importer.',
    template: true,
  },
  {
    code: 'CIS-ITSM',
    name: 'CIS – IT Service Management',
    kind: 'exam',
    prerequisites: [
      { type: 'certification', label: 'CSA (à vérifier)', certCode: 'CSA' },
      { type: 'certification', label: 'CIS-DF', certCode: 'CIS-DF' },
    ],
    blueprintVersion: 'janvier 2026',
    blueprintRef: 'KB0011560',
    link: LINKS.kb('KB0011560'),
    sourceLabel: SOURCES.examcrest.label,
    sourceUrl: SOURCES.examcrest.url,
    pathOrder: 3,
    template: true,
  },
  {
    code: 'CIS-HR',
    name: 'CIS – Human Resources (HRSD)',
    kind: 'exam',
    prerequisites: [{ type: 'certification', label: 'CSA (à vérifier)', certCode: 'CSA' }],
    blueprintRef: 'KB0011654',
    link: LINKS.kb('KB0011654'),
    sourceLabel: SOURCES.snready.label,
    sourceUrl: SOURCES.snready.url,
    pathOrder: 4,
    notes: 'CIS-DF non exigée. Domaines et poids à relever dans le blueprint, puis à importer.',
    template: true,
  },
  {
    code: 'CAD',
    name: 'Certified Application Developer',
    kind: 'exam',
    prerequisites: [{ type: 'certification', label: 'CSA (à vérifier)', certCode: 'CSA' }],
    link: LINKS.university,
    pathOrder: 5,
    notes: 'Exigée pour le programme CTA.',
  },
  {
    code: 'CTA',
    name: 'Certified Technical Architect',
    kind: 'program',
    prerequisites: [
      { type: 'certification', label: 'CSA', certCode: 'CSA' },
      { type: 'certification', label: 'CAD', certCode: 'CAD' },
      { type: 'certification', label: 'Deux certifications CIS', anyOfPrefix: 'CIS-', count: 2 },
      { type: 'accreditation', label: 'Accréditation ArchX', key: 'archx' },
      { type: 'experience', label: 'Admission au programme CTA', key: 'cta-admission' },
    ],
    link: LINKS.university,
    sourceLabel: SOURCES.n2.label,
    sourceUrl: SOURCES.n2.url,
    pathOrder: 6,
    notes: 'Un programme, pas un simple examen.',
  },
];

interface DomainSeed {
  slug: string;
  name: string;
  weight: number;
}

const ITSM_DOMAINS: DomainSeed[] = [
  { slug: 'incident', name: 'Incident Management', weight: 25 },
  { slug: 'change', name: 'Change Management', weight: 25 },
  { slug: 'catalog', name: 'Service Catalog et Request', weight: 25 },
  { slug: 'problem', name: 'Problem Management', weight: 15 },
  { slug: 'portfolio', name: 'Service Portfolio', weight: 5 },
  { slug: 'cmdb', name: 'CMDB', weight: 5 },
];

function templateModules(certCode: string, domainId: string, topic: string, weight: number): Module[] {
  const rows: Array<Pick<Module, 'title' | 'type' | 'durationMin' | 'link'>> = [
    { title: `Cours ServiceNow University · ${topic}`, type: 'cours', durationMin: 45, link: LINKS.university },
    { title: `Lab sur instance de développement · ${topic}`, type: 'lab', durationMin: 30, link: LINKS.pdi },
    { title: `Documentation produit · ${topic}`, type: 'doc', durationMin: 20, link: LINKS.docs },
  ];
  // Les petits domaines (5 %) n'ont pas besoin d'un lab dédié.
  const kept = weight <= 5 ? rows.filter((r) => r.type !== 'lab') : rows;
  return kept.map((r, i) => ({
    ...r,
    id: `${domainId}-m${i + 1}`,
    domainId,
    certCode,
    order: i + 1,
    status: 'todo',
    template: true,
  }));
}

export function buildSeed(): { certifications: Certification[]; domains: Domain[]; modules: Module[] } {
  const domains: Domain[] = [];
  const modules: Module[] = [];

  ITSM_DOMAINS.forEach((d, i) => {
    const id = `d-CIS-ITSM-${d.slug}`;
    domains.push({ id, certCode: 'CIS-ITSM', name: d.name, weight: d.weight, order: i + 1 });
    modules.push(...templateModules('CIS-ITSM', id, d.name, d.weight));
  });

  for (const code of ['CIS-DF', 'CIS-HR'] as const) {
    const cert = SEED_CERTIFICATIONS.find((c) => c.code === code)!;
    const id = `d-${code}-blueprint`;
    domains.push({ id, certCode: code, name: 'Domaines du blueprint (à confirmer)', weight: 100, order: 1 });
    modules.push(
      {
        id: `${id}-m1`,
        domainId: id,
        certCode: code,
        title: `Lire le blueprint ${cert.blueprintRef} et relever domaines et poids`,
        type: 'doc',
        durationMin: 20,
        link: cert.link,
        order: 1,
        status: 'todo',
        template: true,
      },
      {
        id: `${id}-m2`,
        domainId: id,
        certCode: code,
        title: `Cours ServiceNow University · cursus ${code}`,
        type: 'cours',
        durationMin: 60,
        link: LINKS.university,
        order: 2,
        status: 'todo',
        template: true,
      },
      {
        id: `${id}-m3`,
        domainId: id,
        certCode: code,
        title: `Lab sur instance de développement · ${code}`,
        type: 'lab',
        durationMin: 45,
        link: LINKS.pdi,
        order: 3,
        status: 'todo',
        template: true,
      },
    );
  }

  return { certifications: SEED_CERTIFICATIONS.map((c) => ({ ...c })), domains, modules };
}
