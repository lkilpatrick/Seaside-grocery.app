// Pelly uses the same drawings in speech bubbles, the home guide and the dressing room.
// The five colours and hat ids still come from the original save format.
import { GUIDE_COLORS, GUIDE_HATS } from '../sim/guide.js';
import { pellyArt } from './pelly-art.js';

document.body.insertAdjacentHTML('beforeend', pellyArt);
const art = '#pelly-';
const plumage = ['Pearl white', 'Sunny yellow', 'Seafoam green', 'Coral pink', 'Lavender'];
const hats = { none: 'No hat', captain: 'Captain’s hat', sun: 'Sun hat', crown: 'Crown', bucket: 'Bucket hat' };

export function drawPelly(host, look) {
  // Guide text is also refreshed during play. Keep the same portrait and blink cycle.
  if (!host.firstElementChild) {
    host.innerHTML = `<svg class="pelican" aria-hidden="true" viewBox="0 0 200 184" fill="none" focusable="false">
      <use href="${art}body"/>
      <g class="pelican-head">
        <use href="${art}head"/>
        <use class="pelican-eye" href="${art}eye"/>
        <use class="pelican-smile" href="${art}smile"/>
        <use class="pelican-hat"/>
      </g>
      <use href="${art}wing"/>
    </svg>`;
  }
  const bird = host.firstElementChild;
  if (bird.dataset.color !== look.color) {
    bird.style.color = look.color;
    bird.dataset.color = look.color;
  }
  if (bird.dataset.hat !== look.hat) {
    const hat = bird.querySelector('.pelican-hat');
    if (look.hat === 'none') hat.removeAttribute('href');
    else hat.setAttribute('href', art + look.hat);
    bird.dataset.hat = look.hat;
  }
}

// The little smile from the pier also works on touch screens, where there is no hover.
const smiles = new WeakMap();
export function smile(host) {
  clearTimeout(smiles.get(host));
  host.classList.add('pelly-happy');
  smiles.set(host, setTimeout(() => host.classList.remove('pelly-happy'), 1100));
}

// Keep edits local until Save. A dialog pauses the simulation, so the editor never
// loses typed names when a customer arrives or a sale updates the selection card.
export function createGuideEditor({ guide, apply, changeLessons }) {
  const dialog = document.getElementById('guide-editor');
  const form = dialog.querySelector('form');
  const name = form.elements.namedItem('guide-name');
  const preview = dialog.querySelector('.guide-preview');
  const error = dialog.querySelector('.guide-error');
  const skip = dialog.querySelector('.guide-skip');
  const replay = dialog.querySelector('.guide-replay');
  const confirmation = dialog.querySelector('.guide-confirm');
  const choice = {};
  function options(key, values, labels) {
    const row = dialog.querySelector('[data-choice="' + key + '"]');
    for (const [index, value] of values.entries()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.value = value;
      b.title = labels[index];
      b.setAttribute('aria-label', b.title);
      if (key === 'color') b.style.setProperty('--chip', value);
      else if (value === 'none') b.textContent = 'None';
      else b.innerHTML = `<svg aria-hidden="true" viewBox="0 0 150 85" fill="none"><use href="${art}${value}"/></svg>`;
      b.onclick = () => {
        choice[key] = value;
        update();
        smile(preview);
      };
      row.append(b);
    }
  }
  function update() {
    drawPelly(preview, choice);
    for (const row of dialog.querySelectorAll('[data-choice]')) {
      for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.value === choice[row.dataset.choice]));
    }
  }
  options('color', GUIDE_COLORS, plumage);
  options('hat', GUIDE_HATS, GUIDE_HATS.map(id => hats[id]));
  const save = () => {
    const result = apply({ ...choice, name: name.value });
    if (result.ok) return true;
    error.textContent = result.reason;
    name.focus();
    return false;
  };
  form.onsubmit = e => { e.preventDefault(); if (save()) dialog.close(); };
  dialog.querySelector('.guide-cancel').onclick = () => dialog.close();
  dialog.querySelector('.menu-close').onclick = () => dialog.close();
  function showConfirm(action) {
    confirmation.hidden = !action;
    skip.hidden = !!action || guide.skipped;
    replay.hidden = !!action;
    if (!action) return;
    const accept = confirmation.querySelector('.guide-accept');
    accept.textContent = action === 'skip' ? 'Turn off lessons' : 'Restart lessons';
    accept.onclick = () => {
      if (!save()) return;
      dialog.close();
      changeLessons(action);
    };
    confirmation.querySelector('.guide-keep').focus();
  }
  skip.onclick = () => showConfirm('skip');
  replay.onclick = () => showConfirm('replay');
  confirmation.querySelector('.guide-keep').onclick = () => {
    showConfirm(null);
    (guide.skipped ? replay : skip).focus();
  };
  name.oninput = () => { error.textContent = ''; };
  return () => {
    preview.classList.remove('pelly-happy');
    name.value = guide.name;
    choice.color = guide.color;
    choice.hat = guide.hat;
    error.textContent = '';
    dialog.querySelector('details').open = false;
    showConfirm(null);
    update();
    dialog.showModal();
    dialog.scrollTop = 0;
  };
}
