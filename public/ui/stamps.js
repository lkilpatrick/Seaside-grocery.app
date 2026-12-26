import { STAMPS, stampGoals, todaysStamp } from '../sim/stamps.js';
import { el } from './dom.js';

export function refreshStamp(s, button) {
  const g = todaysStamp(s);
  button.hidden = !g;
  if (!g) return;
  const key = [g.id, g.value, g.target, s.stamps.earned.length].join('/');
  if (button.dataset.progress !== key) {
    button.dataset.progress = key;
    button.classList.toggle('ready', g.ready);
    const copy = el('span', 'stamp-copy');
    copy.append(el('small', null, 'Stamp book · ' + s.stamps.earned.length + '/' + STAMPS.length),
      document.createTextNode(g.ready ? 'Stamp ready! ✓' : g.goal + ' ' + g.value + '/' + g.target));
    button.replaceChildren(el('span', 'stamp-icon', g.icon), copy);
    button.setAttribute('aria-label', 'Open stamp book. ' + g.name + '. ' + g.goal + ', ' + g.value + ' of ' + g.target);
  }
}

export function stampChoices(s, choose) {
  const goals = stampGoals(s), active = goals.find(g => g.active);
  const grid = el('div', 'stamp-grid');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Choose today’s stamp');
  for (const g of goals) {
    const b = el('button', g.earned ? 'collected' : null);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(g.active));
    b.setAttribute('aria-label', g.name + ' stamp, ' + g.goal + (g.earned ? ', collected' : ', ' + g.value + ' of ' + g.target));
    b.disabled = g.earned || s.dayDone;
    const icon = el('span', 'stamp-icon', g.icon);
    const text = el('span', 'stamp-label', g.goal);
    text.append(el('small', null, g.earned ? '✓ Collected' : (g.ready ? '✓ Ready' : g.value + ' / ' + g.target)));
    b.append(icon, text);
    b.onclick = () => choose(g.id);
    grid.append(b);
  }
  return { grid, active };
}

export function stampReport(g) {
  const result = el('div', 'stamp-report');
  const complete = g.collected.length === STAMPS.length;
  const title = complete ? 'You filled page ' + g.page + '!' : g.ready ? g.name + ' stamp earned!' : g.goal + ' · ' + g.value + ' of ' + g.target;
  const label = el('div', 'stamp-result');
  label.append(el('strong', null, title), el('small', null, complete ? 'A new page awaits tomorrow.' :
    g.ready ? 'Page ' + g.page + ' · ' + g.collected.length + ' of ' + STAMPS.length + ' stamps' : 'Pick a stamp to try tomorrow.'));
  const row = el('div', 'stamp-strip');
  for (const stamp of STAMPS) {
    const earned = g.collected.includes(stamp.id);
    const mark = el('span', earned ? 'earned' : null, earned ? stamp.icon : '·');
    mark.setAttribute('aria-label', earned ? stamp.name : 'Empty space');
    row.append(mark);
  }
  result.append(label, row);
  return result;
}
