// Prompt 282: Sichtprüfung und Detailstufen der echten Welt (Bäume, Gelände, Umgebung), Grenzen je Gerät.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { rw, rwApply, rwMesh, rwModelMesh, rwModelMeshes, rwBoxSeen, rwRectDist, RW_LOD } from '../src/realworld.js';
import { i3sPlanes } from '../src/rwmesh.js';
import { mPersp, mLookAt, mMul } from '../src/math.js';
import { devApply, devAdapt, DEV_LEVELS } from '../src/device.js';

const f = n => readFileSync(new URL('../realworld/monschau.' + n, import.meta.url)), meta = JSON.parse(f('json')), q = inflateSync(f('dgm'));
const un = n => { const b = inflateSync(f(n)); return new Int16Array(b.buffer, b.byteOffset, b.byteLength/2); };
rwApply({ meta, q: new Uint16Array(q.buffer, q.byteOffset, q.byteLength/2), b16: un('bld'), t16: un('trees') });

test('Sichtprüfung: Quader vor der Kamera sichtbar, dahinter nicht; Abstand zum Rechteck', () => {
  const P = i3sPlanes(mMul(mPersp(1.2, 16/9, 0.1, 9000), mLookAt([0, 10, 0], [0, 10, -100])));   // Blick nach -z
  assert.equal(rwBoxSeen(P, [-50, 0, -600], [50, 50, -500]), true, 'vorn');
  assert.equal(rwBoxSeen(P, [-50, 0, 500], [50, 50, 600]), false, 'hinten');
  assert.equal(rwBoxSeen(P, [-1000, 0, -1000], [1000, 50, 1000]), true, 'Kamera darin');
  assert.equal(rwRectDist(0, 0, 0, 0, 500), 0);
  assert.equal(rwRectDist(800, 0, 0, 0, 500), 300);
  assert.equal(Math.round(rwRectDist(800, 900, 0, 0, 500)), 500);
});

test('Ferne Bäume: 8 Dreiecke je Baum, Stücke decken alle Bäume ab, Gebäude vorn', () => {
  const r = rwModelMeshes(rw.main), n = rw.main.trees.length, full = rwModelMesh(rw.main);
  assert.equal(r.full.length, full.length, 'volle Stufe wie bisher, nur anders sortiert');
  assert.equal(r.low.length/30, n*8, 'ferne Bäume');
  assert.ok(r.nb > 0 && r.nb < r.full.length/10);
  let fv = 0, lv = 0;
  for (const c of r.chunks) {
    fv += c.f1 - c.f0; lv += c.l1 - c.l0;
    for (let v = c.f0; v < c.f1; v += 7) { const x = r.full[v*10], z = r.full[v*10 + 2]; assert.ok(x > c.x0 - 6 && x < c.x0 + RW_LOD.chunk + 6 && z > c.z0 - 6 && z < c.z0 + RW_LOD.chunk + 6, 'Baum im Stück'); }
  }
  assert.equal(fv, r.full.length/10 - r.nb, 'alle vollen Bäume in Stücken');
  assert.equal(lv, r.low.length/10, 'alle fernen Bäume in Stücken');
  for (let v = 0; v < r.low.length/10; v++) { const a = r.low[v*10 + 9]; assert.ok(Math.abs(a - 0.08) < 1e-6 || Math.abs(a - 0.09) < 1e-6, 'Alpha wie Krone (Luftbild, Wind)'); }
});

test('Gelände: grobe Stufe mit Schürze, feine Blöcke decken alles ab', () => {
  const m = rwMesh(2, 1500), k = Math.round(Math.sqrt(m.v.length/10));
  assert.ok(m.idx2.length < m.idx.length*0.35, 'grob etwa ein Viertel: ' + m.idx2.length/m.idx.length);
  const nv = k*k + m.skirt.length/10;
  assert.ok(m.idx2.every(i => i < nv), 'Nummern gültig, Schürze hinten');
  for (let o = 0; o < m.skirt.length; o += 10) assert.ok(m.skirt[o + 1] < 1e4);
  let sum = 0, prev = 0;
  for (const p of m.parts) { assert.equal(p.a, prev, 'Blöcke lückenlos hintereinander'); prev = p.a + p.n; sum += p.n; }
  assert.equal(sum, m.idx.length);
  assert.ok(m.parts.length >= 16, 'Blöcke: ' + m.parts.length);
});

test('Detailstufen je Gerät, im Sparmodus auf 60 %', () => {
  devApply({ coarse: true, mem: 0, cores: 8, gpu: 'Adreno' });
  assert.deepEqual({ tree: RW_LOD.tree, treeFar: RW_LOD.treeFar, ground: RW_LOD.ground }, DEV_LEVELS[0].lod);
  devAdapt(true);
  assert.equal(RW_LOD.tree, Math.round(DEV_LEVELS[0].lod.tree*0.6));
  devAdapt(false);
  assert.equal(RW_LOD.treeFar, DEV_LEVELS[0].lod.treeFar);
  for (let i = 1; i < DEV_LEVELS.length; i++) for (const k of ['tree', 'treeFar', 'ground']) assert.ok(DEV_LEVELS[i].lod[k] >= DEV_LEVELS[i - 1].lod[k]);
  devApply({ coarse: false, mem: 0, cores: 16, gpu: 'Intel(R) UHD Graphics 620' });
});
