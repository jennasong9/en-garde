// Pure journal logic: no DOM, no storage, so it can be tested on its own.
// Entries are kept in an object keyed by id. Each has a `date` (YYYY-MM-DD) and the session it is
// about (`sessionId`, empty for a general entry about the day). A day holds one entry for each of
// its sessions, plus one general entry. (Entries saved before this were keyed by their date, which
// is why a date works as an id.)

import { parseIso, toIso } from './schedule.js';
import { normalizeVideo } from './stepvideo.js';
import { cleanVideoNotes } from './video-review.js';

export const FEELINGS = {
  sharp: { label: 'Sharp', icon: '⚡' },
  steady: { label: 'Steady', icon: '●' },
  tired: { label: 'Tired', icon: '◐' },
  rough: { label: 'Rough', icon: '✕' },
};

// The short answers in an entry, then its free notes (kept in `text`, as older entries have it).
export const SHORT_FIELDS = [
  { key: 'wentWell', label: 'What went well' },
  { key: 'workOn', label: 'What to work on' },
  { key: 'focus', label: 'Next session focus' },
];
export const NOTES_LABEL = 'Notes';

// How an entry's feeling is shown. An entry with no (or an unknown) feeling, such as damaged
// saved data, still gets something to show instead of breaking the page.
const NO_FEELING = { label: 'No feeling', icon: '–' };
export const feelingOf = (entry) => FEELINGS[entry.feeling] ?? NO_FEELING;

export const MAX_ENTRY_CHARS = 2000;
export const MAX_SHORT_CHARS = 300;

const answerOf = (entry, key) => (entry[key] || '').trim();

// Returns what is wrong with an entry, or null if it can be saved.
export function validateEntry(entry) {
  if (!FEELINGS[entry.feeling]) return 'Pick how you are feeling first.';
  const keys = [...SHORT_FIELDS.map((field) => field.key), 'text'];
  if (keys.every((key) => answerOf(entry, key) === '')) return 'Fill in at least one box about your session.';
  if ((entry.text || '').length > MAX_ENTRY_CHARS) return 'Notes can be up to ' + MAX_ENTRY_CHARS + ' characters. Shorten them a little.';
  const tooLong = SHORT_FIELDS.find((field) => (entry[field.key] || '').length > MAX_SHORT_CHARS);
  if (tooLong) return '"' + tooLong.label + '" can be up to ' + MAX_SHORT_CHARS + ' characters. Shorten it a little.';
  return null;
}

// The filled-in parts of an entry as { label, text }, in the order of the writing form.
export function entryParts(entry) {
  const parts = SHORT_FIELDS.map((field) => ({ label: field.label, text: answerOf(entry, field.key) }));
  parts.push({ label: NOTES_LABEL, text: answerOf(entry, 'text') });
  return parts.filter((part) => part.text !== '');
}

// The saved entries as { id: entry }, each with its id and date filled in (older entries were
// keyed by their date and had no id), and anything that is not an entry left out.
export function normalizeEntries(saved) {
  const result = {};
  if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) return result;
  for (const [id, entry] of Object.entries(saved)) {
    if (entry === null || typeof entry !== 'object') continue;
    result[id] = {
      ...entry,
      id,
      date: entry.date || id,
      feeling: FEELINGS[entry.feeling] ? entry.feeling : '',
      video: normalizeVideo(entry.video),
      videoNotes: cleanVideoNotes(entry.videoNotes),
    };
  }
  return result;
}

// The entries as a list, each with its id and date.
const asList = (entries) => Object.entries(entries).map(([id, entry]) => ({ ...entry, id, date: entry.date ?? id }));

// One day's entries, in the order they were written.
export function entriesOn(entries, iso) {
  return asList(entries).filter((entry) => entry.date === iso)
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || (a.id < b.id ? -1 : 1));
}

// The entry for one session on a day (`sessionId` empty for the day's general entry), or null.
export function entryForSession(entries, iso, sessionId) {
  return entriesOn(entries, iso).find((entry) => (entry.sessionId || '') === (sessionId || '')) ?? null;
}

