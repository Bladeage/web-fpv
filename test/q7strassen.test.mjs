// Etappe Q7: Straßen aus OpenStreetMap über Overpass (erfundene Antwort, ohne Netz).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { osmRoads, rwRoadsFetch } from '../src/rwroads.js';
import { RW_SOURCES } from '../src/rwload.js';
import { fromUtm } from '../src/geo.js';

test('Overpass: Wege werden Achsen mit Name, Breite und Lage relativ zur Gebietsmitte; Spiegel der Reihe nach', async () => {
  const bb = [500000, 5300000, 501000, 5301000], ll = (e, n) => { const [lat, lon] = fromUtm(e, n, 32); return { lat, lon }; };
  const j = { elements: [{ type: 'way', tags: { highway: 'primary', name: 'Hauptstraße' }, geometry: [ll(499900, 5300500), ll(501100, 5300500)] },
    { type: 'way', tags: { highway: 'service' }, geometry: [ll(500500, 5300500), ll(500500, 5300900)] }, { type: 'node' }] };
  const asked = [], net = { text: async u => { asked.push(u); if (asked.length === 1) throw new Error('Keine Verbindung'); return JSON.stringify(j); } };
  const r = { overpass: ['https://a/api/interpreter', 'https://b/api/interpreter'], zone: 32 }, out = await rwRoadsFetch(r, bb, net);
  assert.ok(asked[0].startsWith('https://a/') && asked[1].startsWith('https://b/') && /highway/.test(decodeURIComponent(asked[1])), 'zweiter Spiegel nach Fehler');
  assert.equal(out.length, 2);
  assert.deepEqual([out[0].name, out[0].w], ['Hauptstraße', 8]);
  const p = out[0].pts; assert.ok(Math.abs(p[0][0] + 500) < 0.2 && Math.abs(p[p.length - 1][0] - 500) < 0.2 && Math.abs(p[0][1]) < 0.2, 'auf das Gebiet geschnitten: ' + JSON.stringify(p));
  assert.equal(out[1].w, 3.5); assert.ok(Math.abs(out[1].pts[1][1] + 400) < 0.2, 'Norden ist minus z');
  await assert.rejects(osmRoads(r, bb, { text: async () => { throw new Error('Keine Verbindung'); } }), /Keine Verbindung/);
});

test('Quellen ohne ALKIS haben Straßen aus OpenStreetMap; Niedersachsen hat Landesdaten', () => {
  for (const id of ['welt', 'bb', 'be', 'ni', 'rp', 'mv', 'by', 'sn']) assert.ok(RW_SOURCES.find(s => s.id === id).roads.overpass.length === 3, id);
  assert.ok(RW_SOURCES.find(s => s.id === 'nrw').roads.url.includes('alkis'), 'NRW bleibt bei ALKIS');
  assert.equal(RW_SOURCES.find(s => s.id === 'ni').dlm.water, 'gew01_f.shp');
});

test('Prompt 229: Wald aus OpenStreetMap wird zu Bäumen, nur ohne DOM', async () => {
  const { osmWoods } = await import('../src/rwroads.js');
  const { woodTrees, rwPack } = await import('../src/rwload.js');
  const bb = [500000, 5300000, 501000, 5301000], ll = (e, n) => { const [lat, lon] = fromUtm(e, n, 32); return { lat, lon }; };
  const sq = (e0, n0, e1, n1) => [ll(e0, n0), ll(e1, n0), ll(e1, n1), ll(e0, n1), ll(e0, n0)];
  const j = { elements: [{ type: 'way', tags: { landuse: 'forest' }, geometry: sq(500000, 5300500, 500500, 5301000) },
    { type: 'relation', tags: { natural: 'wood' }, members: [{ role: 'outer', geometry: sq(500600, 5300000, 500800, 5300200) }, { role: 'inner', geometry: sq(500650, 5300050, 500700, 5300100) }] }] };
  const asked = [], w = await osmWoods({ overpass: ['https://o/api'] }, bb, 32, { text: async u => { asked.push(decodeURIComponent(u)); return JSON.stringify(j); } });
  assert.ok(/landuse=forest/.test(asked[0]) && /natural=wood/.test(asked[0]));
  assert.equal(w.length, 2, 'Weg und äußerer Teil der Relation');
  assert.ok(Math.abs(w[0][0][0] + 500) < 0.5 && Math.abs(w[0][0][1]) < 0.5, 'relativ zur Mitte, z nach Süden: ' + w[0][0]);
  const t = woodTrees(w, 1000);
  assert.ok(t.length > 1200 && t.length < 2400, 'etwa ein Viertel plus Stück voll: ' + t.length);
  assert.ok(t.every(([x, z, h, r]) => (x < 0.5 && z < 0.5) || (x > 99 && z > 299)) && t.every(q => q[2] >= 14 && q[2] <= 24 && q[3] <= 5));
  const dgm = { w: 64, h: 64, data: new Float32Array(4096).fill(50) }, a = { bbox: bb, crs: 'EPSG:25832', startNear: [500500, 5300500], name: 't', place: '', attribution: '' };
  assert.ok(rwPack(a, dgm, null, { roof: [], wall: [], roofId: [], wallId: [], info: [] }, null, w).meta.trees > 1000, 'Bäume ohne DOM aus Wald');
});

