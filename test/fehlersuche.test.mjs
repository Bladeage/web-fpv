// Fehlersuche 01.12.2026 (docs/pruefung-2026-12-01.md): Fälle, die sich ohne Browser prüfen lassen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rw } from '../src/realworld.js';
import { rwRoads } from '../src/roads.js';

test('Straßen nur aus entarteten Linien: kein Graph statt Absturz im Verkehr', () => {
  const keep = { on: rw.on, ready: rw.ready, ver: rw.ver, features: rw.features };
  try {
    rw.on = true; rw.ready = true; rw.ver = 98765;
    rw.features = { roads: [{ name: 'a', pts: [[0, 0]], w: 5 }, { name: 'b', pts: [[0, 0], [0.1, 0]], w: 5 }] };
    assert.equal(rwRoads(), null);
  } finally { Object.assign(rw, keep); }
});