// What a new entry on a day can be about: the day's sessions that have no entry yet, and whether
// the general entry is still free. `editingId` is the entry being changed (its own place counts as free).
export function freeSlots(entries, iso, sessions, editingId = null) {
  const taken = new Set(entriesOn(entries, iso).filter((entry) => entry.id !== editingId).map((entry) => entry.sessionId || ''));
  return {
    sessions: sessions.filter((session) => !taken.has(session.id)),
    general: !taken.has(''),
  };
}

// The "next session focus" from the most recent entry (latest day, then latest written) that has
// one, or null.
export function latestFocus(entries) {
  const withFocus = asList(entries).filter((entry) => answerOf(entry, 'focus') !== '')
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''));
  if (withFocus.length === 0) return null;
  const latest = withFocus[withFocus.length - 1];
  return { id: latest.id, date: latest.date, focus: answerOf(latest, 'focus') };
}

// An empty filter set means "show every feeling".
export function matchesFeeling(entry, activeFeelings) {
  return activeFeelings.size === 0 || activeFeelings.has(entry.feeling);
}

export const SORT_OPTIONS = ['created', 'edited', 'custom'];

// The saved List order setting, with anything damaged replaced by the default (newest first).
export function normalizeSort(saved) {
  const valid = saved !== null && typeof saved === 'object';
  return {
    by: valid && SORT_OPTIONS.includes(saved.by) ? saved.by : 'created',
    order: valid && saved.order === 'asc' ? 'asc' : 'desc',
  };
}

// When an entry was written or last changed, as a sortable text. Entries saved before the app
// kept these times use the day they are for.
function createdTime(entry) {
  return entry.createdAt || entry.date + 'T12:00:00.000Z';
}
function editedTime(entry) {
  return entry.editedAt || createdTime(entry);
}

// The entries that pass the feeling filter, in the chosen order. `sort.by` is "created" or
// "edited" (then `sort.order` is "asc" or "desc") or "custom" (then `sort.custom` lists dates in
// the user's order; entries not listed yet, such as new ones, come first, newest first).
export function sortEntries(entries, sort, activeFeelings = new Set()) {
  const { by = 'created', order = 'desc', custom = [] } = sort;
  const list = Object.entries(entries)
    .map(([id, entry]) => ({ ...entry, id, date: entry.date ?? id }))
    .filter((entry) => matchesFeeling(entry, activeFeelings));
  const byTime = (timeOf, direction) => (a, b) => {
    const first = timeOf(a);
    const second = timeOf(b);
    if (first !== second) return (first < second ? -1 : 1) * direction;
    const byDay = a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    return (byDay || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) * direction;
  };
  if (by !== 'custom') return list.sort(byTime(by === 'edited' ? editedTime : createdTime, order === 'asc' ? 1 : -1));
  const position = new Map(custom.map((id, index) => [id, index]));
  const unlisted = list.filter((entry) => !position.has(entry.id)).sort(byTime(createdTime, -1));
  const listed = list.filter((entry) => position.has(entry.id)).sort((a, b) => position.get(a.id) - position.get(b.id));
  return [...unlisted, ...listed];
}

// A new custom order (all the dates) with `date` moved to position `index` among the entries
// that are showing (`visibleOrder`, in the order shown). Hidden entries keep their places.
export function placeInCustomOrder(fullOrder, visibleOrder, date, index) {
  const without = fullOrder.filter((other) => other !== date);
  const visibleOthers = visibleOrder.filter((other) => other !== date);
  let at;
  if (visibleOthers.length === 0) at = without.length;
  else if (index < visibleOthers.length) at = without.indexOf(visibleOthers[index]);
  else at = without.indexOf(visibleOthers[visibleOthers.length - 1]) + 1;
  return [...without.slice(0, at), date, ...without.slice(at)];
}

// How good a feeling is for the trends chart: Rough is lowest, Sharp is highest.
export const FEELING_SCORES = { rough: 1, tired: 2, steady: 3, sharp: 4 };

