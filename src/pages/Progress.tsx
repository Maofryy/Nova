import { CheckCircle2, Flame, Gauge, Shield, Target, TrendingDown, TrendingUp, Trophy, Zap } from 'lucide-react';
import { useState } from 'react';
import { Bar, TopBar, useToast } from '../components/ui';
import { WeeklyChart } from '../components/WeeklyChart';
import { fmt } from '../domain/dates';
import { formatMinutes, pct, plural } from '../domain/format';
import { computeKpis, objectivePace, weeklyMinutes } from '../domain/progress';
import { proposeQuests, questProgress } from '../domain/quests';
import { LEVEL_NAMES, RULES } from '../domain/rules';
import { useStore } from '../hooks/store';
import { chooseQuest } from '../services/actions';

function Kpi({ label, value, target, ok }: { label: string; value: string; target: string; ok: boolean | null }) {
  return (
    <div className="kpi">
      <span className="tiny muted">{label}</span>
      <span className="value" style={{ color: ok === null ? 'var(--dim)' : ok ? 'var(--accent)' : 'var(--flame)' }}>
        {value}
      </span>
      <span className="tiny dim">cible {target}</span>
    </div>
  );
}

export function Progress() {
  const store = useStore();
  const { level, streak, objective, objModules, objDomains, sessions, slots, quest, xpEvents, now } = store;
  const toast = useToast();
  const [changingQuest, setChangingQuest] = useState(false);

  const pace = objective ? objectivePace(objective, objModules, sessions, now) : null;
  const kpis = computeKpis(slots, sessions, pace, now);
  const weeks = weeklyMinutes(sessions, now, 8);
  const ctx = { domains: objDomains, modules: objModules, slots, sessions, objective, now };
  const qp = quest ? questProgress(quest, ctx) : null;
  const proposals = !quest || (changingQuest && !quest.completedAt) ? proposeQuests(ctx) : [];
  const nextName = LEVEL_NAMES[Math.min(level.level, LEVEL_NAMES.length - 1)];
  const history = [...xpEvents].reverse().slice(0, 12);

  return (
    <>
      <TopBar />
      <div className="page">
        <div className="page-head">
          <div>
            <span className="label">Progrès</span>
            <h1>Ta progression</h1>
          </div>
        </div>

        <section className="card hero row" style={{ gap: 16 }}>
          <div className="level-badge">{level.level}</div>
          <div className="grow col" style={{ gap: 8 }}>
            <div>
              <div className="label xp">Niveau {level.level}</div>
              <h2>{level.name}</h2>
            </div>
            <Bar value={level.xpInLevel / level.xpForLevel} variant="xp" segmented size="thick" />
            <div className="row between tiny muted">
              <span className="num">{level.total} XP au total</span>
              <span>
                encore {level.xpForLevel - level.xpInLevel} → {nextName}
              </span>
            </div>
          </div>
        </section>

        <section className="grid-2">
          <div className="card col" style={{ gap: 6 }}>
            <span className="label">Série</span>
            <div className="row" style={{ gap: 6 }}>
              <Flame size={24} className="flame" />
              <span className="num" style={{ fontSize: 28, fontWeight: 700 }}>
                {streak.current}
              </span>
              <span className="muted small">j</span>
            </div>
            <span className="tiny muted">Record : {plural(streak.best, 'jour', 'jours')}</span>
          </div>
          <div className="card col" style={{ gap: 6 }}>
            <span className="label">Joker</span>
            <div className="row" style={{ gap: 6 }}>
              <Shield size={24} className={streak.jokersLeftThisWeek ? 'xp' : 'dim'} />
              <span className="num" style={{ fontSize: 28, fontWeight: 700 }}>
                {streak.jokersLeftThisWeek}
              </span>
              <span className="muted small">/ {RULES.jokersPerWeek}</span>
            </div>
            <span className="tiny muted">{plural(streak.jokerDays.length, 'jour sauvé', 'jours sauvés')} au total</span>
          </div>
        </section>

        {objective && pace && (
          <section className="card col" style={{ gap: 12 }}>
            <div className="row between">
              <span className="label">Objectif {objective.certCode}</span>
              <span className="chip">
                {pace.daysLeft >= 0 ? `J-${pace.daysLeft}` : `dépassé de ${-pace.daysLeft} j`}
              </span>
            </div>
            <div className="row" style={{ gap: 10 }}>
              {pace.deltaModules >= 0 ? <TrendingUp size={26} className="accent" /> : <TrendingDown size={26} className="flame" />}
              <div className="grow">
                <div style={{ fontWeight: 650 }}>
                  {pace.deltaModules === 0
                    ? 'Pile dans les temps'
                    : pace.deltaModules > 0
                      ? `En avance de ${plural(pace.deltaModules, 'module', 'modules')}`
                      : `En retard de ${plural(-pace.deltaModules, 'module', 'modules')}`}
                </div>
                <div className="small muted">
                  {pace.doneCount}/{pace.totalCount} terminés · {pace.expectedToDate} prévus à date · examen le{' '}
                  {fmt(objective.targetDate, 'd MMM yyyy')}
                </div>
              </div>
            </div>
            <Bar value={pace.actualFraction} />
            <div className="grid-2 small">
              <div className="col" style={{ gap: 2 }}>
                <span className="tiny muted">Rythme nécessaire</span>
                <span className="num" style={{ fontWeight: 650 }}>
                  {formatMinutes(pace.neededMinPerWeek)} / sem.
                </span>
              </div>
              <div className="col" style={{ gap: 2 }}>
                <span className="tiny muted">Moyenne récente</span>
                <span className="num" style={{ fontWeight: 650 }}>
                  {formatMinutes(pace.avgMinPerWeek)} / sem.
                </span>
              </div>
            </div>
            {pace.projectedDate && pace.remainingMin > 0 && (
              <p className="tiny muted">
                À ce rythme, tous les modules seront couverts vers le {fmt(pace.projectedDate, 'd MMMM yyyy')}
                {pace.projectedDate > objective.targetDate ? ', après la date cible.' : '.'}
              </p>
            )}
          </section>
        )}

        <section className="card col" style={{ gap: 10 }}>
          <span className="label">Heures par semaine</span>
          <WeeklyChart data={weeks} target={objective?.minutesPerWeek ?? 0} />
        </section>

        <section className="card col" style={{ gap: 12 }}>
          <div className="row between">
            <span className="label">Quête de la semaine</span>
            {quest && !quest.completedAt && !changingQuest && (
              <button className="btn subtle sm" onClick={() => setChangingQuest(true)}>
                Changer
              </button>
            )}
          </div>
          {quest && qp && !changingQuest && (
            <div className="col" style={{ gap: 8 }}>
              <div className="row">
                {quest.completedAt ? <CheckCircle2 size={20} className="accent" /> : <Target size={20} className="flame" />}
                <span className="grow" style={{ fontWeight: 650 }}>
                  {quest.label}
                </span>
                <span className={`chip ${quest.completedAt ? 'accent' : 'flame'}`}>+{RULES.xpQuest} XP</span>
              </div>
              <Bar value={qp.current / qp.target} variant="flame" />
              <span className="tiny muted">
                {quest.kind === 'minutes' ? `${qp.current} / ${qp.target} min` : `${qp.current} / ${qp.target}`}
                {quest.completedAt ? ' · réussie' : ''}
              </span>
            </div>
          )}
          {proposals.length > 0 && (
            <div className="col" style={{ gap: 8 }}>
              <p className="small muted">Choisis un objectif parmi trois. Réussi, il rapporte {RULES.xpQuest} XP.</p>
              {proposals.map((p) => (
                <button
                  key={p.kind + (p.refId ?? '')}
                  className="quest-option"
                  onClick={async () => {
                    await chooseQuest(p);
                    setChangingQuest(false);
                    toast(
                      <>
                        <Target size={18} className="flame" /> Quête choisie
                      </>,
                    );
                  }}
                >
                  <Target size={20} className="flame" />
                  <div className="grow">
                    <div style={{ fontWeight: 650 }}>{p.label}</div>
                    <div className="small muted">{p.detail}</div>
                  </div>
                </button>
              ))}
              {changingQuest && (
                <button className="btn subtle sm" onClick={() => setChangingQuest(false)}>
                  Garder la quête actuelle
                </button>
              )}
            </div>
          )}
        </section>

        <section className="card col" style={{ gap: 10 }}>
          <div className="row between">
            <span className="label">Indicateurs de la V1</span>
            <Gauge size={16} className="dim" />
          </div>
          <div className="grid-2">
            <Kpi
              label="Créneaux tenus (semaine)"
              value={kpis.holdRate === null ? '—' : pct(kpis.holdRate)}
              target="75 %"
              ok={kpis.holdRate === null ? null : kpis.holdRate >= 0.75}
            />
            <Kpi
              label="Ouverture → session"
              value={kpis.startLatencySec === null ? '—' : `${Math.round(kpis.startLatencySec)} s`}
              target="< 30 s"
              ok={kpis.startLatencySec === null ? null : kpis.startLatencySec < 30}
            />
            <Kpi
              label="Modules / prévus à date"
              value={kpis.modulesToDate === null ? '—' : pct(Math.min(kpis.modulesToDate, 9.99))}
              target="90 %"
              ok={kpis.modulesToDate === null ? null : kpis.modulesToDate >= 0.9}
            />
            <Kpi
              label="Reprise après un manqué"
              value={kpis.recoveryHours === null ? '—' : `${Math.round(kpis.recoveryHours)} h`}
              target="< 48 h"
              ok={kpis.recoveryHours === null ? null : kpis.recoveryHours < 48}
            />
          </div>
          <p className="tiny dim">Médianes calculées sur ton historique. Les cibles sont des hypothèses de départ, à ajuster après un mois.</p>
        </section>

        <section className="card col" style={{ gap: 4 }}>
          <span className="label" style={{ marginBottom: 4 }}>
            Historique XP
          </span>
          {history.length === 0 && <p className="small dim">Lance ta première session pour gagner de l’XP.</p>}
          <div className="list">
            {history.map((e) => (
              <div key={e.id} className="list-item" style={{ padding: '9px 0' }}>
                {e.reason === 'certification' ? (
                  <Trophy size={16} className="flame" />
                ) : e.reason === 'quest' ? (
                  <Target size={16} className="flame" />
                ) : (
                  <Zap size={16} className="xp" />
                )}
                <div className="grow small ellipsis">{e.label}</div>
                <span className="tiny dim">{fmt(e.date, 'd MMM')}</span>
                <span className="num small xp" style={{ fontWeight: 700, minWidth: 44, textAlign: 'right' }}>
                  +{e.points}
                </span>
              </div>
            ))}
          </div>
        </section>

        <details className="card">
          <summary className="label">Règles du jeu</summary>
          <table className="table" style={{ marginTop: 10 }}>
            <tbody>
              <tr>
                <td>XP de présence</td>
                <td>
                  {RULES.xpPerMinute} XP par minute, plafonné à {RULES.dailyPresenceCap} par jour
                </td>
              </tr>
              <tr>
                <td>XP de progression</td>
                <td>
                  {RULES.xpModule} XP par module, {RULES.xpDomain} XP par domaine terminé
                </td>
              </tr>
              <tr>
                <td>Certification</td>
                <td>{RULES.xpCertification} XP à la réussite de l’examen</td>
              </tr>
              <tr>
                <td>Série</td>
                <td>Compte les jours prévus et tenus ; un jour sans créneau ne la casse pas</td>
              </tr>
              <tr>
                <td>Joker</td>
                <td>{RULES.jokersPerWeek} par semaine, appliqué automatiquement au premier jour manqué</td>
              </tr>
              <tr>
                <td>Session minimum</td>
                <td>{RULES.minSessionMinutes} minutes suffisent pour garder la série</td>
              </tr>
              <tr>
                <td>Créneau manqué</td>
                <td>Replanifié dans les {RULES.rescheduleWindowHours} h, il ne compte pas comme manqué</td>
              </tr>
              <tr>
                <td>Niveaux</td>
                <td>Un palier tous les {RULES.xpPerLevel} XP, d’Admin à Architecte</td>
              </tr>
              <tr>
                <td>Quête</td>
                <td>Une par semaine, au choix parmi trois : +{RULES.xpQuest} XP</td>
              </tr>
            </tbody>
          </table>
        </details>
      </div>
    </>
  );
}
