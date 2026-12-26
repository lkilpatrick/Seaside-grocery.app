// Saving and loading progress. Storage is passed in (localStorage in the
// browser, a plain object in tests). A save is never silently overwritten
// when it cannot be read: the player is asked first.
import { STATE_VERSION } from './state.js';
import { stampBook } from './stamps.js';
import { UPGRADES, PRODUCTS } from './catalog.js';
import { BUILD_GRID, FIXTURE_KINDS, PLOTS, WORLD } from './layout.js';
import { SAVE_MAX } from './stock.js';
import { validateOrders } from './supply.js';
import { ROLES, TRAITS, MAX_STAFF, PAY, QUESTIONS } from './staff.js';

export const KEY_V1 = 'seaside-groceries-save-v1';
export const KEY = 'seaside-groceries-save-v2';
export const KEY_BACKUP = 'seaside-groceries-save-v2-backup';

// One entry per build cell is a conservative bound for both records.
// Even a shelf's 18 slots occupy more than 18 cells. A flat 200-slot
// cap created free stock on the twelfth empty shelf after reloading.
const FLOOR_CELLS = (WORLD.maxX - WORLD.minX) * (WORLD.maxZ - WORLD.minZ) / (BUILD_GRID ** 2);
const UPGRADE_IDS = new Set(UPGRADES.map(u => u.id));
const PRODUCT_IDS = new Set(PRODUCTS.map(p => p.id));
const isInt = (v, min = 0) => Number.isInteger(v) && v >= min;

