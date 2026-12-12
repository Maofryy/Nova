import { CheckCircle2, ExternalLink, Lightbulb, Pause, Play, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Ring, TopBar, TypeIcon, TYPE_LABEL } from '../components/ui';
import { formatClock } from '../domain/format';
import { RULES } from '../domain/rules';
import { useStore } from '../hooks/store';
import {
  discardSession,
  elapsedMs,
  finishSession,
  isPaused,
  pauseSession,
  resumeSession,
  setSessionModule,
  setSessionNote,
} from '../services/actions';

interface WakeLockSentinelLike {
  release(): Promise<void>;
}

export function SessionPage() {
  const { activeSession: s, modules, domains } = useStore();
  const navigate = useNavigate();
  const [, tick] = useState(0);
  const [note, setNote] = useState('');
  const [keepAwake, setKeepAwake] = useState(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goalNotified = useRef(false);
  const loadedFor = useRef<string | null>(null);

  // Le minuteur se recalcule à partir de l'heure de début : rien ne tourne en arrière-plan.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (s && loadedFor.current !== s.id) {
      loadedFor.current = s.id;
      setNote(s.note);
    }
  }, [s]);

  useEffect(() => {
    if (!keepAwake) return;
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } };
    let sentinel: WakeLockSentinelLike | null = null;
    const acquire = () => nav.wakeLock?.request('screen').then((w) => (sentinel = w)).catch(() => setKeepAwake(false));
    void acquire();
    const onVis = () => document.visibilityState === 'visible' && void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release();
    };
  }, [keepAwake]);

  if (!s) return <Navigate to="/" replace />;

  const elapsed = elapsedMs(s);
  const paused = isPaused(s);
  const goalMs = s.goalMin * 60000;
  const reached = elapsed >= goalMs;
  const minReached = elapsed >= RULES.minSessionMinutes * 60000;
  if (reached && !goalNotified.current) {
    goalNotified.current = true;
    navigator.vibrate?.([120, 80, 120]);
  }
  const module = modules.find((m) => m.id === s.moduleId);
  const domain = module ? domains.find((d) => d.id === module.domainId) : undefined;
  const certModules = modules
    .filter((m) => m.certCode === (module?.certCode ?? s.certCode) && m.status !== 'done')
    .sort((a, b) => a.domainId.localeCompare(b.domainId) || a.order - b.order);

  const onNote = (v: string) => {
    setNote(v);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => void setSessionNote(s.id, v), 400);
  };

  const finish = async () => {
    if (noteTimer.current) {
      clearTimeout(noteTimer.current);
      await setSessionNote(s.id, note);
    }
    const done = await finishSession(s.id);
    if (done) navigate(`/bilan/${done.id}`, { replace: true });
  };

  return (
    <>
      <TopBar back="/" title="Session" />
      <div className="page">
        <section className="card hero col" style={{ alignItems: 'center', gap: 16, paddingTop: 22, paddingBottom: 22 }}>
          <Ring value={elapsed / goalMs} size={232} stroke={12} color={reached ? 'var(--accent)' : 'var(--xp)'}>
            <span className="label" style={{ marginBottom: 6 }}>
              {paused ? 'En pause' : reached ? 'Objectif atteint' : 'Session'}
            </span>
            <span className="timer" style={{ opacity: paused ? 0.5 : 1 }}>
              {formatClock(elapsed)}
            </span>
            <span className="muted small" style={{ marginTop: 6 }}>
              objectif {s.goalMin} min
            </span>
          </Ring>
          {minReached ? (
            <span className="chip accent">
              <CheckCircle2 size={13} /> Série gardée pour aujourd’hui
            </span>
          ) : (
            <span className="chip">Encore {Math.ceil((RULES.minSessionMinutes * 60000 - elapsed) / 60000)} min pour la série</span>
          )}
          <div className="grid-2" style={{ width: '100%' }}>
            <button className="btn lg" onClick={() => void (paused ? resumeSession(s.id) : pauseSession(s.id))}>
              {paused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
              {paused ? 'Reprendre' : 'Pause'}
            </button>
            <button className="btn primary lg" onClick={() => void finish()}>
              <Square size={16} fill="currentColor" /> Terminer
            </button>
          </div>
        </section>

        {module ? (
          <section className="card col" style={{ gap: 12 }}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <span className="type-icon" style={{ color: 'var(--accent)' }}>
                <TypeIcon type={module.type} />
              </span>
              <div className="grow">
                {domain && <div className="label tiny">{domain.name}</div>}
                <div style={{ fontWeight: 650 }}>{module.title}</div>
                <div className="muted small">
                  {TYPE_LABEL[module.type]} · {module.durationMin} min
                </div>
              </div>
            </div>
            {module.link && (
              <a className="btn block" href={module.link} target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> Ouvrir le cours
              </a>
            )}
            {certModules.length > 1 && (
              <details>
                <summary className="small muted">Changer de module</summary>
                <select
                  style={{ marginTop: 8 }}
                  value={module.id}
                  onChange={(e) => void setSessionModule(s.id, e.target.value)}
                  aria-label="Module de la session"
                >
                  {certModules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </details>
            )}
          </section>
        ) : (
          <div className="banner info">
            <Lightbulb size={18} />
            <div className="small">Séance libre : aucun module rattaché. Elle compte pour la série et l’XP de présence.</div>
          </div>
        )}

        <section className="card col" style={{ gap: 8 }}>
          <span className="label">Notes</span>
          <textarea
            value={note}
            onChange={(e) => onNote(e.target.value)}
            placeholder="Ce que je retiens, ce que je dois revoir…"
          />
        </section>

        <div className="row between">
          {'wakeLock' in navigator ? (
            <label className="row small muted" style={{ gap: 8 }}>
              <input type="checkbox" checked={keepAwake} onChange={(e) => setKeepAwake(e.target.checked)} />
              Garder l’écran allumé
            </label>
          ) : (
            <span />
          )}
          <button
            className="btn subtle sm"
            onClick={async () => {
              if (!confirm('Abandonner cette session ? Elle ne sera pas enregistrée.')) return;
              await discardSession(s.id);
              navigate('/', { replace: true });
            }}
          >
            <Trash2 size={15} /> Abandonner
          </button>
        </div>
      </div>
    </>
  );
}