test('Prompt 258: einzelne Bäume, Baumreihen und Parks aus OpenStreetMap (Innenstadt ohne Wald)', async () => {
  const { osmWoods } = await import('../src/rwroads.js');
  const { woodTrees, rwPack } = await import('../src/rwload.js');
  const bb = [500000, 5300000, 501000, 5301000], ll = (e, n) => { const [lat, lon] = fromUtm(e, n, 32); return { lat, lon }; };
  const sq = (e0, n0, e1, n1) => [ll(e0, n0), ll(e1, n0), ll(e1, n1), ll(e0, n1), ll(e0, n0)];
  const j = { elements: [{ type: 'node', tags: { natural: 'tree' }, ...ll(500600, 5300400) }, { type: 'node', tags: { natural: 'tree' }, ...ll(502000, 5300400) },
    { type: 'way', tags: { natural: 'tree_row' }, geometry: [ll(500100, 5300900), ll(500180, 5300900)] },
    { type: 'way', tags: { leisure: 'park' }, geometry: sq(500000, 5300000, 500260, 5300260) }] };
  const asked = [], w = await osmWoods({ overpass: ['https://o/api'] }, bb, 32, { text: async u => { asked.push(decodeURIComponent(u)); return JSON.stringify(j); } });
  assert.ok(/node\[natural=tree\]/.test(asked[0]) && /natural=tree_row/.test(asked[0]) && /leisure=park/.test(asked[0]));
  assert.equal(w.length, 0, 'kein Wald'); assert.equal(w.parks.length, 1); assert.equal(w.points.length, 2 + 11, 'zwei Bäume, Reihe 80 m alle 8 m');
  assert.ok(Math.abs(w.points[0][0] - 100) < 0.5 && Math.abs(w.points[0][1] - 100) < 0.5, 'Baum 100 m östlich, 100 m südlich der Mitte: ' + w.points[0]);
  const t = woodTrees(w, 1000), single = t.filter(q => q[2] < 16.01 && Math.abs(q[0] - 100) < 0.5 && Math.abs(q[1] - 100) < 0.5);
  assert.equal(single.length, 1, 'der Baum steht an seinem Ort'); assert.ok(!t.some(q => q[0] > 600), 'Baum außerhalb des Gebiets fällt weg');
  const park = t.filter(q => q[0] < -230 && q[1] > 230);
  assert.ok(park.length >= 60 && park.length <= 140, 'Park 260 x 260 m locker bestanden: ' + park.length);
  assert.ok(t.filter(q => Math.abs(q[1] + 400) < 0.5 && q[0] >= -400.5 && q[0] <= -319.5).length === 11, 'Baumreihe');
  const dgm = { w: 64, h: 64, data: new Float32Array(4096).fill(50) }, a = { bbox: bb, crs: 'EPSG:25832', startNear: [500500, 5300500], name: 't', place: '', attribution: '' };
  assert.equal(rwPack(a, dgm, null, { roof: [], wall: [], roofId: [], wallId: [], info: [] }, null, w).meta.trees, t.length);
});

test('Prompt 258: OpenStreetMap antwortet nicht: Ort lädt ohne Bäume und merkt sich den Grund', async () => {
  const { rwFetchArea, rwAreaAt } = await import('../src/rwload.js');
  const { tiff } = await import('./tiffwrite.mjs');
  const src = { id: 't', name: 'T', land: 'Berlin', crs: 'EPSG:25832', dgm: { url: 'https://a.test/wcs', coverage: 'dgm' }, roads: { overpass: ['https://o/api'] } };
  const n = 32, A = { ...rwAreaAt(500500, 5300500, src), n, place: 'A' };
  const dgm = tiff({ levels: [{ w: n, h: n, tw: n, th: n, vals: () => [50] }], bps: 32, fmt: 3, spp: 1, comp: 1 });
  const p = await rwFetchArea(A, src, async () => dgm, async u => { if (u.includes('o/api')) throw new Error('Keine Verbindung'); return null; }, () => {}, { far: false });
  assert.equal(p.meta.trees, 0); assert.equal(p.meta.treeErr, true);
});

test('Prompt 261: Spiegel ohne Antwort wird nicht bei jeder Kachel neu abgewartet; Berlin und Brandenburg haben ein Oberflächenmodell', async () => {
  const { osmWoods, OVERPASS } = await import('../src/rwroads.js');
  const { RW_SOURCES, rwLandLevel } = await import('../src/rwload.js');
  for (const id of ['bb', 'be']) { const s = RW_SOURCES.find(x => x.id === id); assert.equal(s.dom.coverage, 'bb_bdom', id); assert.equal(rwLandLevel(s, false), 3); }
  const bb = [500000, 5300000, 501000, 5301000], keep = { wait: OVERPASS.wait, bad: OVERPASS.bad };
  OVERPASS.wait = 40; OVERPASS.bad = {};
  try {
    let calls = 0;
    const net = { text: u => { calls++; return u.includes('lahm') ? new Promise(() => {}) : Promise.reject(new Error('o antwortet 429')); } };
    const r = { overpass: ['https://lahm/api', 'https://voll/api'] };
    await assert.rejects(osmWoods(r, bb, 32, net)); assert.equal(calls, 2, 'beide Spiegel einmal versucht');
    const t0 = Date.now(); await assert.rejects(osmWoods(r, bb, 32, net), /antwortet gerade nicht/);
    assert.equal(calls, 2, 'zweite Anfrage ohne Abruf'); assert.ok(Date.now() - t0 < 30, 'sofort');
  } finally { OVERPASS.wait = keep.wait; OVERPASS.bad = keep.bad; }
});
