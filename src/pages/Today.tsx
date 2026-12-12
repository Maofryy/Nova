import { parseISO } from 'date-fns';
import {
  AlertTriangle,
  CalendarClock,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  Play,
  Shield,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RescheduleSheet } from '../components/RescheduleSheet';
import { Bar, TopBar, TypeIcon, TYPE_LABEL } from '../components/ui';
import { WeekStrip } from '../components/WeekStrip';
import type { Slot } from '../db/types';
import { dayKey, fmt, hhmm, relativeLabel } from '../domain/dates';
import { formatClock } from '../domain/format';
import { CHOICE_REASON_LABEL, isVerificationStale } from '../domain/progress';
import { questProgress } from '../domain/quests';
import { RULES } from '../domain/rules';
import { missedSlotsToReschedule, slotEnd } from '../domain/slots';
import { useStore } from '../hooks/store';
import { elapsedMs, startSession } from '../services/actions';

function useTick(active: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => set((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [active]);
}

export function Today() {
  const store = useStore();
  const { next, choice, activeSession, streak, level, xpToday, now, objective, objCert, quest } = store;
  const navigate = useNavigate();
  const [reschedule, setReschedule] = useState<{ slot: Slot; mode: 'report' | 'missed' } | null>(null);
  const [starting, setStarting] = useState(false);
  useTick(!!activeSession);

  const launch = async (short = false) => {
    if (starting) return;
    setStarting(true);
    try {
      await startSession({ short });
      navigate('/session');
    } finally {
      setStarting(false);
    }
  };

  const missed = missedSlotsToReschedule(store.slots, store.sessions, now)[0];
  const isToday = next && dayKey(next.start) === dayKey(now);
  const late = next && isToday && slotEnd(next).getTime() < now.getTime();
  const domainWeight = choice?.domain ? `${choice.domain.name} · ${choice.domain.weight} %` : undefined;
  const qp = quest
    ? questProgress(quest, {
        domains: store.objDomains,
        modules: store.objModules,
        slots: store.slots,
        sessions: store.sessions,
        objective,
        now,
      })
    : null;
  const presenceToday = store.xpEvents
    .filter((e) => e.reason === 'presence' && dayKey(e.date) === dayKey(now))
    .reduce((s, e) => s + e.points, 0);
  const activeModule = activeSession?.moduleId ? store.modules.find((m) => m.id === activeSession.moduleId) : undefined;

  return (
    <>
      <TopBar />
      <div className="page">
        {activeSession ? (
          <section className="card hero col" style={{ gap: 14 }}>
            <div className="row between">
              <span className="label accent">Session en cours</span>
              <span className="chip accent">
                <Timer size={13} /> objectif {activeSession.goalMin} min
              </span>
            </div>
            <div className="timer" style={{ fontSize: 48 }}>
              {formatClock(elapsedMs(activeSession))}
            </div>
            {activeModule && <p className="muted ellipsis">{activeModule.title}</p>}
            <button className="btn primary lg block" onClick={() => navigate('/session')}>
              <Play size={20} fill="currentColor" /> Reprendre
            </button>
          </section>
        ) : (
          <section className="card hero col" style={{ gap: 14 }} aria-label="Prochain créneau">
            <div className="row between">
              <span className="label accent">
                {next ? (isToday ? 'Créneau du jour' : 'Prochain créneau') : 'Séance libre'}
              </span>
              {next && (
                <span className={`chip ${late ? 'warn' : 'accent'}`}>
                  <Clock size={13} /> {late ? 'à rattraper' : relativeLabel(parseISO(next.start), now)}
                </span>
              )}
            </div>
            {next ? (
              <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
                <span className="big-time">{hhmm(next.start)}</span>
                <span className="muted">
                  {isToday ? '' : `${fmt(next.start, 'EEEE d MMM')} · `}
                  {next.durationMin} min
                </span>
              </div>
            ) : (
              <p className="muted small">Aucun créneau prévu aujourd’hui. Une séance maintenant compte quand même pour la série.</p>
            )}

            {choice ? (
              <div className="card flat tight col" style={{ gap: 8, borderColor: 'var(--line-2)' }}>
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <span className="type-icon" style={{ color: 'var(--accent)' }}>
                    <TypeIcon type={choice.module.type} />
                  </span>
                  <div className="grow">
                    {domainWeight && <div className="tiny label" style={{ marginBottom: 2 }}>{domainWeight}</div>}
                    <div style={{ fontWeight: 650, lineHeight: 1.3 }}>{choice.module.title}</div>
                    <div className="muted small" style={{ marginTop: 2 }}>
                      {TYPE_LABEL[choice.module.type]} · {choice.module.durationMin} min
                    </div>
                  </div>
                  {choice.module.link && (
                    <a className="icon-btn sm" href={choice.module.link} target="_blank" rel="noreferrer" aria-label="Ouvrir le cours">
                      <ExternalLink size={15} />
                    </a>
                  )}
                </div>
                <div className="row tiny dim">
                  <Sparkles size={13} /> {CHOICE_REASON_LABEL[choice.reason]}
                </div>
              </div>
            ) : objective ? (
              <div className="banner ok">
                <Trophy size={18} />
                <div className="small">
                  Tous les modules de {objective.certCode} sont terminés. Révise les points faibles, puis réserve l’examen.
                </div>
              </div>
            ) : (
              <Link to="/reglages" className="banner info">
                <Target size={18} />
                <div className="small">Aucun objectif actif. Choisis une certification dans Réglages.</div>
              </Link>
            )}

            <button className="btn primary lg block" onClick={() => void launch(false)} disabled={starting}>
              <Play size={20} fill="currentColor" /> Lancer
            </button>
            <div className="grid-2">
              <button className="btn" onClick={() => void launch(true)} disabled={starting}>
                <Zap size={16} /> Juste 10 min
              </button>
              <button className="btn" disabled={!next} onClick={() => next && setReschedule({ slot: next, mode: 'report' })}>
                <CalendarClock size={16} /> Reporter
              </button>
            </div>
          </section>
        )}

        {missed && (
          <div className="banner warn">
            <AlertTriangle size={18} className="warn" />
            <div className="grow small">
              Créneau manqué {fmt(missed.start, "EEEE 'à' HH:mm")}. Pas de pénalité : replace-le dans les 48 heures.
            </div>
            <button className="btn sm" onClick={() => setReschedule({ slot: missed, mode: 'missed' })}>
              Replanifier
            </button>
          </div>
        )}

        <section className="grid-2">
          <div className="card col" style={{ gap: 8 }}>
            <span className="label">Série</span>
            <div className="row" style={{ gap: 6 }}>
              <Flame size={26} className="flame" strokeWidth={2.4} />
              <span className="num" style={{ fontSize: 30, fontWeight: 700 }}>
                {streak.current}
              </span>
              <span className="muted small">j</span>
            </div>
            <div className="row tiny muted" style={{ gap: 5 }}>
              <Shield size={13} className={streak.jokersLeftThisWeek ? 'xp' : 'dim'} />
              {streak.jokersLeftThisWeek ? 'Joker dispo cette semaine' : 'Joker utilisé'}
            </div>
          </div>
          <div className="card col" style={{ gap: 8 }}>
            <span className="label">XP du jour</span>
            <div className="row" style={{ gap: 6 }}>
              <Zap size={24} className="xp" strokeWidth={2.4} />
              <span className="num" style={{ fontSize: 30, fontWeight: 700 }}>
                {xpToday}
              </span>
            </div>
            <Bar value={presenceToday / RULES.dailyPresenceCap} variant="xp" size="thin" />
            <span className="tiny muted">
              présence {presenceToday}/{RULES.dailyPresenceCap}
            </span>
          </div>
        </section>

        <Link to="/progres" className="card link col" style={{ gap: 10, color: 'inherit' }}>
          <div className="row between">
            <span className="label">
              Niveau {level.level} · <span className="xp">{level.name}</span>
            </span>
            <span className="num small muted">
              {level.xpInLevel}/{level.xpForLevel} XP
            </span>
          </div>
          <Bar value={level.xpInLevel / level.xpForLevel} variant="xp" segmented />
        </Link>

        <section className="card col" style={{ gap: 12 }}>
          <div className="row between">
            <span className="label">Cette semaine</span>
            <Link to="/planning" className="small">
              Planning <ChevronRight size={14} style={{ verticalAlign: -2 }} />
            </Link>
          </div>
          <WeekStrip />
        </section>

        <Link to="/progres" className="card link col" style={{ gap: 10, color: 'inherit' }}>
          <div className="row between">
            <span className="label">Quête de la semaine</span>
            <ChevronRight size={16} className="dim" />
          </div>
          {quest && qp ? (
            <>
              <div className="row">
                <Target size={18} className={quest.completedAt ? 'accent' : 'flame'} />
                <span className="grow" style={{ fontWeight: 600 }}>
                  {quest.label}
                </span>
                {quest.completedAt && <span className="chip accent">+{RULES.xpQuest} XP</span>}
              </div>
              <Bar value={qp.current / qp.target} variant="flame" />
              <span className="tiny muted">
                {quest.kind === 'minutes' ? `${qp.current}/${qp.target} min` : `${qp.current}/${qp.target}`}
              </span>
            </>
          ) : (
            <div className="row muted small">
              <Target size={18} className="flame" /> Choisis ta quête parmi trois propositions.
            </div>
          )}
        </Link>

        {objCert && isVerificationStale(objCert.verifiedAt, now) && (
          <Link to={`/parcours/${objCert.code}`} className="banner info" style={{ color: 'inherit' }}>
            <AlertTriangle size={18} className="xp" />
            <div className="small grow">
              {objCert.verifiedAt
                ? `Référentiel ${objCert.code} vérifié il y a plus de 6 mois.`
                : `Référentiel ${objCert.code} à confirmer dans ServiceNow University.`}{' '}
              <span className="accent">Vérifier</span>
            </div>
          </Link>
        )}
      </div>
      <RescheduleSheet slot={reschedule?.slot ?? null} mode={reschedule?.mode ?? 'report'} onClose={() => setReschedule(null)} />
    </>
  );
}
