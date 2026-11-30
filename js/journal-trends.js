import { el } from './dom.js';
import { FEELINGS, FEELING_SCORES, feelingByType, feelingTrend, trendDirection } from './journal.js';
import { SESSION_TYPES, parseIso, toIso } from './schedule.js';

// The Trends view of the Journal: a line of how you felt in your entries over the last 30 or 90
// days, with a short sentence about which way it is heading, and beside it how you felt in each
// kind of session. It is drawn again whenever the
// journal is, so it follows new, edited and deleted entries.

export const TREND_RANGES = [{ days: 30, label: '30 days' }, { days: 90, label: '90 days' }];

const SVG_NS = 'http://www.w3.org/2000/svg';
const WIDTH = 360;
const HEIGHT = 170;
const DATE_LABELS = 5;
const LEFT = 56;
const RIGHT = 14;
const TOP = 16;
const BOTTOM = 26;
const ROWS = ['sharp', 'steady', 'tired', 'rough'];

const svgEl = (name, attrs = {}, text = '') => {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
};

const DIRECTION_TEXT = {
  up: 'Trending up: your recent entries feel better than your earlier ones.',
  down: 'Trending down: your recent entries feel harder than your earlier ones.',
  steady: 'Holding steady: your recent entries feel about like your earlier ones.',
};

const shortDate = (iso) => parseIso(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// Fills `box` with the charts for the last `days` days ending on `todayIso`.
export function renderTrends(box, entries, sessions, todayIso, days) {
  const points = feelingTrend(entries, todayIso, days);
  box.replaceChildren();
  if (points.length === 0) {
    box.append(el('p', { class: 'empty', text: 'No feelings in the last ' + days + ' days yet. Write an entry and your trend will show up here.' }));
    return;
  }

  const first = parseIso(todayIso);
  first.setDate(first.getDate() - (days - 1));
  const firstTime = first.getTime();
  const span = parseIso(todayIso).getTime() - firstTime;
  const xOf = (iso) => LEFT + ((parseIso(iso).getTime() - firstTime) / span) * (WIDTH - LEFT - RIGHT);
  const yOf = (score) => TOP + ((FEELING_SCORES.sharp - score) / (FEELING_SCORES.sharp - FEELING_SCORES.rough)) * (HEIGHT - TOP - BOTTOM);

  const chart = svgEl('svg', {
    class: 'trend-chart',
    viewBox: '0 0 ' + WIDTH + ' ' + HEIGHT,
    role: 'img',
    'aria-label': 'How you felt in your journal entries over the last ' + days + ' days, from Rough to Sharp',
  });
  for (const feeling of ROWS) {
    const y = yOf(FEELING_SCORES[feeling]);
    chart.append(
      svgEl('line', { class: 'trend-grid', x1: LEFT, x2: WIDTH - RIGHT, y1: y, y2: y }),
      svgEl('text', { class: 'trend-label', x: LEFT - 8, y: y + 4, 'text-anchor': 'end' }, FEELINGS[feeling].label));
  }
  // Evenly spaced dates along the bottom: the first day, a few in between, and "Today".
  for (let tick = 0; tick < DATE_LABELS; tick += 1) {
    const day = new Date(firstTime + (span * tick) / (DATE_LABELS - 1));
    const last = tick === DATE_LABELS - 1;
    const anchor = tick === 0 ? 'start' : last ? 'end' : 'middle';
    const x = LEFT + (tick / (DATE_LABELS - 1)) * (WIDTH - LEFT - RIGHT);
    chart.append(svgEl('text', { class: 'trend-label', x, y: HEIGHT - 6, 'text-anchor': anchor }, last ? 'Today' : shortDate(toIso(day))));
  }
  if (points.length > 1) {
    chart.append(svgEl('polyline', { class: 'trend-line', points: points.map((point) => xOf(point.date) + ',' + yOf(point.score)).join(' ') }));
  }
  for (const point of points) {
    const dot = svgEl('circle', { class: 'trend-dot', cx: xOf(point.date), cy: yOf(point.score), r: 4.5 });
    dot.append(svgEl('title', {}, shortDate(point.date) + ': ' + describeScore(point.score)));
    chart.append(dot);
  }
  const direction = trendDirection(points);
  const line = el('div', { class: 'trend-panel' }, el('h3', { class: 'trend-heading', text: 'How you felt over time' }), chart, el('p', {
    class: 'trend-summary',
    text: direction ? DIRECTION_TEXT[direction] : 'Write a few more entries and the direction of your trend will show here.',
  }));
  box.append(el('div', { class: 'trend-layout' }, line, byTypePanel(feelingByType(entries, sessions, todayIso, days), days)));
}

// "By session type": for each kind of session you wrote about, one bar split into how often you
// felt Sharp, Steady, Tired or Rough, so you can see how your feelings varied.
function byTypePanel(rows, days) {
  const panel = el('div', { class: 'trend-panel' }, el('h3', { class: 'trend-heading', text: 'How you feel by session type' }));
  if (rows.length === 0) {
    panel.append(el('p', { class: 'empty', text: 'Write an entry about a session on your Schedule and you will see which kinds of practice leave you sharp or tired.' }));
    return panel;
  }
  const legend = el('ul', { class: 'type-legend', 'aria-label': 'Colours' },
    ...ROWS.map((feeling) => el('li', { class: 'feeling-' + feeling }, el('i'), FEELINGS[feeling].label)));
  const list = el('ul', { class: 'type-bars' });
  for (const { type, average, count, counts } of rows) {
    const name = SESSION_TYPES[type]?.short ?? 'Other';
    const parts = ROWS.filter((feeling) => counts[feeling] > 0);
    const bar = el('span', { class: 'type-bar-track', role: 'img', 'aria-label': name + ': ' + parts.map((feeling) => counts[feeling] + ' ' + FEELINGS[feeling].label).join(', ') });
    for (const feeling of parts) {
      bar.append(el('span', {
        class: 'type-bar-fill feeling-' + feeling,
        style: 'flex-grow: ' + counts[feeling],
        title: FEELINGS[feeling].label + ': ' + counts[feeling] + (counts[feeling] === 1 ? ' entry' : ' entries'),
        text: String(counts[feeling]),
      }));
    }
    list.append(el('li', { class: 'type-bar-row' },
      el('span', { class: 'type-bar-name', text: name }),
      bar,
      el('span', { class: 'type-bar-value', text: count + (count === 1 ? ' entry' : ' entries') + ' \u00b7 usually ' + FEELINGS[nearestFeeling(average)].label })));
  }
  panel.append(legend, list, el('p', { class: 'trend-summary', text: 'The last ' + days + ' days, from entries about a session. Types with only an entry or two are a rough guide.' }));
  return panel;
}

// A score as the nearest feeling's name, such as "Steady", with "about" when it is an average of
// several entries on one day.
function describeScore(score) {
  return (Number.isInteger(score) ? '' : 'about ') + FEELINGS[nearestFeeling(score)].label;
}

function nearestFeeling(score) {
  return ROWS.reduce((best, feeling) => (Math.abs(FEELING_SCORES[feeling] - score) < Math.abs(FEELING_SCORES[best] - score) ? feeling : best));
}
