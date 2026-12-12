import { CalendarPlus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Slot } from '../db/types';
import { atTime, dayKey, hhmm } from '../domain/dates';
import { googleTemplateUrl } from '../domain/ics';
import { useStore } from '../hooks/store';
import { createSlot, deleteSlot, updateSlot } from '../services/actions';
import { appUrl, hasValidToken } from '../services/google';
import { Field, Sheet, useToast } from './ui';

const DURATIONS = [10, 25, 45, 60, 90];

/** Ajouter ou modifier un créneau (date, heure, durée, module imposé). */
export function SlotSheet({
  open,
  slot,
  defaultDay,
  onClose,
}: {
  open: boolean;
  slot?: Slot;
  defaultDay?: string;
  onClose: () => void;
}) {
  const { objective, objModules, objDomains, settings } = useStore();
  const toast = useToast();
  const [day, setDay] = useState('');
  const [time, setTime] = useState('18:30');
  const [duration, setDuration] = useState(45);
  const [moduleId, setModuleId] = useState('');

  useEffect(() => {
    if (!open) return;
    if (slot) {
      setDay(dayKey(slot.start));
      setTime(hhmm(slot.start));
      setDuration(slot.durationMin);
      setModuleId(slot.moduleId ?? '');
    } else {
      setDay(defaultDay ?? dayKey(new Date()));
      setTime(objective?.rhythm.time ?? '18:30');
      setDuration(objective?.rhythm.durationMin ?? 45);
      setModuleId('');
    }
  }, [open, slot, defaultDay, objective]);

  const grouped = useMemo(
    () =>
      [...objDomains]
        .sort((a, b) => a.order - b.order)
        .map((d) => ({
          d,
          modules: objModules.filter((m) => m.domainId === d.id && m.status !== 'done').sort((a, b) => a.order - b.order),
        }))
        .filter((g) => g.modules.length > 0),
    [objDomains, objModules],
  );

  const save = async () => {
    if (!day || !time) return;
    const start = atTime(day, time);
    if (slot) {
      await updateSlot(slot.id, { start, durationMin: duration, moduleId: moduleId || null });
      toast('Créneau modifié');
    } else {
      await createSlot({ start, durationMin: duration, moduleId: moduleId || undefined });
      toast('Créneau ajouté');
    }
    onClose();
  };

  const templateLink = slot
    ? googleTemplateUrl({
        id: slot.id,
        start: slot.start,
        durationMin: slot.durationMin,
        title: `Nova · ${objective?.certCode ?? 'Révision'}`,
        description: `Créneau de révision planifié par Nova.\n${appUrl()}`,
      })
    : null;

  return (
    <Sheet open={open} onClose={onClose} title={slot ? 'Modifier le créneau' : 'Nouveau créneau'}>
      <div className="col" style={{ gap: 14 }}>
        <div className="grid-2">
          <Field label="Jour">
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Field label="Heure">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <Field label="Durée">
          <div className="seg">
            {DURATIONS.map((d) => (
              <button key={d} type="button" className={duration === d ? 'on' : ''} onClick={() => setDuration(d)}>
                {d} min
              </button>
            ))}
          </div>
        </Field>
        <Field label="Module" hint="Par défaut, Nova choisit au lancement selon la règle du PRD.">
          <select value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
            <option value="">Automatique (règle de choix)</option>
            {grouped.map((g) => (
              <optgroup key={g.d.id} label={g.d.name}>
                {g.modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <button className="btn primary lg block" onClick={() => void save()}>
          {slot ? 'Enregistrer' : 'Ajouter'}
        </button>
        {slot && !hasValidToken() && !settings.googleConnectedAt && templateLink && (
          <a className="btn ghost block" href={templateLink} target="_blank" rel="noreferrer">
            <CalendarPlus size={17} /> Ajouter à Google Agenda (sans connexion)
          </a>
        )}
        {slot && (
          <button
            className="btn subtle"
            onClick={async () => {
              await deleteSlot(slot.id);
              toast('Créneau supprimé');
              onClose();
            }}
          >
            <Trash2 size={16} /> Supprimer
          </button>
        )}
      </div>
    </Sheet>
  );
}
