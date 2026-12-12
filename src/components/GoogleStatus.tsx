import { CalendarCheck2, CalendarX2, Download, Loader2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fmt, hhmm } from '../domain/dates';
import { buildIcs } from '../domain/ics';
import { useGoogle } from '../hooks/useGoogle';
import { useStore } from '../hooks/store';
import { download } from '../services/backup';
import { appUrl, connectGoogle, syncNow } from '../services/google';
import { useToast } from './ui';

/** État de la liaison Google Agenda, avec la solution de repli .ics. */
export function GoogleStatus() {
  const { settings, slots, modules, objective } = useStore();
  const { tokenValid, status } = useGoogle();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pending = slots.filter((s) => s.sync === 'dirty' || s.sync === 'delete' || s.sync === 'error').filter(
    (s) => s.status !== 'planned' || new Date(s.start).getTime() > Date.now() - 86400000,
  ).length;

  const exportIcs = () => {
    const now = Date.now();
    const items = slots
      .filter((s) => s.status === 'planned' && new Date(s.start).getTime() > now)
      .map((s) => {
        const m = s.moduleId ? modules.find((x) => x.id === s.moduleId) : undefined;
        return {
          id: s.id,
          start: s.start,
          durationMin: s.durationMin,
          title: `Nova · ${objective?.certCode ?? ''} ${m ? `· ${m.title}` : '· Révision'}`.replace('  ', ' '),
          description: `Créneau de révision planifié par Nova.\n${appUrl()}`,
        };
      });
    if (items.length === 0) {
      toast('Aucun créneau à venir à exporter');
      return;
    }
    download('nova-creneaux.ics', buildIcs(items, settings.reminderMinutes), 'text/calendar');
    toast(`${items.length} créneaux exportés avec rappel`);
  };

  const reconnect = async () => {
    setBusy(true);
    try {
      await connectGoogle();
      toast('Google Agenda synchronisé');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!settings.googleConnectedAt) {
    return (
      <div className="banner">
        <CalendarX2 size={18} className="dim" />
        <div className="grow small">
          <div>Agenda non relié.</div>
          <Link to="/reglages" className="small">
            Relier Google Agenda
          </Link>
          <span className="dim"> ou </span>
          <button className="btn subtle sm" style={{ padding: 0, minHeight: 0, color: 'var(--accent)' }} onClick={exportIcs}>
            exporter en .ics
          </button>
        </div>
      </div>
    );
  }

  if (!tokenValid) {
    return (
      <div className="banner warn">
        <CalendarX2 size={18} className="warn" />
        <div className="grow small">
          Session Google expirée{pending ? ` · ${pending} modification${pending > 1 ? 's' : ''} en attente` : ''}.
        </div>
        <button className="btn sm" disabled={busy} onClick={() => void reconnect()}>
          {busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />} Reconnecter
        </button>
      </div>
    );
  }

  return (
    <div className={`banner ${status.state === 'error' ? 'danger' : 'ok'}`}>
      <CalendarCheck2 size={18} className={status.state === 'error' ? 'danger' : 'accent'} />
      <div className="grow small">
        {status.state === 'error' ? (
          <>Erreur de synchronisation : {status.message}</>
        ) : status.state === 'syncing' ? (
          <>Synchronisation…</>
        ) : (
          <>
            Agenda « {settings.calendarName} » relié
            {status.lastSyncAt ? ` · synchro ${fmt(status.lastSyncAt, 'd MMM')} ${hhmm(status.lastSyncAt)}` : ''}
            {pending ? ` · ${pending} en attente` : ''}
          </>
        )}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button className="icon-btn sm" aria-label="Exporter en .ics" onClick={exportIcs}>
          <Download size={15} />
        </button>
        <button className="icon-btn sm" aria-label="Synchroniser" onClick={() => void syncNow()}>
          <RefreshCw size={15} />
        </button>
      </div>
    </div>
  );
}
