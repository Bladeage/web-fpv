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

// Vektorkachel für den Test schreiben (Mapbox Vector Tile, nur was der Leser braucht)
const pbVar = v => { const o = []; for (;;) { const c = v % 128; v = Math.floor(v/128); if (v) o.push(c + 128); else { o.push(c); return o; } } };
const pbLen = (f, b) => [...pbVar(f*8 + 2), ...pbVar(b.length), ...b];
const pbZig = v => v < 0 ? -v*2 - 1 : v*2;
const pbStr = s => [...new TextEncoder().encode(s)];
function vtLayer(name, feats, ext = 4096) {
  const keys = [], vals = [], kI = k => { let i = keys.indexOf(k); if (i < 0) i = keys.push(k) - 1; return i; };
  const vI = v => { const key = typeof v + ':' + v; let i = vals.findIndex(x => x[0] === key); if (i < 0) i = vals.push([key, typeof v === 'string' ? pbLen(1, pbStr(v)) : [...pbVar(5*8), ...pbVar(v)]]) - 1; return i; };
  let out = pbLen(1, pbStr(name));
  for (const f of feats) {
    const tags = Object.entries(f.props || {}).flatMap(([k, v]) => [...pbVar(kI(k)), ...pbVar(vI(v))]), geom = [];
    let x = 0, y = 0;
    for (const r of f.rings) { r.forEach(([px, py], i) => { if (i === 0) geom.push(...pbVar(1*8 + 1)); if (i === 1) geom.push(...pbVar((r.length - 1)*8 + 2)); geom.push(...pbVar(pbZig(px - x)), ...pbVar(pbZig(py - y))); x = px; y = py; }); geom.push(...pbVar(1*8 + 7)); }
    out = out.concat(pbLen(2, [...pbLen(2, tags), ...pbVar(3*8), ...pbVar(3), ...pbLen(4, geom)]));
  }
  for (const k of keys) out = out.concat(pbLen(3, pbStr(k)));
  for (const v of vals) out = out.concat(pbLen(4, v[1]));
  return pbLen(3, [...out, ...pbVar(5*8), ...pbVar(ext)]);
}

