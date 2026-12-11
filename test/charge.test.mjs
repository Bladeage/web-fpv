// Wirkmittel im Taktischen Flug (Prompt 196): Ladung unter der Drohne, Zündung im Ziel, Treffer, neue Drohne mit vollem Akku.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cfg, game } from '../src/state.js';
import { buildWorld } from '../src/world.js';
import { STEP, step, respawn, respawnDrone, PHYS, hoverThrottle } from '../src/physics.js';
import { setScenario, scenLabel, chargeOn, chargeDue, chargeNext, chargeDrones, booms, CHARGE, chargeLeft } from '../src/scenario.js';
import { osdLines } from '../src/osd.js';
import { solidH } from '../src/realworld.js';
import { vehicles, VEH_HALF } from '../src/vehicles.js';

buildWorld();
after(() => { cfg.flight = 'course'; setScenario('gates'); });

test('Ladung fest im Taktischen Flug in der Jagd (nicht Lernen, nicht im Parcours); macht die Drohne schwerer', () => {
  cfg.flight = 'course'; cfg.diff = 'mid'; setScenario('hunt2'); respawn();
  assert.equal(chargeOn(), false); assert.equal(game.payload, 0);
  cfg.flight = 'tactical'; cfg.diff = 'easy'; respawn(); assert.equal(chargeOn(), false, 'Lernen: Ballons statt Ladung');
  assert.equal(game.tries, 2, 'zweiter Neustart derselben Mission: Versuch 2');
  cfg.diff = 'mid'; setScenario('hunt2'); respawn();
  assert.equal(chargeOn(), true); assert.ok(Math.abs(game.payload - CHARGE.mass*PHYS.mass) < 1e-9);
  assert.equal(game.tries, 1, 'Versuch 1');
});

test('Landung auf dem Ziel: Zündung, Treffer, Explosion, Drohne verbraucht; danach neue Drohne mit vollem Akku', () => {
  cfg.flight = 'tactical'; cfg.diff = 'mid'; cfg.dmg = 'off'; cfg.mode = 'angle'; setScenario('hunt2'); respawn();
  const v = vehicles.find(x => x.kind === 'parked'), s = game.sim;
  s.p = [v.x, 2.2, v.z]; s.v = [0, -2, 0]; s.w = [0, 0, 0]; s.q = [0, 0, 0, 1]; game.throttle = 0; s.mah = 500; s.armed = true;   // war schon über 10 m; Start unter dem Dach des Parkhauses (eine Berührung zündet seit Prompt 249)
  const c0 = game.crashes;
  for (let i = 0; i < 3/STEP && game.state === 'fly'; i++) step(STEP);
  assert.equal(game.state, 'crashed'); assert.ok(/^Sprengladung im Ziel/.test(s.crashMsg), s.crashMsg);
  assert.equal(game.crashes, c0, 'Treffer zählt nicht als Absturz');
  assert.ok(/TREFFER 1\//.test(scenLabel()), scenLabel()); assert.equal(booms.length, 1, 'Explosion am Ziel');
  { const b = booms[0], c = [v.x, (v.y || 0) + VEH_HALF[1], v.z], dist = q => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]);   // Prompt 283
    assert.equal(b.obj && b.obj.ref, v, 'getroffenes Fahrzeug gemerkt'); assert.equal(v.boomT, b.t, 'Fahrzeug ab der Zündung zerstört');
    assert.ok(b.t >= b.h && b.t - b.h <= 300, 'erst fliegt die Drohne ins Ziel (höchstens 0,3 s), dann zündet sie');
    assert.ok(dist(b.p) < dist(b.from), 'Einschlag im Fahrzeug, nicht davor'); }
  assert.equal(chargeDue(s.crashT + 500), false, 'erst nach der Pause');
  assert.equal(chargeDue(s.crashT + CHARGE.delay*1000 + 10), true);
  game.state = 'fly'; respawnDrone(true); chargeNext();
  assert.equal(chargeDrones(), 2); assert.equal(game.tries, 2, 'neue Drohne ist Versuch 2');
  assert.ok(game.payload > 0, 'neue Ladung'); assert.equal(game.sim.mah, 0, 'voller Akku');
  assert.ok(Math.hypot(game.sim.p[0] - game.home[0], game.sim.p[2] - game.home[1]) < 0.5, 'am Startplatz');
  assert.ok(/TREFFER 1\//.test(scenLabel()), 'Treffer bleiben');
});

