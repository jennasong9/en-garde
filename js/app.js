import { initColorChoices } from './color-choices-ui.js';
import { burstConfetti } from './confetti.js';
import { $, closeOnBackdropClick, el, formState, makeDraggable, protectUnsavedChanges } from './dom.js';
import { showDialog } from './dialog-motion.js';
import { initFoldableCards, setFoldSummary } from './foldable-cards.js';
import { renderFocusStrip } from './focus-strip.js';
import { initHelp } from './help.js';
import { initReminders } from './reminder-runner.js';
import { showToast } from './toast.js';
import { setSwitchButtons, updateSwitch } from './pill.js';
import { enableSwitchDrag } from './switch-drag.js';
import { pingToday } from './today-ping.js';
import { currentFencerLink, disconnectFencerLink, initFencerLinks, saveFencerLink } from './fencer-links.js';
import { openGoal, renderGoals } from './goals-page.js';
import { renderHydration } from './hydration.js';
import { renderTodayTray } from './today-tray.js';
import { renderRoutines, setSessionStepsDone, showRoutinesDay, showSavedRoutine } from './routines-page.js';
import { initSearch } from './search-ui.js';
import { getTemplates, initTemplates, saveTemplateFrom } from './templates-ui.js';
import { SECTION_TYPES } from './sessionsteps.js';
import { hasReflection, offerReflection, renderJournal, viewEntry, writeReflection } from './journal-page.js';
import { renderNutrition } from './nutrition.js';
import { loadJson, saveJson } from './storage.js';
import { initProfileMenu, rememberProfile } from './profile-menu.js';
import { initSettingsPanes } from './settings-panes.js';
import { initAccent } from './accent.js';
import { initFont } from './fonts.js';
import { initTheme } from './theme.js';
import {
  SESSION_TYPES,
  MOVE_STEP_MINUTES,
  VIEWS,
  cleanSessions,
  expandRepeat,
  extraRepeatDates,
  findDuplicates,
  formatTime,
  hourRange,
  indexAtX,
  layoutDay,
  makeId,
  minutesToTime,
  moveStart,
  scrollAfterZoom,
  nextSessions,
  parseIso,
  pastWeeks,
  sessionsOn,
  sessionsThisWeek,
  shiftAnchor,
  toIso,
  validateRepeat,
  visibleDays,
  weekStats,
} from './schedule.js';
import { googleCalendarUrl } from './calendar-export.js';
import { initCalendarExport } from './calendar-export-ui.js';
import { initTour } from './tour-ui.js';

// What a new user sees until they fill in Settings: a blank name, no club and no rating.
const DEFAULT_PROFILE = { name: 'Your name', club: '', rating: '', weapon: 'Foil' };
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MAX_CHIPS_PER_DAY = 2;

// ---------- state ----------
let sessions = cleanSessions(loadJson('sessions', []));
let profile = { ...DEFAULT_PROFILE, ...loadJson('profile', {}) };

// The calendar shows `view` around `anchorIso`. Phones open on the 3-day view because a
// month of tiny cells is hard to read there.
const VIEW_NAMES = { month: 'Month', week: 'Week', '3day': '3 Day', day: 'Day' };
// Phones get taller hours so a short session has room to wrap its details onto a second line.
const phoneScreen = window.matchMedia('(max-width: 640px)');
const defaultHourHeight = () => (phoneScreen.matches ? 64 : 52);
// How tall one hour is in the Week, 3 Day and Day views. Pinching changes it, and it is remembered.
const MIN_HOUR_HEIGHT = 28;
const MAX_HOUR_HEIGHT = 140;
const savedHourHeight = loadJson('calendarHourHeight', null);
let calendarHourPx = Number.isFinite(savedHourHeight) ? clampHourHeight(savedHourHeight) : defaultHourHeight();
let view = phoneScreen.matches ? '3day' : 'month';
let anchorIso = toIso(new Date());

// Session types currently shown on the calendar. Empty means show every type.
const activeTypes = new Set();

let dialogDate = null;
let formOpen = false;
// While set, the day dialog asks what to do about identical sessions before saving.
let conflict = null;
let editingId = null;
let confirmingDeleteId = null;
let storageWarned = false;

function persist() {
  const saved = saveJson('sessions', sessions);
  if (!saved && !storageWarned) {
    storageWarned = true;
    setStatus('Your browser is blocking saving, so changes will be lost when you close this page.');
  }
}

