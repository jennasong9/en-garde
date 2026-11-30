// The guided tour's stops, as plain data so they can be tested on their own. A stop with a `target`
// (a CSS selector) highlights that part of the real app, on the page named in `page`; a stop with
// none is a message in the middle of the screen.
export const TOUR_STOPS = [
  {
    id: 'welcome',
    title: 'Welcome to En Garde',
    text: 'A one-minute tour of where things are. You can skip it at any time, and run it again from Settings.',
  },
  {
    id: 'schedule',
    page: '#schedule',
    target: '#addSessionTopBtn',
    title: 'Add a practice',
    text: 'Start here. Pick the type, the time, and the days to repeat (like every Tuesday and Thursday at 6:00 pm). Practices appear on the calendar below.',
  },
  {
    id: 'today',
    page: '#schedule',
    target: '.today-tray',
    title: 'Today at a glance',
    text: 'This box follows you around the app. It shows today’s sessions and meals, your water, and your week so far. Tap it to fold it away.',
  },
  {
    id: 'routines',
    page: '#routines',
    target: '#routinesPage .head-title',
    title: 'Routines: steps for a session',
    text: 'Add steps to a session (drills, warm-ups, a video link) and tick them off as you go. Save a good set of steps as a routine, then use it on other days.',
  },
  {
    id: 'nutrition',
    page: '#nutrition',
    target: '#navNutrition',
    title: 'Nutrition',
    text: 'Plan the week’s meals, set your daily macro targets, and track your water glasses.',
  },
  {
    id: 'journal',
    page: '#journal',
    target: '#navJournal',
    title: 'Journal',
    text: 'After a session, write how it felt and what to work on. The Trends view shows how you feel over time and by type of session.',
  },
  {
    id: 'goals',
    page: '#goals',
    target: '#navGoals',
    title: 'Goals',
    text: 'Pin goals, break each one into small steps, and watch the progress meter fill as you tick them off.',
  },
  {
    id: 'settings',
    page: '#goals',
    target: '#settingsBtn',
    title: 'Settings',
    text: 'Change the look and font, turn reminders on or off, and download a backup of your profile. “Take the tour again” is here too.',
  },
  {
    id: 'done',
    page: '#schedule',
    title: 'You’re ready',
    text: 'Start by adding your first practice. Your data is saved in this browser, so download a backup now and then.',
  },
];

export const stepLabel = (index, total) => 'Step ' + (index + 1) + ' of ' + total;

// Where the tour goes after pressing Next or Back from `index`, or null when it leaves the tour.
export function moveInTour(index, direction, total) {
  const next = index + direction;
  return next < 0 || next >= total ? null : next;
}