test('Prompt 263: Gebäude, Wald und Parks aus Vektorkacheln (ohne Overpass)', async () => {
  const { vtDecode, vtFetch, VT } = await import('../src/rwvt.js');
  const { rwFetchArea, rwAreaAt, vtBuildBld } = await import('../src/rwload.js');
  const { tiff } = await import('./tiffwrite.mjs');
  const { toUtm } = await import('../src/geo.js');
  // Rechteck im Uhrzeigersinn auf dem Bildschirm (y nach Süden): außen
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const tile = new Uint8Array([...vtLayer('building', [{ props: { render_height: 12 }, rings: [box(2000, 2000, 2060, 2040)] }, { props: {}, rings: [box(3000, 3000, 3040, 3040), box(3010, 3010, 3030, 3030).reverse()] }, { props: { render_height: 5 }, rings: [box(-200, 100, -150, 150)] }]),
    ...vtLayer('landcover', [{ props: { class: 'wood', subclass: 'forest' }, rings: [box(0, 0, 1500, 4096)] }, { props: { class: 'grass', subclass: 'park' }, rings: [box(2500, 0, 4096, 1200)] }, { props: { class: 'farmland' }, rings: [box(1600, 1600, 1900, 1900)] }]),
    ...vtLayer('water', [{ props: {}, rings: [box(0, 0, 10, 10)] }])]);
  const d = vtDecode(tile, ['building', 'landcover']);
  assert.equal(d.building.length, 3); assert.equal(d.building[0].props.render_height, 12); assert.equal(d.water, undefined);
  assert.deepEqual(d.building[0].rings[0][0], [2000/4096, 2000/4096]); assert.equal(d.building[0].rings[0].length, 5, 'Ring geschlossen');
  assert.equal(d.landcover[0].props.class, 'wood');
  // Gebiet: die Kachel 14/8680/5725 (Füssen), 1 x 1 km um ihre Mitte
  const n = 2**14, mid = (fx, fy) => { const lon = (8680 + fx)/n*360 - 180, lat = Math.atan(Math.sinh(Math.PI*(1 - 2*(5725 + fy)/n)))*180/Math.PI; return toUtm(lat, lon, 32); };
  const [E, N] = mid(0.5, 0.5), bb = [E - 500, N - 500, E + 500, N + 500], asked = [];
  VT.tpl = '';
  const net = { text: async u => { asked.push(u); return JSON.stringify({ tiles: ['https://t/v1/{z}/{x}/{y}.pbf'] }); }, get: async u => { asked.push(u); if (!u.endsWith('/14/8680/5725.pbf')) throw new Error('t antwortet 404'); return tile; } };
  const r = await vtFetch(bb, 32, net);
  assert.equal(asked[0], VT.json); assert.ok(asked.includes('https://t/v1/14/8680/5725.pbf'));
  assert.equal(r.buildings.length, 2, 'zwei Gebäude; Loch zählt nicht, das im Rand der Kachel auch nicht');
  assert.equal(r.buildings[0].h, 12); assert.equal(r.buildings[1].h, VT.h, 'ohne Angabe die Schätzung');
  const [bE, bN] = mid(2030/4096, 2020/4096); assert.ok(Math.abs(r.buildings[0].cx - bE) < 1 && Math.abs(r.buildings[0].cy - bN) < 1, 'Ort des Gebäudes');
  assert.equal(r.woods.length, 1); assert.equal(r.woods.parks.length, 1);
  // Klötze: 4 Wände je 2 Dreiecke, Dach 2 Dreiecke, Boden 1,5 m unter dem Gelände
  const ob = vtBuildBld(r.buildings, () => 800);
  assert.equal(ob.info.length, 2); assert.equal(ob.wallId.length, 16); assert.equal(ob.roofId.length, 4);
  assert.ok(ob.roof.slice(0, 6).every(q => Math.abs(q[2] - 812) < 1e-6)); assert.ok(Math.abs(Math.min(...ob.wall.map(q => q[2])) - 798.5) < 1e-6);
  // Ganzer Ladeweg: Quelle ohne eigene Gebäude und ohne Oberflächenmodell, Overpass antwortet nicht
  const src = { id: 't', name: 'T', land: 'Bayern', crs: 'EPSG:25832', dgm: { url: 'https://a.test/wcs', coverage: 'dgm' }, roads: { overpass: ['https://o/api'] }, attribution: 'Land' };
  const A = { ...rwAreaAt(E, N, src), n: 32, place: 'A' };
  const dgm = tiff({ levels: [{ w: 32, h: 32, tw: 32, th: 32, vals: () => [800] }], bps: 32, fmt: 3, spp: 1, comp: 1 });
  VT.tpl = '';
  const p = await rwFetchArea(A, src, async u => u.includes('a.test') ? dgm : net.get(u), async u => { if (u.includes('o/api')) throw new Error('Keine Verbindung'); return net.text(u); }, () => {}, { far: false });
  assert.equal(p.meta.buildings, 2, 'Gebäude aus den Kacheln'); assert.ok(p.meta.trees > 50, 'Bäume im Wald und im Park: ' + p.meta.trees);
  assert.equal(p.meta.treeErr, undefined, 'Wald kam, auch ohne Overpass'); assert.match(p.meta.attribution, /Land; .*OpenFreeMap/);
  VT.tpl = '';
});