function longDate(iso) {
  return parseIso(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

function describeDay(iso) {
  const todayIso = toIso(new Date());
  if (iso === todayIso) return 'Today';
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (iso === toIso(tomorrow)) return 'Tomorrow';
  return parseIso(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

// ---------- header ----------
function renderProfile() {
  $('#fencerName').textContent = profile.name;
  // The Goals page shows the rating, which is kept off the other pages to keep them calm.
}

function renderNextUp() {
  const list = $('#nextList');
  list.replaceChildren();
  const upcoming = nextSessions(sessions, new Date(), 3);
  if (upcoming.length === 0) {
    list.append(el('li', { class: 'empty', text: 'Nothing scheduled yet. Tap a day on the calendar to add a session.' }));
    setFoldSummary('nextUp', 'Nothing scheduled yet');
    return;
  }
  const first = upcoming[0];
  setFoldSummary('nextUp', describeDay(first.date) + ' · ' + SESSION_TYPES[first.type].short + (first.time ? ' ' + formatTime(first.time) : ''));
  for (const session of upcoming) {
    const detail = [formatTime(session.time), session.mins ? session.mins + ' min' : ''].filter(Boolean).join(' · ');
    const what = el('div', { class: 'next-what' }, el('b', { text: SESSION_TYPES[session.type].label }));
    if (session.location) what.append(el('div', { class: 'next-where', text: session.location }));
    // Tapping the item opens its day; the routine button (for session types that have a routine)
    // goes to the Routines page instead.
    const open = el('button', {
      class: 'next-open',
      type: 'button',
      'aria-label': 'Open ' + describeDay(session.date) + ', ' + SESSION_TYPES[session.type].label,
      onclick: (event) => openDay(session.date, '', event.currentTarget),
    }, el('div', {}, el('div', { class: 'next-when', text: describeDay(session.date) }),
      el('div', { class: 'next-time', text: detail || 'All day' })),
    what);
    const item = el('li', { class: 'next-item type-' + session.type }, open);
    if (SECTION_TYPES.includes(session.type)) {
      item.append(el('button', {
        class: 'btn ghost small',
        type: 'button',
        text: 'Open routine',
        'aria-label': 'Open the routine for ' + describeDay(session.date) + ', ' + SESSION_TYPES[session.type].label,
        onclick: () => openRoutine(session),
      }));
    }
    list.append(item);
  }
}

// Fills a progress ring's arc: `radius` is the circle's radius in its SVG.
function setRing(fill, radius, fraction) {
  fill.style.strokeDashoffset = String(2 * Math.PI * radius * (1 - fraction));
}

function renderStats() {
  const stats = weekStats(sessions, new Date());
  const fraction = stats.planned === 0 ? 0 : stats.done / stats.planned;
  const summary = stats.done + ' of ' + stats.planned + ' sessions done this week';
  $('#ringCount').textContent = stats.done + '/' + stats.planned;
  setRing($('#ringFill'), 52, fraction);
  $('#weekRing').setAttribute('aria-label', summary);
  $('#statHours').textContent = String(Math.round(stats.hours * 10) / 10);
  setFoldSummary('thisWeek', summary.replace(' this week', '') + ' · ' + String(Math.round(stats.hours * 10) / 10) + ' h');
}

const weekDialog = $('#weekDialog');

function openCompletedThisWeek() {
  const completed = sessionsThisWeek(sessions, new Date()).filter((s) => s.done);
  const list = $('#weekList');
  list.replaceChildren();
  if (completed.length === 0) {
    list.append(el('p', { class: 'empty', text: 'Nothing done yet this week.' }));
  }
  for (const session of completed) {
    const detail = [formatTime(session.time), session.mins ? session.mins + ' min' : '', session.location]
      .filter(Boolean).join(' · ');
    const card = el('div', { class: 'session-card done type-' + session.type },
      el('div', { class: 'session-title', text: SESSION_TYPES[session.type].label }),
      el('div', { class: 'session-meta', text: longDate(session.date) + (detail ? ' · ' + detail : '') }));
    if (session.notes) card.append(el('p', { class: 'session-notes', text: session.notes }));
    list.append(card);
  }
  showDialog(weekDialog);
}

// ---------- past weeks ----------
const PAST_WEEKS_SHOWN = 8;
const pastWeeksDialog = $('#pastWeeksDialog');

const shortDay = (iso) => parseIso(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// One row for each of the last weeks, worked out from the sessions each time it opens, so it agrees
// with the calendar. A week opens to its sessions; choosing one opens that day to change its status.
function openPastWeeks() {
  const weeks = pastWeeks(sessions, new Date(), PAST_WEEKS_SHOWN);
  $('#pastWeeksList').replaceChildren(...weeks.map((week) => {
    const hours = String(Math.round(week.hours * 10) / 10);
    const fill = el('span', { class: 'past-week-fill' });
    fill.style.width = (week.planned === 0 ? 0 : Math.round((week.done / week.planned) * 100)) + '%';
    const summary = el('summary', {},
      el('div', { class: 'past-week-head' },
        el('b', { text: shortDay(week.startIso) + ' \u2013 ' + shortDay(week.endIso) }),
        el('span', { class: 'past-week-count', text: week.planned === 0 ? 'No sessions' : week.done + ' of ' + week.planned + ' done \u00b7 ' + hours + ' h' }),
        el('button', {
          class: 'btn ghost small past-week-go',
          type: 'button',
          text: 'Show on calendar',
          'aria-label': 'Show ' + shortDay(week.startIso) + ' \u2013 ' + shortDay(week.endIso) + ' on the calendar',
          onclick: (event) => {
            // The button sits inside the row's heading, so it must not also open or close the row.
            event.preventDefault();
            event.stopPropagation();
            showWeekOnCalendar(week.startIso);
          },
        })),
      el('span', { class: 'past-week-bar', role: 'img', 'aria-label': week.done + ' of ' + week.planned + ' sessions done' }, fill));
    const details = el('details', { class: 'past-week' + (week.planned === 0 ? ' empty' : '') }, summary);
    if (week.planned > 0) {
      details.append(el('ul', { class: 'past-week-sessions' }, ...week.sessions.map((session) => el('li', {}, el('button', {
        class: 'past-week-session',
        type: 'button',
        'aria-label': 'Open ' + longDate(session.date) + ', ' + SESSION_TYPES[session.type].label + (session.done ? ', done' : ', not done'),
        onclick: () => {
          pastWeeksDialog.close();
          openDay(session.date);
        },
      }, el('span', { text: SESSION_TYPES[session.type].short + ' \u00b7 ' + describeDay(session.date) }), el('span', { text: session.done ? '\u2713 Done' : 'Not done' }))))));
    }
    return details;
  }));
  showDialog(pastWeeksDialog);
}
// Closes the pop-up and shows the chosen week in the calendar's Week view, scrolled into sight, with
// a highlight that fades after a moment so it is clear which week it is.
const WEEK_FLASH_MS = 2600;
let weekFlashTimer = null;

function showWeekOnCalendar(startIso) {
  pastWeeksDialog.close();
  view = 'week';
  anchorIso = startIso;
  renderViewSwitch();
  renderCalendar();
  const card = document.querySelector('.calendar-card');
  card.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  clearTimeout(weekFlashTimer);
  card.classList.remove('week-flash');
  // Taking the class off and putting it back (after a frame) lets the highlight replay.
  requestAnimationFrame(() => card.classList.add('week-flash'));
  weekFlashTimer = setTimeout(() => card.classList.remove('week-flash'), WEEK_FLASH_MS);
}

$('#pastWeeksBtn').addEventListener('click', openPastWeeks);
$('#pastWeeksClose').addEventListener('click', () => pastWeeksDialog.close());
closeOnBackdropClick(pastWeeksDialog);

// ---------- calendar ----------
function visibleSessionsByDate() {
  const byDate = new Map();
  for (const session of sessions) {
    if (activeTypes.size > 0 && !activeTypes.has(session.type)) continue;
    if (!byDate.has(session.date)) byDate.set(session.date, []);
    byDate.get(session.date).push(session);
  }
  return byDate;
}

function calendarTitle() {
  const anchor = parseIso(anchorIso);
  if (view === 'month') return anchor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  if (view === 'day') return anchor.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const days = visibleDays(view, anchorIso);
  const first = parseIso(days[0]);
  const last = parseIso(days[days.length - 1]);
  const short = { month: 'short', day: 'numeric' };
  const sameYear = first.getFullYear() === last.getFullYear();
  const sameMonth = sameYear && first.getMonth() === last.getMonth();
  const start = first.toLocaleDateString(undefined, sameYear ? short : { ...short, year: 'numeric' });
  const end = sameMonth ? String(last.getDate()) : last.toLocaleDateString(undefined, short);
  return start + ' – ' + end + ', ' + last.getFullYear();
}

function renderViewSwitch() {
  setSwitchButtons($('#viewSwitch'), VIEWS.map((name) => el('button', {
    class: 'view-btn',
    type: 'button',
    text: VIEW_NAMES[name],
    'aria-pressed': String(name === view),
    onclick: () => {
      view = name;
      renderViewSwitch();
      renderCalendar();
    },
  })), '[aria-pressed="true"]');
  const unit = { month: 'month', week: 'week', '3day': '3 days', day: 'day' }[view];
  $('#prevBtn').setAttribute('aria-label', 'Previous ' + unit);
  $('#nextBtn').setAttribute('aria-label', 'Next ' + unit);
}

function renderCalendar() {
  $('#calendarTitle').textContent = calendarTitle();
  // Give the time views their height before the Month view is hidden. Otherwise the page is
  // briefly shorter, and the browser throws away how far down the page you had scrolled.
  if (view !== 'month') fitTimeViewToMonth();
  $('#monthView').hidden = view !== 'month';
  $('#timeView').hidden = view === 'month';
  if (view === 'month') renderMonth();
  else renderTimeGrid();
}

function clampHourHeight(px) {
  return Math.max(MIN_HOUR_HEIGHT, Math.min(MAX_HOUR_HEIGHT, px));
}

// The Week, 3 Day and Day views are exactly as tall as the Month view (so the page does not jump
// when switching) and scroll inside that height. The Month view is measured for the month being shown.
function fitTimeViewToMonth() {
  const monthView = $('#monthView');
  const wasHidden = monthView.hidden;
  if (wasHidden) {
    renderMonth();
    monthView.hidden = false;
  }
  const height = monthView.getBoundingClientRect().height;
  if (wasHidden) monthView.hidden = true;
  $('#timeView').style.height = height + 'px';
}

// Set for a moment after dragging a session in the Month view, so letting go over a day does not
// also open that day.
let ignoreCellClick = false;

// Lets a session in the Month view be dragged onto another day. The time stays the same.
function enableMonthChipDrag(chip, session) {
  const cellAt = (event) => document.elementsFromPoint(event.clientX, event.clientY).find((node) => node.classList?.contains('cal-cell'));
  const highlight = (cell) => {
    document.querySelectorAll('.cal-cell.drop-target').forEach((other) => other !== cell && other.classList.remove('drop-target'));
    if (cell && cell.dataset.date !== session.date) cell.classList.add('drop-target');
  };
  const reset = () => {
    chip.style.transform = '';
    highlight(null);
  };
  makeDraggable(chip, {
    move: (event, dx, dy) => {
      chip.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
      highlight(cellAt(event));
    },
    drop: (event) => {
      const target = cellAt(event)?.dataset.date;
      reset();
      ignoreCellClick = true;
      setTimeout(() => { ignoreCellClick = false; }, 0);
      if (!target || target === session.date) return;
      const duplicates = findDuplicates(sessions, session, [target], session.id);
      if (duplicates.length === 0) moveSessionToDay(session, target);
      else askAboutDuplicate(session, target, duplicates[0].existing);
    },
    cancel: reset,
  });
}

function renderMonth() {
  const anchor = parseIso(anchorIso);
  const viewYear = anchor.getFullYear();
  const viewMonth = anchor.getMonth();
  const monthStart = new Date(viewYear, viewMonth, 1);
  const byDate = visibleSessionsByDate();

  const offset = monthStart.getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cellCount = Math.ceil((offset + daysInMonth) / 7) * 7;
  const todayIso = toIso(new Date());
  const cells = [];

  for (let i = 0; i < cellCount; i++) {
    const day = new Date(viewYear, viewMonth, 1 - offset + i);
    const iso = toIso(day);
    const daySessions = sessionsOn(byDate.get(iso) || [], iso);
    const classes = ['cal-cell'];
    if (day.getMonth() !== viewMonth) classes.push('outside');
    if (iso === todayIso) classes.push('today');

    const count = daySessions.length;
    const label = longDate(iso) + ', ' + (count === 0 ? 'no sessions' : count + (count === 1 ? ' session' : ' sessions'));
    const cell = el('button', { class: classes.join(' '), type: 'button', 'aria-label': label, 'data-date': iso },
      el('span', { class: 'cal-date', text: String(day.getDate()) }));

    for (const session of daySessions.slice(0, MAX_CHIPS_PER_DAY)) {
      const text = (session.time ? formatTime(session.time).replace(':00', '') + ' ' : '') + SESSION_TYPES[session.type].short;
      const chip = el('span', { class: 'chip type-' + session.type + (session.done ? ' done' : ''), 'data-id': session.id },
        el('span', { class: 'chip-text', text }));
      enableMonthChipDrag(chip, session);
      cell.append(chip);
    }
    if (count > MAX_CHIPS_PER_DAY) cell.append(el('span', { class: 'more', text: '+' + (count - MAX_CHIPS_PER_DAY) + ' more' }));
    cell.addEventListener('click', () => {
      if (!ignoreCellClick) openDay(iso, '', cell);
    });
    cells.push(cell);
  }
  $('#calGrid').replaceChildren(...cells);
}

function hourLabel(hour) {
  return formatTime(String(hour).padStart(2, '0') + ':00').replace(':00', '');
}

function renderTimeGrid() {
  const days = visibleDays(view, anchorIso);
  const byDate = visibleSessionsByDate();
  const todayIso = toIso(new Date());
  const layouts = days.map((iso) => layoutDay(sessionsOn(byDate.get(iso) || [], iso)));
  const { startHour, endHour } = hourRange(layouts.flat());
  const hours = endHour - startHour;
  const scroller = $('#timeView');
  const previousScroll = scroller.scrollTop;
  const viewKey = view + '|' + anchorIso;
  const sameView = viewKey === shownTimeView;
  shownTimeView = viewKey;
  fitTimeViewToMonth();

  const grid = el('div', { class: 'tg' });
  grid.style.setProperty('--cols', String(days.length));
  grid.style.setProperty('--hours', String(hours));
  grid.style.setProperty('--hour-h', calendarHourPx + 'px');
  // Everything in the grid is placed in "hours" of --hour-h, so zooming only changes that one value.
  const atHour = (hoursFromTop) => 'calc(var(--hour-h) * ' + hoursFromTop + ')';

  const head = el('div', { class: 'tg-row tg-head' }, el('div'));
  const anytime = el('div', { class: 'tg-row tg-anytime' }, el('div', { class: 'tg-anytime-label', text: 'All day' }));
  const body = el('div', { class: 'tg-row' });
  const gutter = el('div', { class: 'tg-gutter' });
  for (let hour = startHour; hour < endHour; hour++) {
    const label = el('span', { class: 'tg-hour-label', text: hourLabel(hour) });
    label.style.top = atHour(hour - startHour);
    if (hour === startHour) label.classList.add('first');
    gutter.append(label);
  }
  body.append(gutter);

  days.forEach((iso, index) => {
    const day = parseIso(iso);
    const daySessions = sessionsOn(byDate.get(iso) || [], iso);
    const count = daySessions.length;
    const dayLabel = longDate(iso) + ', ' + (count === 0 ? 'no sessions' : count + (count === 1 ? ' session' : ' sessions'));
    head.append(el('button', { class: 'tg-day-btn' + (iso === todayIso ? ' today' : ''), type: 'button', 'aria-label': dayLabel, onclick: () => openDay(iso) },
      el('span', { text: day.toLocaleDateString(undefined, { weekday: 'short' }) }),
      el('span', { class: 'tg-day-num', text: String(day.getDate()) })));

    const anytimeCell = el('div', { class: 'tg-anytime-cell' });
    for (const session of daySessions.filter((s) => !s.time)) anytimeCell.append(anyTimeChip(session, days, index));
    anytime.append(anytimeCell);

    const column = el('div', { class: 'tg-col' });
    column.addEventListener('click', (event) => {
      const hour = startHour + Math.floor((event.clientY - column.getBoundingClientRect().top) / calendarHourPx);
      openDay(iso, String(Math.min(hour, endHour - 1)).padStart(2, '0') + ':00');
    });
    for (const item of layouts[index]) column.append(sessionBlock(item, iso, { startHour, endHour }, days, index));
    if (iso === todayIso) {
      const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
      if (nowMinutes >= startHour * 60 && nowMinutes < endHour * 60) {
        const line = el('div', { class: 'now-line' });
        line.style.top = atHour((nowMinutes - startHour * 60) / 60);
        column.append(line);
      }
    }
    body.append(column);
  });

  // The day names (and the "All day" strip) stay at the top while the hours scroll under them.
  const top = el('div', { class: 'tg-top' }, head);
  const hasUntimed = days.some((iso) => (byDate.get(iso) || []).some((s) => !s.time));
  if (hasUntimed) top.append(anytime);
  grid.append(top, body);
  scroller.replaceChildren(grid);
  setHourHeight(calendarHourPx, scroller.getBoundingClientRect().top);
  if (sameView) scroller.scrollTop = previousScroll;
  else scroller.scrollTop = firstScrollPosition(days, layouts, startHour);
}

// The view that was last drawn, so a redraw of the same days keeps where you had scrolled to.
let shownTimeView = '';

// Where a freshly opened Week, 3 Day or Day view starts: around the current time if today is
// showing, otherwise at the earliest session, otherwise at the top.
function firstScrollPosition(days, layouts, startHour) {
  const now = new Date();
  let minutes = null;
  if (days.includes(toIso(now))) minutes = now.getHours() * 60 + now.getMinutes();
  else {
    const starts = layouts.flat().map((item) => item.start);
    if (starts.length > 0) minutes = Math.min(...starts);
  }
  if (minutes === null) return 0;
  const hoursFromTop = Math.max(0, (minutes - startHour * 60) / 60 - 1);
  return hoursFromTop * calendarHourPx;
}

// Zooms the time views to `px` per hour. `focalY` is the screen height of the pinch (or pointer),
// and the scroll position is adjusted so the time under it stays put.
function setHourHeight(px, focalY) {
  const scroller = $('#timeView');
  const grid = scroller.querySelector('.tg');
  if (!grid) return;
  const headerHeight = scroller.querySelector('.tg-top').offsetHeight;
  // Zooming out stops once the day just fills the box, so there is never an empty gap below it.
  const hoursShown = Number(grid.style.getPropertyValue('--hours'));
  const fillHeight = (scroller.clientHeight - headerHeight) / hoursShown;
  const next = Math.max(clampHourHeight(px), Math.min(fillHeight, MAX_HOUR_HEIGHT));
  if (next === calendarHourPx) return;
  const focalOffset = focalY - scroller.getBoundingClientRect().top;
  const scrollTop = scrollAfterZoom(scroller.scrollTop, focalOffset, headerHeight, calendarHourPx, next);
  calendarHourPx = next;
  grid.style.setProperty('--hour-h', next + 'px');
  scroller.scrollTop = scrollTop;
  saveJson('calendarHourHeight', next);
}

// Pinching (two fingers on a phone, a two-finger pinch on a trackpad) zooms the hours in and out.
(function enablePinchZoom() {
  const scroller = $('#timeView');
  // A trackpad pinch arrives as a wheel event with ctrlKey set (Chrome, Edge, Firefox).
  scroller.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    setHourHeight(calendarHourPx * Math.exp(-event.deltaY * 0.01), event.clientY);
  }, { passive: false });

  // Safari reports a trackpad pinch as gesture events instead.
  let gestureStart = calendarHourPx;
  scroller.addEventListener('gesturestart', (event) => {
    event.preventDefault();
    gestureStart = calendarHourPx;
  });
  scroller.addEventListener('gesturechange', (event) => {
    event.preventDefault();
    setHourHeight(gestureStart * event.scale, event.clientY);
  });

  // Two fingers on a touch screen.
  let pinch = null;
  const spread = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  scroller.addEventListener('touchstart', (event) => {
    if (event.touches.length === 2) pinch = { spread: spread(event.touches), px: calendarHourPx };
  }, { passive: true });
  scroller.addEventListener('touchmove', (event) => {
    if (!pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const middleY = (event.touches[0].clientY + event.touches[1].clientY) / 2;
    setHourHeight(pinch.px * (spread(event.touches) / pinch.spread), middleY);
  }, { passive: false });
  const endPinch = (event) => {
    if (event.touches.length < 2) pinch = null;
  };
  scroller.addEventListener('touchend', endPinch);
  scroller.addEventListener('touchcancel', endPinch);
})();

// The Month view's height changes with the window, so the other views follow it.
window.addEventListener('resize', () => {
  if (view !== 'month') fitTimeViewToMonth();
});

// Sessions shorter than this put their time and length beside the type instead of stacked
// under it (a stacked second line would be cut off). In a column too narrow for both, the
// details wrap onto a second line.
const COMPACT_BLOCK_MINUTES = 45;

function sessionBlock(item, iso, bounds, days, dayIndex) {
  const { startHour } = bounds;
  const { session } = item;
  const minutes = item.end - item.start;
  const compact = minutes < COMPACT_BLOCK_MINUTES;
  const typeName = SESSION_TYPES[session.type].short;
  // A short block's height already shows how long it is, so it only needs the start time.
  const durationText = session.mins && !compact ? session.mins + ' min' : '';
  const timeDetail = (time) => [formatTime(time), durationText].filter(Boolean).join(' · ');
  const timeLabel = el('span', { class: 'tg-sub', text: timeDetail(session.time) });
  const block = el('button', {
    class: 'tg-block type-' + session.type + (session.done ? ' done' : '') + (compact ? ' compact' : ''),
    type: 'button',
    'data-id': session.id,
    title: typeName + ', ' + formatTime(session.time) + (session.mins ? ', ' + session.mins + ' min' : '') + (session.location ? ', ' + session.location : ''),
    'aria-label': SESSION_TYPES[session.type].label + ' at ' + formatTime(session.time) + ' on ' + longDate(iso) + '. Drag, or press the arrow keys, to move it to another time or day.',
  }, el('b', { text: typeName }), ' ', timeLabel);
  if (session.location && minutes >= 60) block.append(el('span', { class: 'tg-sub', text: session.location }));
  const positionAt = (start) => {
    block.style.top = 'calc(var(--hour-h) * ' + (start - startHour * 60) / 60 + ')';
  };
  positionAt(item.start);
  block.style.height = 'max(calc(var(--hour-h) * ' + minutes / 60 + ' - 2px), 20px)';
  block.style.left = 'calc(' + (item.lane / item.lanes) * 100 + '% + 2px)';
  block.style.width = 'calc(' + 100 / item.lanes + '% - 4px)';

  let ignoreNextClick = false;
  block.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!ignoreNextClick) openDay(iso);
  });
  enableMove(block, item, bounds, days, dayIndex, {
    preview: (start) => {
      positionAt(start);
      timeLabel.textContent = timeDetail(minutesToTime(start));
    },
    finished: (moved) => {
      ignoreNextClick = true;
      setTimeout(() => { ignoreNextClick = false; }, 0);
      if (moved) moveSessionTo(session, moved.start, moved.iso);
    },
  });
  return block;
}

// Saves a session's new start time and day and redraws, keeping its length. If another session on
// that day has exactly the same details, asks what to do first.
function moveSessionTo(session, startMinutes, iso) {
  const time = minutesToTime(startMinutes);
  if (iso !== session.date) {
    const duplicates = findDuplicates(sessions, { ...session, time }, [iso], session.id);
    if (duplicates.length > 0) {
      askAboutDuplicate(session, iso, duplicates[0].existing, time);
      return;
    }
  }
  moveSessionToDay(session, iso, time);
}

// Saves a session's new date (and time, when it has one) and redraws.
function moveSessionToDay(session, iso, time = session.time) {
  session.date = iso;
  session.time = time;
  persist();
  renderAll();
  focusSession(session.id);
}

function focusSession(id) {
  const moved = document.querySelector('[data-id="' + id + '"]');
  if (moved) moved.focus();
}

// Lets a session block be dragged up or down to a new time and sideways to another day in view,
// keeping its length. The arrow keys move it too (up and down for time, left and right for day).
// `hooks.preview(start)` shows the block at a new start while dragging, and `hooks.finished(moved)`
// runs on release with `{ start, iso }`, or null if it did not move.
function enableMove(block, item, bounds, days, dayIndex, hooks) {
  const { startHour, endHour } = bounds;
  const duration = item.end - item.start;
  const moveBy = (delta) => moveStart(item.start, delta, duration, startHour * 60, endHour * 60);
  const columns = () => [...document.querySelectorAll('.tg-col')];
  let latest = item.start;
  let target = dayIndex;

  const showTarget = (index) => {
    columns().forEach((column, position) => column.classList.toggle('drop-target', position === index && index !== dayIndex));
  };
  const reset = () => {
    block.style.transform = '';
    showTarget(-1);
    hooks.preview(item.start);
    latest = item.start;
    target = dayIndex;
  };

  makeDraggable(block, {
    move: (event, dx, dy) => {
      latest = moveBy((dy * 60) / calendarHourPx);
      const boxes = columns().map((column) => column.getBoundingClientRect());
      const over = indexAtX(event.clientX, boxes);
      target = over === -1 ? dayIndex : over;
      block.style.transform = target === dayIndex ? '' : 'translateX(' + (boxes[target].left - boxes[dayIndex].left) + 'px)';
      showTarget(target);
      hooks.preview(latest);
    },
    drop: () => {
      const moved = latest !== item.start || target !== dayIndex ? { start: latest, iso: days[target] } : null;
      reset();
      hooks.finished(moved);
    },
    cancel: reset,
  });
  block.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = moveBy(event.key === 'ArrowUp' ? -MOVE_STEP_MINUTES : MOVE_STEP_MINUTES);
      if (next !== item.start) hooks.finished({ start: next, iso: days[dayIndex] });
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const side = dayIndex + (event.key === 'ArrowLeft' ? -1 : 1);
      if (side >= 0 && side < days.length) hooks.finished({ start: item.start, iso: days[side] });
    }
  });
}

