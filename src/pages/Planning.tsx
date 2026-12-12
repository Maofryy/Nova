import { CheckCircle2, ChevronLeft, ChevronRight, Plus, Repeat, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GoogleStatus } from '../components/GoogleStatus';
import { RescheduleSheet } from '../components/RescheduleSheet';
import { SlotSheet } from '../components/SlotSheet';
import { TopBar } from '../components/ui';
import type { Slot } from '../db/types';
import { addDaysKey, dayKey, fmt, hhmm, WEEK_ORDER, WEEKDAY_LABEL, weekStartKey } from '../domain/dates';
import { formatMinutes } from '../domain/format';
import { RULES } from '../domain/rules';
import { minutesBySlot, slotEnd, slotState, type SlotState } from '../domain/slots';
import { useStore } from '../hooks/store';

const STATE_CHIP: Record<SlotState, { label: string; cls: string }> = {
  held: { label: 'Tenu', cls: 'accent' },
  missed: { label: 'Manqué', cls: 'danger' },
  today: { label: 'Aujourd’hui', cls: 'flame' },
  upcoming: { label: 'À venir', cls: '' },
  rescheduled: { label: 'Replanifié', cls: '' },
  cancelled: { label: 'Supprimé', cls: '' },
};

export function Planning() {
  const { slots, sessions, modules, objective, now } = useStore();
  const [week, setWeek] = useState(() => weekStartKey(new Date()));
  const [editing, setEditing] = useState<{ slot?: Slot; day?: string } | null>(null);
  const [missed, setMissed] = useState<Slot | null>(null);
  const today = dayKey(now);
  const linked = useMemo(() => minutesBySlot(sessions), [sessions]);

  const weekSlots = slots.filter((s) => weekStartKey(s.start) === week && s.status !== 'cancelled');
  const states = new Map(weekSlots.map((s) => [s.id, slotState(s, linked.get(s.id) ?? 0, now)]));
  const held = weekSlots.filter((s) => states.get(s.id) === 'held').length;
  const planned = weekSlots.filter((s) => s.status === 'planned').length;
  const plannedMin = weekSlots.filter((s) => s.status === 'planned').reduce((a, s) => a + s.durationMin, 0);
  const isCurrentWeek = week === weekStartKey(now);

  const open = (s: Slot) => {
    const st = states.get(s.id);
    if (st === 'rescheduled') return;
    if (st === 'missed' && now.getTime() - slotEnd(s).getTime() <= RULES.rescheduleWindowHours * 3600000) setMissed(s);
    else setEditing({ slot: s });
  };

  return (
    <>
      <TopBar />
      <div className="page">
        <div className="page-head">
          <div>
            <span className="label">Planning</span>
            <h1>Semaine du {fmt(week, 'd MMM')}</h1>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className="icon-btn" aria-label="Semaine précédente" onClick={() => setWeek(addDaysKey(week, -7))}>
              <ChevronLeft size={18} />
            </button>
            <button className="icon-btn" aria-label="Semaine suivante" onClick={() => setWeek(addDaysKey(week, 7))}>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="row wrap" style={{ gap: 8 }}>
          <span className="chip accent">
            <CheckCircle2 size={13} /> {held}/{planned} tenus
          </span>
          <span className="chip">{formatMinutes(plannedMin)} prévues</span>
          {!isCurrentWeek && (
            <button className="chip" style={{ cursor: 'pointer' }} onClick={() => setWeek(weekStartKey(new Date()))}>
              Revenir à cette semaine
            </button>
          )}
        </div>

        <GoogleStatus />

        {objective && (
          <Link to="/reglages#objectif" className="row small muted" style={{ gap: 8 }}>
            <Repeat size={15} />
            <span className="grow">
              Rythme :{' '}
              {objective.rhythm.days.length
                ? WEEK_ORDER.filter((d) => objective.rhythm.days.includes(d))
                    .map((d) => WEEKDAY_LABEL[d])
                    .join(' ')
                : 'aucun jour'}{' '}
              · {objective.rhythm.time} · {objective.rhythm.durationMin} min
            </span>
            <span className="accent">Modifier</span>
          </Link>
        )}

        {Array.from({ length: 7 }, (_, i) => {
          const k = addDaysKey(week, i);
          const daySlots = weekSlots.filter((s) => dayKey(s.start) === k);
          const past = k < today;
          return (
            <section key={k} className="day-group">
              <div className={`day-head${k === today ? ' today' : ''}`}>
                <span className="label">
                  {fmt(k, 'EEEE d')}
                  {k === today ? ' · aujourd’hui' : ''}
                </span>
                {!past && (
                  <button className="icon-btn sm" aria-label={`Ajouter un créneau le ${fmt(k, 'EEEE d')}`} onClick={() => setEditing({ day: k })}>
                    <Plus size={15} />
                  </button>
                )}
              </div>
              {daySlots.length === 0 ? (
                <div className="tiny dim" style={{ padding: '0 2px 4px' }}>
                  {past ? '—' : 'Libre'}
                </div>
              ) : (
                daySlots.map((s) => {
                  const st = states.get(s.id)!;
                  const chip = STATE_CHIP[st];
                  // Créneau tenu : le module réellement travaillé ; sinon le module imposé, s'il y en a un.
                  const done = sessions.find((x) => x.slotId === s.id && x.status === 'finished' && x.moduleId);
                  const moduleId = done?.moduleId ?? s.moduleId;
                  const m = moduleId ? modules.find((x) => x.id === moduleId) : undefined;
                  return (
                    <div key={s.id} className={`slot-card ${st}`} onClick={() => open(s)} role="button" tabIndex={0}>
                      <span className="time">{hhmm(s.start)}</span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="small ellipsis" style={{ fontWeight: 600 }}>
                          {m ? m.title : st === 'missed' ? 'Créneau manqué' : 'Module choisi au lancement'}
                        </div>
                        <div className="tiny muted">
                          {s.durationMin} min{linked.get(s.id) ? ` · ${linked.get(s.id)} min faites` : ''}
                        </div>
                      </div>
                      {st === 'missed' ? (
                        <span className="chip danger">
                          <XCircle size={12} /> {chip.label}
                        </span>
                      ) : (
                        <span className={`chip ${chip.cls}`}>{chip.label}</span>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          );
        })}
      </div>
      <button
        className="fab"
        aria-label="Ajouter un créneau"
        onClick={() => setEditing({ day: isCurrentWeek ? today : week })}
      >
        <Plus size={26} strokeWidth={2.6} />
      </button>
      <SlotSheet open={!!editing} slot={editing?.slot} defaultDay={editing?.day} onClose={() => setEditing(null)} />
      <RescheduleSheet slot={missed} mode="missed" onClose={() => setMissed(null)} />
    </>
  );
}
