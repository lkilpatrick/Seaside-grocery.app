// Start screen. Use the game's own reader so Continue always opens the day we show.
import { loadGuide } from './sim/guide.js';
import { drawPelly } from './ui/pelly.js';
import { setupSettings } from './settings.js';
import { setupShopFile } from './shop-file.js';
import { KEY, KEY_V1, KEY_BACKUP, loadProgress, resetProgress } from './sim/save.js';
import { REP_START, shellsFor } from './sim/reputation.js';
import { LEVELS, TO_STICKER, makeQuestion, readAnswer, hintFor, addRight, stickers } from './sim/practice.js';
import { money } from './sim/catalog.js';
import { track } from './analytics.js';

const $ = id => document.getElementById(id);
const shopKeys = [KEY, KEY_BACKUP, KEY_V1];
const practiceKey = 'seaside-practice-v1';
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

setupSettings();
let files;
try {
  files = setupShopFile($('home-shop-file'), { onLoaded: () => {
    refreshShop();
    $('shop-note').textContent = 'Close this window and tap Continue to open your shop.';
  } });
} catch { /* The browser may disable local storage. Play still works. */ }

function cancelReset() {
  $('reset-confirm').hidden = true;
  $('reset-save').hidden = true;
}

function refreshShop() {
  cancelReset();
  let progress, source;
  try {
    const hasShop = shopKeys.some(key => localStorage.getItem(key) !== null);
    ({ progress, source } = loadProgress(localStorage));
    $('reset-save').hidden = !hasShop;
    files?.refresh();
  } catch { source = 'unavailable'; }
  const guide = loadGuide(progress?.guide, !progress);
  drawPelly(document.querySelector('.hello'), guide);
  $('hello-name').textContent = guide.name;
  const unavailable = source === 'unavailable' || !files;
  const damaged = source === 'corrupt';
  const backup = source === 'backup';
  $('play-label').textContent = progress ? 'Continue' : damaged ? 'Recover shop' : 'Play game';
  $('my-shop').hidden = !progress;
  $('my-shop').textContent = progress ? 'Day ' + progress.day + ' · ' + money(progress.cash) : '';
  $('play-main').setAttribute('aria-label', progress ? 'Continue your shop, Day ' + progress.day : $('play-label').textContent);
  $('save-warning').hidden = !unavailable && !damaged && !backup;
  $('save-warning').textContent = unavailable ? 'This browser can’t save your shop.'
    : damaged ? 'Your save needs attention. Choose how to recover it in the game.'
    : backup ? 'Your backup is ready to open.' : '';
  $('home-shop-file').hidden = unavailable;
  $('home-shop-file').classList.toggle('no-shop', !progress);
  if (unavailable) $('reset-save').hidden = true;
  $('home-tip').hidden = unavailable || !ios || navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (unavailable || damaged) {
    $('shop-status').textContent = $('save-warning').textContent;
  } else if (progress) {
    const n = shellsFor(progress.reputation ?? REP_START);
    $('shop-status').textContent = (backup ? 'Backup · ' : '') + $('my-shop').textContent + ' · ' +
      n + (n === 1 ? ' shell' : ' shells') + ' out of 5';
  } else {
    $('shop-status').textContent = 'Start playing to save a shop here, or load a postcard from another device.';
  }
}
refreshShop();

$('reset-save').onclick = () => {
  $('shop-note').textContent = '';
  $('reset-save').hidden = true;
  files?.cancelImport();
  $('reset-confirm').hidden = false;
  $('keep-shop').focus();
};
$('keep-shop').onclick = () => { refreshShop(); $('reset-save').focus(); };
$('erase-shop').onclick = () => {
  let erased = false;
  try {
    resetProgress(localStorage);
    erased = shopKeys.every(key => localStorage.getItem(key) === null);
  } catch { /* Show the actual storage state below. */ }
  refreshShop();
  $('shop-note').textContent = erased ? 'Your shop was erased. Choose Play game to start again.'
    : 'The browser couldn’t erase your shop. Please check your saves.';
  $('shop').querySelector('.close').focus();
};
$('home-shop-file').addEventListener('change', () => {
  $('shop-note').textContent = '';
  if (!$('reset-confirm').hidden) refreshShop();
});
$('shop').onclose = () => { files?.cancelImport(); cancelReset(); $('shop-note').textContent = ''; };
window.addEventListener('pageshow', e => { if (e.persisted) refreshShop(); });
window.addEventListener('storage', e => {
  if (e.key !== null && !shopKeys.includes(e.key)) return;
  files?.cancelImport();
  $('shop-note').textContent = '';
  refreshShop();
});

