import { GOAL_COLOR_SCHEME, SESSION_COLOR_SCHEME, giveColor, keyUsingColor, normalizeColors } from './color-choices.js';
import { showDialog } from './dialog-motion.js';
import { $, closeOnBackdropClick, el } from './dom.js';
import { TAGS } from './goals.js';
import { SESSION_TYPES } from './schedule.js';
import { loadJson, saveJson } from './storage.js';

// The colors box, opened from under the calendar (session types) or under the goal board (goal
// tags). A choice applies to the whole app right away: it sets page variables that the `.type-*`
// and `.goal-tag-*` classes read.

const labelsOf = (entries, field) => Object.fromEntries(Object.entries(entries).map(([key, info]) => [key, info[field]]));

const SUBJECTS = [
  {
    button: '#typeColorsBtn',
    title: 'Session type colors',
    noun: 'type',
    storageKey: 'typeColors',
    scheme: SESSION_COLOR_SCHEME,
    labels: labelsOf(SESSION_TYPES, 'short'),
    swatch: (color) => 'var(--swatch-' + color + ')',
    variables: (key, color) => ({ ['--type-' + key]: 'var(--swatch-' + color + ')' }),
  },
  {
    button: '#tagColorsBtn',
    title: 'Goal tag colors',
    noun: 'tag',
    storageKey: 'tagColors',
    scheme: GOAL_COLOR_SCHEME,
    labels: labelsOf(TAGS, 'label'),
    swatch: (color) => 'var(--note-' + color + '-pin)',
    variables: (key, color) => ({
      ['--tag-' + key + '-pin']: 'var(--note-' + color + '-pin)',
      ['--tag-' + key + '-paper']: 'var(--note-' + color + '-paper)',
    }),
  },
];

const dialog = $('#colorsDialog');
const confirmDialog = $('#colorConfirmDialog');
// What the open box is changing: one of SUBJECTS, with its current colors.
let subject = null;
let openKey = null;
// What to do if the open question is answered yes.
let confirmed = null;

function applyColors({ variables, colors }) {
  for (const [key, color] of Object.entries(colors)) {
    for (const [name, value] of Object.entries(variables(key, color))) document.documentElement.style.setProperty(name, value);
  }
}

function change(next) {
  subject.colors = next;
  saveJson(subject.storageKey, next);
  applyColors(subject);
  render();
}

// A question box over the colors box. Closing it any other way than its button changes nothing.
function ask(title, text, yesLabel, onYes) {
  confirmed = onYes;
  $('#colorConfirmTitle').textContent = title;
  $('#colorConfirmText').textContent = text;
  $('#colorConfirmYes').textContent = yesLabel;
  showDialog(confirmDialog);
  $('#colorConfirmYes').focus();
}

const row = (key) => dialog.querySelector('[data-key="' + key + '"]');
const focusSwatch = (key, color) => row(key).querySelector('[data-color="' + color + '"]').focus();

// Gives the key the color, asking first when another one is using it.
function pick(key, color) {
  const { scheme, colors, labels } = subject;
  const apply = () => {
    change(giveColor(scheme, colors, key, color));
    focusSwatch(key, color);
  };
  const other = keyUsingColor(colors, key, color);
  if (!other) {
    apply();
    return;
  }
  const text = labels[other] + ' is already using ' + scheme.names[color] + '. Swap, and '
    + labels[key] + ' becomes ' + scheme.names[color] + ' while ' + labels[other] + ' becomes ' + scheme.names[colors[key]] + '.';
  ask('Color already in use', text, 'Swap colors', apply);
}

function swatchButton(key, color) {
  const user = keyUsingColor(subject.colors, key, color);
  const label = subject.scheme.names[color] + (user ? ', used by ' + subject.labels[user] : '');
  const button = el('button', {
    class: 'swatch' + (user ? ' taken' : ''),
    type: 'button',
    'aria-label': label,
    title: label,
    'aria-pressed': String(subject.colors[key] === color),
    'data-color': color,
    onclick: () => pick(key, color),
  });
  button.style.setProperty('--dot', subject.swatch(color));
  return button;
}

// One session type or tag: a button showing its color, and under it (when opened) the colors to
// pick from.
function colorRow(key) {
  const open = openKey === key;
  const toggle = el('button', {
    class: 'color-row-toggle',
    type: 'button',
    'aria-expanded': String(open),
    onclick: () => {
      openKey = open ? null : key;
      render();
      row(key).querySelector('.color-row-toggle').focus();
    },
  },
  el('i', { 'aria-hidden': 'true' }),
  el('span', { class: 'color-row-name', text: subject.labels[key] }),
  el('span', { class: 'color-row-value', text: subject.scheme.names[subject.colors[key]] }),
  el('span', { class: 'chevron', 'aria-hidden': 'true' }));
  const item = el('li', { class: 'color-row', 'data-key': key }, toggle);
  item.style.setProperty('--c', subject.swatch(subject.colors[key]));
  if (open) {
    item.append(el('div', { class: 'swatches', role: 'group', 'aria-label': 'Colors for ' + subject.labels[key] },
      ...Object.keys(subject.scheme.names).map((color) => swatchButton(key, color))));
  }
  return item;
}

function render() {
  $('#colorList').replaceChildren(...Object.keys(subject.scheme.defaults).map(colorRow));
  $('#colorsReset').disabled = Object.entries(subject.scheme.defaults).every(([key, color]) => subject.colors[key] === color);
}

function openColors(chosen) {
  subject = chosen;
  openKey = null;
  $('#colorsTitle').textContent = chosen.title;
  $('#colorsHelp').textContent = 'Tap a ' + chosen.noun + ' to pick its color. A dot marks a color another '
    + chosen.noun + ' is using. Changes are saved right away.';
  render();
  showDialog(dialog);
}

export function initColorChoices() {
  for (const entry of SUBJECTS) {
    entry.colors = normalizeColors(entry.scheme, loadJson(entry.storageKey, null));
    applyColors(entry);
    $(entry.button).addEventListener('click', () => openColors(entry));
  }
  $('#colorsReset').addEventListener('click', () => {
    ask('Reset to default colors?', 'Every ' + subject.noun + ' goes back to its original color.', 'Reset colors',
      () => change({ ...subject.scheme.defaults }));
  });
  $('#colorsClose').addEventListener('click', () => dialog.close());
  $('#colorsDone').addEventListener('click', () => dialog.close());
  closeOnBackdropClick(dialog);

  $('#colorConfirmYes').addEventListener('click', () => {
    confirmDialog.close();
    confirmed();
  });
  $('#colorConfirmClose').addEventListener('click', () => confirmDialog.close());
  closeOnBackdropClick(confirmDialog);
}