test('Prompt 266: keine Bäume auf Seen (Löcher im Wald, Gewässer aus den Vektorkacheln, Löcher in Relationen)', async () => {
  const { vtFetch, VT } = await import('../src/rwvt.js');
  const { woodTrees, rwStale, RW_DV } = await import('../src/rwload.js');
  const { osmWoods } = await import('../src/rwroads.js');
  const { toUtm } = await import('../src/geo.js');
  const sq = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
  const inBox = (t, b) => t[0] > b[0] && t[0] < b[2] && t[1] > b[1] && t[1] < b[3];
  // woodTrees: Wald mit See als Loch, darin eine Insel als eigener Wald; Gewässer sperrt auch Park und einzelne Bäume
  const wood = sq(-400, -400, 400, 400); wood.holes = [sq(-200, -200, 200, 200)];
  const polys = [wood, sq(-50, -50, 50, 50)];
  polys.parks = [sq(250, 250, 450, 450)]; polys.points = [[300, -300], [0, 300]];
  let t = woodTrees(polys, 1000);
  assert.ok(!t.some(q => inBox(q, [-195, -195, -55, 195]) || inBox(q, [55, -195, 195, 195])), 'kein Baum im See');
  assert.ok(t.some(q => inBox(q, [-45, -45, 45, 45])), 'Insel hat Wald');
  assert.ok(t.some(q => inBox(q, [205, -395, 395, -205])), 'Wald am Ufer bleibt');
  const water = sq(250, -450, 450, -150); water.holes = [sq(330, -370, 370, -330)];
  polys.water = [water, sq(-20, 280, 20, 320)];
  t = woodTrees(polys, 1000);
  assert.ok(!t.some(q => inBox(q, [255, -445, 445, -155]) && !inBox(q, [330, -370, 370, -330])), 'Gewässer ohne Bäume');
  assert.ok(!t.some(q => Math.abs(q[0] - 300) < 0.01 && Math.abs(q[1] + 300) < 0.01), 'einzelner Baum im Wasser fällt weg');
  assert.ok(!t.some(q => Math.abs(q[0]) < 0.01 && Math.abs(q[1] - 300) < 0.01), 'auch der zweite im kleinen Teich');
  assert.ok(t.some(q => inBox(q, [250, 250, 450, 450])), 'Park an Land bleibt');
  // Vektorkachel: Wald mit Loch (gegen den Uhrzeigersinn), Gewässer als eigene Ebene. Rand 15 m im Vergleich: die Kachel liegt in
  // UTM um etwa 1,3° gedreht (Meridiankonvergenz), die Ecken des Lochs weichen bis 10 m vom Rechteck ab
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const tile = new Uint8Array([...vtLayer('landcover', [{ props: { class: 'wood', subclass: 'forest' }, rings: [box(0, 0, 4096, 4096), box(1000, 1000, 3000, 3000).reverse()] }]),
    ...vtLayer('water', [{ props: { class: 'lake' }, rings: [box(3200, 3200, 3800, 3800)] }])]);
  const n = 2**14, mid = (fx, fy) => { const lon = (8680 + fx)/n*360 - 180, lat = Math.atan(Math.sinh(Math.PI*(1 - 2*(5725 + fy)/n)))*180/Math.PI; return toUtm(lat, lon, 32); };
  const [E, N] = mid(0.5, 0.5), bb = [E - 500, N - 500, E + 500, N + 500];
  VT.tpl = '';
  const net = { text: async () => JSON.stringify({ tiles: ['https://t/v1/{z}/{x}/{y}.pbf'] }), get: async u => { if (!u.endsWith('/14/8680/5725.pbf')) throw new Error('t antwortet 404'); return tile; } };
  const r = await vtFetch(bb, 32, net);
  VT.tpl = '';
  assert.equal(r.woods.length, 1); assert.equal(r.woods[0].holes.length, 1, 'Loch gelesen'); assert.equal(r.woods.water.length, 1, 'Gewässer gelesen');
  const loc = (fx, fy) => { const q = mid(fx, fy); return [q[0] - E, N - q[1]]; };
  const [a0, b0] = loc(1000/4096, 1000/4096), [a1, b1] = loc(3000/4096, 3000/4096), [w0, v0] = loc(3200/4096, 3200/4096), [w1, v1] = loc(3800/4096, 3800/4096);
  t = woodTrees(r.woods, 1000);
  assert.ok(t.length > 100, 'Wald rundherum: ' + t.length);
  assert.ok(!t.some(q => inBox(q, [a0 + 15, b0 + 15, a1 - 15, b1 - 15])), 'Loch frei');
  assert.ok(!t.some(q => inBox(q, [w0 + 15, v0 + 15, w1 - 15, v1 - 15])), 'Gewässer frei');
  // Overpass: Relation mit See als inner
  const g = (la, lo) => ({ lat: la, lon: lo }), c = [47.55, 10.70], d = 0.004;
  const ring4 = s => [g(c[0] - s, c[1] - s), g(c[0] - s, c[1] + s), g(c[0] + s, c[1] + s), g(c[0] + s, c[1] - s), g(c[0] - s, c[1] - s)];
  const [Eo, No] = toUtm(c[0], c[1], 32), bo = [Eo - 500, No - 500, Eo + 500, No + 500];
  const j = { elements: [{ type: 'relation', tags: { landuse: 'forest' }, members: [{ role: 'outer', geometry: ring4(d) }, { role: 'inner', geometry: ring4(d/2) }] }] };
  const w = await osmWoods({ overpass: ['https://o2/api'] }, bo, 32, { text: async () => JSON.stringify(j) });
  assert.equal(w.length, 1); assert.equal(w[0].holes.length, 1, 'inner als Loch');
  t = woodTrees(w, 1000);
  assert.ok(t.length > 50 && !t.some(q => Math.abs(q[0]) < 100 && Math.abs(q[1]) < 100), 'See in der Relation frei');
  // Alter Stand mit Wald aus den Vektorkacheln wird neu geladen, Orte mit Oberflächenmodell bleiben
  assert.ok(RW_DV >= 3);
  assert.equal(rwStale({ meta: { dv: 2, buildings: 221, trees: 2528, attribution: 'Bayern; Gebäude und Wald: © OpenStreetMap-Mitwirkende (ODbL), Kacheln OpenFreeMap' } }), true, 'Füssen Stand 2');
  assert.equal(rwStale({ meta: { dv: 2, buildings: 3097, trees: 1730, attribution: 'Land NRW' } }), false, 'NRW bleibt');
  assert.equal(rwStale({ meta: { dv: RW_DV, buildings: 221, trees: 2528, attribution: 'OpenFreeMap' } }), false, 'neuer Stand bleibt');
});

