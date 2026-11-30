// Turns sessions into calendar events: a downloadable .ics file (which Google Calendar, Apple
// Calendar and Outlook can all import) and a link that opens Google Calendar with one session
// filled in. Pure logic, so it can be tested on its own.
import { SESSION_TYPES, addDays } from './schedule.js';

const pad = (number) => String(number).padStart(2, '0');
export const DEFAULT_SESSION_MINUTES = 60;

// How far ahead the file looks. `days: null` means everything still ahead.
export const EXPORT_RANGES = [
  { id: 'month', days: 28, label: 'Next 4 weeks' },
  { id: 'quarter', days: 92, label: 'Next 3 months' },
  { id: 'all', days: null, label: 'Everything still ahead' },
];

// The sessions that go in the file: from `todayIso` on, within the range, not already done, in
// date and time order.
export function sessionsToExport(sessions, todayIso, days) {
  const last = days === null ? null : addDays(todayIso, days);
  return sessions
    .filter((session) => !session.done && session.date >= todayIso && (last === null || session.date <= last))
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}

const compactDate = (iso) => iso.replaceAll('-', '');

function localStamp(date) {
  return date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) + 'T' + pad(date.getHours()) + pad(date.getMinutes()) + '00';
}

// When a session starts and ends, as calendar text. A session with no time is an all-day event;
// one with a time has no time zone, so it lands at that time wherever the calendar is.
export function eventTimes(session) {
  if (!session.time) return { allDay: true, start: compactDate(session.date), end: compactDate(addDays(session.date, 1)) };
  const [year, month, day] = session.date.split('-').map(Number);
  const [hour, minute] = session.time.split(':').map(Number);
  const minutes = session.mins > 0 ? session.mins : DEFAULT_SESSION_MINUTES;
  return {
    allDay: false,
    start: localStamp(new Date(year, month - 1, day, hour, minute)),
    end: localStamp(new Date(year, month - 1, day, hour, minute + minutes)),
  };
}

export const eventTitle = (session) => 'Fencing: ' + (SESSION_TYPES[session.type]?.label ?? 'Practice');

// Text safe to put in a calendar file (backslashes, semicolons, commas and new lines are escaped).
export function escapeIcsText(value) {
  return String(value).replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replace(/\r?\n/g, '\\n');
}

// Calendar files keep lines short: a long line continues on the next one, which starts with a space.
export function foldLine(line) {
  const letters = Array.from(line);
  const parts = [letters.slice(0, 72).join('')];
  for (let index = 72; index < letters.length; index += 71) parts.push(' ' + letters.slice(index, index + 71).join(''));
  return parts.join('\r\n');
}

// The whole .ics file for `sessions`. `stamp` is when it was made, like 20261130T120000Z. Every
// session keeps the same id each time, so importing the file again updates events instead of doubling them.
export function buildCalendar(sessions, stamp) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//En Garde//Fencing practice//EN', 'CALSCALE:GREGORIAN'];
  for (const session of sessions) {
    const when = eventTimes(session);
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + session.id + '@en-garde',
      'DTSTAMP:' + stamp,
      when.allDay ? 'DTSTART;VALUE=DATE:' + when.start : 'DTSTART:' + when.start,
      when.allDay ? 'DTEND;VALUE=DATE:' + when.end : 'DTEND:' + when.end,
      'SUMMARY:' + escapeIcsText(eventTitle(session)));
    if (session.location) lines.push('LOCATION:' + escapeIcsText(session.location));
    if (session.notes) lines.push('DESCRIPTION:' + escapeIcsText(session.notes));
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export const calendarFileName = (todayIso) => 'en-garde-practices-' + todayIso + '.ics';

// A link that opens Google Calendar with this session ready to save.
export function googleCalendarUrl(session) {
  const when = eventTimes(session);
  const params = new URLSearchParams({ action: 'TEMPLATE', text: eventTitle(session), dates: when.start + '/' + when.end });
  if (session.location) params.set('location', session.location);
  if (session.notes) params.set('details', session.notes);
  return 'https://calendar.google.com/calendar/render?' + params.toString();
}
