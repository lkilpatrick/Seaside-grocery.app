// "Shop postcard": keep the shop safe in a file, and show when it was last saved.
// Used on the home page and in Settings (issue #19). Loading a postcard only ever reads
// and checks the file; the shop on this device changes only after the player says yes,
// and the shop it replaces is kept as the backup.
import { loadProgress, saveProgress, exportShop, importShop, lastSaved, POSTCARD_MAX } from './sim/save.js';
import { money } from './sim/catalog.js';
import { track } from './analytics.js';

export function ago(then, now = Date.now()) {
  if (!Number.isFinite(then)) return null;
  const s = Math.max(0, Math.round((now - then) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? '1 minute ago' : m + ' minutes ago';
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? '1 hour ago' : h + ' hours ago';
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : d + ' days ago';
}
const describe = p => 'Day ' + p.day + ', ' + money(p.cash);

export function setupShopFile(root, { storage = window.localStorage, onLoaded = () => location.reload(), now = () => Date.now() } = {}) {
  const box = document.createElement('div');
  box.className = 'shop-file';
  box.innerHTML = `<p class="last-saved"></p>
    <p class="shop-file-help">A shop postcard is a file you can keep as a backup or use on another device.</p>
    <button type="button" class="postcard-save">📮 Save shop to a file</button>
    <button type="button" class="postcard-load">📬 Load a shop from a file</button>
    <input type="file" class="postcard-file" accept=".json,application/json" hidden>
    <div class="postcard-confirm" hidden><p></p><button type="button" class="postcard-yes">Yes, load it</button><button type="button" class="postcard-no">Keep my shop</button></div>
    <p class="postcard-note" role="status"></p>`;
  root.append(box);
  const $ = c => box.querySelector(c), note = t => { $('.postcard-note').textContent = t; };
  let pending = null, selection = 0;
  function cancelImport() {
    selection++;
    note('');
    pending = null;
    $('.postcard-confirm').hidden = true;
  }
  const current = () => { try { return loadProgress(storage); } catch (_) { return { progress: null, source: 'new' }; } };
  function refresh() {
    const saved = (() => { try { return lastSaved(storage); } catch (_) { return null; } })();
    const { progress, source } = current();
    $('.last-saved').textContent = source === 'backup' ? 'Backup available on this device.'
      : source === 'corrupt' ? 'This shop couldn’t be read.'
      : saved?.savedAt ? 'Last saved: ' + ago(saved.savedAt, now())
      : progress ? 'Shop saved on this device.' : 'Not saved on this device yet.';
    $('.postcard-save').disabled = !progress;
  }
  $('.postcard-save').onclick = () => {
    const { progress } = current();
    const text = progress && exportShop(progress, now());
    if (!text) { note('There is no shop to save yet. Play a day first!'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = 'seaside-shop-day-' + progress.day + '.json';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    note('📮 Postcard saved! Keep the file somewhere safe.');
    track('shop_postcard', { action: 'save' });
  };
  $('.postcard-load').onclick = () => $('.postcard-file').click();
  $('.postcard-file').onchange = async e => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    // Picking another file must retire the previous confirmation, even if this file is bad.
    cancelImport();
    const id = selection;
    if (file.size > POSTCARD_MAX) { note('That file is too big to be a shop postcard.'); return; }
    let text;
    try { text = await file.text(); }
    catch { if (id === selection) note('That file couldn’t be read. Try choosing it again.'); return; }
    if (id !== selection) return;
    const r = importShop(text);
    if (!r.ok) { note(r.reason); return; }
    pending = r.progress;
    const mine = current().progress;
    $('.postcard-confirm p').textContent = mine
      ? `Swap your shop (${describe(mine)}) for the postcard shop (${describe(pending)})? Your shop now is kept as the backup.`
      : `Open the postcard shop (${describe(pending)})?`;
    $('.postcard-confirm').hidden = false; note('');
  };
  $('.postcard-no').onclick = () => { cancelImport(); note('Your shop stays as it is.'); };
  $('.postcard-yes').onclick = () => {
    if (!pending) return;
    const r = saveProgress(storage, pending, now());
    cancelImport();
    if (!r.ok) { note('This browser would not let us save. Your shop is unchanged.'); return; }
    note('📬 Postcard shop loaded!'); track('shop_postcard', { action: 'load' }); refresh(); onLoaded();
  };
  refresh();
  return { refresh, cancelImport, element: box };
}
