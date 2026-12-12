import {
  AlertTriangle,
  CalendarCheck2,
  ChevronRight,
  Database,
  Download,
  FileDown,
  FileUp,
  Link2Off,
  Moon,
  Plus,
  Smartphone,
  Sun,
  SunMoon,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { RhythmEditor } from '../components/RhythmEditor';
import { Field, Sheet, TopBar, useToast } from '../components/ui';
import { updateSettings } from '../db/db';
import type { Rhythm } from '../db/types';
import { dayKey, fmt } from '../domain/dates';
import { CSV_TEMPLATE, toCsv } from '../domain/csv';
import { isVerificationStale } from '../domain/progress';
import { useGoogle } from '../hooks/useGoogle';
import { useStore } from '../hooks/store';
import { createCertification, resetEverything, updateObjective } from '../services/actions';
import { download, exportBackup, importBackup } from '../services/backup';
import { connectGoogle, disconnectGoogle, envClientId, markFutureSlotsDirty, syncNow } from '../services/google';
import { setThemePref, useThemePref, type ThemePref } from '../theme';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

const REMINDERS = [5, 10, 15, 30, 60];

const THEMES: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: 'dark', label: 'Sombre', Icon: Moon },
  { value: 'light', label: 'Clair', Icon: Sun },
  { value: 'system', label: 'Auto', Icon: SunMoon },
];