// Returns clean progress, or null if the data is not a valid save.
export function validateProgress(p) {
  if (!p || typeof p !== 'object') return null;
  if (!isInt(p.day, 1) || !isInt(p.cash, 0)) return null;
  const owned = Array.isArray(p.owned) ? [...new Set(p.owned.filter(id => UPGRADE_IDS.has(id)))] : [];
  return {
    day: p.day, cash: p.cash, owned, stamps: stampBook(p.stamps),
    served: isInt(p.served) ? p.served : 0,
    best: isInt(p.best) ? p.best : 0,
    rng: isInt(p.rng, 1) && p.rng <= 0xffffffff ? p.rng : undefined,
    shopSeed: isInt(p.shopSeed, 1) && p.shopSeed <= 0xffffffff ? p.shopSeed : undefined,
    // Staff (v0.6): older saves have none; they get Pip on their next load.
    staff: Array.isArray(p.staff) ? p.staff.filter(w => w && typeof w.id === 'string' && ROLES[w.role] && TRAITS[w.trait])
      .slice(0, MAX_STAFF + 1)
      .map(w => ({ id: w.id, name: String(w.name ?? 'Helper').slice(0, 14) || 'Helper', role: w.role, trait: w.trait, station: w.role === 'cashier' && (w.station === 'register' || /^checkout\d+$/.test(w.station ?? '')) ? w.station : null, starter: !!w.starter, look: isInt(w.look) ? w.look : 0,
        // A weekly or monthly pay agreement (issue #30). Older workers have none and keep being paid daily.
        ...(PAY[w.pay] && !w.starter ? { pay: w.pay, hiredDay: isInt(w.hiredDay, 1) ? w.hiredDay : 1, owed: isInt(w.owed) ? w.owed : 0 } : {}),
        // Rest (issue #31). Older helpers have none: they start rested and happy, with a grace period.
        ...(isInt(w.mood) ? { energy: isInt(w.energy) ? Math.min(100, w.energy) : 100, mood: Math.min(100, w.mood), daysWorked: isInt(w.daysWorked) ? Math.min(999, w.daysWorked) : 0,
          dayOff: isInt(w.dayOff, 1) ? w.dayOff : null, graceUntil: Number.isInteger(w.graceUntil) ? w.graceUntil : 0,
          warnings: Array.isArray(w.warnings) ? w.warnings.filter(x => x && typeof x.kind === 'string' && isInt(x.day)).slice(-12).map(x => ({ day: x.day, kind: x.kind })) : [] } : {}) })) : undefined,
    rest: p.rest && typeof p.rest === 'object' ? { autoBreaks: p.rest.autoBreaks !== false, autoDaysOff: p.rest.autoDaysOff === true } : undefined,
    interviews: p.interviews && typeof p.interviews === 'object' && !Array.isArray(p.interviews)
      ? Object.fromEntries(Object.entries(p.interviews).filter(([id, qs]) => /^c\d+-\d$/.test(id) && Array.isArray(qs)).slice(0, 6)
        .map(([id, qs]) => [id, [...new Set(qs.filter(q => QUESTIONS[q]))]])) : undefined,
    staffGranted: p.staffGranted === true,
    autoServe: p.autoServe === true,
    nextStaffId: isInt(p.nextStaffId, 1) ? p.nextStaffId : undefined,
    // Stock (v0.8): older saves have none and start with full shelves. Counts must be whole and not negative.
    stock: p.stock && typeof p.stock === 'object' ? {
      empty: Array.isArray(p.stock.empty) ? [...new Set(p.stock.empty.filter(id => typeof id === 'string'))].slice(0, FLOOR_CELLS) : [],
      storeroom: Object.fromEntries(Object.entries(p.stock.storeroom ?? {}).filter(([k, v]) => PRODUCT_IDS.has(k) && isInt(v)).map(([k, v]) => [k, Math.min(v, SAVE_MAX)])),
      sold: isInt(p.stock.sold) ? p.stock.sold : 0,
    } : undefined,
    // Economy (v0.12): prices are checked when the shop loads; other values are whole numbers.
    prices: p.prices && typeof p.prices === 'object' ? Object.fromEntries(Object.entries(p.prices).filter(([k, v]) => PRODUCT_IDS.has(k) && isInt(v))) : undefined,
    wagesDue: isInt(p.wagesDue) ? p.wagesDue : 0,
    guide: p.guide && typeof p.guide === 'object' ? p.guide : undefined,
    reputation: isInt(p.reputation) && p.reputation <= 100 ? p.reputation : undefined,
    lastReport: p.lastReport && typeof p.lastReport === 'object' && isInt(p.lastReport.score) && p.lastReport.part && typeof p.lastReport.part === 'object' ? { day: isInt(p.lastReport.day) ? p.lastReport.day : 0, score: Math.min(100, p.lastReport.score), repAfter: isInt(p.lastReport.repAfter) ? Math.min(100, p.lastReport.repAfter) : 0, part: Object.fromEntries(['found', 'wait', 'price', 'service'].map(k => [k, typeof p.lastReport.part[k] === 'number' ? Math.max(0, Math.min(1, p.lastReport.part[k])) : 1])) } : null,
    paidDays: Array.isArray(p.paidDays) ? p.paidDays.filter(d => isInt(d, 1)).slice(-10) : [],
    lastRescueDay: Number.isInteger(p.lastRescueDay) ? p.lastRescueDay : undefined,
    plots: Array.isArray(p.plots) ? [...new Set(p.plots.filter(id => typeof id === 'string' && PLOTS[id] && id !== 'base'))] : [],
    // Supplier orders (v0.9).
    ...validateOrders(p),
    // Layout (v0.10): only buildable fixtures, with sensible numbers. Overlaps are checked when the shop loads.
    layout: p.layout && Array.isArray(p.layout.fixtures) ? {
      nextId: isInt(p.layout.nextId) ? p.layout.nextId : 0,
      fixtures: p.layout.fixtures.slice(0, FLOOR_CELLS).filter(f => f && typeof f.id === 'string' && /^[a-z]+[0-9]+$/.test(f.id) && FIXTURE_KINDS[f.kind] && !FIXTURE_KINDS[f.kind].fixed
        && Number.isFinite(f.x) && Number.isFinite(f.z) && (f.rot === 0 || f.rot === 90)
        && (!FIXTURE_KINDS[f.kind].needsProduct || (isInt(f.product) && f.product < PRODUCTS.length)))
        .map(f => ({ id: f.id, kind: f.kind, x: f.x, z: f.z, rot: f.rot, ...(FIXTURE_KINDS[f.kind].needsProduct ? { product: f.product } : {}), day: isInt(f.day) ? f.day : 0 })),
    } : undefined,
  };
}

// Migration registry: one step per save format, applied in order up to STATE_VERSION.
// Format 1 is Seaside Days v0.3.0: { day, cash, owned, served, best } with no version field.
// Format 2 (v0.4.0 onward) only ever gained optional fields, which validateProgress fills in,
// so every v2 save from any release loads directly. A new format must add a step here and a
// fixture in test/fixtures/ (see docs/saves.md).
export const MIGRATIONS = {
  1: v1 => ({ version: 2, day: v1.day, cash: v1.cash, owned: v1.owned, served: v1.served, best: v1.best }),
};
export function migrate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  let d = data, v = d.version ?? 1;
  if (!Number.isInteger(v) || v < 1 || v > STATE_VERSION) return null;
  while (v < STATE_VERSION) {
    if (!MIGRATIONS[v]) return null;
    d = MIGRATIONS[v](d); v = d.version;
  }
  return d;
}

