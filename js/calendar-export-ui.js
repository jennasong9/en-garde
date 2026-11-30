// The "Add to calendar" pop-up on the Schedule: pick how far ahead, then download a .ics file.
import { $, closeOnBackdropClick, el } from './dom.js';
import { showDialog } from './dialog-motion.js';
import { download } from './export-plan.js';
import { EXPORT_RANGES, buildCalendar, calendarFileName, sessionsToExport } from './calendar-export.js';
import { toIso } from './schedule.js';
import { showToast } from './toast.js';

// `getSessions` returns the sessions on the Schedule right now.
export function initCalendarExport(getSessions) {
  const dialog = $('#calendarDialog');
  $('#calendarRanges').replaceChildren(...EXPORT_RANGES.map((range, index) => el('label', { class: 'export-format' },
    el('input', { type: 'radio', name: 'calendarRange', value: range.id, ...(index === 0 ? { checked: '' } : {}) }),
    el('span', {}, el('b', { text: range.label })))));

  const chosenDays = () => EXPORT_RANGES.find((range) => range.id === dialog.querySelector('input[name="calendarRange"]:checked').value).days;
  const matching = () => sessionsToExport(getSessions(), toIso(new Date()), chosenDays());
  const update = () => {
    const count = matching().length;
    $('#calendarSummary').textContent = count === 0
      ? 'No upcoming sessions in that range yet.'
      : count + (count === 1 ? ' session' : ' sessions') + ' will be in the file.';
    $('#calendarDownload').disabled = count === 0;
  };

  $('#calendarExportBtn').addEventListener('click', () => {
    update();
    showDialog(dialog);
  });
  dialog.addEventListener('change', update);
  $('#calendarClose').addEventListener('click', () => dialog.close());
  $('#calendarCancel').addEventListener('click', () => dialog.close());
  closeOnBackdropClick(dialog);
  $('#calendarForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const chosen = matching();
    if (chosen.length === 0) return;
    const now = new Date();
    const stamp = now.toISOString().replaceAll('-', '').replaceAll(':', '').slice(0, 15) + 'Z';
    const file = calendarFileName(toIso(now));
    download(buildCalendar(chosen, stamp), 'text/calendar', file);
    dialog.close();
    showToast('Saved ' + file + ' (' + chosen.length + (chosen.length === 1 ? ' session' : ' sessions') + '). Open it to add them to your calendar.');
  });
}
