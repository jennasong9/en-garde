// Pure goal logic: no DOM, no storage, so it can be tested on its own.
import { addDays, parseIso } from './schedule.js';

export const TAGS = {
  technique: { label: 'Technique' },
  competition: { label: 'Competition' },
  tactics: { label: 'Tactics' },
  fitness: { label: 'Fitness' },
};

// Progress moves in fifths: 0, 20, 40, 60, 80, 100 percent.
export const PROGRESS_STEPS = 5;
export const MAX_GOAL_CHARS = 120;

// Tapping step number `index` (0-based) fills up to it; tapping the last filled step takes it back.
// Takes and returns a percent.
export function tapStep(percent, index) {
  const filled = percent / (100 / PROGRESS_STEPS);
  const next = index + 1 === filled ? filled - 1 : index + 1;
  return next * (100 / PROGRESS_STEPS);
}

// Which progress step a pointer is over while dragging along the bars: 0 to 4, or -1 when it
// is past the left end (which means 0%). Past the right end counts as the last step.
export function stepFromPosition(x, left, width) {
  if (x < left) return -1;
  if (x >= left + width) return PROGRESS_STEPS - 1;
  return Math.floor(((x - left) / width) * PROGRESS_STEPS);
}

// ---------- small steps ----------
// A goal can have a short checklist of steps. Once it has steps, the goal's progress is the share
// of them that are done.
export const MAX_GOAL_STEPS = 12;
export const MAX_GOAL_STEP_CHARS = 80;

// What was saved as a goal's steps, as a clean list (damaged entries and empty ones are dropped).
export function cleanGoalSteps(saved) {
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((step) => step && typeof step.id === 'string' && step.id !== '' && typeof step.text === 'string' && step.text.trim() !== '')
    .map((step) => ({ id: step.id, text: step.text.trim().slice(0, MAX_GOAL_STEP_CHARS), done: step.done === true }))
    .slice(0, MAX_GOAL_STEPS);
}

// The percent of steps done, rounded; null when there are no steps (the goal keeps its own progress).
export function progressFromSteps(steps) {
  if (steps.length === 0) return null;
  return Math.round((steps.filter((step) => step.done).length / steps.length) * 100);
}

// Adds a step to the end: { steps } or { error }.
export function addGoalStep(steps, text, id) {
  const trimmed = text.trim();
  if (trimmed === '') return { error: 'Write the step first.' };
  if (trimmed.length > MAX_GOAL_STEP_CHARS) return { error: 'Keep a step under ' + MAX_GOAL_STEP_CHARS + ' characters.' };
  if (steps.length >= MAX_GOAL_STEPS) return { error: 'A goal can have up to ' + MAX_GOAL_STEPS + ' steps.' };
  return { steps: [...steps, { id, text: trimmed, done: false }] };
}

export const toggleGoalStep = (steps, id) => steps.map((step) => (step.id === id ? { ...step, done: !step.done } : step));

export const removeGoalStep = (steps, id) => steps.filter((step) => step.id !== id);

// Returns what is wrong with a goal, or null if it can be saved.
export function validateGoal({ name, tag }) {
  if (name.trim() === '') return 'Describe what you want to achieve.';
  if (name.length > MAX_GOAL_CHARS) return 'Keep the goal under ' + MAX_GOAL_CHARS + ' characters.';
  if (!TAGS[tag]) return 'Pick a tag for this goal.';
  return null;
}

// Goals still in progress first, soonest deadline first (no deadline last), then finished goals.
export function sortGoals(goals) {
  const rank = (goal) => (goal.progress >= 100 ? 1 : 0);
  return [...goals].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    const dueA = a.due || '9999-99-99';
    const dueB = b.due || '9999-99-99';
    if (dueA === dueB) return 0;
    return dueA < dueB ? -1 : 1;
  });
}

// Only finished goals can be archived; archived goals leave the board and wait in the archive.
export function canArchive(goal) {
  return goal.progress >= 100 && !goal.archived;
}

export function boardGoals(goals) {
  return goals.filter((goal) => !goal.archived);
}

// Archived goals, most recently archived first (goals archived before dates were kept go last).
export function archivedGoals(goals) {
  return goals
    .filter((goal) => goal.archived)
    .sort((a, b) => (b.archivedOn || '').localeCompare(a.archivedOn || ''));
}

