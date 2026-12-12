import { Check, ChevronRight, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Bar, TopBar } from '../components/ui';
import { certProgress } from '../domain/progress';
import { missingPrereqs } from '../domain/prereqs';
import { useStore } from '../hooks/store';

export function Parcours() {
  const { certifications, modules, objective, settings } = useStore();
  const navigate = useNavigate();

  return (
    <>
      <TopBar />
      <div className="page">
        <div className="page-head">
          <div>
            <span className="label">Parcours</span>
            <h1>Chemin des certifications</h1>
          </div>
        </div>
        <p className="muted small">
          Du CSA au CTA. Touche une certification pour voir ses domaines, cocher un module ou changer l’ordre.
        </p>

        <div className="path">
          {certifications.map((c) => {
            const ms = modules.filter((m) => m.certCode === c.code);
            const p = certProgress(ms);
            const missing = missingPrereqs(c, certifications, settings.manualPrereqs);
            const active = objective?.certCode === c.code;
            const state = c.obtainedAt ? 'obtained' : active ? 'active' : missing.length ? 'locked' : '';
            return (
              <div key={c.code} className="path-node">
                <div className={`node-badge ${state}`}>
                  {c.obtainedAt ? <Check size={24} strokeWidth={3} /> : missing.length && !active ? <Lock size={18} /> : c.code.replace('CIS-', '')}
                </div>
                <button
                  className="card link grow col"
                  style={{ gap: 6, textAlign: 'left', borderColor: active ? 'rgba(44,211,224,.45)' : undefined }}
                  onClick={() => navigate(`/parcours/${encodeURIComponent(c.code)}`)}
                >
                  <div className="row between">
                    <span className="num" style={{ fontWeight: 700 }}>
                      {c.code}
                    </span>
                    <div className="row" style={{ gap: 6 }}>
                      {c.obtainedAt && <span className="chip accent">Obtenue</span>}
                      {active && <span className="chip accent">Objectif</span>}
                      {c.kind === 'program' && <span className="chip">Programme</span>}
                      {!c.obtainedAt && !active && missing.length > 0 && (
                        <span className="chip">{missing.length} prérequis</span>
                      )}
                      <ChevronRight size={16} className="dim" />
                    </div>
                  </div>
                  <div className="small muted">{c.name}</div>
                  {ms.length > 0 && !c.obtainedAt && (
                    <div className="row" style={{ gap: 8 }}>
                      <div className="grow">
                        <Bar value={p.ratio} size="thin" />
                      </div>
                      <span className="tiny muted num">
                        {p.doneCount}/{p.totalCount}
                      </span>
                    </div>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