test('Prompt 226: scharf erst ab 10 m über Grund; vorher kein Ziel, keine Zündung, keine neue Drohne', () => {
  cfg.flight = 'tactical'; cfg.diff = 'mid'; cfg.dmg = 'real'; setScenario('hunt2'); respawn();
  const s = game.sim, v = vehicles.find(x => x.kind === 'parked');
  s.p = [v.x, 3, v.z]; s.v = [0, -2, 0]; s.q = [0, 0, 0, 1]; game.throttle = 0;
  for (let i = 0; i < 0.5/STEP && game.state === 'fly'; i++) step(STEP);
  assert.ok(!s.armed && /TREFFER 0\//.test(scenLabel()), 'unter 10 m: Ziel zählt nicht');
  respawn(); const t = game.sim; t.p = [game.home[0] + 5, 12, game.home[1] + 5]; t.v = [0, 0, 0]; t.q = [0, 0, 0, 1];
  step(STEP); assert.equal(t.armed, true, 'über 10 m: scharf');
  respawn(); const u = game.sim; u.p = [game.home[0] + 5, 8, game.home[1] + 5]; u.v = [0, -25, 0]; u.q = [0, 0, 0, 1]; game.throttle = 0;
  for (let i = 0; i < 3/STEP && game.state === 'fly'; i++) step(STEP);
  assert.equal(game.state, 'crashed'); assert.ok(!u.armed);
  assert.equal(chargeDue(u.crashT + CHARGE.delay*1000 + 10), false, 'nicht scharf: keine neue Drohne von selbst');
  cfg.dmg = 'off';
});

test('Absturz ohne Ziel zündet auch (kein Treffer), danach neue Drohne', () => {
  cfg.flight = 'tactical'; cfg.dmg = 'real'; setScenario('hunt2'); respawn();
  const s = game.sim; s.p = [game.home[0] + 5, 20, game.home[1] + 5]; s.v = [0, -25, 0]; s.q = [0, 0, 0, 1]; game.throttle = 0; s.armed = true;
  for (let i = 0; i < 3/STEP && game.state === 'fly'; i++) step(STEP);
  assert.equal(game.state, 'crashed'); assert.ok(/TREFFER 0\//.test(scenLabel()));
  assert.equal(chargeDue(s.crashT + CHARGE.delay*1000 + 10), true);
  cfg.dmg = 'off';
});

test('Mission erfüllt: nach dem Ziel steht alles still, Neustart beginnt mit Versuch 1', async () => {
  const { missionEnd, MISSION } = await import('../src/scenario.js');
  cfg.flight = 'course'; cfg.huntX = 1; setScenario('hunt2'); respawn(); respawn();
  assert.equal(game.tries, 2);
  const v = vehicles.find(x => x.kind === 'parked'), s = game.sim; cfg.dmg = 'off';
  s.p = [v.x, 3, v.z]; s.v = [0, -2, 0]; s.q = [0, 0, 0, 1]; game.throttle = 0;
  for (let i = 0; i < 3/STEP && !/ZIEL/.test(scenLabel()); i++) step(STEP);
  assert.equal(scenLabel(), 'ZIEL');
  const t = performance.now();
  assert.equal(missionEnd(t), false); assert.equal(missionEnd(t + 1000), false); assert.equal(missionEnd(t + MISSION.hold*1000 + 10), true);
  assert.equal(game.state, 'done');
  respawn(); assert.equal(game.tries, 1, 'neue Mission'); assert.equal(game.state, 'fly');
  cfg.huntX = 5;
});

test('OSD zeigt den Zustand der Ladung: erst SCHARF IN x M, dann LADUNG SCHARF; ohne Ladung nichts (Prompt 232)', () => {
  const bc = c => osdLines({}, { lq: 100, mode: 'angle', label: '', vpack: 16, cell: 4, amp: 1, mah: 0, cap: 1300, flyT: 0, kmh: 0, alt: 0, homeD: 0, thr: 0, pitchDeg: 0, rollDeg: 0, charge: c }).bc.map(l => l.t);
  cfg.flight = 'tactical'; cfg.diff = 'mid'; setScenario('hunt2'); respawn();
  const s = game.sim, g = solidH(s.p[0], s.p[2]) + PHYS.foot;
  s.p[1] = g + 4; s.armed = false;
  assert.ok(Math.abs(chargeLeft() - 6) < 0.01, 'noch 6 m: ' + chargeLeft());
  assert.ok(bc(chargeLeft()).includes('SCHARF IN 6M'));
  s.armed = true; assert.equal(chargeLeft(), 0); assert.ok(bc(0).includes('LADUNG SCHARF'));
  cfg.flight = 'course'; respawn(); assert.equal(chargeLeft(), null); assert.ok(!bc(null).some(t => /SCHARF/.test(t)));
});

test('Scharfe Ladung und Aufprall auf den Boden: zündet auch ohne Schadensmodell, danach kommt die nächste Drohne (Prompt 249)', () => {
  cfg.flight = 'tactical'; cfg.diff = 'mid'; cfg.dmg = 'off'; cfg.mode = 'angle'; setScenario('hunt2'); respawn();
  const s = game.sim, n0 = booms.length;
  for (let i = 0; i < 1/STEP; i++) step(STEP);
  assert.equal(game.state, 'fly', 'am Boden mit nicht scharfer Ladung passiert nichts');
  s.p = [game.home[0] + 30, 12 + solidH(game.home[0] + 30, game.home[1]), game.home[1]]; s.v = [0, 0, 0]; s.grounded = false; s.touch = false; game.throttle = 0;
  for (let i = 0; i < 6/STEP && game.state === 'fly'; i++) step(STEP);
  assert.equal(s.armed, true, 'über 10 m scharf geworden'); assert.equal(game.state, 'crashed'); assert.equal(s.crashMsg, 'Aufprall');
  assert.equal(chargeDue(s.crashT + CHARGE.delay*1000 + 10), true, 'die nächste Drohne kommt von selbst');
  assert.equal(booms.length, n0, 'die Explosion setzt die Bildschleife (main.js chargeStep)');
});
