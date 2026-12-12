import { AlertCircle, CheckCircle2, ClipboardPaste, Download, FileUp, ShieldCheck } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TopBar, TYPE_LABEL, useToast } from '../components/ui';
import { CSV_TEMPLATE, parseImport, type ImportRow } from '../domain/csv';
import { useStore } from '../hooks/store';
import { applyImport } from '../services/actions';
import { download } from '../services/backup';

type Flag = 'new-cert' | 'new-domain' | 'weight' | 'duplicate';

const FLAG_LABEL: Record<Flag, string> = {
  'new-cert': 'nouvelle certification',
  'new-domain': 'nouveau domaine',
  weight: 'poids modifié',
  duplicate: 'déjà présent',
};

/**
 * Import relu (PRD, « Comment on le renseigne ») : on colle ou choisit un CSV, Nova
 * montre les lignes proposées, et rien n'entre dans le référentiel sans validation.
 */
export function ImportPage() {
  const [params] = useSearchParams();
  const certParam = params.get('cert') ?? '';
  const { certifications, domains, modules } = useStore();
  const toast = useToast();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [headerError, setHeaderError] = useState<string | undefined>();
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [replaceTemplates, setReplaceTemplates] = useState(true);
  const [saving, setSaving] = useState(false);

  const analyse = (value = text) => {
    const r = parseImport(value);
    setRows(r.rows);
    setHeaderError(r.headerError);
    const dup = new Set<number>();
    r.rows.forEach((row) => {
      if (flagsFor(row).includes('duplicate')) dup.add(row.line);
    });
    setExcluded(dup);
  };

  const flagsFor = (r: ImportRow): Flag[] => {
    const f: Flag[] = [];
    const cert = certifications.find((c) => c.code === r.certCode);
    if (!cert) f.push('new-cert');
    const d = domains.find((x) => x.certCode === r.certCode && x.name.trim().toLowerCase() === r.domainName.trim().toLowerCase());
    if (cert && !d) f.push('new-domain');
    if (d && r.weight !== undefined && r.weight !== d.weight) f.push('weight');
    if (d && modules.some((m) => m.domainId === d.id && !m.template && m.title.trim().toLowerCase() === r.title.trim().toLowerCase()))
      f.push('duplicate');
    return f;
  };

  const selected = useMemo(() => (rows ?? []).filter((r) => r.errors.length === 0 && !excluded.has(r.line)), [rows, excluded]);
  const templateCerts = useMemo(
    () =>
      [...new Set(selected.map((r) => r.certCode))].filter((code) =>
        modules.some((m) => m.certCode === code && m.template),
      ),
    [selected, modules],
  );
  const errorCount = (rows ?? []).filter((r) => r.errors.length > 0).length;

  const validate = async () => {
    setSaving(true);
    try {
      const out = await applyImport(selected, { replaceTemplates: replaceTemplates && templateCerts.length > 0 });
      toast(
        <>
          <CheckCircle2 size={18} className="accent" /> {out.modules} modules importés
          {out.removedTemplates ? ` · ${out.removedTemplates} modèles retirés` : ''}
        </>,
      );
      const first = selected[0]?.certCode;
      navigate(first ? `/parcours/${encodeURIComponent(first)}` : '/parcours', { replace: true });
    } finally {
      setSaving(false);
    }
  };

  const example = CSV_TEMPLATE.replace(/CIS-ITSM/g, certParam || 'CIS-ITSM');

  return (
    <>
      <TopBar back title="Importer des modules" />
      <div className="page">
        {!rows && (
          <>
            <p className="small muted">
              Depuis ton cursus ServiceNow University, recopie la liste des titres et des durées au format ci-dessous (une ligne par module), ou
              choisis un fichier CSV. Tu reliras chaque ligne avant qu’elle n’entre dans le référentiel.
            </p>
            <div className="card flat tight">
              <pre className="tiny muted" style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                {example}
              </pre>
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="certification,domaine,poids,module,type,duree_min,lien"
              style={{ minHeight: 200, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13 }}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            <div className="grid-2">
              <button className="btn" onClick={() => fileRef.current?.click()}>
                <FileUp size={16} /> Choisir un fichier
              </button>
              <button
                className="btn ghost"
                onClick={async () => {
                  try {
                    const t = await navigator.clipboard.readText();
                    setText(t);
                  } catch {
                    toast('Colle le texte dans la zone ci-dessus');
                  }
                }}
              >
                <ClipboardPaste size={16} /> Coller
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const t = await f.text();
                setText(t);
                analyse(t);
              }}
            />
            <button className="btn primary lg block" disabled={!text.trim()} onClick={() => analyse()}>
              Relire les lignes
            </button>
            <button className="btn subtle sm" onClick={() => download('nova-modele-import.csv', example, 'text/csv;charset=utf-8')}>
              <Download size={15} /> Télécharger le modèle
            </button>
          </>
        )}

        {rows && (
          <>
            <div className="banner info">
              <ShieldCheck size={18} className="xp" />
              <div className="small">
                Relecture obligatoire : décoche ce qui ne doit pas entrer. Les lignes en erreur sont ignorées.
              </div>
            </div>
            {headerError && (
              <div className="banner danger">
                <AlertCircle size={18} className="danger" />
                <div className="small">{headerError}</div>
              </div>
            )}
            <div className="row wrap" style={{ gap: 8 }}>
              <span className="chip accent">{selected.length} retenues</span>
              {errorCount > 0 && <span className="chip danger">{errorCount} en erreur</span>}
              <span className="chip">{rows.length} lignes</span>
            </div>

            <div className="col" style={{ gap: 8 }}>
              {rows.map((r) => {
                const flags = flagsFor(r);
                const invalid = r.errors.length > 0;
                const on = !invalid && !excluded.has(r.line);
                return (
                  <div key={r.line} className="card tight row" style={{ alignItems: 'flex-start', opacity: on ? 1 : 0.55 }}>
                    <button
                      className={`check${on ? ' on' : ''}`}
                      disabled={invalid}
                      aria-pressed={on}
                      aria-label={`Ligne ${r.line}`}
                      onClick={() =>
                        setExcluded((s) => {
                          const n = new Set(s);
                          if (n.has(r.line)) n.delete(r.line);
                          else n.add(r.line);
                          return n;
                        })
                      }
                    >
                      {on && <CheckCircle2 size={16} strokeWidth={3} />}
                    </button>
                    <div className="grow col" style={{ gap: 3, minWidth: 0 }}>
                      <div className="small" style={{ fontWeight: 600 }}>
                        {r.title || <span className="dim">(sans titre)</span>}
                      </div>
                      <div className="tiny muted">
                        {r.certCode} · {r.domainName}
                        {r.weight !== undefined ? ` (${r.weight} %)` : ''} · {TYPE_LABEL[r.type]} · {r.durationMin} min
                      </div>
                      {r.link && <div className="tiny dim ellipsis">{r.link}</div>}
                      <div className="row wrap" style={{ gap: 4 }}>
                        <span className="tiny dim">ligne {r.line}</span>
                        {flags.map((f) => (
                          <span key={f} className={`chip ${f === 'duplicate' ? 'warn' : 'xp'}`} style={{ height: 20, fontSize: 11 }}>
                            {FLAG_LABEL[f]}
                          </span>
                        ))}
                      </div>
                      {invalid && <div className="tiny danger">{r.errors.join(' · ')}</div>}
                    </div>
                  </div>
                );
              })}
            </div>

            {templateCerts.length > 0 && (
              <label className={`toggle-row${replaceTemplates ? ' on' : ''}`}>
                <input type="checkbox" checked={replaceTemplates} onChange={(e) => setReplaceTemplates(e.target.checked)} />
                <span className="small">
                  Remplacer les modules modèles de {templateCerts.join(', ')} par ces lignes
                </span>
              </label>
            )}

            <button className="btn primary lg block" disabled={selected.length === 0 || saving} onClick={() => void validate()}>
              Valider l’import ({selected.length})
            </button>
            <button className="btn subtle sm" onClick={() => setRows(null)}>
              Modifier le texte
            </button>
          </>
        )}
      </div>
    </>
  );
}
