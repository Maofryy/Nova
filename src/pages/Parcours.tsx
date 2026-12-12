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
          <h1>Parcours</h1>
        </div>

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
                    <ChevronRight size={16} className="dim" />
                  </div>
                  <div className="small muted">{c.name}</div>
                  {/* Une seule info d'état : l'icône du badge dit déjà « obtenue » ou « verrouillée ». */}
                  {!c.obtainedAt && ms.length > 0 && p.doneCount > 0 && (
                    <div className="row" style={{ gap: 8 }}>
                      <div className="grow">
                        <Bar value={p.ratio} size="thin" />
                      </div>
                      <span className="tiny muted num">
                        {p.doneCount}/{p.totalCount}
                      </span>
                    </div>
                  )}
                  {active && <span className="tiny accent">Objectif en cours</span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
