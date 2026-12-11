// Prompt 280 und 283: Explosion von außen (Kamera), Nadelbäume und Mischwald, Stamm reicht in die Krone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { booms, boomView, boomCamEye, boomCamPath, boomCamDir, BOOM_CAM, CHARGE } from '../src/scenario.js';
import { treeConifer, coniferShare, rwTileModels, rwModelMesh } from '../src/realworld.js';
import { woodTrees, rwPack } from '../src/rwload.js';

test('Explosionskamera: zeigt die jüngste Explosion ab dem Treffer bis zur nächsten Drohne, gleitet zurück und hoch', () => {
  booms.length = 0;
  assert.equal(boomView(1000), null);
  booms.push({ p: [10, 5, 20], h: 1000, t: 1100 });   // Treffer bei 1000, Zündung 0,1 s später (Drohne fliegt ins Ziel)
  assert.equal(boomView(1000), booms[0], 'ab dem Treffer');
  assert.equal(boomView(1000 + CHARGE.delay*1000 - 10), booms[0]);
  assert.equal(boomView(1000 + CHARGE.delay*1000 + 10), null, 'danach wieder die normale Kamera');
  assert.ok(CHARGE.fx <= CHARGE.delay, 'die Kamera zeigt die Explosion, bis die nächste Drohne startet');
  const d = [1, 0, 0], p = [10, 5, 20], from = [5, 6, 20];
  const e0 = boomCamPath(from, p, d, 0), e1 = boomCamPath(from, p, d, BOOM_CAM.ease), e2 = boomCamPath(from, p, d, BOOM_CAM.ease + 2);
  assert.deepEqual(e0, from, 'beginnt dort, wo das Bild vor dem Treffer war');
  assert.ok(Math.abs(e1[0] - 10 - BOOM_CAM.d1) < 1e-9 && Math.abs(e1[1] - 5 - BOOM_CAM.h1) < 1e-9, 'nach ease: d1 zurück, h1 hoch');
  assert.ok(e2[0] > e1[0], 'danach langsam weiter zurück');
  const mid = boomCamPath(from, p, d, BOOM_CAM.ease/2);
  assert.ok(mid[0] > from[0] && mid[0] < e1[0], 'gleitet, springt nicht');
  assert.ok(boomCamEye([0, 0, 0], d, 5, () => 30)[1] >= 30 + BOOM_CAM.clear, 'nie im Gelände');
  assert.ok(boomCamPath([0, 31, 0], [0, 0, 0], d, 0.3, () => 30)[1] >= 30.3, 'auch auf dem Weg nicht');
  booms.length = 0;
});

test('Explosionskamera: Seite der Anflugrichtung, bei verdeckter Sicht gedreht', () => {
  const p = [0, 0, 0], from = [0, 3, -8];
  const a = boomCamDir(p, from);
  assert.ok(Math.abs(a[2] + 1) < 1e-9 && Math.abs(a[0]) < 1e-9, 'von dort, woher die Drohne kam: ' + a);
  const wall = (e) => e[2] < -2;   // Gebäude auf der Anflugseite
  const b = boomCamDir(p, from, wall);
  assert.ok(b[2] > -0.5 && Math.abs(Math.hypot(b[0], b[2]) - 1) < 1e-9, 'um den Punkt gedreht: ' + b);
  assert.deepEqual(boomCamDir(p, [0, 9, 0]).map(v => Math.round(v)), [0, 0, 1], 'Drohne genau darüber: feste Richtung');
});

test('Mischwald: reine und gemischte Bestände, insgesamt etwa halb Nadel, Daten gehen vor', () => {
  let pure0 = 0, pure1 = 0, con = 0, n = 0;
  for (let z = 0; z < 8000; z += 23) for (let x = 0; x < 8000; x += 23) {
    const m = coniferShare(x, z); if (m === 0) pure0++; if (m === 1) pure1++;
    if (treeConifer(x, z)) con++; n++;
  }
  assert.ok(pure0/n > 0.1 && pure1/n > 0.1, `reine Bestände: Laub ${(pure0/n).toFixed(2)}, Nadel ${(pure1/n).toFixed(2)}`);
  assert.ok(Math.abs(con/n - 0.5) < 0.1, 'Anteil Nadel ' + (con/n).toFixed(2));
  assert.equal(treeConifer(5, 5, 1), false); assert.equal(treeConifer(5, 5, 2), true);
  assert.equal(treeConifer(123.4, 567.8), treeConifer(123.4, 567.8), 'gleicher Ort, gleiche Art');
});