// ---------- clearing the archive after a while ----------
// How long an archived goal stays before it is cleared: 0 means never.
export const ARCHIVE_CLEAR_CHOICES = [
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
  { days: 0, label: 'Never' },
];
export const DEFAULT_ARCHIVE_CLEAR_DAYS = 90;
// Goals already in the archive when this began get this many days before the first clearing, so
// nothing old vanishes the moment the setting appears.
export const ARCHIVE_GRACE_DAYS = 14;
// Goals are warned about this many days before they are cleared.
export const ARCHIVE_WARNING_DAYS = 14;

export function normalizeArchiveClearDays(value) {
  return ARCHIVE_CLEAR_CHOICES.some((choice) => choice.days === value) ? value : DEFAULT_ARCHIVE_CLEAR_DAYS;
}

// The date an archived goal is cleared: `days` after it was archived, but not before the grace
// period ends. Null when it never is (setting is Never, or the goal has no archive date).
export function archiveClearDate(goal, days, graceStartIso) {
  if (days === 0 || !goal.archivedOn) return null;
  const due = addDays(goal.archivedOn, days);
  const earliest = addDays(graceStartIso, ARCHIVE_GRACE_DAYS);
  return due > earliest ? due : earliest;
}

// Archived goals whose clear date is today or earlier.
export function expiredArchivedGoals(goals, days, graceStartIso, todayIso) {
  return archivedGoals(goals).filter((goal) => {
    const date = archiveClearDate(goal, days, graceStartIso);
    return date !== null && date <= todayIso;
  });
}

// Archived goals that will be cleared within the warning period, soonest first, each with its
// clear date and the whole days left.
export function archiveWarnings(goals, days, graceStartIso, todayIso) {
  const limit = addDays(todayIso, ARCHIVE_WARNING_DAYS);
  return archivedGoals(goals)
    .map((goal) => ({ goal, date: archiveClearDate(goal, days, graceStartIso) }))
    .filter(({ date }) => date !== null && date > todayIso && date <= limit)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ goal, date }) => ({ goal, date, daysLeft: Math.round((parseIso(date) - parseIso(todayIso)) / 86400000) }));
}

// An empty filter set means "show every tag".
export function matchesTag(goal, activeTags) {
  return activeTags.size === 0 || activeTags.has(goal.tag);
}

// The goals to show: those matching the tag filter, in order.
export function visibleGoals(goals, activeTags) {
  return sortGoals(goals).filter((goal) => matchesTag(goal, activeTags));
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function dayNumber(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

// Where a goal stands against its "complete by" date.
export function dueStatus(goal, todayIso) {
  if (goal.progress >= 100) return { kind: 'done', days: 0 };
  if (!goal.due) return { kind: 'none', days: 0 };
  const days = dayNumber(goal.due) - dayNumber(todayIso);
  if (days < 0) return { kind: 'overdue', days: -days };
  if (days === 0) return { kind: 'today', days: 0 };
  return { kind: 'upcoming', days };
}

export const URGENT_DAYS = 7;

// True when a deadline needs attention: overdue, due today, or within a week (inclusive).
export function isUrgent(status) {
  if (status.kind === 'overdue' || status.kind === 'today') return true;
  return status.kind === 'upcoming' && status.days <= URGENT_DAYS;
}

// The three goal card sizes: the smallest width a card gets (cards then stretch to fill the row).
export const CARD_SIZES = {
  small: { label: 'Small', width: 160 },
  medium: { label: 'Medium', width: 250 },
  large: { label: 'Large', width: 380 },
};

// What was saved as the card size (a name, or the number of pixels the old slider saved) as one of
// the three sizes; anything else is Medium.
export function normalizeCardSize(saved) {
  if (typeof saved === 'string' && CARD_SIZES[saved]) return saved;
  if (typeof saved !== 'number' || !Number.isFinite(saved)) return 'medium';
  const names = Object.keys(CARD_SIZES);
  return names.reduce((best, name) => (Math.abs(CARD_SIZES[name].width - saved) < Math.abs(CARD_SIZES[best].width - saved) ? name : best));
}