// ---------- moving onto an identical session ----------
const moveDuplicateDialog = $('#moveDuplicateDialog');
let pendingMove = null;

// Asks whether to replace the identical session(s) already on `targetIso` or keep both.
function askAboutDuplicate(session, targetIso, existing, time = session.time) {
  pendingMove = { session, targetIso, existing, time };
  const detail = [SESSION_TYPES[session.type].label, session.mins ? session.mins + ' min' : '', session.location].filter(Boolean).join(' · ');
  const many = existing.length > 1 ? ' (' + existing.length + ' identical sessions)' : '';
  $('#moveDuplicateText').textContent = longDate(targetIso) + ' already has a session with exactly the same details: '
    + detail + many + '. Replace it with the session you are moving, or keep both?';
  showDialog(moveDuplicateDialog);
}

function finishPendingMove(replace) {
  const { session, targetIso, existing, time } = pendingMove;
  pendingMove = null;
  moveDuplicateDialog.close();
  if (replace) sessions = sessions.filter((s) => !existing.some((e) => e.id === s.id));
  moveSessionToDay(session, targetIso, time);
}

$('#moveDuplicateKeep').addEventListener('click', () => finishPendingMove(false));
$('#moveDuplicateReplace').addEventListener('click', () => finishPendingMove(true));
for (const id of ['#moveDuplicateCancel', '#moveDuplicateClose']) {
  $(id).addEventListener('click', () => moveDuplicateDialog.close());
}
// Closing the prompt any other way (Escape, clicking outside) leaves the session where it was.
moveDuplicateDialog.addEventListener('close', () => {
  pendingMove = null;
});
closeOnBackdropClick(moveDuplicateDialog);