test('Waldart aus OpenStreetMap (leaf_type) und Laubbäume in Parks und Straßen landen in t16', () => {
  const sq = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const w = [Object.assign(sq(-400, -400, -100, -100), { leaf: 2 })];
  w.parks = [sq(100, 100, 300, 300)]; w.points = [[0, 0]]; w.water = [];
  const t = woodTrees(w, 1000);
  assert.ok(t.filter(q => q[0] < -50).every(q => q[4] === 2), 'Nadelwald aus den Daten');
  assert.ok(t.filter(q => q[0] > -50).every(q => q[4] === 1) && t.some(q => q[0] > 50), 'Park und einzelner Baum: Laub');
  const dgm = { w: 64, h: 64, data: new Float32Array(4096).fill(50) }, a = { bbox: [500000, 5300000, 501000, 5301000], crs: 'EPSG:25832', startNear: [500500, 5300500], name: 't', place: '', attribution: '' };
  const p = rwPack(a, dgm, null, { roof: [], wall: [], roofId: [], wallId: [], info: [] }, null, w), k = t.findIndex(q => q[4] === 2);
  assert.equal(Math.floor(p.t16[k*4 + 3]/1000), 2, 'Art steckt im Kronenradius');
  assert.ok(p.t16[k*4 + 3] % 1000 <= 50, 'Radius bleibt in dm');
});

test('Bäume: Stamm reicht in die Krone, Nadelbaum schlanker', () => {
  const t16 = new Int16Array([0, 0, 200, 50 + 1000, 300, 0, 200, 50 + 2000]);   // Laub und Nadel, je 20 m hoch, Radius 5 m
  const S = rwTileModels(new Int16Array(0), t16, { roofTris: 0, wallTris: 0, buildings: 0 }, 0, 0, 0, () => 0);
  assert.equal(S.trees.length, 2);
  const [lb, nb] = S.trees;
  assert.equal(lb.k, 0); assert.equal(nb.k, 1);
  assert.ok(nb.r < lb.r && nb.boxes[1].h[0] < lb.boxes[1].h[0], 'Nadelbaum schmaler');
  const v = rwModelMesh({ tris: new Float32Array(0), nr: 0, bldId: null, bldInfo: null, trees: S.trees }), n = v.length/10;
  for (const tr of S.trees) {
    let top = -1e9, low = 1e9;
    for (let i = 0; i < n; i++) {
      if (Math.abs(v[i*10] - tr.x) > 6) continue;
      const a = v[i*10 + 9], y = v[i*10 + 1];
      if (a === 1) top = Math.max(top, y); else if (a > 0.07 && a < 0.1) low = Math.min(low, y);
    }
    assert.ok(top > low + 0.5, `Stamm bis ${top.toFixed(1)} m, Krone ab ${low.toFixed(1)} m`);
  }
  assert.equal(n, 2*56*3, 'je Baum 56 Dreiecke, auch der Nadelbaum');
});

test('Oberflächenmodell: Bäume an Gebäuden sind Laubbäume, im Wald bleibt die Art offen', async () => {
  const { findTrees } = await import('../src/rwload.js');
  const n = 200, bbox = [0, 0, 400, 400], dgm = new Float32Array(n*n), dom = new Float32Array(n*n);
  const crown = (ci, cj, h, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i*i + j*j <= r*r) { const k = (cj + j)*n + ci + i; dom[k] = Math.max(dom[k], h - (i*i + j*j)*0.4); } };
  crown(30, 30, 14, 3); crown(150, 150, 14, 3);   // Baum bei (60, 340) und (300, 100) in Ost/Nord
  const roof = [[70, 320], [80, 320], [80, 330]];   // Haus 20 m neben dem ersten Baum
  const t = findTrees(dgm, dom, roof, n, bbox);
  assert.equal(t.length, 2);
  assert.deepEqual(t.map(q => q[4]).sort(), [0, 1], 'einer am Haus (Laub), einer frei: ' + JSON.stringify(t));
  assert.equal(t.find(q => q[0] < 0)[4], 1, 'der Baum am Haus');
});
