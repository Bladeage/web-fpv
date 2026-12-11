// Demo-Flug (Prompt 284/285): Autopilot mit der echten Flugphysik, Übernahme durch Eingabe, Rückgabe nach 30 s, Neustart.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cfg, game, inp } from '../src/state.js';
import { buildWorld } from '../src/world.js';
import { STEP, step, respawn } from '../src/physics.js';
import { setScenario } from '../src/scenario.js';
import { solidH } from '../src/realworld.js';
import { demo, DEMO, demoStart, demoStop, demoTick, demoPoke, demoWord, demoPadMoved, demoBase } from '../src/demo.js';

buildWorld();
const keep = { mode: cfg.mode, infBat: cfg.infBat, fc: cfg.fc, cam: cfg.cam, trail: cfg.trail, needArm: cfg.needArm, dmg: cfg.dmg };
after(() => { demoStop(); Object.assign(cfg, keep); cfg.flight = 'course'; setScenario('gates'); });

let seed = 1;
const rnd = () => { seed = (seed*16807) % 2147483647; return seed/2147483647; };
// Ein Bild mit 1/60 s: erst die Demo, dann vier Physikschritte (wie main.js). now: Uhr in ms.
let now = 0;
function frame() {
  now += 1000/60;
  demoTick(1/60, null, now);
  if (game.state === 'fly') for (let k = 0; k < 4; k++) { step(STEP); if (game.state !== 'fly') break; }
}
function start(s) {
  seed = s; demo.rnd = rnd; cfg.needArm = false; cfg.dmg = 'mild';
  setScenario('free'); respawn(); demoStart(game.sim.p, [0, 0, -1]);
}

test('Demo fliegt auf der Spielkarte 120 s ohne Absturz, mit Abstand zum Boden und zügig', () => {
  for (const s of [1, 2]) {
    start(s);
    let crashes = 0, minAgl = 1e9, maxV = 0, last = 'fly';
    for (let f = 0; f < 120*60; f++) {
      frame();
      if (game.state === 'crashed' && last === 'fly') crashes++;
      last = game.state;
      const p = game.sim.p;
      if (f > 600) minAgl = Math.min(minAgl, p[1] - solidH(p[0], p[2]));
      maxV = Math.max(maxV, Math.hypot(game.sim.v[0], game.sim.v[2]));
    }
    assert.equal(crashes, 0, 'Seed ' + s);
    assert.ok(minAgl > 5, 'Seed ' + s + ': tiefster Abstand ' + minAgl.toFixed(1) + ' m');
    assert.ok(maxV > 6 && maxV < 12, 'Seed ' + s + ': Tempo ' + maxV.toFixed(1) + ' m/s');
    assert.ok(demo.seen.size >= 5, 'Seed ' + s + ': nur ' + demo.seen.size + ' Felder besucht');
    demoStop();
  }
});

test('Demo setzt Angle, Akku unendlich, Verfolgerkamera, ohne Spur; Aus stellt die alten Werte her', () => {
  cfg.mode = 'acro'; cfg.infBat = false; cfg.cam = 'fpv'; cfg.trail = true;
  start(3);
  assert.deepEqual([cfg.mode, cfg.infBat, cfg.cam, cfg.trail], ['angle', true, 'chase', false]);
  assert.equal(game.cfgKeep.mode, 'acro', 'gespeichert werden die alten Werte');
  demoStop();
  assert.deepEqual([cfg.mode, cfg.infBat, cfg.cam, cfg.trail], ['acro', false, 'fpv', true]);
  assert.equal(game.cfgKeep, null);
});

test('Eingabe übernimmt sofort; nach 30 s echter Zeit ohne Eingabe fliegt die Demo weiter', () => {
  cfg.cam = 'fpv'; start(4);
  for (let f = 0; f < 600; f++) frame();
  demoPoke(now);
  assert.equal(demo.user, true);
  assert.equal(cfg.cam, 'fpv', 'Kamera des Nutzers zurück');
  inp.pitch = 0.3;
  assert.equal(demoTick(1/60, null, now + 1000), false, 'Demo stellt die Knüppel nicht');
  assert.equal(inp.pitch, 0.3);
  // Wenige Bilder je Sekunde: dt bleibt klein, die Uhr zählt trotzdem echte Zeit
  assert.equal(demoTick(0.1, null, now + (DEMO.idle - 1)*1000), false);
  assert.equal(demoTick(0.1, null, now + (DEMO.idle + 0.1)*1000), true);
  assert.equal(demo.user, false);
  assert.equal(cfg.cam, 'chase');
  demoStop();
});

test('Funke: kleine Ausschläge zählen nicht, große und neu gedrückte Tasten übernehmen', () => {
  const B = n => Array.from({ length: n }, () => ({ pressed: false }));
  const base = demoBase([0, 0, -1, 0], B(4));
  assert.equal(demoPadMoved([0.05, -0.1, -0.95, 0], B(4), base), false);
  assert.equal(demoPadMoved([0.3, 0, -1, 0], B(4), base), true);
  const b = B(4); b[2].pressed = true;
  assert.equal(demoPadMoved([0, 0, -1, 0], b, base), true);
  assert.equal(demoPadMoved([0.9, 0, 0, 0], B(4), null), false, 'ohne Ruhelage nichts');
  // Über demoTick: erstes Bild merkt die Ruhelage, Ausschlag übernimmt
  start(5);
  const pad = { connected: true, axes: [0, 0, -1, 0], buttons: B(4) };
  demoTick(1/60, pad, 0);
  assert.equal(demo.user, false);
  demoTick(1/60, { ...pad, axes: [0, 0.5, -1, 0] }, 20);
  assert.equal(demo.user, true);
  demoStop();
});

test('Geheimwort „demo“ Taste für Taste, ohne Groß/klein', () => {
  demo.last = '';
  assert.deepEqual(['x', 'd', 'e', 'm'].map(demoWord), [false, false, false, false]);
  assert.equal(demoWord('O'), true);
  assert.equal(demoWord('d'), false);
});

test('Nach einem Absturz: nach 3 s neu am letzten freien Wegpunkt, schwebend, Demo fliegt weiter', () => {
  start(6);
  for (let f = 0; f < 60*60 && !demo.safe; f++) frame();
  assert.ok(demo.safe, 'Wegpunkt erreicht');
  const at = demo.safe.slice();
  game.state = 'crashed'; game.sim.crashT = now;
  for (let f = 0; f < (DEMO.wait - 0.5)*60; f++) frame();
  assert.equal(game.state, 'crashed', 'erst warten');
  for (let f = 0; f < 60; f++) frame();
  assert.equal(game.state, 'fly');
  assert.ok(Math.hypot(game.sim.p[0] - at[0], game.sim.p[2] - at[2]) < 10, 'am letzten freien Punkt');
  for (let f = 0; f < 600; f++) frame();
  assert.equal(game.state, 'fly');
  assert.ok(Math.hypot(game.sim.v[0], game.sim.v[2]) > 4, 'fliegt weiter');
  demoStop();
});