// A session with no time, shown in the "All day" strip. It can be dragged sideways onto another
// day shown in the view (the left and right arrow keys move it too); tapping it opens its day.
function anyTimeChip(session, days, dayIndex) {
  const chip = el('button', {
    class: 'chip type-' + session.type + (session.done ? ' done' : ''),
    type: 'button',
    'data-id': session.id,
    'aria-label': SESSION_TYPES[session.type].label + ', all day, on ' + longDate(days[dayIndex])
      + '. Drag, or press the left and right arrow keys, to move it to another day.',
  }, el('span', { class: 'chip-text', text: SESSION_TYPES[session.type].short }));

  let ignoreNextClick = false;
  chip.addEventListener('click', () => {
    if (!ignoreNextClick) openDay(days[dayIndex]);
  });

  const dayCells = () => [...document.querySelectorAll('.tg-anytime-cell')];
  const dayColumns = () => [...document.querySelectorAll('.tg-col')];
  // Which day column the pointer is over (by its sideways position), or -1 if none.
  const dayAt = (x) => indexAtX(x, dayCells().map((cell) => cell.getBoundingClientRect()));
  const highlight = (target) => {
    dayCells().forEach((cell, index) => cell.classList.toggle('drop-target', index === target && target !== dayIndex));
    dayColumns().forEach((column, index) => column.classList.toggle('drop-target', index === target && target !== dayIndex));
  };
  const reset = () => {
    chip.style.transform = '';
    highlight(-1);
  };
  const finish = (moved) => {
    ignoreNextClick = true;
    setTimeout(() => { ignoreNextClick = false; }, 0);
    reset();
    if (moved === null) return;
    const target = days[moved];
    const duplicates = findDuplicates(sessions, session, [target], session.id);
    if (duplicates.length === 0) moveSessionToDay(session, target);
    else askAboutDuplicate(session, target, duplicates[0].existing);
  };

  makeDraggable(chip, {
    move: (event, dx, dy) => {
      chip.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
      highlight(dayAt(event.clientX));
    },
    drop: (event) => {
      const target = dayAt(event.clientX);
      finish(target === -1 || target === dayIndex ? null : target);
    },
    cancel: reset,
  });
  chip.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const target = dayIndex + (event.key === 'ArrowLeft' ? -1 : 1);
    if (target >= 0 && target < days.length) finish(target);
  });
  return chip;
}

