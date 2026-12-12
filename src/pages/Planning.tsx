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

/** Seuls les états qui demandent un coup d'œil ont un repère ; « à venir » n'en a pas. */
function StateMark({ state }: { state: SlotState }) {
  if (state === 'held') return <CheckCircle2 size={20} className="accent" aria-label="Tenu" />;
  if (state === 'missed') return <XCircle size={20} className="danger" aria-label="Manqué" />;
  if (state === 'rescheduled') return <span className="tiny dim">Replanifié</span>;
  return null;
}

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
            <h1>Semaine du {fmt(week, 'd MMM')}</h1>
            <p className="small muted" style={{ marginTop: 4 }}>
              {planned ? `${held} tenu${held > 1 ? 's' : ''} sur ${planned} · ${formatMinutes(plannedMin)}` : 'Aucun créneau'}
              {!isCurrentWeek && (
                <>
                  {' · '}
                  <button className="link-btn" onClick={() => setWeek(weekStartKey(new Date()))}>
                    cette semaine
                  </button>
                </>
              )}
            </p>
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

        {Array.from({ length: 7 }, (_, i) => {
          const k = addDaysKey(week, i);
          const daySlots = weekSlots.filter((s) => dayKey(s.start) === k);
          // Les jours sans créneau sont masqués, sauf aujourd'hui.
          if (daySlots.length === 0 && k !== today) return null;
          return (
            <section key={k} className="day-group">
              <div className={`day-head${k === today ? ' today' : ''}`}>
                <span className="label">
                  {fmt(k, 'EEEE d')}
                  {k === today ? ' · aujourd’hui' : ''}
                </span>
              </div>
              {daySlots.length === 0 ? (
                <button className="slot-empty" onClick={() => setEditing({ day: k })}>
                  <Plus size={15} /> Libre : ajouter un créneau
                </button>
              ) : (
                daySlots.map((s) => {
                  const st = states.get(s.id)!;
                  // Créneau tenu : le module réellement travaillé ; sinon le module imposé, s'il y en a un.
                  const done = sessions.find((x) => x.slotId === s.id && x.status === 'finished' && x.moduleId);
                  const moduleId = done?.moduleId ?? s.moduleId;
                  const m = moduleId ? modules.find((x) => x.id === moduleId) : undefined;
                  const minutes = linked.get(s.id);
                  return (
                    <div key={s.id} className={`slot-card ${st}`} onClick={() => open(s)} role="button" tabIndex={0}>
                      <span className="time">{hhmm(s.start)}</span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="small ellipsis" style={{ fontWeight: 600 }}>
                          {m ? m.title : st === 'missed' ? 'Manqué' : 'Révision'}
                        </div>
                        <div className="tiny muted">{minutes ? `${minutes} min faites` : `${s.durationMin} min`}</div>
                      </div>
                      <StateMark state={st} />
                    </div>
                  );
                })
              )}
            </section>
          );
        })}

        <div className="col" style={{ gap: 10, marginTop: 6 }}>
          {objective && (
            <Link to="/reglages#objectif" className="row small muted" style={{ gap: 8 }}>
              <Repeat size={15} />
              <span className="grow">
                {objective.rhythm.days.length
                  ? WEEK_ORDER.filter((d) => objective.rhythm.days.includes(d))
                      .map((d) => WEEKDAY_LABEL[d])
                      .join(' ')
                  : 'Aucun jour fixe'}{' '}
                · {objective.rhythm.time} · {objective.rhythm.durationMin} min
              </span>
              <span className="accent">Modifier</span>
            </Link>
          )}
          <GoogleStatus />
        </div>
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
