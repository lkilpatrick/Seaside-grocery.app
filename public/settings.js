import { setupShopFile } from './shop-file.js';
export const SETTINGS_KEY = 'seaside-groceries-settings-v1';
export const defaults = Object.freeze({ mute: false, motion: false, large: false, left: false, simple: false, classic: false });

export function readSettings(storage) {
  let saved;
  try { saved = JSON.parse(storage.getItem(SETTINGS_KEY)); } catch {}
  return Object.fromEntries(Object.keys(defaults).map(key => [key, saved?.[key] === true]));
}

export function setupSettings(onChange = () => {}) {
  const button = document.getElementById('settings-open');
  const dialog = document.createElement('dialog');
  dialog.className = 'settings-dialog';
  dialog.setAttribute('aria-labelledby', 'settings-title');
  dialog.innerHTML = `<form method="dialog"><h2 id="settings-title">Settings</h2>
    <label><input name="mute" type="checkbox"> Mute sounds</label>
    <label><input name="motion" type="checkbox"> Reduce motion</label>
    <label><input name="large" type="checkbox"> Larger text</label>
    <label><input name="left" type="checkbox"> Left-handed controls</label>
    <label><input name="simple" type="checkbox"> Simple view</label>
    <label><input name="classic" type="checkbox"> Classic 3D look (no drawn outlines; can be faster on older devices)</label>
    <h3>Your shop</h3><div class="settings-shop"></div>
    <button type="button" id="settings-reset">Restore defaults</button>
    <button value="done">Done</button></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const apply = (settings, save = false) => {
    for (const [key, value] of Object.entries(settings)) {
      form.elements.namedItem(key).checked = value;
      document.body.toggleAttribute('data-setting-' + key, value);
    }
    if (save) try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
    onChange(settings);
  };
  const read = () => readSettings({ getItem: key => localStorage.getItem(key) });
  form.onchange = () => apply(Object.fromEntries(Object.keys(defaults).map(key => [key, form.elements.namedItem(key).checked])), true);
  dialog.querySelector('#settings-reset').onclick = () => apply(defaults, true);
  let shopFile = null;
  try { shopFile = setupShopFile(dialog.querySelector('.settings-shop'), { onLoaded: () => setTimeout(() => location.reload(), 600) }); } catch (_) {}
  button.onclick = () => { shopFile?.refresh(); dialog.showModal(); onChange(read()); };
  dialog.onclose = () => { shopFile?.cancelImport(); onChange(read()); };
  window.addEventListener('storage', event => { if (event.key === SETTINGS_KEY) apply(read()); });
  apply(read());
  return { dialog, toggleMute: () => { const settings = read(); apply({ ...settings, mute: !settings.mute }, true); } };
}
