import { parseISO } from 'date-fns';
import { AlertTriangle, CalendarClock, ChevronRight, ExternalLink, Flame, Play, Target, Trophy, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RescheduleSheet } from '../components/RescheduleSheet';
import { TopBar, TYPE_LABEL } from '../components/ui';
import { WeekStrip } from '../components/WeekStrip';
import type { Slot } from '../db/types';
import { dayKey, fmt, hhmm, relativeLabel } from '../domain/dates';
import { capitalize, formatClock, moduleMeta } from '../domain/format';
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

/**
 * Aujourd'hui : une seule question, « qu'est-ce que je fais maintenant ? ».
 * Le créneau, le module et le bouton Lancer ; la semaine en dessous. XP, niveau et quête
 * restent dans Progrès pour ne pas distraire.
 */
export function Today() {
  const store = useStore();
  const { next, choice, activeSession, streak, now, objective } = store;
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
  const activeModule = activeSession?.moduleId ? store.modules.find((m) => m.id === activeSession.moduleId) : undefined;

  return (
    <>
      <TopBar />
      <div className="page">
        {activeSession ? (
          <section className="card hero focus col">
            <span className="label">Session en cours</span>
            <div className="timer" style={{ fontSize: 52 }}>
              {formatClock(elapsedMs(activeSession))}
            </div>
            {activeModule && <p className="muted ellipsis">{activeModule.title}</p>}
            <button className="btn primary lg block" onClick={() => navigate('/session')}>
              <Play size={20} fill="currentColor" /> Reprendre
            </button>
          </section>
        ) : (
          <section className="card hero focus col" aria-label="Prochain créneau">
            {next ? (
              <div>
                <span className={`label${late ? ' warn' : ''}`}>
                  {late
                    ? 'À rattraper aujourd’hui'
                    : isToday
                      ? 'Aujourd’hui'
                      : capitalize(`${relativeLabel(parseISO(next.start), now)} · ${fmt(next.start, 'EEEE d MMM')}`)}
                </span>
                <div className="row" style={{ alignItems: 'baseline', gap: 10, marginTop: 4 }}>
                  <span className="big-time">{hhmm(next.start)}</span>
                  <span className="muted">{next.durationMin} min</span>
                </div>
              </div>
            ) : (
              <div>
                <span className="label">Séance libre</span>
                <p className="muted small" style={{ marginTop: 4 }}>
                  Rien de prévu aujourd’hui. Une séance maintenant compte quand même.
                </p>
              </div>
            )}

            {choice ? (
              <div className="focus-module">
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="focus-title">{choice.module.title}</div>
                  <div className="muted small">
                    {moduleMeta(choice.module.title, choice.domain?.name, TYPE_LABEL[choice.module.type])}
                  </div>
                </div>
                {choice.module.link && (
                  <a className="icon-btn sm" href={choice.module.link} target="_blank" rel="noreferrer" aria-label="Ouvrir le cours">
                    <ExternalLink size={15} />
                  </a>
                )}
              </div>
            ) : objective ? (
              <div className="row small muted">
                <Trophy size={18} className="accent" /> Tous les modules de {objective.certCode} sont faits : révise, puis réserve l’examen.
              </div>
            ) : (
              <Link to="/parcours" className="row small" style={{ color: 'inherit' }}>
                <Target size={18} className="accent" /> <span className="grow">Choisis une certification à préparer</span>
                <ChevronRight size={16} className="dim" />
              </Link>
            )}

            <div className="col" style={{ gap: 4 }}>
              <button className="btn primary lg block" onClick={() => void launch(false)} disabled={starting}>
                <Play size={20} fill="currentColor" /> Lancer
              </button>
              <div className="row" style={{ justifyContent: 'center', gap: 4 }}>
                <button className="btn subtle sm" onClick={() => void launch(true)} disabled={starting}>
                  <Zap size={15} /> Juste 10 min
                </button>
                {next && (
                  <button className="btn subtle sm" onClick={() => setReschedule({ slot: next, mode: 'report' })}>
                    <CalendarClock size={15} /> Reporter
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {missed && (
          <div className="banner warn" style={{ alignItems: 'center' }}>
            <AlertTriangle size={18} className="warn" />
            <div className="grow small">Créneau de {fmt(missed.start, 'EEEE')} manqué, sans pénalité.</div>
            <button className="btn sm" onClick={() => setReschedule({ slot: missed, mode: 'missed' })}>
              Replanifier
            </button>
          </div>
        )}

        <Link to="/planning" className="card link col" style={{ gap: 14, color: 'inherit' }}>
          <div className="row between">
            <span className="label">Cette semaine</span>
            <span className="row small muted" style={{ gap: 4 }}>
              <Flame size={15} className="flame" /> {streak.current} j
              <ChevronRight size={16} className="dim" />
            </span>
          </div>
          <WeekStrip />
        </Link>
      </div>
      <RescheduleSheet slot={reschedule?.slot ?? null} mode={reschedule?.mode ?? 'report'} onClose={() => setReschedule(null)} />
    </>
  );
}