// One point for each day in the last `days` days (ending on `todayIso`) that has at least one entry
// with a feeling: { date, score } where score is the average when a day has several entries.
// Days without entries have no point, so a chart can leave a gap instead of inventing a value.
export function feelingTrend(entries, todayIso, days) {
  const first = parseIso(todayIso);
  first.setDate(first.getDate() - (days - 1));
  const firstIso = toIso(first);
  const byDay = new Map();
  for (const entry of asList(entries)) {
    const score = FEELING_SCORES[entry.feeling];
    if (score === undefined || entry.date < firstIso || entry.date > todayIso) continue;
    byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), score]);
  }
  return [...byDay.entries()]
    .map(([date, scores]) => ({ date, score: scores.reduce((sum, value) => sum + value, 0) / scores.length }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// How you felt in each kind of session over the last `days` days (ending on `todayIso`):
// [{ type, average, count, counts }], best average first. `counts` is how many entries had each
// feeling ({ sharp, steady, tired, rough }). The "other" type is always last. An entry counts toward the type of the session it is
// about, so general entries, and entries whose session has left the Schedule, are left out.
export function feelingByType(entries, sessions, todayIso, days) {
  const first = parseIso(todayIso);
  first.setDate(first.getDate() - (days - 1));
  const firstIso = toIso(first);
  const typeOfSession = new Map((Array.isArray(sessions) ? sessions : []).map((session) => [session.id, session.type]));
  const byType = new Map();
  for (const entry of asList(entries)) {
    const type = typeOfSession.get(entry.sessionId);
    if (FEELING_SCORES[entry.feeling] === undefined || !type || entry.date < firstIso || entry.date > todayIso) continue;
    const row = byType.get(type) ?? { type, total: 0, count: 0, counts: { sharp: 0, steady: 0, tired: 0, rough: 0 } };
    row.total += FEELING_SCORES[entry.feeling];
    row.count += 1;
    row.counts[entry.feeling] += 1;
    byType.set(type, row);
  }
  return [...byType.values()]
    .map(({ type, total, count, counts }) => ({ type, average: total / count, count, counts }))
    .sort((a, b) => (a.type === 'other') - (b.type === 'other') || b.average - a.average || b.count - a.count || a.type.localeCompare(b.type));
}

// What happened on one day, for the details shown over a dot in the feelings chart: how many
// entries have a feeling, and how many sessions were on the Schedule that day and how many of
// those are done.
export function dayDetails(entries, sessions, iso) {
  const onDay = (Array.isArray(sessions) ? sessions : []).filter((session) => session.date === iso);
  return {
    entries: asList(entries).filter((entry) => entry.date === iso && FEELING_SCORES[entry.feeling] !== undefined).length,
    planned: onDay.length,
    done: onDay.filter((session) => session.done).length,
  };
}

// How much you trained and how you felt, week by week (Sunday to Saturday, like the "This week"
// ring): the last `weeks` weeks, oldest first, the newest being the week `todayIso` is in. Each is
// { startIso, done, average, count }: sessions marked done, and the average feeling of that week's
// entries (null, with count 0, when there are none).
export function weeklyLoad(sessions, entries, todayIso, weeks) {
  const today = parseIso(todayIso);
  const thisSunday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
  const sessionList = Array.isArray(sessions) ? sessions : [];
  const entryList = asList(entries);
  return Array.from({ length: weeks }, (_, index) => {
    const start = new Date(thisSunday.getFullYear(), thisSunday.getMonth(), thisSunday.getDate() - 7 * (weeks - 1 - index));
    const startIso = toIso(start);
    const endIso = toIso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6));
    const done = sessionList.filter((session) => session.done && session.date >= startIso && session.date <= endIso).length;
    const scores = entryList
      .filter((entry) => FEELING_SCORES[entry.feeling] !== undefined && entry.date >= startIso && entry.date <= endIso)
      .map((entry) => FEELING_SCORES[entry.feeling]);
    const average = scores.length === 0 ? null : scores.reduce((sum, value) => sum + value, 0) / scores.length;
    return { startIso, done, average, count: scores.length };
  });
}

// "up", "down" or "steady": the later half of the points compared with the earlier half. It needs
// at least four points to say anything, and returns null before that.
export function trendDirection(points) {
  if (points.length < 4) return null;
  const average = (list) => list.reduce((sum, point) => sum + point.score, 0) / list.length;
  const half = Math.floor(points.length / 2);
  const change = average(points.slice(points.length - half)) - average(points.slice(0, half));
  if (change >= 0.3) return 'up';
  if (change <= -0.3) return 'down';
  return 'steady';
}
