// Prompt 271: Schwierigkeit als eine Wahl (Lernen, Mittel, Schwer), Umstellung alter Einstellungen, Hinweis auf Edge oder Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_RULES, levelMigrate, levelRulesOk } from '../src/state.js';
import { DIFF, scenBrief } from '../src/scenario.js';
import { browserHint } from '../src/device.js';

test('Drei Stufen: Lernen mit Ballons und Regeln des früheren Gott-Modus, Mittel ohne Lernhilfen, Schwer ohne Hilfen', () => {
  assert.deepEqual(Object.keys(DIFF), ['easy', 'mid', 'hard']);
  assert.deepEqual(Object.values(DIFF).map(d => d.name), ['Lernen', 'Mittel', 'Schwer']);
  assert.deepEqual(Object.keys(LEVEL_RULES), Object.keys(DIFF), 'jede Stufe hat Regeln');
  assert.deepEqual(LEVEL_RULES.easy, { dmg: 'off', infBat: true, trail: true, ghost: true, needArm: false });
  assert.equal(DIFF.easy.balloons, true); assert.ok(!DIFF.mid.balloons && !DIFF.hard.balloons);
  assert.ok(!LEVEL_RULES.mid.ghost && !LEVEL_RULES.mid.infBat && LEVEL_RULES.mid.dmg === 'off');
  assert.ok(LEVEL_RULES.hard.dmg === 'real' && LEVEL_RULES.hard.needArm);
  assert.match(scenBrief('hunt', { tactical: true, diff: 'easy' })[1], /Ballon/, 'Lernen: Ballons in der Jagd');
  assert.match(scenBrief('hunt', { tactical: true, diff: 'mid' })[1], /Sprengladung/, 'Mittel: Sprengladung');
  assert.match(scenBrief('deliver', { diff: 'easy' })[1], /In „Lernen“ reicht der Überflug/);
});

test('Alte Einstellungen werden einmal umgestellt, danach gelten die Regeln der Stufe', () => {
  const old = (diff, dmg, infBat, ghost = false, needArm = false) => ({ diff, dmg, infBat, trail: infBat, ghost, needArm });
  // erster Start (Vorgaben: kein Schaden, Akku unendlich): Lernen
  assert.equal(levelMigrate(old('mid', 'off', true)).diff, 'easy');
  assert.equal(levelMigrate(old('hard', 'off', true, true)).diff, 'easy', 'Gott-Modus wird Lernen');
  assert.equal(levelMigrate(old('easy', 'off', false)).diff, 'easy', 'alte Stufe Leicht wird Lernen');
  assert.equal(levelMigrate(old('mid', 'real', false, false, true)).diff, 'hard', 'Realistisch wird Schwer');
  assert.equal(levelMigrate(old('hard', 'off', false)).diff, 'hard');
  assert.equal(levelMigrate(old('mid', 'off', false)).diff, 'mid', 'Spielstil Normal bleibt Mittel');
  const c = levelMigrate(old('mid', 'off', true));
  assert.equal(c.ghost, true); assert.equal(c.lvl, 2); assert.ok(levelRulesOk(c));
  // schon umgestellt: einzeln geänderte Regeln bleiben
  c.ghost = false; levelMigrate(c);
  assert.equal(c.ghost, false); assert.equal(levelRulesOk(c), false, 'Hinweis: Regeln einzeln geändert');
});

test('Hinweis auf Edge oder Chrome nur ohne Chromium, nie auf iPhone und iPad', () => {
  const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  assert.equal(browserHint(chrome), false);
  assert.equal(browserHint(chrome + ' Edg/131.0.0.0'), false);
  assert.equal(browserHint('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36'), false);
  assert.equal(browserHint('x', [{ brand: 'Not A(Brand', version: '99' }, { brand: 'Chromium', version: '131' }]), false, 'User-Agent-Daten');
  assert.equal(browserHint('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0'), true, 'Firefox');
  assert.equal(browserHint('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'), true, 'Safari am Mac');
  assert.equal(browserHint('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', null, true), false, 'iPad');
  assert.equal(browserHint('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'), false, 'iPhone');
});
