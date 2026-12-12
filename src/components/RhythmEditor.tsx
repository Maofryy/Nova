import type { Rhythm } from '../db/types';
import { WEEK_ORDER, WEEKDAY_SHORT } from '../domain/dates';
import { formatMinutes } from '../domain/format';
import { Field } from './ui';

const DURATIONS = [10, 25, 45, 60, 90];

export function RhythmEditor({ value, onChange }: { value: Rhythm; onChange: (r: Rhythm) => void }) {
  const toggleDay = (d: number) =>
    onChange({
      ...value,
      days: value.days.includes(d) ? value.days.filter((x) => x !== d) : [...value.days, d].sort(),
    });
  return (
    <div className="col" style={{ gap: 14 }}>
      <Field label="Jours">
        <div className="seg days">
          {WEEK_ORDER.map((d) => (
            <button key={d} type="button" className={value.days.includes(d) ? 'on' : ''} onClick={() => toggleDay(d)} aria-pressed={value.days.includes(d)}>
              {WEEKDAY_SHORT[d]}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid-2">
        <Field label="Heure">
          <input type="time" value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value || '18:30' })} />
        </Field>
        <Field label="Par semaine">
          <div className="num" style={{ fontSize: 22, fontWeight: 700, paddingTop: 8 }}>
            {formatMinutes(value.days.length * value.durationMin)}
          </div>
        </Field>
      </div>
      <Field label="Durée d’un créneau">
        <div className="seg">
          {DURATIONS.map((d) => (
            <button key={d} type="button" className={value.durationMin === d ? 'on' : ''} onClick={() => onChange({ ...value, durationMin: d })}>
              {d} min
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}