function renderTypeFilters() {
  const buttons = Object.entries(SESSION_TYPES).map(([type, info]) => {
    const selected = activeTypes.has(type);
    return el('button', {
      class: 'filter-chip type-' + type,
      type: 'button',
      'aria-pressed': String(selected),
      onclick: () => {
        if (selected) activeTypes.delete(type);
        else activeTypes.add(type);
        renderTypeFilters();
        renderCalendar();
      },
    }, el('i'), info.short);
  });
  if (activeTypes.size > 0) {
    buttons.push(el('button', {
      class: 'filter-clear',
      type: 'button',
      text: 'Show all',
      onclick: () => {
        activeTypes.clear();
        renderTypeFilters();
        renderCalendar();
      },
    }));
  }
  $('#typeFilters').replaceChildren(...buttons);
}

function renderAll() {
  renderProfile();
  renderNextUp();
  renderStats();
  renderTodayTray();
  renderCalendar();
}

// ---------- day dialog ----------
const dayDialog = $('#dayDialog');

function setStatus(message) {
  $('#dayStatus').textContent = message;
}

// Opens a day. With `presetTime` (from tapping an empty time slot) it goes straight to the
// add-session form with that time filled in.
// `origin` is the date the pop-up grows out of (month view only); other views pass nothing.
function openDay(iso, presetTime = '', origin = null) {
  dialogDate = iso;
  formOpen = false;
  editingId = null;
  confirmingDeleteId = null;
  setStatus('');
  renderDay();
  showDialog(dayDialog, origin);
  if (presetTime) openForm(null, presetTime);
}

function renderDay() {
  $('#dayTitle').textContent = longDate(dialogDate);
  const list = $('#dayList');
  list.replaceChildren();
  $('#sessionForm').hidden = !formOpen || Boolean(conflict);
  $('#conflictPanel').hidden = !conflict;
  list.hidden = formOpen;
  $('#addSessionBtn').hidden = formOpen;
  renderQuickAdd();
  dayGuard.reset();
  if (formOpen) return;

  const daySessions = sessionsOn(sessions, dialogDate);
  if (daySessions.length === 0) {
    list.append(el('p', { class: 'empty day-empty', text: 'No sessions on this day yet.' }));
    return;
  }
  for (const session of daySessions) list.append(sessionCard(session));
}

