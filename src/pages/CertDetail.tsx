import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  CalendarCheck,
  Check,
  ChevronDown,
  CircleDashed,
  ExternalLink,
  FileUp,
  Pencil,
  Plus,
  RotateCcw,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { addWeeks } from 'date-fns';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { CertSheet, DomainSheet, ModuleSheet } from '../components/CatalogSheets';
import { Bar, Confetti, Field, Ring, Sheet, TopBar, TypeIcon, useToast } from '../components/ui';
import { updateSettings } from '../db/db';
import type { Domain, Module } from '../db/types';
import { dayKey, fmt } from '../domain/dates';
import { formatMinutes, pct } from '../domain/format';
import { certProgress, domainProgress, isVerificationStale } from '../domain/progress';
import { prereqMet } from '../domain/prereqs';
import { RULES } from '../domain/rules';
import { useStore } from '../hooks/store';
import {
  activateObjective,
  createObjective,
  markVerified,
  moveModule,
  passExam,
  setModuleStatus,
  setObtained,
  updateObjective,
} from '../services/actions';

export function CertDetail() {
  const { code = '' } = useParams();
  const store = useStore();
  const { certifications, domains, modules, objective, objectives, settings, now } = store;
  const toast = useToast();
  const [reorder, setReorder] = useState(false);
  const [openDomains, setOpenDomains] = useState<Record<string, boolean>>({});
  const [moduleSheet, setModuleSheet] = useState<{ module?: Module; domainId?: string } | null>(null);
  const [domainSheet, setDomainSheet] = useState<{ domain?: Domain } | null>(null);
  const [certSheet, setCertSheet] = useState(false);
  const [goalSheet, setGoalSheet] = useState(false);
  const [targetDate, setTargetDate] = useState('');
  const [celebrate, setCelebrate] = useState(false);

  const cert = certifications.find((c) => c.code === code);
  if (!cert) return <Navigate to="/parcours" replace />;

  const certDomains = domains.filter((d) => d.certCode === code);
  const certModules = modules.filter((m) => m.certCode === code);
  const progress = certProgress(certModules);
  const groups = domainProgress(certDomains, certModules);
  const isObjective = objective?.certCode === code;
  const pausedObjective = objectives.find((o) => o.certCode === code && o.status === 'paused');
  const stale = isVerificationStale(cert.verifiedAt, now);
  const weightSum = certDomains.reduce((s, d) => s + d.weight, 0);

  const toggle = async (m: Module) => {
    const next = m.status === 'done' ? 'todo' : 'done';
    const r = await setModuleStatus(m.id, next);
    if (r.domain) toast(`Domaine terminé ! +${r.module + r.domain} XP`);
    else if (r.module) toast(`Module terminé · +${r.module} XP`);
  };

  const cycleStatus = async (m: Module) => {
    const order = ['todo', 'in_progress', 'review'] as const;
    const i = order.indexOf(m.status as (typeof order)[number]);
    await setModuleStatus(m.id, order[(i + 1) % order.length]);
  };

  const openGoal = () => {
    setTargetDate(objective?.certCode === code ? objective.targetDate : dayKey(addWeeks(now, 10)));
    setGoalSheet(true);
  };

  const saveGoal = async () => {
    if (!targetDate) return;
    if (isObjective && objective) {
      await updateObjective(objective.id, { targetDate });
      toast('Date cible mise à jour');
    } else if (pausedObjective) {
      await activateObjective(pausedObjective.id);
      await updateObjective(pausedObjective.id, { targetDate });
      toast(`${code} est de nouveau l’objectif actif`);
    } else {
      const rhythm = objective?.rhythm ?? { days: [1, 3, 5], time: '18:30', durationMin: 45 };
      await createObjective({ certCode: code, targetDate, rhythm });
      toast(`Nouvel objectif : ${code}`);
    }
    setGoalSheet(false);
  };

  return (
    <>
      {celebrate && <Confetti count={90} />}
      <TopBar back="/parcours" title={cert.code} />
      <div className="page">
        <section className={`card col ${isObjective ? 'hero' : ''}`} style={{ gap: 14 }}>
          <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
            <Ring value={cert.obtainedAt ? 1 : progress.ratio} size={74} stroke={7}>
              <span className="num" style={{ fontWeight: 700, fontSize: 16 }}>
                {cert.obtainedAt ? <Check size={26} className="accent" strokeWidth={3} /> : pct(progress.ratio)}
              </span>
            </Ring>
            <div className="grow col" style={{ gap: 4 }}>
              <h2>{cert.name}</h2>
              {cert.obtainedAt ? (
                <span className="small accent">Obtenue le {fmt(cert.obtainedAt, 'd MMM yyyy')}</span>
              ) : (
                certModules.length > 0 && (
                  <span className="small muted">
                    {progress.doneCount}/{progress.totalCount} modules · {formatMinutes(progress.doneMin)} sur{' '}
                    {formatMinutes(progress.totalMin)}
                  </span>
                )
              )}
            </div>
            <button className="icon-btn sm" aria-label="Modifier la fiche" onClick={() => setCertSheet(true)}>
              <Pencil size={15} />
            </button>
          </div>

          {stale && (
            <div className="banner warn" style={{ alignItems: 'center' }}>
              <AlertTriangle size={18} className="warn" />
              <div className="grow small">
                {cert.verifiedAt ? `Blueprint vérifié il y a plus de ${RULES.verifyEveryMonths} mois.` : 'Blueprint à confirmer avant de réserver.'}
              </div>
              <button
                className="btn sm"
                onClick={async () => {
                  await markVerified(cert.code);
                  toast('Marquée vérifiée aujourd’hui');
                }}
              >
                Vérifiée
              </button>
            </div>
          )}

          {(cert.blueprintRef || cert.sourceUrl) && (
            <details>
              <summary className="row small muted" style={{ gap: 6 }}>
                <ChevronDown size={15} /> Blueprint et sources
                {cert.verifiedAt && <span className="dim">· vérifié le {fmt(cert.verifiedAt, 'd MMM yyyy')}</span>}
              </summary>
              <div className="col small" style={{ gap: 6, marginTop: 10 }}>
                {cert.blueprintRef && (
                  <div className="row between">
                    <span className="muted">Blueprint</span>
                    <a href={cert.link} target="_blank" rel="noreferrer">
                      {cert.blueprintRef}
                      {cert.blueprintVersion ? ` · ${cert.blueprintVersion}` : ''} <ExternalLink size={12} style={{ verticalAlign: -1 }} />
                    </a>
                  </div>
                )}
                {cert.sourceUrl && (
                  <div className="row between">
                    <span className="muted">Source</span>
                    <a href={cert.sourceUrl} target="_blank" rel="noreferrer">
                      {cert.sourceLabel ?? 'Lien'} <ExternalLink size={12} style={{ verticalAlign: -1 }} />
                    </a>
                  </div>
                )}
                <div className="row between">
                  <span className="muted">Vérification</span>
                  <span className={stale ? 'warn' : 'accent'}>
                    {cert.verifiedAt ? `le ${fmt(cert.verifiedAt, 'd MMM yyyy')}` : 'jamais'}
                  </span>
                </div>
              </div>
            </details>
          )}

          {cert.notes && <p className="small muted">{cert.notes}</p>}

          {!cert.obtainedAt && cert.kind === 'exam' && (
            <div className="col" style={{ gap: 8 }}>
              {isObjective && objective ? (
                <>
                  <button className="card flat tight row" style={{ textAlign: 'left' }} onClick={openGoal}>
                    <CalendarCheck size={18} className="accent" />
                    <span className="grow small">
                      Examen visé le <b>{fmt(objective.targetDate, 'd MMMM yyyy')}</b>
                    </span>
                    <Pencil size={14} className="dim" />
                  </button>
                  <button
                    className="btn block"
                    onClick={async () => {
                      if (!confirm(`Bravo ! Confirmer la réussite de ${cert.code} ? (+${RULES.xpCertification} XP)`)) return;
                      await passExam(cert.code);
                      setCelebrate(true);
                      toast(
                        <>
                          <Trophy size={18} className="flame" /> {cert.code} réussie · +{RULES.xpCertification} XP
                        </>,
                      );
                      setTimeout(() => setCelebrate(false), 2600);
                    }}
                  >
                    <Trophy size={18} /> J’ai réussi l’examen
                  </button>
                </>
              ) : (
                <button className="btn block" onClick={openGoal}>
                  <Target size={17} /> {pausedObjective ? 'Reprendre comme objectif' : 'Définir comme objectif'}
                </button>
              )}
            </div>
          )}
          <button
            className="btn subtle sm"
            onClick={async () => {
              await setObtained(cert.code, !cert.obtainedAt);
              toast(cert.obtainedAt ? 'Marquée non obtenue' : 'Marquée obtenue');
            }}
          >
            <BadgeCheck size={15} /> {cert.obtainedAt ? 'Retirer « obtenue »' : 'Je l’ai déjà obtenue'}
          </button>
        </section>

        {cert.prerequisites.length > 0 && (
          <section className="card col" style={{ gap: 10 }}>
            <span className="label">Prérequis</span>
            {cert.prerequisites.map((p, i) => {
              const met = prereqMet(p, certifications, settings.manualPrereqs);
              const manual = p.type !== 'certification' && p.key;
              return (
                <div key={i} className="row">
                  {manual ? (
                    <button
                      className={`check${met ? ' on' : ''}`}
                      aria-pressed={met}
                      aria-label={p.label}
                      onClick={() =>
                        void updateSettings({ manualPrereqs: { ...settings.manualPrereqs, [p.key!]: !met } })
                      }
                    >
                      {met && <Check size={16} strokeWidth={3} />}
                    </button>
                  ) : met ? (
                    <Check size={20} className="accent" strokeWidth={3} />
                  ) : (
                    <X size={20} className="danger" strokeWidth={2.5} />
                  )}
                  <span className="grow small">{p.label}</span>
                  <span className="tiny dim">
                    {p.type === 'certification' ? 'certification' : p.type === 'accreditation' ? 'accréditation' : 'expérience'}
                  </span>
                </div>
              );
            })}
          </section>
        )}

        {cert.template && (
          <Link to={`/import?cert=${encodeURIComponent(cert.code)}`} className="banner info" style={{ color: 'inherit' }}>
            <FileUp size={18} className="xp" />
            <div className="grow small">
              Modules génériques. <span className="accent">Importer ton vrai cursus</span>
            </div>
          </Link>
        )}

        {(certDomains.length > 0 || cert.kind === 'exam') && (
          <div className="row between">
            <div>
              <span className="label">Domaines</span>
              {weightSum > 0 && weightSum !== 100 && <div className="tiny warn">Total des poids : {weightSum} %</div>}
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button className={`btn sm ${reorder ? 'primary' : 'ghost'}`} onClick={() => setReorder((r) => !r)}>
                {reorder ? 'Terminé' : 'Modifier'}
              </button>
              <button className="icon-btn sm" aria-label="Ajouter un domaine" onClick={() => setDomainSheet({})}>
                <Plus size={16} />
              </button>
            </div>
          </div>
        )}

        {groups.map((g) => {
          const isOpen = openDomains[g.domain.id] ?? (reorder || groups.length <= 2 || (isObjective && g.ratio < 1 && g === groups.find((x) => x.ratio < 1)));
          return (
            <section key={g.domain.id} className="card col" style={{ gap: 10 }}>
              <button
                className="row"
                style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}
                onClick={() => setOpenDomains((o) => ({ ...o, [g.domain.id]: !isOpen }))}
                aria-expanded={!!isOpen}
              >
                <div className="grow col" style={{ gap: 6 }}>
                  <div className="row between">
                    <span style={{ fontWeight: 650 }}>{g.domain.name}</span>
                    <span className="small muted num">{g.domain.weight} %</span>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <div className="grow">
                      <Bar value={g.ratio} size="thin" />
                    </div>
                    <span className="tiny muted num">
                      {g.doneCount}/{g.totalCount}
                    </span>
                  </div>
                </div>
                <ChevronDown size={18} className="dim" style={{ transform: isOpen ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
              </button>
              {isOpen && (
                <div className="list">
                  {g.modules.map((m, i) => (
                    <div key={m.id} className="list-item">
                      {reorder ? (
                        <div className="col" style={{ gap: 4 }}>
                          <button className="icon-btn sm" disabled={i === 0} aria-label="Monter" onClick={() => void moveModule(m.id, -1)}>
                            <ArrowUp size={14} />
                          </button>
                          <button
                            className="icon-btn sm"
                            disabled={i === g.modules.length - 1}
                            aria-label="Descendre"
                            onClick={() => void moveModule(m.id, 1)}
                          >
                            <ArrowDown size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          className={`check${m.status === 'done' ? ' on' : m.status === 'review' ? ' review' : m.status === 'in_progress' ? ' progress' : ''}`}
                          aria-label={m.status === 'done' ? 'Décocher' : 'Cocher comme terminé'}
                          aria-pressed={m.status === 'done'}
                          onClick={() => void toggle(m)}
                        >
                          {m.status === 'done' ? (
                            <Check size={16} strokeWidth={3} />
                          ) : m.status === 'review' ? (
                            <RotateCcw size={13} strokeWidth={2.6} />
                          ) : m.status === 'in_progress' ? (
                            <CircleDashed size={14} strokeWidth={2.6} />
                          ) : null}
                        </button>
                      )}
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="small" style={{ fontWeight: 600, textDecoration: m.status === 'done' ? 'line-through' : undefined, opacity: m.status === 'done' ? 0.6 : 1 }}>
                          {m.title}
                        </div>
                        <div className="row tiny muted" style={{ gap: 6, marginTop: 2 }}>
                          <TypeIcon type={m.type} size={12} /> {m.durationMin} min
                          {m.status === 'in_progress' && <span className="xp">· en cours</span>}
                          {m.status === 'review' && <span className="warn">· à revoir</span>}
                          {m.template && <span className="dim">· modèle</span>}
                        </div>
                      </div>
                      {reorder ? (
                        <>
                          <button className="icon-btn sm" aria-label="Changer le statut" title="En cours / à revoir" onClick={() => void cycleStatus(m)}>
                            <RotateCcw size={14} />
                          </button>
                          <button className="icon-btn sm" aria-label="Modifier" onClick={() => setModuleSheet({ module: m })}>
                            <Pencil size={14} />
                          </button>
                        </>
                      ) : (
                        m.link && (
                          <a className="icon-btn sm" href={m.link} target="_blank" rel="noreferrer" aria-label="Ouvrir le lien">
                            <ExternalLink size={14} />
                          </a>
                        )
                      )}
                    </div>
                  ))}
                  {g.modules.length === 0 && <p className="tiny dim">Aucun module.</p>}
                  {reorder && (
                    <div className="row" style={{ gap: 8, paddingTop: 10 }}>
                      <button className="btn sm ghost grow" onClick={() => setModuleSheet({ domainId: g.domain.id })}>
                        <Plus size={15} /> Module
                      </button>
                      <button className="btn sm ghost" onClick={() => setDomainSheet({ domain: g.domain })}>
                        <Pencil size={14} /> Domaine
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}

        {certDomains.length === 0 && (
          <div className="card col" style={{ gap: 10, alignItems: 'center', textAlign: 'center' }}>
            <p className="muted small">Aucun domaine pour l’instant.</p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn sm" onClick={() => setDomainSheet({})}>
                <Plus size={15} /> Domaine
              </button>
              <Link className="btn sm ghost" to={`/import?cert=${encodeURIComponent(cert.code)}`}>
                <FileUp size={15} /> Import CSV
              </Link>
            </div>
          </div>
        )}
      </div>

      <ModuleSheet
        open={!!moduleSheet}
        module={moduleSheet?.module}
        defaultDomainId={moduleSheet?.domainId}
        certCode={cert.code}
        domains={[...certDomains].sort((a, b) => a.order - b.order)}
        onClose={() => setModuleSheet(null)}
      />
      <DomainSheet open={!!domainSheet} domain={domainSheet?.domain} certCode={cert.code} onClose={() => setDomainSheet(null)} />
      <CertSheet open={certSheet} cert={cert} onClose={() => setCertSheet(false)} />
      <Sheet open={goalSheet} onClose={() => setGoalSheet(false)} title={isObjective ? 'Date cible' : `Objectif : ${cert.code}`}>
        <div className="col" style={{ gap: 14 }}>
          <Field label="Date cible de l’examen">
            <input type="date" value={targetDate} min={dayKey(now)} onChange={(e) => setTargetDate(e.target.value)} />
          </Field>
          {!isObjective && (
            <p className="small muted">
              {objective
                ? `${objective.certCode} sera mis en pause. Le rythme actuel est conservé (modifiable dans Réglages).`
                : 'Rythme par défaut : lundi, mercredi et vendredi à 18:30, 45 minutes (modifiable dans Réglages).'}
            </p>
          )}
          <button className="btn primary lg block" disabled={!targetDate} onClick={() => void saveGoal()}>
            Enregistrer
          </button>
        </div>
      </Sheet>
    </>
  );
}
