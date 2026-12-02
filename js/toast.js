// A small pop-up in the bottom left corner that fades away by itself. Used for the page tips and
// for telling the user they were taken to another page. Only one shows at a time.
const SHOW_MS = 7000;
const FADE_MS = 400;

let toast = null;
let fadeTimer = 0;
let onHide = null;

export function hideToast() {
  clearTimeout(fadeTimer);
  if (!toast) return;
  const leaving = toast;
  const finished = onHide;
  toast = null;
  onHide = null;
  leaving.classList.remove('show');
  setTimeout(() => leaving.remove(), FADE_MS);
  if (finished) finished();
}

// An open dialog blocks everything outside it, so while one is open the toast has to sit inside it
// to stay on top and clickable; when that dialog closes it has to move out again, or it would be
// hidden with it. `opened` is a dialog that has just opened.
export function placeToast(opened = null) {
  if (!toast) return;
  const current = toast.parentElement;
  let home = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  if (opened?.open) home = opened;
  else if (current?.matches('dialog[open]')) home = current;
  if (home !== current) home.append(toast);
}

new MutationObserver((changes) => {
  const opened = changes.map((change) => change.target).filter((target) => target.matches('dialog[open]')).pop();
  placeToast(opened);
}).observe(document.documentElement, { subtree: true, attributeFilter: ['open'] });

// `content` is a sentence, or a list of short steps. With `actionLabel` the pop-up gets a button
// that calls `onAction` and puts the pop-up away. `onClose` runs whenever the pop-up goes away, and
// `ms` is how long it stays.
export function showToast(content, { actionLabel = '', onAction = null, onClose = null, ms = SHOW_MS } = {}) {
  hideToast();
  toast = document.createElement('div');
  toast.className = 'tip-toast';
  toast.setAttribute('role', 'status');
  if (Array.isArray(content)) {
    const list = document.createElement('ul');
    for (const step of content) list.append(Object.assign(document.createElement('li'), { textContent: step }));
    toast.append(list);
  } else {
    toast.append(Object.assign(document.createElement('p'), { textContent: content }));
  }
  if (actionLabel) {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'link-btn small toast-action', textContent: actionLabel });
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      hideToast();
      if (onAction) onAction();
    });
    toast.append(button);
  }
  toast.addEventListener('click', hideToast);
  document.body.append(toast);
  placeToast();
  onHide = onClose;
  const shown = toast;
  requestAnimationFrame(() => requestAnimationFrame(() => shown.classList.add('show')));
  fadeTimer = setTimeout(hideToast, ms);
}
