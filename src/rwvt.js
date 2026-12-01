/* Vektorkacheln aus OpenStreetMap (Nutzer, Prompt 263: in Bayern weder Bäume noch Gebäude). Ohne DOM.
   Quelle: OpenFreeMap, öffentliche Kacheln im Schema OpenMapTiles (Mapbox Vector Tile, Protobuf), Stufe 14, etwa 1,6 km je Kachel
   bei 48° Breite. Gemessen 30.11.2026 mit Origin unserer Seite: CORS *, eine Kachel 40 KB in 0,07 s. Anders als Overpass ist das
   kein Abfragedienst, sondern fertige Dateien: antwortet schnell und fällt nicht wegen Last aus.
   Genutzt: Gebäude (Ebene building, Höhe render_height), Wald (landcover, class wood), Parks (landcover, subclass park), Gewässer
   (Ebene water, alle Klassen) als Sperrfläche für Bäume.
   Nicht enthalten: einzelne Bäume und Baumreihen; die kommen weiter aus Overpass, wenn der Dienst antwortet. */
import { toUtm } from './geo.js';
import { geoBoxOf } from './rwwms.js';

// h: Höhe ohne Angabe in m (Schätzung: zwei Geschosse mit Dach). tpl: Adresse der Kacheln, steht in der Beschreibung (json) und
// wechselt mit jedem Datenstand, darum einmal je Sitzung gelesen.
export const VT = { json: 'https://tiles.openfreemap.org/planet', z: 14, h: 8, tpl: '', attribution: 'Gebäude und Wald: © OpenStreetMap-Mitwirkende (ODbL), Kacheln OpenFreeMap, Schema © OpenMapTiles' };

