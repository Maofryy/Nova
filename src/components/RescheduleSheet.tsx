import { CalendarClock, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Slot } from '../db/types';
import { fmt, hhmm } from '../domain/dates';
import { RULES } from '../domain/rules';
import { activeSlots, proposeSlots, slotEnd, slotInterval } from '../domain/slots';
import { useStore } from '../hooks/store';
import { deleteSlot, rescheduleSlot } from '../services/actions';
import { busyIntervals } from '../services/google';
import { Sheet, useToast } from './ui';

function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * Replacer un créneau dans les 48 heures : avant l'heure (« Reporter ») ou après un
 * créneau manqué. Les horaires proposés évitent les autres créneaux et, si l'agenda est
 * relié, les rendez-vous de l'agenda principal.
 */
export function RescheduleSheet({
  slot,
  mode,
  onClose,
}: {
  slot: Slot | null;
  mode: 'report' | 'missed';
  onClose: () => void;
}) {
  const { slots, objective, now } = useStore();
  const toast = useToast();
  const [proposals, setProposals] = useState<Date[] | null>(null);
  const [custom, setCustom] = useState('');

  useEffect(() => {
    if (!slot) return;
    let cancelled = false;
    setProposals(null);
    // Reporter : après l'horaire prévu. Rattraper : dès maintenant, jusqu'à 48 h après le créneau manqué.
    const start = new Date(slot.start);
    const base = mode === 'missed' ? slotEnd(slot) : new Date(Math.max(Date.now(), start.getTime()));
    const from = mode === 'report' ? new Date(start.getTime() + 60000) : undefined;
    const windowEnd = new Date(base.getTime() + RULES.rescheduleWindowHours * 3600000);
    const own = activeSlots(slots)
      .filter((s) => s.id !== slot.id)
      .map(slotInterval);
    void busyIntervals(new Date(), windowEnd).then((google) => {
      if (cancelled) return;
      const list = proposeSlots({
        now: new Date(),
        windowEnd,
        durationMin: slot.durationMin,
        preferredTime: objective?.rhythm.time ?? hhmm(slot.start),
        busy: [...own, ...google],
        from,
      });
      setProposals(list);
      setCustom(toLocalInput(list[0] ?? new Date(Date.now() + 3600000)));
    });
    return () => {
      cancelled = true;
    };
  }, [slot, mode, slots, objective]);

  const apply = async (d: Date) => {
    if (!slot) return;
    await rescheduleSlot(slot.id, d);
    toast(
      <>
        <CalendarClock size={18} className="accent" /> Créneau replacé {fmt(d, "EEE d MMM 'à' HH:mm")}
      </>,
    );
    onClose();
  };

  return (
    <Sheet open={!!slot} onClose={onClose} title={mode === 'missed' ? 'Replanifier le créneau' : 'Reporter le créneau'}>
      {slot && (
        <div className="col" style={{ gap: 14 }}>
          <p className="muted small">
            {mode === 'missed'
              ? `Créneau manqué ${fmt(slot.start, "EEEE d MMM 'à' HH:mm")}. Pas de pénalité : replace-le dans les 48 heures et il ne compte pas comme manqué.`
              : `Prévu ${fmt(slot.start, "EEEE d MMM 'à' HH:mm")} · ${slot.durationMin} min. Choisis une nouvelle place dans les 48 heures.`}
          </p>
          <div className="col" style={{ gap: 8 }}>
            {proposals === null && <p className="dim small">Recherche de créneaux libres…</p>}
            {proposals?.length === 0 && <p className="dim small">Aucun horaire libre trouvé : choisis-en un ci-dessous.</p>}
            {proposals?.map((d) => (
              <button key={d.toISOString()} className="quest-option" onClick={() => void apply(d)}>
                <CalendarClock size={20} className="accent" />
                <div className="grow">
                  <div style={{ fontWeight: 650 }}>{fmt(d, 'EEEE d MMMM')}</div>
                  <div className="muted small">
                    {hhmm(d)} · {slot.durationMin} min
                  </div>
                </div>
                <span className="chip accent">{d.toDateString() === now.toDateString() ? 'Aujourd’hui' : fmt(d, 'EEE')}</span>
              </button>
            ))}
          </div>
          <div className="divider" />
          <div className="row">
            <input
              type="datetime-local"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              aria-label="Autre horaire"
              className="grow"
            />
            <button className="btn" disabled={!custom} onClick={() => custom && void apply(new Date(custom))}>
              Valider
            </button>
          </div>
          {mode === 'report' && (
            <button
              className="btn subtle"
              onClick={async () => {
                await deleteSlot(slot.id);
                toast('Créneau supprimé');
                onClose();
              }}
            >
              <Trash2 size={16} /> Supprimer ce créneau
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