// The row of quick-add templates under the day's sessions. Tapping one opens the session form already
// filled in with that template's details.
function renderQuickAdd() {
  const templates = getTemplates();
  $('#quickAdd').hidden = formOpen || Boolean(conflict);
  $('#manageTemplates').textContent = templates.length === 0 ? 'Set up quick-add' : 'Manage';
  $('#quickAddChips').replaceChildren(...templates.map((template) => el('button', {
    class: 'quick-chip',
    type: 'button',
    text: template.name,
    'aria-label': 'Add a session from the template ' + template.name,
    onclick: () => openForm(null, '', template),
  })));
}
initTemplates(() => renderDay());

function sessionCard(session) {
  const detail = [formatTime(session.time), session.mins ? session.mins + ' min' : '', session.location]
    .filter(Boolean).join(' · ');
  const doneBox = el('input', { type: 'checkbox' });
  doneBox.checked = session.done;
  doneBox.addEventListener('change', () => {
    session.done = doneBox.checked;
    setSessionStepsDone(session);
    const spot = doneBox.getBoundingClientRect();
    persist();
    renderAll();
    renderDay();
    if (session.done) {
      burstConfetti(spot.left + spot.width / 2, spot.top + spot.height / 2);
      offerReflection(session);
    }
  });

  const card = el('div', { class: 'session-card type-' + session.type + (session.done ? ' done' : '') },
    el('div', { class: 'session-title', text: SESSION_TYPES[session.type].label }));
  if (detail) card.append(el('div', { class: 'session-meta', text: detail }));
  if (session.notes) card.append(el('p', { class: 'session-notes', text: session.notes }));
  card.append(el('div', { class: 'session-actions' },
    el('label', { class: 'done-toggle' }, doneBox, 'Done'),
    ...(SECTION_TYPES.includes(session.type)
      ? [el('button', { class: 'btn ghost small', type: 'button', text: 'Open routine', onclick: () => openRoutine(session) })]
      : []),
    el('button', {
      class: 'btn ghost small',
      type: 'button',
      text: hasReflection(session) ? 'View reflection' : 'Write reflection',
      onclick: () => {
        dayDialog.close();
        writeReflection(session);
      },
    }),
    el('a', { class: 'btn ghost small', href: googleCalendarUrl(session), target: '_blank', rel: 'noopener', text: 'Add to Google Calendar' }),
    el('button', { class: 'btn ghost small', type: 'button', text: 'Edit', onclick: () => openForm(session) }),
    el('button', {
      class: 'btn danger small',
      type: 'button',
      text: 'Delete',
      onclick: () => {
        confirmingDeleteId = session.id;
        renderDay();
      },
    })));
  if (confirmingDeleteId === session.id) card.append(deleteConfirmation(session));
  return card;
}

function deleteConfirmation(session) {
  const row = el('div', { class: 'confirm-row' }, el('p', { text: 'Delete this session? Its routine steps (and any step videos you uploaded) are deleted too. Its Journal entry is kept.' }));
  row.append(el('button', {
    class: 'btn danger small',
    type: 'button',
    text: session.seriesId ? 'Just this one' : 'Yes, delete',
    onclick: () => deleteSessions((s) => s.id === session.id, 'Session deleted.'),
  }));
  if (session.seriesId) {
    row.append(el('button', {
      class: 'btn danger small',
      type: 'button',
      text: 'This and all later sessions',
      onclick: () => deleteSessions((s) => s.seriesId === session.seriesId && s.date >= session.date, 'Deleted this and all later sessions.'),
    }));
  }
  row.append(el('button', {
    class: 'btn ghost small',
    type: 'button',
    text: 'Keep it',
    onclick: () => {
      confirmingDeleteId = null;
      renderDay();
    },
  }));
  return row;
}

function deleteSessions(matches, message) {
  sessions = sessions.filter((s) => !matches(s));
  confirmingDeleteId = null;
  persist();
  renderAll();
  renderDay();
  setStatus(message);
}

// ---------- session form ----------
const typeSelect = $('#fType');
for (const [type, info] of Object.entries(SESSION_TYPES)) {
  typeSelect.append(el('option', { value: type, text: info.short }));
}

const dayChips = $('#dayChips');
WEEKDAY_NAMES.forEach((name, index) => {
  dayChips.append(el('button', {
    class: 'day-chip',
    type: 'button',
    text: name,
    'data-day': String(index),
    'aria-pressed': 'false',
    onclick: (event) => {
      const chip = event.currentTarget;
      chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      updateRepeatSummary();
    },
  }));
});

function selectedWeekdays() {
  return [...dayChips.children].filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => Number(c.dataset.day));
}

function setSelectedWeekdays(days) {
  for (const chip of dayChips.children) {
    chip.setAttribute('aria-pressed', days.includes(Number(chip.dataset.day)) ? 'true' : 'false');
  }
}

function plural(count, word) {
  return count + ' ' + word + (count === 1 ? '' : 's');
}

// An all-day session has no start time or length to edit, and a tournament has no set length, so
// the boxes that do not apply are hidden.
function showTimeFields() {
  const allDay = $('#fAllDay').checked;
  $('#timeField').hidden = allDay;
  $('#durationField').hidden = allDay || typeSelect.value === 'tournament';
}

// The values currently typed into the session form (length is not checked here).
function readFields() {
  const hasLength = $('#durationField').hidden === false;
  const minsText = hasLength ? $('#fMins').value.trim() : '';
  // A session with no start time is an all-day session.
  const allDay = $('#fAllDay').checked;
  return {
    type: typeSelect.value,
    time: allDay ? '' : $('#fTime').value,
    mins: minsText === '' ? 0 : Number(minsText),
    location: $('#fLocation').value.trim(),
    notes: $('#fNotes').value.trim(),
  };
}

// What saving the form would do: the days that get a new session, and the days to check for
// identical sessions. Returns { error } when a repeat is not valid.
function planSave() {
  const repeating = $('#fRepeat').checked;
  const weekdays = selectedWeekdays();
  const until = $('#fUntil').value;
  if (repeating) {
    const error = validateRepeat(dialogDate, until, weekdays);
    if (error) return { error };
  }
  if (editingId) {
    const addDates = repeating ? extraRepeatDates(dialogDate, until, weekdays) : [];
    if (repeating && addDates.length === 0) return { error: 'There are no other matching days between those dates.' };
    return { repeating, until, addDates, checkDates: [dialogDate, ...addDates] };
  }
  const addDates = repeating ? expandRepeat(dialogDate, until, weekdays) : [dialogDate];
  return { repeating, until, addDates, checkDates: addDates };
}

function updateRepeatSummary() {
  const summary = $('#repeatSummary');
  const plan = planSave();
  summary.classList.toggle('invalid', Boolean(plan.error));
  if (plan.error) {
    summary.textContent = plan.error;
    return;
  }
  const noun = editingId ? 'more session' : 'session';
  let text = 'Adds ' + plural(plan.addDates.length, noun) + ', through ' + longDate(plan.until) + '.';
  const duplicates = findDuplicates(sessions, readFields(), plan.checkDates, editingId).length;
  if (duplicates > 0) {
    text += ' ' + plural(duplicates, 'day') + ' already ' + (duplicates === 1 ? 'has' : 'have') + ' an identical session, so you will be asked what to do.';
  }
  summary.textContent = text;
}