for (const button of document.querySelectorAll('[data-panel]')) {
  const panel = $(button.dataset.panel);
  button.onclick = () => {
    if (panel === $('shop')) refreshShop();
    panel.showModal();
    panel.scrollTop = 0;
  };
  panel.querySelector('.close').onclick = () => panel.close();
  panel.addEventListener('click', e => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom) panel.close();
  });
}

// Checkout practice is separate from the shop. A correct answer counts exactly once,
// even on a double tap or if a player switches levels during the feedback message.
let progress = {};
try {
  const saved = JSON.parse(localStorage.getItem(practiceKey));
  for (const { id } of LEVELS) if (Number.isInteger(saved?.[id]) && saved[id] >= 0) progress[id] = saved[id];
} catch { /* Practice is also available for this visit without a save. */ }

let level, question, timer, sequence = 0;
const answer = $('practice-answer');
const feedback = $('practice-feedback');
const check = $('practice-form').querySelector('button');

function showStickers() {
  $('practice-stickers').textContent = stickers(progress).join(' ') || 'none yet';
}
function nextQuestion() {
  question = makeQuestion(level.id, Date.now() + '-' + ++sequence);
  $('practice-items').replaceChildren(...question.items.map(product => {
    const tag = document.createElement('span');
    tag.textContent = product.emoji + ' ' + money(product.price);
    return tag;
  }));
  $('practice-prompt').textContent = question.prompt;
  answer.value = '';
  answer.readOnly = false;
  check.disabled = false;
  $('practice-q').hidden = false;
  answer.focus();
}
for (const entry of LEVELS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = entry.emoji + ' ' + entry.name;
  button.setAttribute('aria-pressed', 'false');
  button.onclick = () => {
    clearTimeout(timer);
    level = entry;
    for (const b of $('practice-levels').children) b.setAttribute('aria-pressed', String(b === button));
    feedback.textContent = level.desc + ' (' + Math.min(TO_STICKER, progress[level.id] ?? 0) +
      ' of ' + TO_STICKER + ' for the ' + level.sticker + ' sticker)';
    nextQuestion();
  };
  $('practice-levels').append(button);
}
$('practice-form').onsubmit = e => {
  e.preventDefault();
  if (!question) return;
  const input = readAnswer(answer.value);
  if (input === null) {
    feedback.textContent = 'Type a money amount, like 3.75';
    answer.focus();
    return;
  }
  if (input !== question.answer) {
    feedback.textContent = 'Not quite. ' + hintFor(question) + ' Try again!';
    track('practice_answer', { level: level.id, result: 'wrong' });
    answer.select();
    return;
  }
  question = null;
  answer.readOnly = check.disabled = true;
  const result = addRight(progress, level.id);
  progress = result.progress;
  try { localStorage.setItem(practiceKey, JSON.stringify(progress)); } catch {}
  showStickers();
  track('practice_answer', { level: level.id, result: 'right' });
  if (result.newSticker) track('unlock_achievement', { achievement_id: 'sticker_' + level.id });
  feedback.textContent = result.newSticker ? '🎉 Right! You earned the ' + level.sticker + ' sticker!'
    : '✓ Right! ' + money(input) + '. Here is another one.';
  timer = setTimeout(nextQuestion, 900);
};
$('math').onclose = () => {
  clearTimeout(timer);
  question = null;
  $('practice-q').hidden = true;
  for (const b of $('practice-levels').children) b.setAttribute('aria-pressed', 'false');
};
showStickers();