test('Prompt 268: Wasser-Ebene aus den Gewässern der Vektorkacheln, wo das Land kein Basis-DLM liefert', async () => {
  const { vtWaterBits, VT } = await import('../src/rwvt.js');
  const { rwFetchArea, rwAreaAt, rwStale, RW_DV } = await import('../src/rwload.js');
  const { rwExtras } = await import('../src/realworld.js');
  const { tiff } = await import('./tiffwrite.mjs');
  const { toUtm } = await import('../src/geo.js');
  const sq = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
  const at = (w, x, z) => { const i = Math.floor((x + 500)/w.res), j = Math.floor((z + 500)/w.res), b = j*w.n + i; return (w.bits[b >> 3] >> (b & 7) & 1) === 1; };
  // See mit Insel, Fluss überlappt den See, zeitweise trockener Teich zählt nicht
  const lake = sq(-200, -100, 200, 300); lake.holes = [sq(-20, 80, 20, 120)];
  const river = sq(150, -400, 190, 400), pond = sq(-400, -400, -300, -300); pond.seasonal = true;
  const w = vtWaterBits([lake, river, pond], 1000);
  assert.equal(w.n, 1000); assert.equal(w.res, 1);
  assert.ok(at(w, 0, 0) && at(w, -190, 290) && at(w, 170, -390), 'See und Fluss');
  assert.ok(at(w, 170, 0), 'Überlappung bleibt Wasser');
  assert.ok(!at(w, 0, 100), 'Insel trocken'); assert.ok(!at(w, -350, -350), 'zeitweise trocken'); assert.ok(!at(w, -300, 0), 'Land');
  assert.ok(Math.abs(w.wet - (400*400 - 40*40 + 40*800 - 40*400)) < 1200, 'Fläche: ' + w.wet);
  assert.ok(!at(w, 0, -150) && at(w, 0, -95), 'Norden oben: z nach Süden wie waterAt');
  // Ganzer Ladeweg wie in Bayern: kein Basis-DLM, Gewässer aus der Kachel; rwExtras behält es ohne Landesdaten
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const tile = new Uint8Array([...vtLayer('landcover', [{ props: { class: 'wood', subclass: 'forest' }, rings: [box(0, 0, 4096, 4096), box(1500, 1500, 2600, 2600).reverse()] }]),
    ...vtLayer('water', [{ props: { class: 'lake' }, rings: [box(1500, 1500, 2600, 2600)] }])]);
  const n = 2**14, mid = (fx, fy) => { const lon = (8680 + fx)/n*360 - 180, lat = Math.atan(Math.sinh(Math.PI*(1 - 2*(5725 + fy)/n)))*180/Math.PI; return toUtm(lat, lon, 32); };
  const [E, N] = mid(0.5, 0.5);
  const net = { text: async u => { if (u.includes('o/api')) throw new Error('Keine Verbindung'); return JSON.stringify({ tiles: ['https://t/v1/{z}/{x}/{y}.pbf'] }); }, get: async u => { if (!u.endsWith('/14/8680/5725.pbf')) throw new Error('t antwortet 404'); return tile; } };
  const src = { id: 't', name: 'T', land: 'Bayern', crs: 'EPSG:25832', dgm: { url: 'https://a.test/wcs', coverage: 'dgm' }, roads: { overpass: ['https://o/api'] }, attribution: 'Land' };
  const dgm = tiff({ levels: [{ w: 32, h: 32, tw: 32, th: 32, vals: () => [800] }], bps: 32, fmt: 3, spp: 1, comp: 1 });
  VT.tpl = '';
  const p = await rwFetchArea({ ...rwAreaAt(E, N, src), n: 32, place: 'A' }, src, async u => u.includes('a.test') ? dgm : net.get(u), net.text, () => {}, { far: false });
  VT.tpl = '';
  assert.ok(p.water instanceof Uint8Array, 'Wasser-Ebene gebaut');
  assert.equal(p.meta.water.source, 'OpenStreetMap'); assert.equal(p.meta.water.n, 1000);
  assert.ok(p.meta.water.area > 170000 && p.meta.water.area < 220000, 'See 1 100 von 4 096 Einheiten der Kachel (etwa 1 650 m), also etwa 440 x 440 m: ' + p.meta.water.area);
  assert.ok(at(p.water && { bits: p.water, n: 1000, res: 1 }, 0, 0), 'Mitte des Gebiets ist See');
  assert.equal(p.meta.dv, RW_DV); assert.equal(rwStale(p), false);
  const x = await rwExtras(p, src, null);
  assert.equal(x.water, p.water, 'ohne Landesdaten bleibt das Wasser aus OpenStreetMap');
  assert.equal(rwStale({ meta: { dv: 3, buildings: 221, trees: 2528, attribution: 'Bayern; Kacheln OpenFreeMap' } }), true, 'Füssen Stand 3: ohne Wasser, neu laden');
});

