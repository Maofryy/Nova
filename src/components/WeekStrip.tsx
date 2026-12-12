import { Check, Shield, X } from 'lucide-react';
import { addDaysKey, dayKey, fromDayKey, WEEKDAY_SHORT, weekStartKey } from '../domain/dates';
import { activeSlots } from '../domain/slots';
import { useStore } from '../hooks/store';

/** Les sept jours de la semaine : tenu, manqué, sauvé par un joker, prévu ou libre. */
export function WeekStrip() {
  const { streak, slots, now } = useStore();
  const today = dayKey(now);
  const monday = weekStartKey(now);
  const planned = new Set(activeSlots(slots).map((s) => dayKey(s.start)));
  return (
    <div className="week-strip">
      {Array.from({ length: 7 }, (_, i) => {
        const k = addDaysKey(monday, i);
        const verdict = streak.days.get(k);
        let cls = '';
        let icon = null;
        if (verdict === 'held') {
          cls = 'held';
          icon = <Check size={15} strokeWidth={3} />;
        } else if (verdict === 'missed') {
          cls = 'missed';
          icon = <X size={15} strokeWidth={3} />;
        } else if (verdict === 'joker') {
          cls = 'joker';
          icon = <Shield size={14} strokeWidth={2.5} />;
        } else if (verdict === 'pending') cls = 'pending';
        else if (k > today && planned.has(k)) cls = 'planned';
        return (
          <div key={k} className={`week-day${k === today ? ' today' : ''}`}>
            {WEEKDAY_SHORT[fromDayKey(k).getDay()]}
            <span className={`dot ${cls}`}>{icon}</span>
          </div>
        );
      })}
    </div>
  );
}