// `template` (a quick-add template) fills in a new session's details instead of the usual ones.
function openForm(session, presetTime = '', template = null) {
  formOpen = true;
  conflict = null;
  editingId = session ? session.id : null;
  confirmingDeleteId = null;
  setStatus('');
  $('#formError').textContent = '';
  $('#formTitle').textContent = session ? 'Edit session' : template ? 'Add ' + template.name : 'Add a session';
  $('#saveSession').textContent = session ? 'Save changes' : 'Save session';
  const source = session || template;
  typeSelect.value = source ? source.type : 'footwork';
  $('#fTime').value = source ? source.time : presetTime;
  $('#fAllDay').checked = source ? source.time === '' : false;
  showTimeFields();
  $('#fMins').value = source ? source.mins : 60;
  $('#fLocation').value = source ? source.location : '';
  $('#fNotes').value = source ? source.notes : '';
  $('#fSaveTemplate').checked = false;
  $('#fRepeat').checked = false;
  $('#fUntil').value = '';
  setSelectedWeekdays([parseIso(dialogDate).getDay()]);
  $('#repeatOptions').hidden = true;
  $('#editNote').hidden = !session;
  renderDay();
  typeSelect.focus();
}

function closeForm() {
  formOpen = false;
  conflict = null;
  editingId = null;
  renderDay();
}

$('#fRepeat').addEventListener('change', (event) => {
  $('#repeatOptions').hidden = !event.target.checked;
  if (event.target.checked) updateRepeatSummary();
});
$('#fUntil').addEventListener('input', updateRepeatSummary);
// The identical-session check depends on every detail, so re-check when any of them change.
for (const field of [typeSelect, $('#fAllDay'), $('#fTime'), $('#fMins'), $('#fLocation'), $('#fNotes')]) {
  field.addEventListener('change', () => {
    if ($('#fRepeat').checked) updateRepeatSummary();
  });
}
// A tournament is flexible, so choosing one switches to all day (the user can switch it off to
// give a start time).
typeSelect.addEventListener('change', () => {
  if (typeSelect.value === 'tournament') $('#fAllDay').checked = true;
  showTimeFields();
});
$('#fAllDay').addEventListener('change', showTimeFields);
$('#addSessionBtn').addEventListener('click', () => openForm(null));

// The button above the calendar: add a session for today, without having to find the day first.
$('#addSessionTopBtn').addEventListener('click', () => {
  openDay(toIso(new Date()));
  openForm(null);
});
$('#cancelForm').addEventListener('click', closeForm);

$('#sessionForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = readFields();
  if (!Number.isInteger(fields.mins) || fields.mins < 0 || fields.mins > 600) {
    $('#formError').textContent = 'Duration must be a whole number of minutes between 0 and 600.';
    return;
  }
  const plan = planSave();
  if (plan.error) {
    $('#formError').textContent = plan.error;
    return;
  }
  const duplicates = findDuplicates(sessions, fields, plan.checkDates, editingId);
  if (duplicates.length === 0) {
    applySave(fields, plan, []);
    return;
  }
  conflict = { fields, plan, duplicates, choices: new Map(duplicates.map((d) => [d.date, 'keep'])) };
  renderConflict();
  renderDay();
});

// Saves the form: updates the edited session, adds the new ones, and first removes the
// identical sessions the user chose to replace.
function applySave(fields, plan, replaceIds) {
  if (replaceIds.length > 0) sessions = sessions.filter((s) => !replaceIds.includes(s.id));
  let seriesId = null;
  if (editingId) {
    const session = sessions.find((s) => s.id === editingId);
    Object.assign(session, fields);
    if (plan.repeating) session.seriesId = session.seriesId || makeId();
    seriesId = session.seriesId;
  } else if (plan.repeating) {
    seriesId = makeId();
  }
  for (const date of plan.addDates) {
    sessions.push({ id: makeId(), ...(seriesId ? { seriesId } : {}), date, done: false, ...fields });
  }
  const parts = [];
  if (editingId) {
    parts.push('Session updated.');
    if (plan.addDates.length > 0) parts.push('Added ' + plural(plan.addDates.length, 'more session') + '.');
  } else {
    parts.push(plan.addDates.length === 1 ? 'Session added.' : 'Added ' + plural(plan.addDates.length, 'session') + '.');
  }
  if (replaceIds.length > 0) parts.push('Replaced ' + plural(replaceIds.length, 'identical session') + '.');
  if ($('#fSaveTemplate').checked) parts.push(saveTemplateFrom(fields));
  finishSave(parts.join(' '));
}

// ---------- identical sessions ----------
// Shown when a save would create a session identical to one already on that day: the user
// picks, for each such day, to keep both sessions or replace the existing one.
function renderConflict() {
  const { duplicates, choices } = conflict;
  $('#conflictIntro').textContent = duplicates.length === 1
    ? 'This day already has a session with exactly the same details. Replace the existing session, or keep both?'
    : plural(duplicates.length, 'day') + ' already have a session with exactly the same details. For each day, replace the existing session or keep both.';
  $('#conflictBulk').hidden = duplicates.length === 1;
  $('#conflictList').replaceChildren(...duplicates.map(({ date, existing }) => {
    const first = existing[0];
    const detail = [SESSION_TYPES[first.type].label, formatTime(first.time), first.mins ? first.mins + ' min' : '', first.location]
      .filter(Boolean).join(' · ') + (existing.length > 1 ? ' (' + existing.length + ' identical sessions)' : '');
    const choiceButton = (value, label) => el('button', {
      class: 'view-btn',
      type: 'button',
      text: label,
      'aria-pressed': String(choices.get(date) === value),
      onclick: () => {
        choices.set(date, value);
        renderConflict();
      },
    });
    return el('li', { class: 'conflict-item' },
      el('div', { class: 'conflict-date', text: longDate(date) }),
      el('div', { class: 'conflict-detail', text: detail }),
      el('div', { class: 'view-switch conflict-choice', role: 'group', 'aria-label': 'What to do on ' + longDate(date) },
        choiceButton('keep', 'Keep both'), choiceButton('replace', 'Replace existing')));
  }));
}

function setAllChoices(value) {
  for (const { date } of conflict.duplicates) conflict.choices.set(date, value);
  renderConflict();
}
$('#conflictKeepAll').addEventListener('click', () => setAllChoices('keep'));
$('#conflictReplaceAll').addEventListener('click', () => setAllChoices('replace'));
$('#conflictBack').addEventListener('click', () => {
  conflict = null;
  renderDay();
});
$('#conflictApply').addEventListener('click', () => {
  const { fields, plan, duplicates, choices } = conflict;
  const replaceIds = duplicates
    .filter(({ date }) => choices.get(date) === 'replace')
    .flatMap(({ existing }) => existing.map((s) => s.id));
  applySave(fields, plan, replaceIds);
});

function finishSave(message) {
  persist();
  formOpen = false;
  conflict = null;
  editingId = null;
  renderAll();
  renderDay();
  setStatus(message);
}

// ---------- dialogs ----------
// The day box holds a form while a session is being added or edited; clicking outside then asks
// to save instead of closing.
const dayGuard = protectUnsavedChanges(dayDialog, () => [
  formOpen ? formState($('#sessionForm')) : null,
  conflict ? formState($('#conflictPanel')) : null,
]);
closeOnBackdropClick(weekDialog);
$('#weekClose').addEventListener('click', () => weekDialog.close());
$('#viewCompletedBtn').addEventListener('click', openCompletedThisWeek);
$('#dayClose').addEventListener('click', () => dayDialog.close());

// ---------- settings dialog (profile and appearance) ----------
const settingsDialog = $('#settingsDialog');
const settingsGuard = protectUnsavedChanges(settingsDialog, () => formState($('#profileForm')));
$('#settingsClose').addEventListener('click', () => settingsDialog.close());

