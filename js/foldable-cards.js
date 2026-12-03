import { setFolded } from './fold.js';
import { loadJson, saveJson } from './storage.js';

// Cards at the top of a page whose body can be folded away, leaving the title and a one-line
// summary, so the main part of the page (the calendar, the meal plan) comes first. Which cards are
// folded is remembered on this device; before anything is saved they start open (except the few
// that start folded on a phone, below).
// Markup: <div class="card foldable" data-fold="name"> <button class="fold-title">...</button>
// <span class="fold-summary"></span> <div class="fold"><div class="fold-inner">...</div></div> </div>

const saved = loadJson('foldedCards', null);
const folded = new Set(Array.isArray(saved) ? saved : []);

// These take a lot of a phone screen (the Today box in the header, and the cards above the meal
// plan), so on a phone they start as their one-line summaries. Once one has been opened or folded
// by hand that choice wins, on any screen.
const FOLDED_ON_PHONES = ['today', 'macros', 'hydration'];
const onPhone = window.matchMedia('(max-width: 640px)');
const savedChoices = loadJson('cardChoices', null);
const choices = { ...savedChoices };
// The Today box's choice was saved on its own before the other cards had one.
const todayChoice = loadJson('todayBoxChoice', null);
if (todayChoice) choices.today = todayChoice;

// Whether a card starts folded. `choice` is 'open', 'folded' or nothing (never pressed).
export function startsFolded(key, { choice, savedFolded, phone }) {
  if (!FOLDED_ON_PHONES.includes(key)) return savedFolded;
  if (choice === 'open') return false;
  if (choice === 'folded') return true;
  return savedFolded || phone;
}

function remember(key, folding) {
  if (folding) folded.add(key);
  else folded.delete(key);
  saveJson('foldedCards', [...folded]);
  if (!FOLDED_ON_PHONES.includes(key)) return;
  choices[key] = folding ? 'folded' : 'open';
  if (key === 'today') saveJson('todayBoxChoice', choices.today);
  else saveJson('cardChoices', choices);
}

export function initFoldableCards() {
  for (const card of document.querySelectorAll('.foldable')) {
    const key = card.dataset.fold;
    const toggle = card.querySelector('.fold-title');
    const collapsed = startsFolded(key, { choice: choices[key], savedFolded: folded.has(key), phone: onPhone.matches });
    // Put each card in its saved state without sliding, then allow the sliding for later presses.
    card.classList.add('fold-init');
    card.classList.toggle('collapsed', collapsed);
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove('fold-init')));
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.addEventListener('click', () => {
      const folding = !card.classList.contains('collapsed');
      remember(key, folding);
      setFolded(card, toggle, folding);
    });
  }
}

// The one line shown under a card's title while it is folded (and when it is open, as a quick read).
export function setFoldSummary(key, text) {
  document.querySelector('.foldable[data-fold="' + key + '"] .fold-summary').textContent = text;
}
