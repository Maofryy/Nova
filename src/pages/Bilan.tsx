import { CheckCircle2, Flame, Hourglass, RotateCcw, Sparkles, Trash2, Zap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Bar, Confetti, TopBar } from '../components/ui';
import type { SessionResult } from '../db/types';
import { dayKey } from '../domain/dates';
import { formatMinutes } from '../domain/format';
import { levelFromXp, RULES } from '../domain/rules';
import { hasAward, presenceOnDay, presencePoints } from '../domain/xp';
import { useStore } from '../hooks/store';
import { discardSession, validateBilan, type BilanSummary } from '../services/actions';

const OPTIONS: { value: SessionResult; label: string; detail: string; Icon: typeof CheckCircle2; cls: string }[] = [
  { value: 'done', label: 'Terminé', detail: `Module coché · +${RULES.xpModule} XP`, Icon: CheckCircle2, cls: 'accent' },
  { value: 'in_progress', label: 'En cours', detail: 'Il reviendra en premier la prochaine fois', Icon: Hourglass, cls: 'xp' },
  { value: 'review', label: 'À revoir', detail: 'Il remontera dans 3 jours', Icon: RotateCcw, cls: 'warn' },
];

export function Bilan() {
  const { id } = useParams();
  const store = useStore();
  const navigate = useNavigate();
  const s = store.sessions.find((x) => x.id === id);
  const module = s?.moduleId ? store.modules.find((m) => m.id === s.moduleId) : undefined;
  const domain = module ? store.domains.find((d) => d.id === module.domainId) : undefined;
  const [result, setResult] = useState<SessionResult | null>(null);
  const [summary, setSummary] = useState<BilanSummary | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!s || result) return;
    if (s.result) setResult(s.result);
    else if (module) setResult(s.activeMinutes >= module.durationMin * 0.8 ? 'done' : 'in_progress');
  }, [s, module, result]);

  const preview = useMemo(() => {
    if (!s) return null;
    const presence = presencePoints(s.activeMinutes, presenceOnDay(store.xpEvents, dayKey(s.start), s.id));
    let moduleXp = 0;
    let domainXp = 0;
    if (module && result === 'done') {
      if (!hasAward(store.xpEvents, 'module', module.id)) moduleXp = RULES.xpModule;
      const siblings = store.modules.filter((m) => m.domainId === module.domainId);
      const completes = siblings.every((m) => m.id === module.id || m.status === 'done');
      if (completes && domain && !hasAward(store.xpEvents, 'domain', domain.id)) domainXp = RULES.xpDomain;
    }
    return { presence, moduleXp, domainXp };
  }, [s, module, domain, result, store.xpEvents, store.modules]);

  if (!s) return <Navigate to="/" replace />;
  if (s.status === 'active') return <Navigate to="/session" replace />;

  const domainModules = domain ? store.modules.filter((m) => m.domainId === domain.id) : [];
  const domainDoneAfter = domainModules.filter((m) =>
    m.id === module?.id ? (summary ? m.status === 'done' : result === 'done') : m.status === 'done',
  ).length;
  const dayMinutes = store.sessions
    .filter((x) => x.status === 'finished' && dayKey(x.start) === dayKey(s.start))
    .reduce((sum, x) => sum + x.activeMinutes, 0);

  const validate = async () => {
    setSaving(true);
    try {
      setSummary(await validateBilan(s.id, module ? (result ?? 'in_progress') : 'in_progress'));
    } finally {
      setSaving(false);
    }
  };

  if (summary) {
    const lvl = levelFromXp(store.xpEvents.reduce((a, e) => a + e.points, 0));
    const levelUp = summary.levelAfter > summary.levelBefore;
    return (
      <>
        {(levelUp || summary.domain > 0) && <Confetti />}
        <TopBar title="Bilan" />
        <div className="page" style={{ paddingTop: 20 }}>
          <section className="card hero col" style={{ alignItems: 'center', gap: 12, textAlign: 'center', padding: '28px 18px' }}>
            <span className="label accent">{levelUp ? 'Niveau supérieur !' : 'Session enregistrée'}</span>
            <div className="xp-pop num" style={{ fontSize: 64, fontWeight: 800, color: 'var(--xp)', lineHeight: 1 }}>
              +{summary.total}
              <span style={{ fontSize: 24, marginLeft: 6 }}>XP</span>
            </div>
            {levelUp && (
              <div className="chip xp" style={{ height: 30, fontSize: 14 }}>
                Niveau {lvl.level} · {lvl.name}
              </div>
            )}
            <div className="col small muted" style={{ gap: 4 }}>
              {summary.presence > 0 && <span>Présence : +{summary.presence}</span>}
              {summary.module > 0 && <span>Module terminé : +{summary.module}</span>}
              {summary.domain > 0 && <span className="accent">Domaine terminé : +{summary.domain}</span>}
              {summary.quest > 0 && <span className="flame">Quête réussie : +{summary.quest}</span>}
              {summary.total === 0 && <span>Plafond de présence du jour atteint : l’important, c’était de s’y mettre.</span>}
            </div>
            <div className="row" style={{ gap: 6, marginTop: 4 }}>
              <Flame size={20} className="flame" />
              <span className="num" style={{ fontWeight: 700, fontSize: 18 }}>
                Série : {store.streak.current} j
              </span>
            </div>
          </section>
          <button className="btn primary lg block" onClick={() => navigate('/', { replace: true })}>
            Retour à Aujourd’hui
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <TopBar title="Bilan" />
      <div className="page">
        <section className="card hero col" style={{ gap: 12 }}>
          <span className="label accent">Fin de session</span>
          <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
            <span className="big-time">{formatMinutes(s.activeMinutes)}</span>
            <span className="muted">sur {s.goalMin} min prévues</span>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            {preview && (
              <span className="chip xp">
                <Zap size={13} /> +{preview.presence + preview.moduleXp + preview.domainXp} XP
              </span>
            )}
            {dayMinutes >= RULES.minSessionMinutes ? (
              <span className="chip flame">
                <Flame size={13} /> Journée tenue
              </span>
            ) : (
              <span className="chip">Moins de {RULES.minSessionMinutes} min aujourd’hui : la série n’avance pas</span>
            )}
          </div>
          {preview && preview.presence < s.activeMinutes && (
            <p className="tiny dim">
              XP de présence plafonnée à {RULES.dailyPresenceCap} par jour, pour ne pas tout miser sur une seule soirée.
            </p>
          )}
        </section>

        {module ? (
          <section className="card col" style={{ gap: 12 }}>
            <div>
              <span className="label">Où en es-tu sur ce module ?</span>
              <p style={{ fontWeight: 650, marginTop: 6 }}>{module.title}</p>
            </div>
            <div className="col" style={{ gap: 8 }}>
              {OPTIONS.map(({ value, label, detail, Icon, cls }) => (
                <button
                  key={value}
                  className={`result-option${result === value ? ' on' : ''}`}
                  onClick={() => setResult(value)}
                  aria-pressed={result === value}
                >
                  <Icon size={22} className={cls} />
                  <div className="grow">
                    <div style={{ fontWeight: 650 }}>{label}</div>
                    <div className="muted small">{detail}</div>
                  </div>
                </button>
              ))}
            </div>
            {domain && (
              <div className="col" style={{ gap: 6 }}>
                <div className="row between small">
                  <span className="muted">{domain.name}</span>
                  <span className="num">
                    {domainDoneAfter}/{domainModules.length}
                  </span>
                </div>
                <Bar value={domainModules.length ? domainDoneAfter / domainModules.length : 0} />
                {preview && preview.domainXp > 0 && (
                  <span className="tiny accent">
                    <Sparkles size={12} style={{ verticalAlign: -2 }} /> Ce module termine le domaine : +{RULES.xpDomain} XP
                  </span>
                )}
              </div>
            )}
          </section>
        ) : (
          <div className="banner info">
            <Sparkles size={18} />
            <div className="small">Séance libre, sans module rattaché.</div>
          </div>
        )}

        {s.note && (
          <section className="card col" style={{ gap: 6 }}>
            <span className="label">Notes</span>
            <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
              {s.note}
            </p>
          </section>
        )}

        <button className="btn primary lg block" disabled={saving || (!!module && !result)} onClick={() => void validate()}>
          Valider le bilan
        </button>
        {s.activeMinutes < 1 && (
          <button
            className="btn subtle"
            onClick={async () => {
              await discardSession(s.id);
              navigate('/', { replace: true });
            }}
          >
            <Trash2 size={15} /> Session trop courte : la supprimer
          </button>
        )}
      </div>
    </>
  );
}
