// Prompt 283: Einschlag mit Sprengladung. Drohne fliegt ins Ziel, kleiner Feuerball wächst, Rauch steigt, Trümmer und Wrack.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLAST, blastParticles, blastDebris, wreckParticles } from '../src/blast.js';

const flat = () => 0, B = { p: [0, 1, 0], seed: 1234, low: true };
const fire = t => blastParticles(B, t, flat).filter(q => q[8] === 1 && q[3] > 0.2);   // Feuerball ohne Funken
const smoke = t => blastParticles(B, t, flat).filter(q => q[8] === 0);
const size = qs => Math.max(...qs.map(q => Math.hypot(q[0], q[1] - 1, q[2]) + q[3]));

test('Feuerball beginnt klein und wächst, dann ist er aus', () => {
  const s0 = size(fire(0.1)), s1 = size(fire(0.4)), s2 = size(fire(BLAST.grow));
  assert.ok(s0 < 1.5, 'klein am Anfang: ' + s0.toFixed(2));
  assert.ok(s1 > s0 && s2 > s1 && s2 > 3, `wächst: ${s0.toFixed(2)} ${s1.toFixed(2)} ${s2.toFixed(2)}`);
  assert.equal(fire(BLAST.fire + 0.1).length, 0, 'nach fire Sekunden aus');
  assert.equal(blastParticles(B, -0.1, flat).length, 0, 'vor der Zündung nichts');
});

test('Rauch steigt, wächst und vergeht', () => {
  const hi = qs => Math.max(...qs.map(q => q[1])), r = qs => Math.max(...qs.map(q => q[3]));
  const a = smoke(1), b = smoke(4);
  assert.ok(a.length > 5 && b.length > 5);
  assert.ok(hi(b) > hi(a) + 3 && r(b) > r(a), 'höher und größer');
  assert.ok(hi(b) < 25, 'bleibt in Sichtweite der Kamera');
  assert.equal(smoke(BLAST.smoke + 1).length, 0, 'vergeht');
  assert.ok(smoke(0.3).some(q => q[1] < 3 && q[3] > 1), 'Staubring nah am Boden');
});

test('Trümmer: Drohne in 6 Teilen, Objekt in 8 Brocken, landen und bleiben über dem Boden', () => {
  assert.equal(blastDebris(B, 0.5, flat, 1, false).length, 6);
  assert.equal(blastDebris(B, 0.5, flat, 1, true).length, 14);
  for (const d of blastDebris(B, 5, () => 0.4, 1, true)) assert.ok(d.p[1] >= 0.4 + d.h[1] - 1e-9, 'liegt auf dem Boden');
  const a = blastDebris(B, 5, flat, 1, true), b = blastDebris(B, 8, flat, 1, true);
  assert.deepEqual(a.map(d => d.p), b.map(d => d.p), 'liegen still');
  assert.ok(blastDebris(B, 0.05, flat)[0].glow > 0 && blastDebris(B, 3, flat).every(d => d.glow === 0), 'glühen nur am Anfang');
  assert.equal(blastDebris(B, BLAST.debris + 1, flat).length, 0);
});

test('Wrack: brennt eine Weile, Rauchsäule steigt, danach nichts mehr', () => {
  const w = t => wreckParticles([0, 1.2, 0], t, 7);
  assert.ok(w(3).some(q => q[8] === 1) && w(3).some(q => q[8] === 0 && q[1] > 4), 'Feuer und Rauchsäule');
  assert.ok(!w(BLAST.wreckFire + 1).some(q => q[8] === 1), 'Feuer aus');
  assert.equal(w(BLAST.wreck + 1).length, 0);
});

test('gleiche Explosion, gleiches Bild', () => {
  assert.deepEqual(blastParticles(B, 0.7, flat), blastParticles(B, 0.7, flat));
});