function read(storage, key) {
  try {
    const raw = storage.getItem(key);
    if (raw == null) return { missing: true };
    const data = JSON.parse(raw);
    const progress = validateProgress(migrate(data));
    return progress ? { progress } : { corrupt: true };
  } catch (_) { return { corrupt: true }; }
}

// Returns { progress, source } where source is 'v2', 'backup', 'v1', 'new' or 'corrupt'.
export function loadProgress(storage) {
  const main = read(storage, KEY);
  if (main.progress) return { progress: main.progress, source: 'v2' };
  const backup = read(storage, KEY_BACKUP);
  if (backup.progress) return { progress: backup.progress, source: 'backup' };
  if (main.corrupt) return { progress: null, source: 'corrupt' };
  const old = read(storage, KEY_V1);
  if (old.progress) return { progress: old.progress, source: 'v1' };
  if (old.corrupt) return { progress: null, source: 'corrupt' };
  return { progress: null, source: 'new' };
}

// Writes a validated snapshot. The previous readable save becomes the backup, the
// revision counts up, and the new save is read back: if it does not read back
// cleanly, the previous one is put back and the save reports failure.
export function saveProgress(storage, progress, now = Date.now()) {
  const clean = validateProgress(progress);
  if (!clean) return { ok: false, reason: 'invalid' };
  let previous = null;
  try {
    previous = storage.getItem(KEY);
    const good = previous != null && read(storage, KEY).progress;
    if (good) storage.setItem(KEY_BACKUP, previous);
    const rev = (good ? envelope(previous).rev : envelope(storage.getItem(KEY_BACKUP)).rev) + 1;
    const text = JSON.stringify({ version: STATE_VERSION, rev, savedAt: now, ...clean });
    storage.setItem(KEY, text);
    if (storage.getItem(KEY) !== text || !read(storage, KEY).progress) throw new Error('verify');
    return { ok: true, rev, savedAt: now };
  } catch (e) {
    if (e?.message === 'verify') { try { if (previous != null) storage.setItem(KEY, previous); else storage.removeItem(KEY); } catch (_) {} }
    return { ok: false, reason: 'storage' };
  }
}

// Revision and time of a stored save text (0 when unknown).
function envelope(text) {
  try { const d = JSON.parse(text); return { rev: Number.isInteger(d?.rev) && d.rev >= 0 ? d.rev : 0, savedAt: Number.isFinite(d?.savedAt) ? d.savedAt : null }; }
  catch (_) { return { rev: 0, savedAt: null }; }
}
// When the shop was last saved on this device, or null.
export function lastSaved(storage) {
  try { const raw = storage.getItem(KEY); return raw != null && read(storage, KEY).progress ? envelope(raw) : null; } catch (_) { return null; }
}

// A "shop postcard": the whole shop as a small JSON file the player can keep.
// Only game data goes in (no device, browser or personal details), and loading one
// only ever reads and checks it: the current shop changes only after the player says yes.
export const POSTCARD_KIND = 'seaside-groceries-shop';
export const POSTCARD_MAX = 256 * 1024;
export function exportShop(progress, now = Date.now()) {
  const shop = validateProgress(progress);
  if (!shop) return null;
  return JSON.stringify({ kind: POSTCARD_KIND, version: STATE_VERSION, exportedAt: new Date(now).toISOString(), shop }, null, 1);
}
export function importShop(text) {
  const no = reason => ({ ok: false, reason });
  if (typeof text !== 'string') return no('That file is not a shop postcard.');
  if (text.length > POSTCARD_MAX) return no('That file is too big to be a shop postcard.');
  let d;
  try { d = JSON.parse(text); } catch (_) { return no('That file is not a shop postcard.'); }
  if (!d || typeof d !== 'object' || d.kind !== POSTCARD_KIND || !d.shop || typeof d.shop !== 'object' || Array.isArray(d.shop)) return no('That file is not a shop postcard.');
  if (Number.isInteger(d.version) && d.version > STATE_VERSION) return no('That postcard is from a newer version of the game. Update the game first.');
  const progress = validateProgress(migrate({ ...d.shop, version: d.version }));
  return progress ? { ok: true, progress } : no('That postcard is damaged, so it cannot be loaded.');
}

export function resetProgress(storage) {
  for (const k of [KEY, KEY_BACKUP, KEY_V1]) { try { storage.removeItem(k); } catch (_) {} }
}