function AppearanceCard() {
  const pref = useThemePref();
  return (
    <section className="card col" style={{ gap: 12 }}>
      <span className="label">Apparence</span>
      <div className="seg theme-seg" role="radiogroup" aria-label="Thème">
        {THEMES.map(({ value, label, Icon }) => (
          <button
            key={value}
            role="radio"
            aria-checked={pref === value}
            className={pref === value ? 'on' : ''}
            onClick={() => setThemePref(value)}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>
      {pref === 'system' && <p className="tiny dim">Suit le réglage clair ou sombre du téléphone.</p>}
    </section>
  );
}

export function SettingsPage() {
  const store = useStore();
  const { settings, objective, certifications, modules, domains, now } = store;
  const toast = useToast();
  const location = useLocation();
  const { tokenValid } = useGoogle();
  const [clientId, setClientId] = useState(settings.googleClientId ?? '');
  const [targetDate, setTargetDate] = useState(objective?.targetDate ?? '');
  const [rhythm, setRhythm] = useState<Rhythm | null>(objective?.rhythm ?? null);
  const [connecting, setConnecting] = useState(false);
  const [newCert, setNewCert] = useState<{ code: string; name: string } | null>(null);
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const objRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setTargetDate(objective?.targetDate ?? '');
    setRhythm(objective?.rhythm ?? null);
  }, [objective?.id, objective?.targetDate, objective?.rhythm]);

  useEffect(() => {
    if (location.hash === '#objectif') objRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash]);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const rhythmDirty =
    objective && rhythm && (JSON.stringify(rhythm) !== JSON.stringify(objective.rhythm) || targetDate !== objective.targetDate);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const effectiveClientId = clientId.trim() || envClientId();

  const connect = async () => {
    setConnecting(true);
    try {
      if (clientId.trim() !== (settings.googleClientId ?? '')) await updateSettings({ googleClientId: clientId.trim() || undefined });
      await connectGoogle();
      toast(
        <>
          <CalendarCheck2 size={18} className="accent" /> Google Agenda relié
        </>,
      );
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setConnecting(false);
    }
  };

  const exportCatalog = () => {
    const rows = modules
      .map((m) => {
        const d = domains.find((x) => x.id === m.domainId);
        return {
          certCode: m.certCode,
          domainName: d?.name ?? '',
          weight: d?.weight ?? 0,
          title: m.title,
          type: m.type,
          durationMin: m.durationMin,
          link: m.link,
          order: (d?.order ?? 0) * 1000 + m.order,
        };
      })
      .sort((a, b) => a.certCode.localeCompare(b.certCode) || a.order - b.order);
    download(`nova-referentiel-${dayKey(new Date())}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
  };

  return (
    <>
      <TopBar back title="Référentiel et réglages" />
      <div className="page">
        <AppearanceCard />
        <section className="card col" style={{ gap: 14, scrollMarginTop: 80 }} id="objectif" ref={objRef}>
          <span className="label">Objectif et rythme</span>
          {objective && rhythm ? (
            <>
              <Link to={`/parcours/${encodeURIComponent(objective.certCode)}`} className="row" style={{ color: 'inherit' }}>
                <span className="grow">
                  <span className="num" style={{ fontWeight: 700 }}>
                    {objective.certCode}
                  </span>{' '}
                  <span className="muted small">· objectif actif</span>
                </span>
                <span className="small accent">Changer</span>
                <ChevronRight size={16} className="dim" />
              </Link>
              <Field label="Date cible de l’examen">
                <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
              </Field>
              <RhythmEditor value={rhythm} onChange={setRhythm} />
              <button
                className="btn primary block"
                disabled={!rhythmDirty || !targetDate}
                onClick={async () => {
                  await updateObjective(objective.id, { targetDate, rhythm });
                  toast('Rythme enregistré : planning mis à jour');
                }}
              >
                Enregistrer
              </button>
              <p className="tiny dim">
                Changer le rythme remplace les créneaux futurs générés automatiquement. Les créneaux ajoutés à la main sont gardés.
              </p>
            </>
          ) : (
            <Link to="/parcours" className="btn block">
              Choisir une certification
            </Link>
          )}
        </section>

        <section className="card col" style={{ gap: 14 }}>
          <span className="label">Google Agenda</span>
          <p className="small muted">
            Nova crée un agenda dédié « {settings.calendarName} » et n’écrit que dedans : tes rendez-vous existants ne sont jamais modifiés. Les
            rappels de Google fonctionnent même application fermée.
          </p>
          {settings.googleConnectedAt ? (
            <>
              <div className={`banner ${tokenValid ? 'ok' : 'warn'}`}>
                <CalendarCheck2 size={18} className={tokenValid ? 'accent' : 'warn'} />
                <div className="grow small">
                  {tokenValid ? 'Relié et actif.' : 'Relié, mais la session Google a expiré (au bout d’une heure).'}
                </div>
                {tokenValid ? (
                  <button className="btn sm" onClick={() => void syncNow().then(() => toast('Synchronisé'))}>
                    Synchroniser
                  </button>
                ) : (
                  <button className="btn sm" disabled={connecting} onClick={() => void connect()}>
                    Reconnecter
                  </button>
                )}
              </div>
              <button
                className="btn subtle sm"
                onClick={async () => {
                  await disconnectGoogle();
                  toast('Google Agenda délié');
                }}
              >
                <Link2Off size={15} /> Délier Google Agenda
              </button>
            </>
          ) : (
            <>
              <Field
                label="Identifiant client OAuth (Application Web)"
                hint={envClientId() && !clientId ? 'Un identifiant est déjà fourni par la configuration de l’app.' : 'Ce n’est pas un secret. Voir l’aide ci-dessous.'}
              >
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder={envClientId() ? 'Fourni par la configuration' : '1234…apps.googleusercontent.com'}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </Field>
              <button className="btn primary block" disabled={!effectiveClientId || connecting} onClick={() => void connect()}>
                <CalendarCheck2 size={17} /> Relier Google Agenda
              </button>
            </>
          )}
          <Field label="Rappel avant chaque créneau">
            <div className="seg">
              {REMINDERS.map((m) => (
                <button
                  key={m}
                  className={settings.reminderMinutes === m ? 'on' : ''}
                  onClick={async () => {
                    await updateSettings({ reminderMinutes: m });
                    await markFutureSlotsDirty();
                    toast(`Rappel ${m} min avant`);
                  }}
                >
                  {m} min
                </button>
              ))}
            </div>
          </Field>
          <details>
            <summary className="small accent">Comment obtenir un identifiant client ?</summary>
            <ol className="small muted" style={{ paddingLeft: 18, margin: '10px 0 0', display: 'grid', gap: 6 }}>
              <li>Ouvre console.cloud.google.com et crée un projet (par exemple « Nova »).</li>
              <li>Active l’API Google Calendar.</li>
              <li>
                Écran de consentement OAuth : type « Externe », statut « Test », ajoute ton adresse comme utilisateur test et les portées{' '}
                <code>calendar.app.created</code> et <code>calendar.freebusy</code>.
              </li>
              <li>
                Identifiants → Créer un ID client OAuth → « Application Web ». Origine JavaScript autorisée : <code>{window.location.origin}</code>
              </li>
              <li>Colle l’identifiant ci-dessus, puis « Relier Google Agenda ».</li>
            </ol>
          </details>
        </section>

        <section className="card col" style={{ gap: 12 }}>
          <div className="row between">
            <span className="label">Référentiel</span>
            <button className="icon-btn sm" aria-label="Ajouter une certification" onClick={() => setNewCert({ code: '', name: '' })}>
              <Plus size={16} />
            </button>
          </div>
          <p className="small muted">La carte des certifications, jamais le contenu des cours : chaque module garde un titre, une durée et un lien.</p>
          <div className="list">
            {certifications.map((c) => {
              const count = modules.filter((m) => m.certCode === c.code).length;
              const stale = isVerificationStale(c.verifiedAt, now);
              return (
                <Link key={c.code} to={`/parcours/${encodeURIComponent(c.code)}`} className="list-item" style={{ color: 'inherit' }}>
                  <div className="grow">
                    <div className="row" style={{ gap: 8 }}>
                      <span className="num" style={{ fontWeight: 700 }}>
                        {c.code}
                      </span>
                      {c.template && <span className="chip">modèles</span>}
                    </div>
                    <div className="tiny muted">
                      {count} modules · {c.verifiedAt ? `vérifiée le ${fmt(c.verifiedAt, 'd MMM yyyy')}` : 'non vérifiée'}
                    </div>
                  </div>
                  {stale && <AlertTriangle size={16} className="warn" aria-label="À vérifier" />}
                  <ChevronRight size={16} className="dim" />
                </Link>
              );
            })}
          </div>
          <div className="grid-2">
            <Link to="/import" className="btn">
              <FileUp size={16} /> Importer CSV
            </Link>
            <button className="btn ghost" onClick={exportCatalog}>
              <FileDown size={16} /> Exporter CSV
            </button>
          </div>
          <button className="btn subtle sm" onClick={() => download('nova-modele-import.csv', CSV_TEMPLATE, 'text/csv;charset=utf-8')}>
            <Download size={15} /> Télécharger le modèle CSV
          </button>
        </section>

        <section className="card col" style={{ gap: 12 }}>
          <span className="label">Sauvegarde</span>
          <p className="small muted">
            Tes données restent sur ce téléphone (aucun serveur). Exporte une sauvegarde de temps en temps, ou pour changer d’appareil.
          </p>
          <div className="grid-2">
            <button
              className="btn"
              onClick={async () => {
                download(`nova-sauvegarde-${dayKey(new Date())}.json`, await exportBackup(), 'application/json');
                toast('Sauvegarde exportée');
              }}
            >
              <Database size={16} /> Exporter
            </button>
            <button className="btn ghost" onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> Restaurer
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (!confirm('Remplacer toutes les données de ce téléphone par cette sauvegarde ?')) return;
              try {
                await importBackup(await f.text());
                toast('Sauvegarde restaurée');
              } catch (err) {
                toast((err as Error).message);
              }
            }}
          />
        </section>

        <section className="card col" style={{ gap: 10 }}>
          <span className="label">Installer sur le téléphone</span>
          {standalone ? (
            <p className="small accent">Nova est installée sur ton écran d’accueil.</p>
          ) : installEvt ? (
            <button
              className="btn primary block"
              onClick={async () => {
                await installEvt.prompt();
                setInstallEvt(null);
              }}
            >
              <Smartphone size={17} /> Installer Nova
            </button>
          ) : (
            <ul className="small muted" style={{ paddingLeft: 18, margin: 0, display: 'grid', gap: 6 }}>
              <li>
                <b>iPhone</b> (iOS 16.4 ou plus) : dans Safari, bouton Partager → « Sur l’écran d’accueil ».
              </li>
              <li>
                <b>Android</b> : dans Chrome, menu ⋮ → « Installer l’application ».
              </li>
            </ul>
          )}
        </section>

        <section className="card col" style={{ gap: 10 }}>
          <span className="label">Zone sensible</span>
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm('Effacer toutes les données de Nova sur ce téléphone ? Exporte une sauvegarde avant.')) void resetEverything();
            }}
          >
            Tout effacer et recommencer
          </button>
        </section>

        <p className="tiny dim" style={{ textAlign: 'center' }}>
          Nova {__APP_VERSION__} · données locales · aucun identifiant ServiceNow stocké
        </p>
      </div>

      <Sheet open={!!newCert} onClose={() => setNewCert(null)} title="Nouvelle certification">
        {newCert && (
          <div className="col" style={{ gap: 14 }}>
            <Field label="Code">
              <input
                type="text"
                value={newCert.code}
                onChange={(e) => setNewCert({ ...newCert, code: e.target.value.toUpperCase() })}
                placeholder="CIS-CSM"
                autoCapitalize="characters"
              />
            </Field>
            <Field label="Nom">
              <input type="text" value={newCert.name} onChange={(e) => setNewCert({ ...newCert, name: e.target.value })} placeholder="CIS – Customer Service Management" />
            </Field>
            <button
              className="btn primary lg block"
              disabled={!newCert.code.trim() || !newCert.name.trim() || certifications.some((c) => c.code === newCert.code.trim())}
              onClick={async () => {
                await createCertification(newCert.code.trim(), newCert.name.trim());
                toast(`${newCert.code} ajoutée`);
                setNewCert(null);
              }}
            >
              Ajouter
            </button>
          </div>
        )}
      </Sheet>
    </>
  );
}
