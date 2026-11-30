// Shows the guided tour: the page dims, a highlight moves to each part of the real app, and a small
// card at the bottom explains it. It starts once for a brand new profile (which is marked
// `tourPending` when it is made) and can be run again from Settings.
import { $, el } from './dom.js';
import { loadJson, saveJson } from './storage.js';
import { TOUR_STOPS, moveInTour, stepLabel } from './tour.js';

let running = false;

function visibleTarget(stop) {
  if (!stop.target) return null;
  const node = document.querySelector(stop.target);
  if (!node || node.getClientRects().length === 0) return null;
  return node;
}

async function goToPage(hash) {
  if (!hash || location.hash === hash) return;
  location.hash = hash;
  await new Promise((resolve) => setTimeout(resolve, 80));
}

export async function startTour() {
  if (running) return;
  running = true;
  const startHash = location.hash || '#schedule';
  const name = String(loadJson('profile', {}).name ?? '').trim();
  // A stop whose part of the screen is not there (for example a hidden box) is left out.
  const stops = TOUR_STOPS.filter((stop) => !stop.target || document.querySelector(stop.target));
  let index = 0;

  const spot = el('div', { class: 'tour-spot', 'aria-hidden': 'true' });
  const heading = el('h2', { class: 'tour-title' });
  const body = el('p', { class: 'tour-text' });
  const count = el('p', { class: 'tour-count' });
  const skip = el('button', { class: 'link-btn tour-skip', type: 'button', text: 'Skip tour' });
  const back = el('button', { class: 'btn ghost small', type: 'button', text: 'Back' });
  const next = el('button', { class: 'btn small', type: 'button' });
  const card = el('div', { class: 'tour-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tourTitle' },
    count, heading, body, el('div', { class: 'tour-actions' }, skip, el('span', { class: 'tour-gap' }), back, next));
  heading.id = 'tourTitle';
  const shield = el('div', { class: 'tour-shield' }, spot, card);
  document.body.append(shield);

  const place = (node) => {
    if (!node) {
      spot.hidden = true;
      shield.classList.add('tour-plain');
      return;
    }
    shield.classList.remove('tour-plain');
    spot.hidden = false;
    const box = node.getBoundingClientRect();
    spot.style.top = box.top - 6 + 'px';
    spot.style.left = box.left - 6 + 'px';
    spot.style.width = box.width + 12 + 'px';
    spot.style.height = box.height + 12 + 'px';
  };

  let current = null;
  const show = async () => {
    const stop = stops[index];
    await goToPage(stop.page);
    current = visibleTarget(stop);
    if (current) {
      current.scrollIntoView({ block: 'center', behavior: 'instant' });
      // The card sits at the bottom, so keep the part being shown clear of it.
      if (current.getBoundingClientRect().bottom > window.innerHeight - 190) window.scrollBy(0, current.getBoundingClientRect().bottom - (window.innerHeight - 190));
    }
    place(current);
    heading.textContent = stop.id === 'welcome' && name !== '' ? 'Welcome, ' + name : stop.title;
    body.textContent = stop.text;
    count.textContent = stepLabel(index, stops.length);
    back.hidden = index === 0;
    next.textContent = index === stops.length - 1 ? 'Done' : 'Next';
    skip.hidden = index === stops.length - 1;
    next.focus();
  };

  const finish = () => {
    window.removeEventListener('resize', reposition);
    document.removeEventListener('keydown', onKey, true);
    shield.remove();
    running = false;
    saveJson('tourPending', false);
    if (location.hash !== startHash && index !== stops.length - 1) location.hash = startHash;
    if (index === stops.length - 1) location.hash = '#schedule';
    window.scrollTo(0, 0);
  };
  const reposition = () => place(current);
  const onKey = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finish();
    }
  };

  next.addEventListener('click', () => {
    const target = moveInTour(index, 1, stops.length);
    if (target === null) finish();
    else {
      index = target;
      show();
    }
  });
  back.addEventListener('click', () => {
    index = moveInTour(index, -1, stops.length) ?? 0;
    show();
  });
  skip.addEventListener('click', finish);
  window.addEventListener('resize', reposition);
  document.addEventListener('keydown', onKey, true);
  window.scrollTo(0, 0);
  await show();
}

// Starts the tour for a brand new profile, and lets Settings run it again.
export function initTour() {
  $('#replayTour').addEventListener('click', () => {
    $('#settingsDialog').close();
    startTour();
  });
  if (loadJson('tourPending', false) === true) startTour();
}
