import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults, readSettings, SETTINGS_KEY} from '../public/settings.js';

test('settings accept booleans and keep defaults for malformed or unavailable storage', () => {
  const storage = {getItem: key => {
    assert.equal(key, SETTINGS_KEY);
    return '{"mute":true,"large":"yes","left":1,"simple":false,"ignored":true}';
  }};
  assert.deepEqual(readSettings(storage), {...defaults, mute:true});
  assert.deepEqual(readSettings({getItem: () => '{'}), defaults);
  assert.deepEqual(readSettings({getItem: () => { throw Error('no storage'); }}), defaults);
});
