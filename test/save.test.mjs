import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProgress, saveProgress, resetProgress, KEY, KEY_BACKUP, KEY_V1 } from '../public/sim/save.js';
import { createState, progressOf } from '../public/sim/state.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: k => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: k => { delete data[k]; },
  };
}

test('a new player has no save', () => {
  assert.deepEqual(loadProgress(memoryStorage()), { progress: null, source: 'new' });
});

test('a v0.3.0 save migrates with day, cash, upgrades, served and best streak', () => {
  const store = memoryStorage({ [KEY_V1]: JSON.stringify({ day: 3, cash: 12345, owned: ['freezer', 'bell'], served: 9, best: 4 }) });
  const { progress, source } = loadProgress(store);
  assert.equal(source, 'v1');
  assert.deepEqual({ day: progress.day, cash: progress.cash, owned: progress.owned, served: progress.served, best: progress.best }, { day: 3, cash: 12345, owned: ['freezer', 'bell'], served: 9, best: 4 });
  assert.equal(progress.staff, undefined, 'v1 saves had no staff');
  assert.equal(progress.staffGranted, false);
  const s = createState({ seed: 1, progress });
  assert.equal(s.day, 3);
  assert.ok(s.owned.includes('freezer'));
});

test('save and load round-trip without any 3D objects', () => {
  const store = memoryStorage();
  const s = createState({ seed: 2, progress: { day: 4, cash: 777, owned: ['aquarium'] } });
  assert.ok(saveProgress(store, progressOf(s)).ok);
  const { progress, source } = loadProgress(store);
  assert.equal(source, 'v2');
  assert.deepEqual(progress, progressOf(s));
  JSON.parse(store.data[KEY]);
});

test('a corrupt main save falls back to the backup', () => {
  const store = memoryStorage();
  saveProgress(store, { day: 2, cash: 100, owned: [] });
  saveProgress(store, { day: 3, cash: 200, owned: [] });
  store.data[KEY] = '{not json';
  const { progress, source } = loadProgress(store);
  assert.equal(source, 'backup');
  assert.equal(progress.day, 2);
});

test('an unreadable save is reported, not silently replaced', () => {
  const store = memoryStorage({ [KEY]: '{"day":-1}' });
  assert.equal(loadProgress(store).source, 'corrupt');
  assert.equal(store.data[KEY], '{"day":-1}');
});

test('unknown upgrades and bad numbers are cleaned or rejected', () => {
  const store = memoryStorage({ [KEY_V1]: JSON.stringify({ day: 2, cash: 50, owned: ['freezer', 'rocket', 'freezer'] }) });
  assert.deepEqual(loadProgress(store).progress.owned, ['freezer']);
  assert.equal(saveProgress(memoryStorage(), { day: 0, cash: 10 }).ok, false);
  assert.equal(saveProgress(memoryStorage(), { day: 1, cash: -5 }).ok, false);
});

test('storage failures are reported instead of crashing', () => {
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  assert.equal(saveProgress(broken, { day: 1, cash: 1 }).ok, false);
  assert.equal(loadProgress(broken).source, 'corrupt');
});

test('reset clears old and new saves', () => {
  const store = memoryStorage({ [KEY_V1]: '{}', [KEY]: '{}', [KEY_BACKUP]: '{}' });
  resetProgress(store);
  assert.deepEqual(store.data, {});
});