test('Fehlersuche 01.12.2026: Brandenburg ohne Wasser lädt neu; leerer Stand ohne Kacheln überschreibt keinen vollen', async () => {
  const { rwStale, rwKeepOld, RW_DV, RW_SOURCES } = await import('../src/rwload.js');
  const bb = { roads: { overpass: ['x'] } }, nrw = RW_SOURCES.find(s => s.dlm);
  const lgb = { meta: { dv: 3, buildings: 500, trees: 900, attribution: 'GeoBasis-DE/LGB' } };
  assert.equal(rwStale(lgb), false, 'ohne Quelle wie bisher');
  assert.equal(rwStale(lgb, bb), true, 'Quelle mit OSM, ohne Basis-DLM, Ort ohne Wasser');
  assert.equal(rwStale({ ...lgb, water: new Uint8Array(4) }, bb), false, 'Ort mit Wasser bleibt');
  assert.equal(rwStale({ meta: { ...lgb.meta, dv: RW_DV } }, bb), false, 'neuer Stand bleibt');
  assert.equal(rwStale({ meta: { dv: 3, buildings: 3097, trees: 1730, attribution: 'Land NRW' } }, nrw), false, 'NRW mit Basis-DLM bleibt');
  const old = { meta: { buildings: 221, trees: 2528 } };
  assert.equal(rwKeepOld(old, { meta: { buildings: 0, trees: 0, vtErr: true } }), true, 'Ausfall der Kacheln: alter Stand bleibt');
  assert.equal(rwKeepOld(old, { meta: { buildings: 0, trees: 0 } }), false, 'ohne Ausfall gilt der neue Stand');
  assert.equal(rwKeepOld(null, { meta: { vtErr: true } }), false, 'kein alter Stand');
});
