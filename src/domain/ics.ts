import { parseISO } from 'date-fns';

export interface CalendarItem {
  id: string;
  start: string;
  durationMin: number;
  title: string;
  description: string;
}

function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Replie les lignes à 75 octets environ, comme l'exige le format iCalendar. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join('\r\n');
}

/** Fichier .ics avec rappel : solution de repli quand Google Agenda n'est pas relié. */
export function buildIcs(items: CalendarItem[], reminderMinutes: number, now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nova//Revisions//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const it of items) {
    const start = parseISO(it.start);
    const end = new Date(start.getTime() + it.durationMin * 60000);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${it.id}@nova`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${utcStamp(start)}`,
      `DTEND:${utcStamp(end)}`,
      fold(`SUMMARY:${escapeText(it.title)}`),
      fold(`DESCRIPTION:${escapeText(it.description)}`),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      fold(`DESCRIPTION:${escapeText(it.title)}`),
      `TRIGGER:-PT${Math.max(0, Math.round(reminderMinutes))}M`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/** Lien « Ajouter à Google Agenda » sans connexion (pas de rappel personnalisé possible). */
export function googleTemplateUrl(item: CalendarItem): string {
  const start = parseISO(item.start);
  const end = new Date(start.getTime() + item.durationMin * 60000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: item.title,
    dates: `${utcStamp(start)}/${utcStamp(end)}`,
    details: item.description,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