// Fills the profile form from the saved profile (it appears when "Edit profile" is chosen).
function fillProfileForm() {
  $('#pName').value = profile.name;
  $('#pClub').value = profile.club;
  $('#pRating').value = profile.rating;
  $('#pWeapon').value = profile.weapon;
  $('#pTracker').value = currentFencerLink();
  $('#pTrackerDisconnect').hidden = currentFencerLink() === '';
  $('#profileError').textContent = '';
  settingsGuard.reset();
}

const settingsPanes = initSettingsPanes({ onOpenProfile: fillProfileForm, onLeaveProfile: fillProfileForm });
$('#cancelProfile').addEventListener('click', () => settingsPanes.goBack());

function renderProfileSummary() {
  $('#editProfileSummary').textContent = [profile.name, profile.weapon, profile.club, profile.rating].filter((part) => part).join(' · ');
}

$('#settingsBtn').addEventListener('click', () => {
  settingsPanes.reset();
  renderProfileSummary();
  showDialog(settingsDialog);
  settingsGuard.reset();
});

$('#pTrackerDisconnect').addEventListener('click', () => {
  disconnectFencerLink();
  $('#pTracker').value = '';
  $('#pTrackerDisconnect').hidden = true;
  settingsGuard.reset();
});

$('#profileForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = $('#pName').value.trim();
  if (!name) {
    $('#profileError').textContent = 'Please enter a name.';
    return;
  }
  const linkProblem = saveFencerLink($('#pTracker').value);
  if (linkProblem) {
    $('#profileError').textContent = linkProblem;
    return;
  }
  profile = { name, club: $('#pClub').value.trim(), rating: $('#pRating').value.trim(), weapon: $('#pWeapon').value };
  saveJson('profile', profile);
  rememberProfile(profile);
  renderProfile();
  renderProfileSummary();
  // The Goals page's rating strip reads the rating, so redraw it now rather than on the next visit.
  renderGoals();
  settingsPanes.goBack();
});

// ---------- calendar navigation ----------
$('#prevBtn').addEventListener('click', () => {
  anchorIso = shiftAnchor(view, anchorIso, -1);
  renderCalendar();
});
$('#nextBtn').addEventListener('click', () => {
  anchorIso = shiftAnchor(view, anchorIso, 1);
  renderCalendar();
});
$('#todayBtn').addEventListener('click', () => {
  anchorIso = toIso(new Date());
  renderCalendar();
  pingToday('#schedulePage');
});

phoneScreen.addEventListener('change', renderCalendar);
renderViewSwitch();
renderTypeFilters();
renderAll();

initFencerLinks();
initProfileMenu();
initTheme();
initAccent();
initColorChoices();
initFont();
initFoldableCards();
initHelp();
initReminders();
enableSwitchDrag();

// ---------- pages ----------
const PAGES = ['schedule', 'routines', 'nutrition', 'journal', 'goals'];

// The "Open Journal" button on the Routines page's focus strip: goes to the Journal and says so,
// with a way back, since the page changes under the user.
function openJournal(entryId, back = '#routines') {
  location.hash = '#journal';
  const opened = viewEntry(entryId);
  showToast(opened ? 'Opened your Journal entry.' : 'Opened your Journal.', {
    actionLabel: 'Go back',
    onAction: () => {
      document.querySelector('#entryViewDialog')?.close();
      location.hash = back;
    },
  });
}
// The "Open in Journal" button after an entry written from a "How did it feel?" prompt.
document.addEventListener('open-journal-entry', (event) => {
  dayDialog.close();
  openJournal(event.detail.id, event.detail.back || '#schedule');
});

// The "Open routine" button on a session: shows that session's day on the Routines page, with a way
// back, since the page changes under the user. (Rest and Tournament have no routine.)
function openRoutine(session, back = '#schedule') {
  dayDialog.close();
  showRoutinesDay(session.date);
  location.hash = '#routines';
  showToast('Opened Routines.', { actionLabel: 'Go back', onAction: () => { location.hash = back; } });
}

// ---------- search ----------
// The page the person was on when they searched, to offer a way back after jumping elsewhere.
const pageBeforeSearch = () => location.hash || '#schedule';

// Goes to `hash`, runs `open` (which may open a pop-up) and, when that is a different page, says so
// with a way back. The message is shown last so it sits inside any pop-up and stays clickable.
function jumpFromSearch(hash, message, open) {
  const back = pageBeforeSearch();
  if (back !== hash) location.hash = hash;
  open();
  if (back !== hash) showToast(message, { actionLabel: 'Go back', onAction: () => { document.querySelector('dialog[open]')?.close(); location.hash = back; } });
}

initSearch({
  session: ({ session }) => {
    const back = pageBeforeSearch();
    location.hash = '#schedule';
    openDay(session.date);
    if (back !== '#schedule') showToast('Opened the Schedule.', { actionLabel: 'Go back', onAction: () => { dayDialog.close(); location.hash = back; } });
  },
  sessionRoutine: ({ session }) => openRoutine(session, pageBeforeSearch()),
  routine: ({ id }) => jumpFromSearch('#routines', 'Opened your saved routines.', () => showSavedRoutine(id)),
  goal: ({ id }) => jumpFromSearch('#goals', 'Opened Goals.', () => openGoal(id)),
  journal: ({ id }) => openJournal(id, pageBeforeSearch()),
});

function showPage() {
  const requested = location.hash.slice(1);
  const page = PAGES.includes(requested) ? requested : 'schedule';
  for (const name of PAGES) {
    const capitalized = name[0].toUpperCase() + name.slice(1);
    $('#' + name + 'Page').hidden = name !== page;
    $('#nav' + capitalized).setAttribute('aria-current', name === page ? 'page' : 'false');
  }
  updateSwitch($('.page-nav'), '[aria-current="page"]');
  renderTodayTray();
  if (page === 'nutrition') {
    renderNutrition();
    renderHydration();
  }
  if (page === 'journal') renderJournal();
  if (page === 'goals') renderGoals();
  if (page === 'routines') {
    renderRoutines();
    // The Journal's latest "next session focus", right above the steps, with a way to the Journal.
    const journal = loadJson('journal', {});
    renderFocusStrip($('#routinesFocus'), journal !== null && typeof journal === 'object' ? journal : {}, { openJournal });
  }
}
window.addEventListener('hashchange', showPage);
// A Journal entry was saved or deleted: redraw the Routines page, which shows the focus and a reflection button.
document.addEventListener('journal-changed', () => {
  if (location.hash === '#routines') showPage();
});
// The Routines screen and the Today box ask for a session's Done box to change. From the Today box
// (`syncSteps`) the session's Routines steps follow it; from Routines the steps already did.
document.addEventListener('session-done-change', (event) => {
  const { id, done, syncSteps, x, y } = event.detail;
  const session = sessions.find((candidate) => candidate.id === id);
  if (!session) return;
  const becameDone = done && !session.done;
  session.done = done;
  if (syncSteps) setSessionStepsDone(session);
  persist();
  renderAll();
  if (dayDialog.open) renderDay();
  // The Routines page may be open behind the Today box, so its steps follow the Done box at once.
  if (syncSteps && location.hash === '#routines') renderRoutines();
  if (syncSteps && done) burstConfetti(x, y);
  if (becameDone) offerReflection(session);
});
// The next meal changes as the day goes on, so refresh the small list while the app stays open.
setInterval(renderTodayTray, 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderTodayTray();
});
showPage();
initCalendarExport(() => sessions);
initTour();
