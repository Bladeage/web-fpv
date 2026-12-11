// Demo-Flug (Prompt 284/285): Autopilot mit der echten Flugphysik, Übernahme durch Eingabe, Rückgabe nach 30 s, Neustart.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cfg, game, inp } from '../src/state.js';
import { buildWorld } from '../src/world.js';
import { STEP, step, respawn } from '../src/physics.js';
import { setScenario } from '../src/scenario.js';
import { solidH } from '../src/realworld.js';
import { demo, DEMO, demoStart, demoStop, demoTick, demoPoke, demoWord, demoPadMoved, demoBase, demoSee, demoWp, demoGoal, DEMO_CAM, demoView, demoCamTick, demoCamSees, demoRouteAt } from '../src/demo.js';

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

test('Demo fliegt auf der Spielkarte 120 s ohne Absturz, hoch über dem Boden und zügig', () => {
  for (const s of [1, 2]) {
    start(s);
    let crashes = 0, minAgl = 1e9, maxV = 0, last = 'fly';
    for (let f = 0; f < 120*60; f++) {
      frame();
      if (game.state === 'crashed' && last === 'fly') crashes++;
      last = game.state;
      const p = game.sim.p;
      if (f > 1500) minAgl = Math.min(minAgl, p[1] - solidH(p[0], p[2]));
      maxV = Math.max(maxV, Math.hypot(game.sim.v[0], game.sim.v[2]));
    }
    assert.equal(crashes, 0, 'Seed ' + s);
    assert.ok(minAgl > 30, 'Seed ' + s + ': tiefster Abstand ' + minAgl.toFixed(1) + ' m');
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

test('Eingabe übernimmt sofort mit den eigenen Einstellungen; nach 30 s echter Zeit fliegt die Demo weiter', () => {
  cfg.cam = 'fpv'; cfg.mode = 'acro'; cfg.trail = true; cfg.infBat = false; cfg.fc = 'bf'; start(4);
  for (let f = 0; f < 600; f++) frame();
  demoPoke(now);
  assert.equal(demo.user, true);
  assert.deepEqual([cfg.cam, cfg.mode, cfg.trail, cfg.infBat], ['fpv', 'acro', true, false], 'Kamera, Flugmodus, Spur, Akku des Nutzers zurück');
  assert.equal(cfg.fc, 'own', 'Regler bleibt in der Luft der eigene');
  cfg.mode = 'angle';   // der Nutzer wechselt im Flug auf Angle
  inp.pitch = 0.3;
  assert.equal(demoTick(1/60, null, now + 1000), false, 'Demo stellt die Knüppel nicht');
  assert.equal(inp.pitch, 0.3);
  // Wenige Bilder je Sekunde: dt bleibt klein, die Uhr zählt trotzdem echte Zeit
  assert.equal(demoTick(0.1, null, now + (DEMO.idle - 1)*1000), false);
  assert.equal(demoTick(0.1, null, now + (DEMO.idle + 0.1)*1000), true);
  assert.equal(demo.user, false);
  assert.deepEqual([cfg.cam, cfg.mode, cfg.trail], ['chase', 'angle', false]);
  assert.equal(demo.saved.mode, 'angle', 'seine Wahl gilt beim nächsten Eingreifen');
  demoPoke(now + 40000);
  demoStop();
  assert.deepEqual([cfg.cam, cfg.mode, cfg.fc], ['fpv', 'angle', 'bf'], 'nach dem Ausschalten wieder sein Regler');
  cfg.fc = 'own';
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

test('Weit außerhalb der Karte (Mensch ist weggeflogen): die Demo fliegt zurück, statt endlos zu steigen', () => {
  start(7);
  const s = game.sim; s.p = [0, 60, -900]; s.v = [0, 0, 0];
  demoTick(1/60, null, now);   // neue Route ab hier: nichts liegt in Reichweite
  demo.wps = []; demo.i = 0;
  demoStart(s.p, [0, 0, -1]);
  for (let f = 0; f < 90*60; f++) frame();
  assert.equal(game.state, 'fly');
  assert.ok(Math.abs(game.sim.p[2]) < 300, 'zurück bei z = ' + game.sim.p[2].toFixed(0));
  assert.ok(game.sim.p[1] < 200, 'nicht endlos gestiegen: ' + game.sim.p[1].toFixed(0) + ' m');
  demoStop();
});

// Künstliche Welt für die Routenwahl (Prompt 287): flach und frei, 3 x 3 km; ein See bei x > 600, ein Ort um (-700, 700)
const flatW = (see) => ({ groundH: () => 0, wet: (x) => x > 600, free: (p, r) => p[1] > r, inside: (x, z) => Math.abs(x) < 1500 && Math.abs(z) < 1500,
  home: [0, 0], far: DEMO.goal, see });
const townSee = (x, z) => (Math.hypot(x + 700, z - 700) < 250 ? 1.4 : 0);

test('demoSee: leeres Feld 0, Wasser und Häuser zählen, gemischt am meisten', () => {
  const W = flatW(null);
  assert.equal(demoSee(W, 0, 0, { b: 0, t: 0 }), 0);
  const wet = demoSee(W, 900, 0, { b: 0, t: 0 }), town = demoSee(W, 0, 0, { b: 1, t: 0.5 }), both = demoSee(W, 900, 0, { b: 1, t: 0.5 });
  assert.ok(wet > 0.5 && town > 0.9, 'Wasser ' + wet.toFixed(2) + ', Ort ' + town.toFixed(2));
  assert.ok(both > town && both > wet);
  // Höhenunterschied: Hang mit 40 m auf 128 m zählt voll
  const hill = { ...W, groundH: (x) => x*40/128 };
  assert.ok(demoSee(hill, 0, -3000, { b: 0, t: 0 }) > 0.45);
});

test('Route meidet leeres Gelände: mehr Wegpunkte mit etwas zu sehen als ohne Bewertung', () => {
  let withSee = 0, without = 0;
  for (const s of [1, 2, 3, 4]) {
    for (const use of [true, false]) {
      seed = s; demo.rnd = rnd; demo.seen.clear(); demo.goal = null;
      const real = (x, z) => townSee(x, z) + (x > 600 ? 0.8 : 0);   // Ort und See
      const W = flatW(use ? real : () => 0);
      let a = [0, 60, 0], dir = [0, 0, -1], n = 0;   // Start weg vom Ort, Blick nach Norden (-z)
      for (let k = 0; k < 40; k++) {
        if (!demo.goal || Math.hypot(demo.goal[0] - a[0], demo.goal[1] - a[2]) < DEMO.goalNear) demo.goal = use ? demoGoal(W, a) : null;
        const b = demoWp(W, a, dir), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
        dir = [(b[0] - a[0])/l, 0, (b[2] - a[2])/l];
        const c = Math.floor(b[0]/100)*100003 + Math.floor(b[2]/100); demo.seen.set(c, (demo.seen.get(c) || 0) + 1);
        if (real(b[0], b[2]) > 0.4) n++;
        a = b;
      }
      if (use) withSee += n; else without += n;
    }
  }
  assert.ok(withSee > without*1.7, 'mit Bewertung ' + withSee + ', ohne ' + without + ' von 160 Wegpunkten');
  assert.ok(withSee > 80, 'mehr als die Hälfte über Ort oder See: ' + withSee);
});

test('Fernes Ziel: die lohnendste, noch nicht besuchte Gegend in Reichweite; lohnt nichts, kein Ziel', () => {
  seed = 5; demo.rnd = rnd; demo.seen.clear();
  const W = flatW(townSee), g = demoGoal(W, [-300, 60, 300]);
  assert.ok(g && Math.hypot(g[0] + 700, g[1] - 700) < 250, 'Ziel im Ort: ' + g);
  // Ort besucht (je Feld 3-mal): dann woanders hin
  for (let x = -1000; x <= -400; x += 100) for (let z = 400; z <= 1000; z += 100) demo.seen.set(Math.floor(x/100)*100003 + Math.floor(z/100), 3);
  assert.equal(demoGoal(W, [-300, 60, 300]), null, 'besuchter Ort lohnt nicht mehr, sonst nichts: kein Ziel');
  const g2 = demoGoal(flatW((x, z) => townSee(x, z) + (x > 600 ? 0.8 : 0)), [-300, 60, 300]);
  assert.ok(g2 && g2[0] > 600, 'mit See: dorthin ' + g2);
  demo.seen.clear();
});

test('Kameraregie: wechselt alle 8 bis 14 s, nie zweimal dieselbe, Kamera über dem Boden und mit Blick auf die Drohne', () => {
  cfg.cam = 'fpv'; start(8);
  const shots = []; let last = null, low = 0, hidden = 0, n = 0;
  for (let f = 0; f < 180*60; f++) {
    frame();
    const C = demo.cam;
    if (C && C !== last) { if (last) shots.push([last.kind, last.t]); last = C; }
    const v = demoView();
    if (v && f % 30 === 0) {
      n++;
      if (v.eye[1] < solidH(v.eye[0], v.eye[2]) + DEMO_CAM.ground - 0.1) low++;
      if (!demoCamSees(demo.W, v.eye, game.sim.p)) hidden++;
    }
    if (C && f % 60 === 0) assert.equal(cfg.cam, C.kind === 'fpv' ? 'fpv' : 'chase', 'Drohnenkamera und Verfolger über cfg.cam');
  }
  const kinds = new Set(shots.map(s => s[0]));
  assert.ok(shots.length >= 11, shots.length + ' Schnitte');
  assert.ok(kinds.size >= 5, 'Einstellungen: ' + [...kinds]);
  for (let i = 1; i < shots.length; i++) assert.notEqual(shots[i][0], shots[i - 1][0], 'nie zweimal dieselbe');
  assert.ok(shots.every(s => s[1] <= DEMO_CAM.shot[1] + 0.05), 'höchstens ' + DEMO_CAM.shot[1] + ' s');
  assert.equal(low, 0, 'Kamera nie unter dem Boden');
  assert.ok(hidden <= n*0.05, 'Drohne verdeckt in ' + hidden + ' von ' + n + ' Proben');
  demoPoke(now);
  assert.equal(cfg.cam, 'fpv', 'Eingreifen: eigene Kamera');
  assert.equal(demoView(), null, 'keine Regie, solange der Mensch steuert');
  demoStop();
});

test('Kameraregie: verdeckt eine Wand die Drohne, wird nach etwa 1 s geschnitten', () => {
  const W = flatW(() => 0);
  demo.wps = [[0, 60, -1000]]; demo.i = 0;
  const s = { p: [0, 60, 0], v: [0, 0, -8], q: [0, 0, 0, 1] };
  demo.cam = { kind: 'side', t: 0, dur: 14, side: 1, a: 0, hd: [0, 0, -1], fix: null, eye: null, look: null, fov: 60, hid: 0, chk: 0 };
  demoCamTick(1/60, s, W);
  const C = demo.cam;
  assert.ok(demoCamSees(W, C.eye, s.p));
  const wall = { ...W, free: (p, r) => p[1] > r && !(p[0] > 2 && p[0] < 4) };   // Wand zwischen Seitenkamera (x = 7) und Drohne
  let t = 0;
  while (demo.cam === C && t < 3) { demoCamTick(1/60, s, wall); t += 1/60; }
  assert.ok(demo.cam !== C && t > 0.9 && t < 1.7, 'geschnitten nach ' + t.toFixed(2) + ' s');
  assert.notEqual(demo.cam.kind, 'side');
  demo.cam = null;
});

test('Vorbeiflug: Punkt auf der geplanten Route, auch hinter einer Kurve', () => {
  demo.wps = [[0, 50, -40], [40, 50, -40]]; demo.i = 0;
  const a = demoRouteAt([0, 50, 0], 20);
  assert.deepEqual(a.q.map(Math.round), [0, 50, -20]);
  const b = demoRouteAt([0, 50, 0], 60);
  assert.deepEqual(b.q.map(Math.round), [20, 50, -40]);
  assert.deepEqual(b.h.map(Math.round), [1, 0, 0]);
  demo.wps = []; demo.i = 0;
});
