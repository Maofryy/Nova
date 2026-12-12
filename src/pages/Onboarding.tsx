import { addWeeks } from 'date-fns';
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarCheck2, Check, CheckCircle2, Rocket, Target } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RhythmEditor } from '../components/RhythmEditor';
import { Field, LogoMark, useToast } from '../components/ui';
import { updateSettings } from '../db/db';
import type { Rhythm } from '../db/types';
import { addDaysKey, dayKey, diffDaysKey, fmt } from '../domain/dates';
import { formatMinutes, plural } from '../domain/format';
import { missingPrereqs } from '../domain/prereqs';
import { useStore } from '../hooks/store';
import { completeOnboarding } from '../services/actions';
import { connectGoogle, envClientId } from '../services/google';

const STEPS = 5;
const REMINDERS = [5, 10, 15, 30, 60];

export function Onboarding() {
  const { certifications, modules, settings } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [obtained, setObtained] = useState<string[]>(() => certifications.filter((c) => c.obtainedAt).map((c) => c.code));
  const [manual, setManual] = useState<Record<string, boolean>>(settings.manualPrereqs ?? {});
  const [target, setTarget] = useState<string>('');
  const [targetDate, setTargetDate] = useState(() => dayKey(addWeeks(new Date(), 10)));
  const [rhythm, setRhythm] = useState<Rhythm>({ days: [1, 3, 5], time: '18:30', durationMin: 45 });
  const [reminder, setReminder] = useState(settings.reminderMinutes ?? 10);
  const [clientId, setClientId] = useState(settings.googleClientId ?? '');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);

  // On attend que la base confirme la fin de l'accueil avant d'aller sur Aujourd'hui :
  // sinon la redirection d'accueil du Shell peut renvoyer à l'étape 1.
  useEffect(() => {
    if (finished && settings.onboarded) navigate('/', { replace: true });
  }, [finished, settings.onboarded, navigate]);

  const exams = certifications.filter((c) => c.kind === 'exam');
  const virtual = useMemo(
    () => certifications.map((c) => ({ ...c, obtainedAt: obtained.includes(c.code) ? 'x' : undefined })),
    [certifications, obtained],
  );
  const candidates = exams.filter((c) => !obtained.includes(c.code));
  const recommended =
    candidates.find((c) => c.code === 'CIS-DF' && missingPrereqs(c, virtual, manual).length === 0) ??
    candidates.find((c) => missingPrereqs(c, virtual, manual).length === 0) ??
    candidates[0];
  const chosen = certifications.find((c) => c.code === (target || recommended?.code));
  const chosenMissing = chosen ? missingPrereqs(chosen, virtual, manual) : [];
  const totalMin = modules.filter((m) => m.certCode === chosen?.code).reduce((s, m) => s + m.durationMin, 0);
  const perWeek = rhythm.days.length * rhythm.durationMin;
  const weeksNeeded = perWeek > 0 ? Math.ceil(totalMin / perWeek) : Infinity;
  const weeksAvailable = Math.max(0, Math.floor(diffDaysKey(targetDate, dayKey(new Date())) / 7));

  const finish = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      await completeOnboarding({
        obtained,
        manualPrereqs: manual,
        certCode: chosen.code,
        targetDate,
        rhythm,
        reminderMinutes: reminder,
      });
      setFinished(true);
    } catch (e) {
      setBusy(false);
      throw e;
    }
  };

  const connect = async () => {
    setBusy(true);
    try {
      await updateSettings({ googleClientId: clientId.trim() || undefined, reminderMinutes: reminder });
      await connectGoogle();
      setConnected(true);
      toast('Google Agenda relié');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const canNext = step !== 2 || (!!chosen && !!targetDate && targetDate > dayKey(new Date()));
  const canFinish = rhythm.days.length > 0;

  return (
    <div className="page" style={{ paddingTop: 'calc(var(--safe-t) + 18px)', minHeight: '100dvh' }}>
      <div className="steps" aria-label={`Étape ${step + 1} sur ${STEPS}`}>
        {Array.from({ length: STEPS }, (_, i) => (
          <span key={i} className={i <= step ? 'on' : ''} />
        ))}
      </div>

      {step === 0 && (
        <section className="col" style={{ gap: 18, paddingTop: 24 }}>
          <LogoMark size={64} />
          <div className="col" style={{ gap: 10 }}>
            <span className="label accent">Bienvenue dans Nova</span>
            <h1 style={{ fontSize: 30 }}>Un objectif de certification, des petits créneaux tenus chaque semaine.</h1>
          </div>
          <p className="muted">
            Nova ne remplace pas les cours. Elle te dit quoi faire aujourd’hui, réserve le temps dans ton agenda et récompense la régularité.
          </p>
          <div className="card col" style={{ gap: 10 }}>
            {[
              'Le créneau et le prochain module sont déjà choisis : un geste pour commencer.',
              'Un créneau manqué n’est pas puni : Nova propose une nouvelle place dans les 48 heures.',
              '10 minutes suffisent pour garder la série.',
            ].map((t) => (
              <div key={t} className="row small" style={{ alignItems: 'flex-start' }}>
                <CheckCircle2 size={17} className="accent" style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{t}</span>
              </div>
            ))}
          </div>
          <p className="tiny dim">Tes données restent sur ce téléphone. Aucun identifiant ServiceNow n’est demandé.</p>
        </section>
      )}

      {step === 1 && (
        <section className="col" style={{ gap: 14, paddingTop: 12 }}>
          <span className="label">Étape 1 · Ce que tu as déjà</span>
          <h1>Quelles certifications as-tu obtenues ?</h1>
          <p className="muted small">Elles débloquent les prérequis du parcours.</p>
          <div className="col" style={{ gap: 8 }}>
            {exams.map((c) => {
              const on = obtained.includes(c.code);
              return (
                <button
                  key={c.code}
                  className={`toggle-row${on ? ' on' : ''}`}
                  aria-pressed={on}
                  onClick={() => setObtained((o) => (on ? o.filter((x) => x !== c.code) : [...o, c.code]))}
                >
                  <span className={`check${on ? ' on' : ''}`} aria-hidden>
                    {on && <Check size={16} strokeWidth={3} />}
                  </span>
                  <span className="grow" style={{ textAlign: 'left' }}>
                    <span className="num" style={{ fontWeight: 700 }}>
                      {c.code}
                    </span>
                    <span className="muted small"> · {c.name}</span>
                  </span>
                </button>
              );
            })}
            <button
              className={`toggle-row${manual.archx ? ' on' : ''}`}
              aria-pressed={!!manual.archx}
              onClick={() => setManual((m) => ({ ...m, archx: !m.archx }))}
            >
              <span className={`check${manual.archx ? ' on' : ''}`} aria-hidden>
                {manual.archx && <Check size={16} strokeWidth={3} />}
              </span>
              <span className="grow" style={{ textAlign: 'left' }}>
                <span className="num" style={{ fontWeight: 700 }}>
                  ArchX
                </span>
                <span className="muted small"> · accréditation (prérequis CTA)</span>
              </span>
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="col" style={{ gap: 14, paddingTop: 12 }}>
          <span className="label">Étape 2 · Objectif</span>
          <h1>Quelle certification vises-tu ?</h1>
          <div className="col" style={{ gap: 8 }}>
            {candidates.map((c) => {
              const missing = missingPrereqs(c, virtual, manual);
              const on = chosen?.code === c.code;
              return (
                <button key={c.code} className={`toggle-row${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setTarget(c.code)}>
                  <Target size={18} className={on ? 'accent' : 'dim'} />
                  <span className="grow col" style={{ gap: 2, textAlign: 'left' }}>
                    <span>
                      <span className="num" style={{ fontWeight: 700 }}>
                        {c.code}
                      </span>
                      {c.code === recommended?.code && (
                        <span className="chip accent" style={{ marginLeft: 8, height: 20, fontSize: 11 }}>
                          conseillée
                        </span>
                      )}
                    </span>
                    <span className="small muted">{c.name}</span>
                    {missing.length > 0 && <span className="tiny warn">Prérequis manquant : {missing.map((p) => p.label).join(', ')}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {chosenMissing.length > 0 && (
            <div className="banner warn">
              <AlertTriangle size={18} className="warn" />
              <div className="small">
                Il te manque {chosenMissing.map((p) => p.label).join(', ')}. Tu peux préparer {chosen?.code} quand même, mais l’examen ne sera
                ouvert qu’après.
              </div>
            </div>
          )}
          <Field label="Date cible de l’examen">
            <input type="date" value={targetDate} min={addDaysKey(dayKey(new Date()), 1)} onChange={(e) => setTargetDate(e.target.value)} />
          </Field>
        </section>
      )}

      {step === 3 && (
        <section className="col" style={{ gap: 14, paddingTop: 12 }}>
          <span className="label">Étape 3 · Rythme</span>
          <h1>Quand révises-tu ?</h1>
          <p className="muted small">Nova place ces créneaux sur les trois prochaines semaines, puis continue au fil de l’eau.</p>
          <RhythmEditor value={rhythm} onChange={setRhythm} />
          {chosen && totalMin > 0 && perWeek > 0 && (
            <div className={`banner ${weeksNeeded <= weeksAvailable ? 'ok' : 'warn'}`}>
              {weeksNeeded <= weeksAvailable ? <CheckCircle2 size={18} className="accent" /> : <AlertTriangle size={18} className="warn" />}
              <div className="small">
                {chosen.code} compte {formatMinutes(totalMin)} de modules. À {formatMinutes(perWeek)} par semaine, il faut environ{' '}
                {plural(weeksNeeded, 'semaine', 'semaines')} ; tu en as {weeksAvailable} avant le {fmt(targetDate, 'd MMMM')}.
                {weeksNeeded > weeksAvailable && ' Ajoute un créneau ou recule la date.'}
              </div>
            </div>
          )}
        </section>
      )}

      {step === 4 && (
        <section className="col" style={{ gap: 14, paddingTop: 12 }}>
          <span className="label">Étape 4 · Agenda et rappels</span>
          <h1>Réserver le temps</h1>
          <p className="muted small">
            Relié à Google Agenda, Nova crée un agenda dédié « Révisions » et y place tes créneaux, avec un rappel qui fonctionne même
            application fermée. Tes autres rendez-vous ne sont jamais modifiés.
          </p>
          <Field label="Rappel avant chaque créneau">
            <div className="seg">
              {REMINDERS.map((m) => (
                <button key={m} className={reminder === m ? 'on' : ''} onClick={() => setReminder(m)}>
                  {m} min
                </button>
              ))}
            </div>
          </Field>
          {connected ? (
            <div className="banner ok">
              <CalendarCheck2 size={18} className="accent" />
              <div className="small">Google Agenda relié. Les créneaux y apparaîtront dès la fin du démarrage.</div>
            </div>
          ) : (
            <div className="card col" style={{ gap: 12 }}>
              {!envClientId() && (
                <Field label="Identifiant client OAuth (facultatif)" hint="Voir Réglages › Google Agenda pour l’obtenir. Tu peux le faire plus tard.">
                  <input
                    type="text"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="…apps.googleusercontent.com"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </Field>
              )}
              <button className="btn block" disabled={busy || (!envClientId() && !clientId.trim())} onClick={() => void connect()}>
                <CalendarCheck2 size={17} /> Relier Google Agenda
              </button>
              <p className="tiny dim">Sans agenda relié, tu peux exporter tes créneaux en .ics (avec rappel) depuis le Planning.</p>
            </div>
          )}
        </section>
      )}

      <div style={{ flex: 1 }} />
      <div className="row" style={{ gap: 10, paddingBottom: 'calc(var(--safe-b) + 8px)' }}>
        {step > 0 && (
          <button className="icon-btn" style={{ width: 56, height: 56, borderRadius: 16 }} aria-label="Retour" onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft size={20} />
          </button>
        )}
        {step < STEPS - 1 ? (
          <button className="btn primary lg grow" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
            {step === 0 ? 'Commencer' : 'Continuer'} <ArrowRight size={18} />
          </button>
        ) : (
          <button className="btn primary lg grow" disabled={!canFinish || busy} onClick={() => void finish()}>
            <Rocket size={18} /> C’est parti
          </button>
        )}
      </div>
    </div>
  );
}