function vtVar(b, s) { let v = 0, m = 1; for (;;) { const c = b[s.i++]; v += (c & 127)*m; m *= 128; if (c < 128 || s.i >= b.length) return v; } }
function vtFields(b, fn) {
  const s = { i: 0 };
  while (s.i < b.length) {
    const k = vtVar(b, s), f = Math.floor(k/8), w = k % 8;
    if (w === 0) fn(f, vtVar(b, s));
    else if (w === 2) { const n = vtVar(b, s); fn(f, b.subarray(s.i, s.i + n)); s.i += n; }
    else if (w === 5) { fn(f, b.subarray(s.i, s.i + 4)); s.i += 4; }
    else if (w === 1) { fn(f, b.subarray(s.i, s.i + 8)); s.i += 8; }
    else throw new Error('Vektorkachel nicht lesbar');
  }
}
const vtZig = v => v % 2 ? -(v + 1)/2 : v/2;
const vtText = b => new TextDecoder().decode(b);
function vtValue(b) {
  let out = null;
  vtFields(b, (f, v) => {
    if (f === 1) out = vtText(v);
    else if (f === 2) out = new DataView(v.buffer, v.byteOffset, 4).getFloat32(0, true);
    else if (f === 3) out = new DataView(v.buffer, v.byteOffset, 8).getFloat64(0, true);
    else if (f === 4 || f === 5) out = v;
    else if (f === 6) out = vtZig(v);
    else if (f === 7) out = !!v;
  });
  return out;
}
// Kachel lesen. want: Namen der Ebenen. Rückgabe { Ebene: [{ type (1 Punkt, 2 Linie, 3 Fläche), props, rings }] }, Ringe in
// Anteilen der Kachel (0 bis 1, x nach Osten, y nach Süden; Werte knapp außerhalb sind der Rand der Kachel).
export function vtDecode(u8, want) {
  const out = {};
  vtFields(u8, (f, lay) => {
    if (f !== 3) return;
    let name = '', ext = 4096;
    const keys = [], vals = [], feats = [];
    vtFields(lay, (g, v) => { if (g === 1) name = vtText(v); else if (g === 2) feats.push(v); else if (g === 3) keys.push(vtText(v)); else if (g === 4) vals.push(v); else if (g === 5) ext = v; });
    if (!want.includes(name)) return;
    const list = out[name] = out[name] || [];
    for (const fb of feats) {
      let type = 0, tags = null, geom = null;
      vtFields(fb, (g, v) => { if (g === 2) tags = v; else if (g === 3) type = v; else if (g === 4) geom = v; });
      const props = {}, rings = [];
      if (tags) { const s = { i: 0 }; while (s.i < tags.length) { const k = vtVar(tags, s), w = vtVar(tags, s); if (k < keys.length && w < vals.length) props[keys[k]] = vtValue(vals[w]); } }
      if (geom) {
        const s = { i: 0 }; let x = 0, y = 0, cur = null;
        while (s.i < geom.length) {
          const c = vtVar(geom, s), cmd = c % 8, n = Math.floor(c/8);
          if (cmd === 7) { if (cur && cur.length) cur.push(cur[0].slice()); continue; }
          for (let k = 0; k < n && s.i < geom.length; k++) {
            x += vtZig(vtVar(geom, s)); y += vtZig(vtVar(geom, s));
            if (cmd === 1) { cur = []; rings.push(cur); }
            if (cur) cur.push([x/ext, y/ext]);
          }
        }
      }
      list.push({ type, props, rings });
    }
  });
  return out;
}
// Fläche eines Rings in Kachel-Koordinaten (y nach Süden): außen positiv, Löcher negativ (Vorgabe des Formats)
const vtArea = r => { let a = 0; for (let i = 0; i + 1 < r.length; i++) a += r[i][0]*r[i + 1][1] - r[i + 1][0]*r[i][1]; return a/2; };
// Flächen einer Kachel in Ringe mit Löchern (Nutzer, Prompt 266: Bäume auf dem Alpsee bei Füssen). Im Format folgt auf jeden äußeren
// Ring die Liste seiner Löcher. Gemessen 01.12.2026, Kachel 14/8680/5777: der Wald um Alpsee und Schwansee ist eine Fläche mit
// 7 Löchern (die Seen); ohne Löcher stand dort Wald. Rückgabe in to: Ring mit holes (Ringe), umgerechnet mit loc.
function vtPolys(rings, to, loc) {
  let last = null;
  for (const r of rings) {
    if (r.length < 4) continue;
    const a = vtArea(r);
    if (a > 0) { last = r.map(loc); last.holes = []; to.push(last); }
    else if (a < 0 && last) last.holes.push(r.map(loc));
  }
}
// Gebäude, Wald und Parks eines Gebiets. bbox in UTM der Zone. net: { get, text } wie rwNet.
// buildings: [{ ring: [[E, N]], h, cx, cy }] in UTM; nur Gebäude, deren Mitte in der Kachel und im Gebiet liegt (der Rand der
// Kacheln überlappt, sonst stünden sie doppelt). Ein Gebäude auf einer Kachelgrenze kommt als zwei Hälften. Innenhöfe bleiben zu.
// woods: Ringe [x, z] relativ zur Gebietsmitte (x Ost, z Süd) wie osmWoods, je Ring holes (Seen, Lichtungen), daran parks und
// water (Gewässer, ebenfalls mit holes für Inseln). Bäume stehen nie im Wasser (woodTrees).
export async function vtFetch(bbox, zone, net) {
  if (!VT.tpl) { const j = JSON.parse(await net.text(VT.json)); if (!j || !j.tiles || !j.tiles[0]) throw new Error('Vektorkacheln: Beschreibung ohne Adresse'); VT.tpl = j.tiles[0]; }
  const g = geoBoxOf(bbox, zone), n = 2**VT.z, ec = (bbox[0] + bbox[2])/2, nc = (bbox[1] + bbox[3])/2;
  const tx = lon => (lon + 180)/360*n, ty = lat => (1 - Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n;
  const x0 = Math.floor(tx(g.minLon)), x1 = Math.floor(tx(g.maxLon)), y0 = Math.floor(ty(g.maxLat)), y1 = Math.floor(ty(g.minLat));
  const woods = [], buildings = [];
  woods.parks = []; woods.points = []; woods.water = [];
  let got = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const u = VT.tpl.replace('{z}', VT.z).replace('{x}', x).replace('{y}', y);
    let t;
    try { t = vtDecode(await net.get(u), ['building', 'landcover', 'water']); got++; }
    catch (e) { if (/Abgebrochen/.test(String(e && e.message))) throw e; if (/ 404$/.test(String(e && e.message))) { got++; continue; } throw e; }   // 404: Kachel ohne Inhalt (Meer)
    const utm = ([fx, fy]) => { const lon = (x + fx)/n*360 - 180, lat = Math.atan(Math.sinh(Math.PI*(1 - 2*(y + fy)/n)))*180/Math.PI; return toUtm(lat, lon, zone); };
    const loc = p => { const q = utm(p); return [q[0] - ec, nc - q[1]]; };
    for (const f of t.building || []) {
      if (f.type !== 3 || f.props.hide_3d) continue;
      const h = Math.min(300, Math.max(2.5, +f.props.render_height || VT.h));
      for (const r of f.rings) {
        if (r.length < 4 || vtArea(r) <= 0) continue;
        let mx = 0, my = 0; for (let i = 0; i + 1 < r.length; i++) { mx += r[i][0]; my += r[i][1]; } mx /= r.length - 1; my /= r.length - 1;
        if (mx < 0 || mx >= 1 || my < 0 || my >= 1) continue;
        const ring = r.map(utm), c = utm([mx, my]);
        if (c[0] < bbox[0] || c[0] > bbox[2] || c[1] < bbox[1] || c[1] > bbox[3]) continue;
        buildings.push({ ring, h, cx: c[0], cy: c[1] });
      }
    }
    for (const f of t.landcover || []) {
      const to = f.props.class === 'wood' ? woods : f.props.subclass === 'park' ? woods.parks : null;
      if (to && f.type === 3) vtPolys(f.rings, to, loc);
    }
    for (const f of t.water || []) if (f.type === 3) {
      const k = woods.water.length;
      vtPolys(f.rings, woods.water, loc);
      if (f.props.intermittent) for (let i = k; i < woods.water.length; i++) woods.water[i].seasonal = true;   // zeitweise trocken
    }
  }
  if (!got) throw new Error('Vektorkacheln: keine Kachel');
  return { buildings, woods };
}
// Wasser-Ebene aus den Gewässern der Vektorkacheln (Nutzer, Prompt 268: am Alpsee kein Wasser, Bayern liefert kein Basis-DLM).
// Raster wie dlmWater: n x n Zellen über dem Gebiet (Seite size m), Zeile j von Norden, Bit gesetzt = Wasser. polys: Ringe [x, z]
// relativ zur Gebietsmitte mit holes (Inseln). Jedes Gewässer für sich (gerade-ungerade über Umriss und Löcher), dann zusammen:
// überlappen Fluss und See, bleibt die Überlappung Wasser. Zeitweise trockene Gewässer (seasonal) zählen nicht.
export function vtWaterBits(polys, size, n = Math.round(size)) {
  const cell = size/n, h = size/2, bits = new Uint8Array(Math.ceil(n*n/8));
  let wet = 0;
  for (const p of polys) {
    if (p.seasonal) continue;
    const rings = [p, ...(p.holes || [])];
    let z0 = 1e9, z1 = -1e9;
    for (const [, z] of p) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const j0 = Math.max(0, Math.floor((z0 + h)/cell)), j1 = Math.min(n - 1, Math.ceil((z1 + h)/cell));
    for (let j = j0; j <= j1; j++) {
      const z = -h + (j + 0.5)*cell, xs = [];
      for (const r of rings) for (let k = 0; k + 1 < r.length; k++) {
        const [ax, az] = r[k], [bx, bz] = r[k + 1];
        if ((az > z) !== (bz > z)) xs.push(ax + (z - az)*(bx - ax)/(bz - az));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] + h)/cell - 0.5)), i1 = Math.min(n - 1, Math.floor((xs[k + 1] + h)/cell - 0.5));
        for (let i = i0; i <= i1; i++) { const b = j*n + i; if (!(bits[b >> 3] >> (b & 7) & 1)) { bits[b >> 3] |= 1 << (b & 7); wet++; } }
      }
    }
  }
  return { bits, wet, n, res: cell };
}
