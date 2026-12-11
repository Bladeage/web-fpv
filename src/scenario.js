/* Szenarien auf derselben Karte: Torkurs, Ringparcours, Slalom, Präzisionslandung, Freiflug.
   Ohne DOM, in Node testbar. Die Karte (world.js) bleibt immer gleich; ein Szenario legt
   nur eigene Elemente dazu und tauscht die Aufgabe der Physik (task) aus. */
import { vAdd, vSub, vScale, vDot, vLen, vNorm, vCross, qRot, qMul, qAxis, DEG } from './math.js';
import { birds } from './birds.js';
import { cfg, game, say, banner, saveBest, loadBest } from './state.js';
import { COURSE, gates, colliders, rng, MeshBuilder } from './world.js';
import { PHYS, task, checkGate, collide, contact, fx, bestOk, crash } from './physics.js';
import { fmtTime } from './format.js';
import { targets, initTargets, stepTargets, HUNT_N, huntRoutePts, REGION } from './targets.js';
import { vehicles, initVehicles, stepVehicles, VEH_HALF, ROUTES, routeAt } from './vehicles.js';
import { aircraft, initAircraft, stepAircraft, aircraftLeft } from './aircraft.js';
import { TOWN, town } from './town.js';
import { PILOT, segHitsBox } from './signal.js';
import { placePilot, PILOT_POS } from './pilot.js';
import { rw, rwNearName, placeReal, groundH, solidH, rwSegHit } from './realworld.js';
import { boats } from './boats.js';
import { rwRoads, roadRoutes, parkSpots } from './roads.js';
import { ringChain, ringCircle, freeAir, airCircle, airWaypoints, flatSpot } from './place.js';
import { osdOn } from './osd.js';
import { DIS_PREVIEW } from './distypes.js';

export const SCENARIOS = [
  { id: 'gates',   name: 'Torkurs',            info: '8 Tore am Boden der Reihe nach, Runde für Runde.' },
  { id: 'rings',   name: 'Ringparcours',       info: '8 Ringe in der Luft, geneigt. Bei jedem Start neu angeordnet.' },
  { id: 'slalom',  name: 'Slalom',             info: '5 Stangen, bei jedem Start neu. Blau: rechts vorbei, rot: links vorbei.' },
  { id: 'landing', name: 'Präzisionslandung',  info: 'Abheben, zur Plattform fliegen, sanft landen und 1 s ruhig stehen.' },
  { id: 'hunt',    name: 'Jagd: Drohnen',      info: '9 Ziel-Drohnen: weiß schwebend, gelb feste Route, blau zufällig, rot ausweichend.' },
  { id: 'hunt3',   name: 'Jagd: Flugzeuge',    info: '6 Luftziele: Starrflügler (3 Punkte, fliegen schnell Kreise und Achten), Hubschrauber (2 Punkte), große Sechs-Rotoren (1 Punkt).' },
  { id: 'hunt2',   name: 'Jagd: Fahrzeuge',    info: '7 Fahrzeuge: grau stehend, blau langsam, rot schnell. Die geforderte Anzahl berühren.' },
  { id: 'hunt4',   name: 'Jagd: Gemischt',     info: '16 Ziele am Boden und in der Luft: 7 Fahrzeuge und 9 Ziel-Drohnen. Die geforderte Anzahl treffen.' },
  { id: 'deliver', name: 'Paketlieferung',     info: 'Paket am orangen Platz holen, zur blauen Plattform bringen. 3 Lieferungen, tief und langsam schweben.' },
  { id: 'follow',  name: 'Verfolgung',         info: 'Dem orangen Auto folgen: 4 bis 12 m Abstand, 1,5 bis 10 m Höhe. 30 s im Band.' },
  { id: 'recon',   name: 'Aufklärung',         info: 'Fahrzeuge und Vögel beobachten: ein Ziel 4 s am Stück im Fadenkreuz halten, bis 90 m Abstand. 3 Ziele aufklären.' },
  { id: 'free',    name: 'Freiflug',           info: 'Ohne Auftrag. Testecken rundherum: Haus im Westen, Spielplatz im Südwesten, Baustelle im Norden, Parkhaus im Osten, Ruine im Süden.' },
  { id: 'real',    name: 'Echte Welt',         info: 'Echtes Gelände mit Luftbild, Häusern und Bäumen: AXA Campus Köln eingebaut, andere Orte per Karte. Daten: Geobasis NRW, dl-de/zero-2.0.' },
  { id: 'vbs',     name: 'DIS-Grundtypen',     info: 'Vorschau: 18 einfache Modelle für Einheiten aus DIS. Blau Freund, rot Feind, grün neutral, gelb sonstige, dunkel zerstört.' },
];
export const scen = { id: 'gates', version: 0 };   // version steigt bei jedem Wechsel (für render.js)

/* ---------- Elemente ---------- */
// Ringe: einer je Kursabschnitt, bei jedem Start zufällig versetzt und geprüft (makeRings). Die Ringebene steht
// quer zur Linie vom vorigen zum nächsten Ring; wegen der Höhenunterschiede sind die Ringe geneigt.
const RING_H = [4, 7, 11, 6, 13, 9, 5, 8];
export const RING_TUBE = 0.1;   // Rohrradius in m
// In der echten Welt dickeres Rohr, damit die Ringe aus der Ferne zu sehen sind (Nutzer, Prompt 165: „ich finde keine“;
// Schätzung: 0,22 m ist bei 60 m Abstand etwa 2 Pixel breit)
export const ringTube = () => rw.on ? 0.22 : RING_TUBE;
// Schwierigkeit (cfg.diff): Ringradius bis Rohrmitte, Slalom-Fenster, Landung (Grenzgeschwindigkeit, halbe Plattformbreite) in m und m/s, Tempo der Ziel-Drohnen (Faktor)
// Lernen (bis Prompt 271 „Leicht“): Jagd mit Ballons (balloons) und Lernhilfen (J0). Mittel (bis Prompt 271 „Normal“): ohne Ballons
// und Lernhilfen. Schwer: ohne Hilfen. Die Regeln (Schaden, Akku, durch Hindernisse) stehen in LEVEL_RULES (state.js).
export const DIFF = {
  // Lernen (Runde 1, Schätzungen): größere Ringe, breiterer Slalom, Tor zählt bis 0,8 m neben der Öffnung, Landeplatz und Lieferzonen
  // doppelt so groß, Landehilfe unter 3 m, Abwurf im Überflug, Sinkraten-Anzeige, Verfolgung 30 % langsamer mit mehr Abstand
  // Runde 2: Ringe nur 3 bis 8 m hoch, Leuchtspur hinter dem Auto, Ziele langsamer (Ballon-Treffer großzügiger, siehe balloon.js)
  easy: { name: 'Lernen', ringR: 3.0, slalomW: 10, landV: 4.0, padHalf: 3.0, huntSpeed: 0.55, balloons: true, gateExtra: 0.8, dropScale: 2,
          landAid: true, flyDrop: true, sinkHud: true, followSpeed: 0.5, followMax: 18, ringSpan: 5, leadTrail: true, info: 'Ballons statt Sprengladung, größere Ringe und Plätze, Landehilfe. Kein Schaden, Akku unendlich, durch Hindernisse, Flugspur.' },
  mid:  { name: 'Mittel', ringR: 2.2, slalomW: 8, landV: 3.0, padHalf: 1.5, huntSpeed: 0.7, followSpeed: 0.7, info: 'Ohne Ballons und Lernhilfen. Kein Schaden, Akku normal.' },
  hard: { name: 'Schwer', ringR: 1.6, slalomW: 6, landV: 2.0, padHalf: 1.0, huntSpeed: 1.0, followSpeed: 1.0, info: 'Ohne Hilfen: Schaden realistisch, scharf schalten nötig, kleinere Ringe, schnellere Ziele.' }
};
// Laufende Mission (Prüfung Nr. 4): Flugart, Stufe und nötige Treffer gelten ab dem Start (reset). Änderungen im Menü wirken erst
// beim nächsten Start, nicht nach „Weiterfliegen“.
const mis = {};
export const diff = () => DIFF[mis.diff ?? cfg.diff] || DIFF.mid;
export const dropR = () => DROP_R*(diff().dropScale || 1);   // Radius der Lieferzonen nach Stufe
// Landehilfe (Lernen): unter 5 m Höhe höchstens 1,2 m/s plus 0,5 m/s je Meter Höhe sinken (am Boden 1,2 m/s)
function landAid(s, h) {
  const alt = s.p[1] - PHYS.foot - (rw.on ? solidH(s.p[0], s.p[2]) : 0), vmax = 1.2 + 0.5*Math.max(0, alt);
  if (!diff().landAid || alt > 5 || s.v[1] > -vmax) return;
  // Schwerkraft dieses Schritts ausgleichen und dann zügig auf die erlaubte Sinkrate bremsen (nicht darüber hinaus)
  s.v[1] = Math.min(-vmax, s.v[1] + 9.81*h + (-vmax - s.v[1])*Math.min(1, 10*h));
}
/* ---------- Zufällige Anordnung mit Prüfung (Ringe, Slalom) ---------- */
// Abstand eines Punktes zu einem Hindernis-Quader (0 = innen)
function boxDist(p, c) {
  const dx = p[0] - c.c[0], dz = p[2] - c.c[2], lx = dx*c.cs - dz*c.sn, lz = dx*c.sn + dz*c.cs, ly = p[1] - c.c[1];
  return Math.hypot(Math.max(0, Math.abs(lx) - c.h[0]), Math.max(0, Math.abs(ly) - c.h[1]), Math.max(0, Math.abs(lz) - c.h[2]));
}
const clearOf = (p, d) => colliders.every(c => boxDist(p, c) > d);
// Weg a->b frei: Punkte alle 0,75 m mit Abstand d zu allen Hindernissen
function pathClear(a, b, d) {
  const n = Math.ceil(vLen(vSub(b, a))/0.75);
  for (let i = 0; i <= n; i++) if (!clearOf(vAdd(a, vScale(vSub(b, a), i/n)), d)) return false;
  return true;
}
const RING_CHECK_R = 2.4;   // größter Ringradius (leicht) plus Rohr, für die Prüfung
function ringFrame(c, n) { const e1 = vNorm(vCross(n, [0,1,0])); return { c, n, e1, e2: vCross(e1, n) }; }
function framesFromCenters(cs) {
  return cs.map((c, i) => ringFrame(c, vNorm(vSub(cs[(i + 1) % cs.length], cs[(i + cs.length - 1) % cs.length]))));
}
// Prüfung einer Ringanordnung: Höhe über Boden, Abstand zu Hindernissen, Neigung, freier Weg zum nächsten Ring, Abstand der Ringe.
export function ringLayoutOk(list) {
  return list.every((g, i) => {
    const nx = list[(i + 1) % list.length], d = vLen(vSub(nx.c, g.c));
    return g.c[1] - RING_CHECK_R > 1 && clearOf(g.c, RING_CHECK_R + 1.5) && Math.abs(g.n[1]) < 0.6
      && d > 12 && d < 70 && pathClear(g.c, nx.c, 1.2);
  });
}
// Feste Anordnung (Mitte jedes Kursabschnitts) als Rückfall
const segMid = i => { const a = COURSE[i], b = COURSE[(i+1) % COURSE.length]; return [(a[0]+b[0])/2, RING_H[i], (a[1]+b[1])/2]; };
export const rings = [];
function makeRings(R) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const cs = COURSE.map((a, i) => {
      const b = COURSE[(i + 1) % COURSE.length], t = 0.3 + 0.4*R(), lat = (R() - 0.5)*12;
      const d = vNorm([b[0] - a[0], 0, b[1] - a[1]]);
      return [a[0] + (b[0] - a[0])*t - d[2]*lat, 3 + R()*(diff().ringSpan ?? 12), a[1] + (b[1] - a[1])*t + d[0]*lat];   // Höhe 3 m bis 3 m + ringSpan
    });
    const list = framesFromCenters(cs);
    if (ringLayoutOk(list)) return list;
  }
  return framesFromCenters(COURSE.map((_, i) => segMid(i)));
}

// Slalom: 5 Stangen auf einem geraden Kursabschnitt ohne Pfeiler, zufällig versetzt; Seiten wechseln sich ab.
export const SLALOM_H = 4;   // Stangenhöhe in m
export const poles = [];
let poleCols = [];
export function slalomLayoutOk(list) {
  return list.every((g, k) => {
    if (!clearOf(g.c, 2)) return false;
    for (let w = 1; w <= 8; w++) for (const y of [1, 3]) {   // Durchflug-Fenster auf der richtigen Seite frei
      if (!clearOf([g.c[0] + g.r[0]*g.side*w, y, g.c[2] + g.r[2]*g.side*w], 0.8)) return false;
    }
    const nx = list[k + 1];
    if (!nx) return true;
    const pa = [g.c[0] + g.r[0]*g.side*3, 2, g.c[2] + g.r[2]*g.side*3], pb = [nx.c[0] + nx.r[0]*nx.side*3, 2, nx.c[2] + nx.r[2]*nx.side*3];
    return pathClear(pa, pb, 1.0);
  });
}
function makeSlalom(R) {
  const segs = [0, 2, 3, 5, 7];   // Abschnitte ohne Pfeiler
  for (let attempt = 0; attempt < 200; attempt++) {
    const i = segs[Math.floor(R()*segs.length)], A = COURSE[i], B = COURSE[(i + 1) % COURSE.length];
    const n = vNorm([B[0] - A[0], 0, B[1] - A[1]]), r = [-n[2], 0, n[0]], yaw = Math.atan2(-n[0], -n[2]);
    const first = R() < 0.5 ? 1 : -1;
    const list = [0, 1, 2, 3, 4].map(k => {
      const t = 0.18 + k*0.16 + (R() - 0.5)*0.05, lat = (R() - 0.5)*3;
      return { c: [A[0] + (B[0] - A[0])*t + r[0]*lat, SLALOM_H/2, A[1] + (B[1] - A[1])*t + r[2]*lat], n, r, yaw, side: k % 2 ? -first : first };
    });
    if (slalomLayoutOk(list)) return list;
  }
  const A = COURSE[0], B = COURSE[1], n = vNorm([B[0] - A[0], 0, B[1] - A[1]]);
  return [0.2, 0.35, 0.5, 0.65, 0.8].map((t, k) => ({ c: [A[0] + (B[0] - A[0])*t, SLALOM_H/2, A[1] + (B[1] - A[1])*t], n, r: [-n[2], 0, n[0]], yaw: Math.atan2(-n[0], -n[2]), side: k % 2 ? -1 : 1 }));
}
// Ringe in der echten Welt: ein Kurs je km² (Nutzer, Prompt 171; ersetzt die zwei Kurse aus Prompt 166). 8 Ringe zufällig im Gebiet,
// 40 bis 420 m vom Start, 3 bis 18 m über dem Boden, reihum; zwischen den Ringen fliegt man auch über Häuser, frei sein müssen nur
// je 15 m An- und Abflug. Den nächsten Ring zeigt die Zielraute. Findet der Dienst keine Kette, Kreis hoch über dem Start.
export const RING_REAL = { rMin: 40, rMax: 420, hMin: 3, hMax: 18, dMin: 40, dMax: 360, approach: 15, retry: 12 };
export function ringsReal(R) {
  const W = placeReal(), c = game.home, cs = ringChain(W, c, 8, R, RING_REAL) || ringCircle(W, c, 8);
  return framesFromCenters(cs);
}
// Startwert für die Anordnung: null = bei jedem Start neu (Zufall), Zahl = feste Anordnung (Tests)
let layoutSeed = null;
export function setLayoutSeed(n) { layoutSeed = n; }
function newLayout() {
  const R = rng(layoutSeed ?? Math.floor(Math.random()*1e9));
  rings.length = 0; rings.push(...(rw.on ? ringsReal(R) : makeRings(R)));
  poles.length = 0; poles.push(...makeSlalom(R));
  poleCols = poles.map(p => ({ c: p.c, h: [0.08, SLALOM_H/2, 0.08], cs: 1, sn: 0 }));
  scen.version++;   // Modell neu bauen
}

// Paketlieferung: Abholplatz neben der Startgeraden, Lieferplattformen auf Kursabschnitten ohne Pfeiler (Reihenfolge zufällig).
export const PICKUP = [-5, 0, -12];
export const DROPS = [2, 3, 5, 7].map(i => { const a = COURSE[i], b = COURSE[(i + 1) % COURSE.length]; return [(a[0] + b[0])/2, 0, (a[1] + b[1])/2]; });
export const DELIVER_N = 3, DROP_R = 1.5;   // Lieferungen, Plattform-Radius in m
const DROP_HOLD = 0.8;                      // so lange tief und langsam über dem Platz schweben, in s
export const dropOrder = [];
// Verfolgung: Auto auf der inneren Runde, Tempo wechselt (Schätzung 5 bis 13 m/s, Schwierigkeit skaliert)
export const FOLLOW = { dMin: 4, dMax: 12, hMin: 1.5, hMax: 10, need: 30 };
// Wirkmittel im Taktischen Flug (Nutzer, Prompt 196): Sprengladung als Last unter der Drohne. Treffer (Landung auf dem Ziel oder
// Berührung) zündet sie: Ziel getroffen, Explosion, die Drohne ist verbraucht. Ein Absturz zündet sie ohne Treffer. Nach delay
// Sekunden startet eine neue Drohne mit vollem Akku und neuer Ladung; Zeit und Treffer laufen weiter. mass: Anteil der Drohnenmasse
// (Schätzung: Last etwa ein Drittel der Startmasse); fx: Dauer der Explosion im Bild (s). Nur Darstellung und Spiel, keine Wirkung.
// Prompt 280: delay 1,5 -> 2,5 s und fx 1,4 -> 2,4 s, damit die Explosion in der Außenansicht (BOOM_CAM) zu sehen ist.
// Prompt 283: delay und fx 5 s, damit man Feuerball, Rauch und Wrack in Ruhe ansehen kann (Schätzung).
export const CHARGE = { mass: 0.3, delay: 5, fx: 5, arm: 10, skip: 1 };   // skip: ab so viel s nach der Zündung lässt sich die Wartezeit überspringen (Prompt 285)   // arm: scharf ab so viel m über Grund, einmal je Drohne (Nutzer, Prompt 226)
export const booms = [];   // Explosionen für die Darstellung: { p, t, h, from, q, seed, obj } (Zeiten: performance.now)
// Explosionskamera (Nutzer, Prompt 280, neu Prompt 283): Nach dem Treffer gleitet das Bild von dort, wo es war (Drohnenkamera
// oder Verfolgerkamera), in ease Sekunden zurück auf d1 Meter Abstand und h1 Meter Höhe über dem Einschlag und blickt darauf.
// Danach fährt es langsam weiter zurück (drift m/s). Sie steht auf der Seite, von der die Drohne kam; steht ein Gebäude oder
// Hindernis im Weg, dreht sie um den Punkt (bis 180°). clear: Mindestabstand zum Boden. Zahlen: Schätzung, so dass der Feuerball
// (bis etwa 3 m) und die Rauchwolke (bis etwa 15 m hoch) ins Bild passen.
export const BOOM_CAM = { d1: 16, h1: 6, ease: 1.0, drift: 0.5, clear: 1.5, shake: 0.35 };
// Ziel der Kamerafahrt: age s nach dem Treffer, dir waagrecht (Länge 1) vom Einschlag weg
export function boomCamEye(p, dir, age, groundAt = () => -1e9) {
  const C = BOOM_CAM, d = C.d1 + C.drift*Math.max(0, age - C.ease), x = p[0] + dir[0]*d, z = p[2] + dir[2]*d;
  return [x, Math.max(p[1] + C.h1, groundAt(x, z) + C.clear), z];
}
// Kamerafahrt: von from (Auge vor dem Treffer) zum Ziel; weicher Anfang und weiches Ende
export function boomCamPath(from, p, dir, age, groundAt = () => -1e9) {
  const k = Math.min(1, Math.max(0, age)/BOOM_CAM.ease), e = k*k*(3 - 2*k), E = boomCamEye(p, dir, age, groundAt);
  const x = from[0] + (E[0] - from[0])*e, z = from[2] + (E[2] - from[2])*e;
  return [x, Math.max(from[1] + (E[1] - from[1])*e, groundAt(x, z) + Math.min(BOOM_CAM.clear, 0.3 + e*BOOM_CAM.clear)), z];
}
// Richtung (waagrecht, Länge 1) vom Explosionspunkt p zur Kamera. from: Auge im Bild davor; blocked(a, b): Sicht a -> b verdeckt?
export function boomCamDir(p, from, blocked = () => false) {
  let dx = from ? from[0] - p[0] : 0, dz = from ? from[2] - p[2] : 1, l = Math.hypot(dx, dz);
  if (l < 0.3) { dx = 0; dz = 1; l = 1; }
  dx /= l; dz /= l;
  for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
    const c = Math.cos(a), sn = Math.sin(a), d = [dx*c - dz*sn, 0, dx*sn + dz*c], e = boomCamEye(p, d, BOOM_CAM.ease), e2 = boomCamEye(p, d, CHARGE.delay);
    if (!blocked(e, p) && !blocked(e2, e)) return d;   // frei am Ende der Fahrt und auf dem Weg zurück (drift)
  }
  return [dx, 0, dz];
}
// Jüngste Explosion, solange die Außenansicht gilt (ab dem Treffer, sonst null). now: performance.now()
export function boomView(now) {
  const b = booms[booms.length - 1], h = b ? b.h ?? b.t : 0;
  return b && now - h >= 0 && now - h < CHARGE.delay*1000 ? b : null;
}
// Ladung zünden (Prompt 283). p: Lage der Drohne. o: from (Lage der Drohne), v (Geschwindigkeit), q (Lage im Raum),
// obj ({ kind, ref }: getroffenes Objekt) und aim (Mitte des Objekts). Mit Objekt fliegt die Drohne erst hinein: Der Einschlag
// liegt 60 % des Wegs zur Mitte, die Drohne braucht dafür lead Sekunden (mit ihrem Tempo, 0,03 bis 0,3 s), erst dann zündet die
// Ladung. Ergebnis: der Eintrag in booms.
export function chargeBoom(p, o = {}) {
  const now = performance.now(), from = (o.from || p).slice(), v = o.v || [0, 0, 0];
  const at = o.aim ? vAdd(from, vScale(vSub(o.aim, from), 0.6)) : p.slice(), dist = vLen(vSub(at, from));
  const lead = dist > 0.01 ? Math.min(0.3, Math.max(0.03, dist/Math.max(vLen(v), 5))) : 0;
  const b = { p: at, t: now + lead*1000, h: now, from, q: (o.q || [0, 0, 0, 1]).slice(), seed: Math.floor(now*7.3) % 100000, obj: o.obj || null };
  fx.boom(lead); booms.push(b); while (booms.length > 8) booms.shift();
  if (o.obj) o.obj.ref.boomT = b.t;   // ab da ist das Objekt zerstört (Darstellung)
  return b;
}
// Welche Ziele der Auftrag hat (F2: „Gemischt“ = hunt4 hat Fahrzeuge und Drohnen; die Aufklärung nutzt die Fahrzeuge mit)
export const huntDrones = () => scen.id === 'hunt' || scen.id === 'hunt4';
export const huntCars = () => scen.id === 'hunt2' || scen.id === 'hunt4' || scen.id === 'recon';
export const chargeOn = () => (mis.flight ?? cfg.flight) === 'tactical' && /^hunt/.test(scen.id) && !diff().balloons;   // fest mit dem Auftrag: immer bei Aufträgen zum Zerstören, nie in der Aufklärung (Prompt 236); Lernen: Ballons
// Scharf machen (Prompt 226): einmal je Drohne, sobald sie CHARGE.arm Meter über Grund war; auch in der DIS-Übung. Vorher kein Ziel, keine Zündung.
// chargeLeft: Meter bis scharf, 0 = scharf, null = keine Ladung (Anzeige im OSD, Prompt 232)
export function chargeLeft() { const s = game.sim; return st.done || !(chargeOn() || ((mis.flight ?? cfg.flight) === 'dis' && scen.id === 'real' && rw.on)) ? null : s.armed ? 0 : Math.max(0, CHARGE.arm - (s.p[1] - solidH(s.p[0], s.p[2]) - PHYS.foot)); }
// Scharfe Ladung und Berührung mit Boden, Hindernis oder Gebäude: sie zündet, auch ohne Schadensmodell (Nutzer, Prompt 249).
// Vorher blieb die Drohne ohne Schadensmodell mit scharfer Ladung einfach liegen. Danach kommt die nächste Drohne (chargeDue).
// Erst nach einem Moment ohne Berührung (armAir): Wird die Ladung auf einem hohen Dach scharf, zündet sie nicht sofort.
function chargeTouch() {
  const s = game.sim;
  if (!s.armed || game.state !== 'fly') return;
  if (!s.touch) { s.armAir = true; return; }
  if (s.armAir && chargeLeft() === 0) crash('Aufprall');
}
function chargeArm() { if (!game.sim.armed && chargeLeft() === 0) { game.sim.armed = true; banner('LADUNG SCHARF', 'Zündet bei Aufprall oder am Ziel'); } }
// Ladung gezündet, die nächste Drohne kommt von selbst: kein Neustart durch Tippen oder Taste, kein Zurückspulen (Prüfung Nr. 6, 7)
const chargeWait = () => chargeOn() && !!game.sim.armed && game.state === 'crashed' && !st.done;
// Nach dem Zünden: neue Drohne fällig? Liefert true, wenn jetzt eine neue Drohne starten soll (Aufrufer setzt sie an den Start).
export function chargeDue(now = performance.now()) {
  return chargeWait() && (!!game.sim.skip || now - (game.sim.crashT || 0) > CHARGE.delay*1000);
}
// Wartezeit überspringen (Nutzer, Prompt 285): R, Tippen oder eine Taste an der Funke holt die nächste Drohne sofort, aber erst
// CHARGE.skip Sekunden nach der Zündung. So beendet ein Tastendruck, der noch vom Anflug stammt, den Einschlag nicht aus Versehen.
// Auftrag, Treffer und Zeit bleiben wie bei der normalen Wartezeit.
export const chargeCanSkip = (now = performance.now()) => chargeWait() && now - (game.sim.crashT || 0) > CHARGE.skip*1000;
export function chargeSkip(now = performance.now()) { if (!chargeCanSkip(now)) return false; game.sim.skip = true; return true; }
export function chargeNext() { st.drones++; game.tries++; game.payload = CHARGE.mass*PHYS.mass; }
export const chargeDrones = () => st.drones;
const lead = { s: 0, t: 0, x: 0, y: 0, z: 0, yaw: 0, ok: false, dist: 0, trail: [], trailT: 0, route: null };
// Echte Welt (S3): Fahrzeuge der Jagd auf den Straßen (3 geparkt, 4 fahrend) und das Auto der Verfolgung auf einem langen Weg,
// der 30 bis 150 m vom Startplatz beginnt. Ohne Straßen leer (das Menü sperrt die Modi dann).
export function vehLayoutReal(R) {
  const G = rwRoads(), h = rw.meta.home;
  return G ? { parked: parkSpots(G, h, 3, R), routes: roadRoutes(G, h, 4, R) } : { parked: [], routes: [] };
}
export function leadRouteReal(R) {
  const G = rwRoads(); if (!G) return null;
  return roadRoutes(G, rw.meta.home, 1, R, { min: 2000, max: 3500, d0: 30, d1: 150 })[0] || roadRoutes(G, rw.meta.home, 1, R, { min: 1500, max: 3000, d0: 0, d1: 400 })[0] || null;
}
export const followLead = () => lead;

// Landeplattform: Mitte des Abschnitts von Tor 3 zu Tor 4, flach am Boden. In der echten Welt ein flacher Platz (T3); c[1] = Boden.
export const PAD = { c: [72.5, 0, -45] };
const PAD_MAP = PAD.c.slice(), PICKUP_MAP = PICKUP.slice(), DROPS_MAP = DROPS.map(d => d.slice());

/* ---------- Echte Welt: Aufstellung über den Platzierungsdienst (Etappe T3) ---------- */
// Ziel-Drohnen: 6 Bereiche 40 bis 320 m um den Start, 9 bis 16 m über dem Boden; die drei mit fester Strecke nur dort, wo die
// ganze Strecke 2,5 m frei und 4 m über dem Boden ist. Dazu 3 Schweber. Findet der Dienst weniger, gibt es weniger Ziele.
export function huntLayoutReal(R) {
  const W = placeReal(), h = game.home, regions = [], statics = [];
  for (let i = 0; i < HUNT_N; i++) for (let k = 0; k < 40; k++) {
    const p = freeAir(W, h, 40, 320, 9, 16, 3, R, 10);
    if (!p || regions.some(q => Math.hypot(p[0] - q[0], p[2] - q[2]) < 2*REGION)) continue;
    if (huntRoutePts(i, p).every(q => W.free(q, 2.5) && q[1] > W.groundH(q[0], q[2]) + 4)) { regions.push(p); break; }
  }
  for (let k = 0; k < 60 && statics.length < 3; k++) {
    const p = freeAir(W, h, 30, 280, 8, 14, 2, R, 10);
    if (p && [...regions, ...statics].every(q => Math.hypot(p[0] - q[0], p[2] - q[2]) > 20)) statics.push(p);
  }
  return { regions, statics, gh: solidH, free: W.free };
}
// Luftziele: Starrflügler als Achte (zwei Kreise mit 60 m, die sich berühren) und als Kreis mit 120 m um den Start, je 25 m über
// dem höchsten Boden und frei; der Kreis mindestens 7 m über der Achte (wie auf der Spielkarte). Hubschrauber 18 bis 30 m, Sechs-
// Rotoren 17 bis 22 m über dem Boden mit freien Wegen. Fehlt eine Strecke, fehlt das Ziel.
export function airLayoutReal(R) {
  const W = placeReal(), h = game.home, B = W.bounds, cx = Math.min(B[2] - 140, Math.max(B[0] + 140, h[0])), cz = Math.min(B[3] - 70, Math.max(B[1] + 70, h[1]));
  const A = airCircle(W, [cx - 60, cz], 60), C = airCircle(W, [cx + 60, cz], 60), E = airCircle(W, h, 120), alt8 = Math.max(A.alt, C.alt);
  const planes = [{ loops: [[A.c[0], A.c[1], 60, 1], [C.c[0], C.c[1], 60, -1]], alt: alt8, speed: 14 },
    { loops: [[E.c[0], E.c[1], 120, -1]], alt: Math.max(E.alt, alt8 + 7), speed: 15 }];
  const rotors = [];
  for (const [kind, n, o] of [['heli', 4, { hMin: 18, hMax: 30 }], ['heli', 4, { hMin: 18, hMax: 30 }], ['hexa', 3, { hMin: 17, hMax: 22, rMax: 200 }], ['hexa', 3, { hMin: 17, hMax: 22, rMax: 200 }]]) {
    const wps = airWaypoints(W, h, n, R, o);
    if (wps) rotors.push([kind, wps]);
  }
  return { planes, rotors, gh: solidH };
}
// Plätze: Landeplatz 60 bis 150 m vom Start (Rückfall 15 bis 400 m), Abholplatz 10 bis 30 m, 4 Lieferplätze 60 bis 200 m, je
// 25 m auseinander. Halbe Breite 3 m (größte Stufe), damit derselbe Platz für jede Stufe passt. Ohne Fund: neben dem Start.
function spotReal(W, R, rMin, rMax, need, away = []) {
  const ok = p => p && away.every(q => Math.hypot(p[0] - q[0], p[2] - q[2]) > 25);
  for (let k = 0; k < 6; k++) { const p = flatSpot(W, game.home, rMin, rMax, 3, need, R, 100); if (ok(p)) return p; }
  for (let k = 0; k < 6; k++) { const p = flatSpot(W, game.home, 15, 400, 3, need, R, 100); if (ok(p)) return p; }
  const x = game.home[0] + 8 + 6*away.length, z = game.home[1];
  return [x, solidH(x, z), z];
}
function spotsReal(R) {
  const W = placeReal();
  if (scen.id === 'landing') { const p = spotReal(W, R, 60, 150, 6); PAD.c[0] = p[0]; PAD.c[1] = p[1]; PAD.c[2] = p[2]; }
  if (scen.id === 'deliver') {
    const pk = spotReal(W, R, 10, 30, 4), ds = [];
    for (let i = 0; i < 4; i++) ds.push(spotReal(W, R, 60, 200, 5, [pk, ...ds]));
    PICKUP.splice(0, 3, ...pk); ds.forEach((d, i) => DROPS[i].splice(0, 3, ...d));
  }
}
// Foto 3D (Abschluss, Prompt 207): Plätze stehen beim Aufstellen auf dem Boden, der da ist (oft noch Gelände, weil das Mesh dort noch
// nicht geladen ist). Kommt das Mesh später, liegt der Boden der Physik bis etwa 1 m anders (Gras, gemessen 1,24 m am AXA-Start):
// die Platte versinkt oder schwebt, und die Landung zählte nicht. Darum alle 0,5 s nachführen: Höhe = höchster Boden unter der Platte
// (3 x 3 Proben, halbe Breite 3 m wie beim Aufstellen). Nicht, solange die Drohne näher als 8 m ist (sie könnte darauf stehen).
const follow = { t: 0 };
export function spotsFollow(h, s, gh = solidH) {
  if (!rw.on || (follow.t -= h) > 0) return false;
  follow.t = 0.5;
  const list = scen.id === 'landing' ? [PAD.c] : scen.id === 'deliver' ? [PICKUP, ...DROPS] : [];
  let moved = false;
  for (const c of list) {
    if (Math.hypot(s.p[0] - c[0], s.p[2] - c[2]) < 8) continue;
    let y = -Infinity;
    for (const dx of [-3, 0, 3]) for (const dz of [-3, 0, 3]) y = Math.max(y, gh(c[0] + dx, c[2] + dz));
    if (Number.isFinite(y) && Math.abs(y - c[1]) > 0.05) { c[1] = y; moved = true; }
  }
  if (moved) scen.version++;   // Modell der Plätze neu bauen
  return moved;
}
function spotsMap() { PAD.c.splice(0, 3, ...PAD_MAP); PICKUP.splice(0, 3, ...PICKUP_MAP); DROPS_MAP.forEach((d, i) => DROPS[i].splice(0, 3, ...d)); }
const LAND_HOLD = 1.0;         // so lange ruhig stehen, in s

/* ---------- Ablauf ---------- */
const st = { drones: 1, hits: 0, score: 0, carry: false, deliv: 0, inBand: 0, done: false, takeoff: null, onPad: false, hard: false, hold: 0, vPrev: [0, 0, 0] };
// Schlüssel der Bestzeit je Welt, Stufe (außer Mittel) und in der Jagd je Zahl der nötigen Treffer (Prüfung Nr. 9)
function scenBestKey(id, d, x) {
  return (id === 'real' || !rw.on ? id : id + '.real') + (d === 'easy' || d === 'hard' ? '.' + d : '') + (/^hunt/.test(id) ? '.x' + (x || 5) : '');
}
function reset() {
  mis.flight = cfg.flight; mis.diff = cfg.diff; mis.huntX = cfg.huntX;
  // Stufe oder Treffer im Menü geändert und dann Neustart (R): Bestzeit unter dem neuen Schlüssel (Fehlersuche 01.12.2026)
  if (scen.id) { const k = scenBestKey(scen.id, mis.diff, mis.huntX); if (k !== game.bestScen) { game.bestScen = k; loadBest(); } }
  task.gateExtra = diff().gateExtra || 0;   // Tor-Toleranz nach Stufe
  if (scen.id === 'rings' || scen.id === 'slalom' || !rings.length) newLayout();
  st.carry = false; st.deliv = 0; st.inBand = 0; game.payload = 0; st.drones = 1; booms.length = 0;
  if (chargeOn()) game.payload = CHARGE.mass*PHYS.mass;   // Sprengladung unter der Drohne (schwerer)
  if (rw.on) spotsReal(rng(layoutSeed ?? Math.floor(Math.random()*1e9))); else spotsMap();
  scen.version++;
  if (scen.id === 'deliver') {   // zufällige Reihenfolge von 3 der 4 Plattformen
    const idx = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    dropOrder.length = 0; dropOrder.push(...idx.slice(0, DELIVER_N));
    scen.version++;
  }
  st.hits = 0; recon.o = null; recon.lo = null; recon.t = 0; recon.seen.clear(); const lr = () => rng(layoutSeed ?? Math.floor(Math.random()*1e9));
  if (scen.id === 'follow') { lead.s = 0; lead.t = 0; lead.trail = []; lead.trailT = 0; lead.route = rw.on ? leadRouteReal(lr()) : null; const r = routeAt(lead.route || ROUTES[0], 0); lead.x = r.x; lead.y = r.y; lead.z = r.z; lead.yaw = r.yaw; }
  if (huntDrones()) initTargets(diff().huntSpeed, rw.on ? huntLayoutReal(lr()) : null); if (huntCars()) initVehicles(diff().huntSpeed, rw.on ? vehLayoutReal(lr()) : null); if (scen.id === 'hunt3') initAircraft(diff().huntSpeed, rw.on ? airLayoutReal(lr()) : null); st.score = 0; st.done = false; st.takeoff = null; st.onPad = false; st.hard = false; st.hold = 0; st.vPrev = [0, 0, 0]; }
export function scenDone() { return st.done; }
// Auswertung nach erfüllter Mission als Zeilen (F2): Zeit mit Vergleich zur Bestzeit, dann Versuche, Treffer, Drohnen, Punkte
export function scenResultLines() {
  const r = st.done && st.result; if (!r) return [];
  const cmp = !r.rated ? 'ohne Wertung (Lernhilfe an)' : r.best === null ? 'erste Bestzeit' : r.time < r.best ? 'neue Bestzeit, vorher ' + fmtTime(r.best) : 'Bestzeit ' + fmtTime(r.best) + ', +' + (r.time - r.best).toFixed(2) + ' s';
  const more = [r.tries + (r.tries === 1 ? ' Versuch' : ' Versuche')];
  if (r.hits !== null) more.push((scen.id === 'recon' ? 'Aufgeklärt ' : 'Treffer ') + r.hits + '/' + r.need);
  if (r.drones !== null) more.push(r.drones + (r.drones === 1 ? ' Drohne' : ' Drohnen'));
  if (r.score !== null) more.push(r.score + ' Punkte');
  return ['Zeit ' + fmtTime(r.time) + ' \u00b7 ' + cmp, more.join(' \u00b7 ')];
}
// Lagebild vor dem Start (F2): Ziel und Regeln des Auftrags in zwei Sätzen, oder null (Freiflug). o: { tactical, diff, huntX }
export function scenBrief(id, o = {}) {
  const d = DIFF[o.diff] || DIFF.mid, tot = { hunt: 9, hunt2: 7, hunt3: 6, hunt4: 16 }[id], n = Math.min(o.huntX || 5, tot || 0);
  const goal = { gates: 'Alle 8 Tore der Reihe nach durchfliegen, Runde für Runde.', rings: 'Alle 8 Ringe der Reihe nach durchfliegen.', slalom: 'Alle 5 Stangen auf der angezeigten Seite umfliegen.',
    landing: 'Zur Plattform fliegen und sanft landen.', deliver: DELIVER_N + ' Pakete vom orangen Platz zu den blauen Plattformen bringen.', follow: 'Dem orangen Auto ' + FOLLOW.need + ' s lang folgen.',
    recon: RECON.need + ' Ziele aufklären: Fahrzeuge, Vögel oder Boote.', hunt: n + ' von 9 Ziel-Drohnen treffen.', hunt2: n + ' von 7 Fahrzeugen treffen.', hunt3: n + ' von 6 Luftzielen treffen.',
    hunt4: n + ' von 16 Zielen treffen: Fahrzeuge und Ziel-Drohnen.' }[id];
  if (!goal) return null;
  const rule = tot ? (o.tactical && !d.balloons ? 'Sprengladung: scharf ab ' + CHARGE.arm + ' m über Grund, zündet beim Aufprall. Danach kommt eine neue Drohne.' : d.balloons ? 'Den Ballon über dem Ziel treffen.' : 'Berührung zählt als Treffer.')
    : id === 'recon' ? 'Ein Ziel zählt nach ' + RECON.hold + ' s am Stück im Fadenkreuz, höchstens ' + RECON.dMax + ' m entfernt und nicht verdeckt.'
    : id === 'landing' ? 'Höchstens ' + d.landV + ' m/s beim Aufsetzen, dann 1 s ruhig stehen.'
    : id === 'deliver' ? 'Tief und langsam über dem Platz schweben.' + (d.flyDrop ? ' In „Lernen“ reicht der Überflug.' : '')
    : id === 'follow' ? FOLLOW.dMin + ' bis ' + (d.followMax || FOLLOW.dMax) + ' m Abstand, ' + FOLLOW.hMin + ' bis ' + FOLLOW.hMax + ' m Höhe.'
    : 'Das nächste Ziel leuchtet grün. Die Zeit läuft ab dem Abheben.';
  return [goal, rule];
}
// Mission erfüllt (Prompt 197): 2,5 s nach dem Ziel steht alles still (game.state 'done'), die Anzeige nennt Zeit und Versuche;
// Neustart (R, Tippen) beginnt eine neue Mission mit Versuch 1. Gilt für alle Aufgaben mit Ziel. Liefert true beim Umschalten.
export const MISSION = { hold: 2.5 };
export function missionEnd(now = performance.now()) {
  if (!st.done || (game.state !== 'fly' && game.state !== 'crashed')) { if (!st.done) st.doneT = 0; return false; }
  if (!st.doneT) st.doneT = now;
  if (game.state === 'fly' && now - st.doneT < MISSION.hold*1000) return false;   // nach dem Ziel abgestürzt: gleich erfüllt (Prüfung Nr. 2)
  game.state = 'done'; return true;
}

// Schnittpunkt der Strecke a->b mit der Ebene durch c (Normale n), nur in Richtung n.
function crossed(a, b, c, n) {
  const da = vDot(vSub(a, c), n), db = vDot(vSub(b, c), n);
  if (!(da < 0 && db >= 0)) return null;
  return vAdd(a, vScale(vSub(b, a), da/(da - db)));
}
function finish(time) {
  const s = game.sim, old = game.best, cnt = /^hunt/.test(scen.id) || scen.id === 'recon';
  s.lastLap = time; s.lapStart = null; st.done = true;
  // Auswertung für die Anzeige am Ende (F2)
  st.result = { time, best: old, rated: bestOk(), tries: game.tries, hits: cnt ? st.hits : null, need: cnt ? (scen.id === 'recon' ? RECON.need : huntNeed()) : null,
    drones: chargeOn() ? st.drones : null, score: scen.id === 'hunt3' ? st.score : null };
  if (bestOk() && (game.best === null || time < game.best)) { game.best = time; saveBest(); banner('AUFTRAG ERFÜLLT', 'Neue Bestzeit ' + fmtTime(time), 4); fx.beep(1320, 0.25); }
  else banner('AUFTRAG ERFÜLLT', fmtTime(time), 4);
}
function advance(count) {
  const s = game.sim;
  if (s.next === 0) { s.lapStart = s.t; say('Zeit läuft', 1.2); }
  fx.beep(880 + s.next*40, 0.09);
  s.next++;
  if (s.next === count) finish(s.t - s.lapStart);
}

const ringPassed = (g, a, b) => { const p = crossed(a, b, g.c, g.n); if (!p) return false; const d = vSub(p, g.c); return vLen(vSub(d, vScale(g.n, vDot(d, g.n)))) < diff().ringR - ringTube(); };
function checkRing(a, b) {
  if (st.done) return;
  if (ringPassed(rings[game.sim.next], a, b)) advance(rings.length);
}
function collideRings(h) {
  const s = game.sim, lim = ringTube() + PHYS.radius;
  for (const g of rings) {
    const d = vSub(s.p, g.c);
    if (vLen(d) > diff().ringR + lim) continue;
    const inPlane = vSub(d, vScale(g.n, vDot(d, g.n))), l = vLen(inPlane);
    if (l < 1e-6) continue;
    const dv = vSub(d, vScale(inPlane, diff().ringR/l)), dist = vLen(dv);   // Abstand zur Rohrmitte
    if (dist < lim && dist > 1e-9 && contact(vScale(dv, 1/dist), lim - dist, h)) return true;
  }
  return false;
}

function checkPole(a, b) {
  if (st.done) return;
  const g = poles[game.sim.next], p = crossed(a, b, g.c, g.n);
  if (!p) return;
  const lat = vDot(vSub(p, g.c), g.r);
  if (Math.abs(lat) > diff().slalomW || p[1] > SLALOM_H + 0.5) return;
  if (lat*g.side > 0) advance(poles.length);
  else say('Falsche Seite', 1.2);
}
function collidePoles(h) {
  for (const c of poleCols) if (collide(c, h)) return true;
  return false;
}

function checkLanding(a, b, h) {
  const s = game.sim;
  spotsFollow(h, s);
  landAid(s, h);
  if (st.done) return;
  if (st.takeoff === null && lifted(s)) { st.takeoff = s.t; s.lapStart = s.t; }
  const onPad = s.p[1] - PHYS.foot - PAD.c[1] < 0.03 && Math.abs(s.p[0] - PAD.c[0]) < diff().padHalf && Math.abs(s.p[2] - PAD.c[2]) < diff().padHalf;
  if (onPad && !st.onPad && st.takeoff !== null) {
    const hard = vLen(st.vPrev) > diff().landV;
    st.hard = st.hard || hard;   // einmal zu hart bleibt zu hart, bis die Drohne wieder abhebt
    if (hard) say('Zu hart aufgesetzt', 1.5);
  }
  if (onPad && !st.hard && st.takeoff !== null && vLen(s.v) < 0.3) {
    st.hold += h;
    if (st.hold >= LAND_HOLD) finish(s.t - st.takeoff);
  } else st.hold = 0;
  if (s.p[1] - PHYS.foot - PAD.c[1] > 0.2) st.hard = false;   // nach hartem Aufsetzen erst wieder abheben (Abpraller zählen nicht)
  st.onPad = onPad; st.vPrev = s.v.slice();
}

// Jagd: Ziele bewegen sich im Physikschritt; Zeit läuft ab dem Abheben, Ziel nach cfg.huntX Treffern
export const huntTotal = () => scen.id === 'hunt4' ? (vehicles.length || 7) + (targets.length || 9) : scen.id === 'hunt2' ? (vehicles.length || 7) : scen.id === 'hunt3' ? (aircraft.length || 6) : (targets.length || 9);
export const huntNeed = () => Math.min((mis.huntX ?? cfg.huntX) || 5, huntTotal());
// Abgehoben: mehr als 0,1 m über dem Boden. Die Drohne erscheint 5 mm über dem Boden und galt sonst sofort als gestartet (Prüfung Nr. 3).
const lifted = s => !s.grounded && s.p[1] - PHYS.foot - solidH(s.p[0], s.p[2]) > 0.1;
const HUNT_OFF = [0, -1e6, 0];
// Gerade getroffenes Ziel für die Explosion (Prompt 283): { obj, aim } oder leer. Neu getroffen: noch ohne boomT.
function huntHitObj() {
  for (const v of vehicles) if (v.state === 'hit' && v.boomT === undefined) return { obj: { kind: 'veh', ref: v }, aim: [v.x, (v.y || 0) + VEH_HALF[1], v.z] };
  for (const t of targets) if (t.state !== 'fly' && t.boomT === undefined && huntDrones()) return { obj: { kind: 'tgt', ref: t }, aim: t.p };
  for (const t of aircraft) if (t.state !== 'fly' && t.boomT === undefined && scen.id === 'hunt3') return { obj: { kind: 'air', ref: t }, aim: t.p };
  return {};
}
function checkHunt(a, b, h) {
  const s = game.sim;
  if (chargeOn() && !s.armed) a = b = HUNT_OFF;   // Ladung noch nicht scharf: Ziele bewegen sich weiter, zählen aber nicht (Prompt 226, Prüfung Nr. 1)
  if (st.takeoff === null && lifted(s)) { st.takeoff = s.t; s.lapStart = s.t; }
  const bal = !!diff().balloons;
  let n, pts = 0;
  if (scen.id === 'hunt3') { const left = aircraftLeft(); pts = stepAircraft(h, a, b, bal); n = left - aircraftLeft(); st.score += pts; }   // Punkte je Art
  else n = (huntCars() ? stepVehicles(h, a, b, PHYS.radius, bal) : 0) + (huntDrones() ? stepTargets(h, a, b, s.p, bal) : 0);
  if (!n || st.done) return;
  st.hits += n;
  if (bal) fx.pop(); else fx.beep(1100, 0.12);
  if (st.hits >= huntNeed()) finish(s.t - (st.takeoff ?? s.t));
  else if (!chargeOn()) banner(bal ? 'BALLON GETROFFEN' : 'ZIEL GETROFFEN', st.hits + ' / ' + huntNeed() + (pts ? '  +' + pts + ' Punkte' : ''));
  if (chargeOn()) { chargeBoom(s.p, { from: s.p, v: s.v, q: s.q, ...huntHitObj() }); if (!st.done) { crash('Sprengladung im Ziel gezündet, Treffer ' + st.hits + ' / ' + huntNeed()); game.crashes--; } else { fx.crash(); game.payload = 0; s.armed = false; } return; }   // Treffer ist kein Absturz   // Ladung gezündet, Drohne verbraucht
  if (!bal) game.pendingRespawn = true;   // Drohne startet neu am Startplatz, kein Einschlag nach dem Anflug. Mit Ballons: weiterfliegen
}

// Paketlieferung: tief (unter 1,2 m) und langsam (unter 2,5 m/s) über dem Platz schweben
function checkDeliver(a, b, h) {
  const s = game.sim;
  spotsFollow(h, s);
  if (st.done) return;
  if (st.takeoff === null && lifted(s)) { st.takeoff = s.t; s.lapStart = s.t; }
  const tgt = st.carry ? DROPS[dropOrder[st.deliv]] : PICKUP;
  landAid(s, h);
  const over = Math.hypot(s.p[0] - tgt[0], s.p[2] - tgt[2]) < dropR(), alt = s.p[1] - PHYS.foot - tgt[1];
  const near = over && alt < 1.2 && vLen(s.v) < 2.5;
  const drop = st.carry && diff().flyDrop && over && alt < 12;   // Lernen: Abwurf im Überflug
  st.hold = near ? st.hold + h : 0;
  if (st.hold < DROP_HOLD && !drop) return;
  st.hold = 0;
  if (!st.carry) {
    st.carry = true; game.payload = 0.25*PHYS.mass;   // Paket: ein Viertel der Drohnenmasse (Schätzung)
    banner('PAKET AUFGENOMMEN', 'Lieferung ' + (st.deliv + 1) + ' / ' + DELIVER_N, 2); fx.beep(990, 0.12);
  } else {
    st.carry = false; game.payload = 0; st.deliv++; fx.beep(1180, 0.15);
    if (st.deliv >= DELIVER_N) finish(s.t - st.takeoff);
    else banner(drop ? 'PAKET ABGEWORFEN' : 'GELIEFERT', st.deliv + ' / ' + DELIVER_N, 2);
  }
}
// Verfolgung: Auto fährt los, sobald die Drohne abhebt; Zeit im Abstandsband zählt
function checkFollow(a, b, h) {
  const s = game.sim;
  if (st.done) return;
  if (st.takeoff === null && lifted(s)) { st.takeoff = s.t; s.lapStart = s.t; }
  if (st.takeoff !== null) {
    lead.t += h;
    lead.s += (9 + 4*Math.sin(lead.t*0.25))*(diff().followSpeed ?? diff().huntSpeed)*h;
    const r = routeAt(lead.route || ROUTES[0], lead.s); lead.x = r.x; lead.y = r.y; lead.z = r.z; lead.yaw = r.yaw;
    if (diff().leadTrail && (!lead.trail.length || lead.t - lead.trailT > 0.2)) {   // Leuchtspur: alle 0,2 s ein Punkt, höchstens 8 s
      lead.trail.push([lead.x, lead.y + 0.4, lead.z]); lead.trailT = lead.t; if (lead.trail.length > 40) lead.trail.shift();
    }
  }
  lead.dist = Math.hypot(s.p[0] - lead.x, s.p[2] - lead.z);
  const alt = s.p[1] - PHYS.foot - lead.y;   // Höhe über der Straße des Autos (echte Welt: Gelände)
  lead.ok = st.takeoff !== null && lead.dist >= FOLLOW.dMin && lead.dist <= (diff().followMax || FOLLOW.dMax) && alt >= FOLLOW.hMin && alt <= FOLLOW.hMax;
  if (lead.ok) st.inBand += h;
  if (st.inBand >= FOLLOW.need) finish(s.t - st.takeoff);
}
// Aufklärung (Prompt 234): fahrende Autos und Vögel beobachten. Ein Ziel ist aufgeklärt, wenn es RECON.hold s am Stück im
// Fadenkreuz liegt: Winkel zur Kameraachse (mit Uptilt) unter RECON.ang Grad, Abstand unter RECON.dMax m. Werte sind
// Schätzungen; Annahme: ein Auto (4 m) ist in 90 m noch gut zu erkennen, 6 Grad lassen kleine Lenkfehler zu.
export const RECON = { need: 3, hold: 4, ang: 6, dMax: 90 };
const recon = { o: null, t: 0, seen: new Set() };
// Ziele (F2): Fahrzeuge (fahrend und stehend), Vögel und in der echten Welt Boote
const reconObjs = () => [...vehicles.filter(v => v.state !== 'hit').map(v => [v, [v.x, v.y + VEH_HALF[1], v.z]]), ...birds.map(b => [b, b.p]), ...(rw.on ? boats.list.map(b => [b, [b.x, b.y + 0.5, b.z]]) : [])].filter(([o]) => !recon.seen.has(o));
export const reconHold = () => recon.o ? recon.t : 0;
// Freie Sicht von a nach p? Spielkarte: kein dickes Hindernis (Gebäude, über 1 m) dazwischen; Stangen und Stämme verdecken nicht.
// Echte Welt: Gelände (und 3D-Mesh) an 11 Punkten der Strecke, dazu die Gebäude aus LoD2 (Dreiecke, F2).
function reconSees(a, p) {
  if (!rw.on) return ![colliders, town].some(L => L.some(c => Math.min(c.h[0], c.h[2]) > 0.5 && segHitsBox(a, p, c)));
  for (let k = 1; k < 12; k++) { const t = k/12; if (solidH(a[0] + (p[0] - a[0])*t, a[2] + (p[2] - a[2])*t) > a[1] + (p[1] - a[1])*t + 0.5) return false; }
  return !rwSegHit(a, p);
}
function checkRecon(a, b, h) {
  const s = game.sim;
  stepVehicles(h, a, a, -9);   // Autos fahren, Berührung zählt nicht
  if (st.done) return;
  if (st.takeoff === null && lifted(s)) { st.takeoff = s.t; s.lapStart = s.t; }
  const f = qRot(qMul(s.q, qAxis([1, 0, 0], cfg.tilt*DEG)), [0, 0, -1]);
  let o = null, op = null, best = Math.cos(RECON.ang*DEG);
  for (const [x, p] of reconObjs()) { const d = vSub(p, s.p), l = vLen(d), c = vDot(d, f)/l; if (l < RECON.dMax && c > best) { best = c; o = x; op = p; } }
  // Sicht nur für das Ziel im Fadenkreuz prüfen und höchstens alle 0,1 s (Dreiecke der Gebäude kosten Zeit)
  recon.la = (recon.la || 0) + h;
  if (o) { if (recon.lo !== o || recon.la > 0.1) { recon.lo = o; recon.la = 0; recon.ls = reconSees(s.p, op); } if (!recon.ls) o = null; }
  recon.t = o && o === recon.o ? recon.t + h : 0; recon.o = o;
  if (!o || recon.t < RECON.hold) return;
  recon.seen.add(o); recon.o = null; st.hits++; fx.beep(1100, 0.12);
  if (st.hits >= RECON.need) finish(s.t - st.takeoff); else banner('ZIEL AUFGEKLÄRT', st.hits + ' / ' + RECON.need);
}
export const deliverState = () => ({ carry: st.carry, deliv: st.deliv, inBand: st.inBand });

const TASKS = {
  gates:   { check: checkGate, collide: null },
  rings:   { check: checkRing, collide: collideRings },
  slalom:  { check: checkPole, collide: collidePoles },
  landing: { check: checkLanding, collide: null },
  hunt:    { check: checkHunt, collide: null, early: true },
  hunt2:   { check: checkHunt, collide: null, early: true },
  hunt3:   { check: checkHunt, collide: null, early: true },
  hunt4:   { check: checkHunt, collide: null, early: true },
  deliver: { check: checkDeliver, collide: null },
  follow:  { check: checkFollow, collide: null },
  recon:   { check: checkRecon, collide: null },
  free:    { check() {}, collide: null },
  vbs:     { check() {}, collide: null },
  real:    { check() {}, collide: null }
};
task.reset = reset; task.hold = chargeWait; task.canSkip = chargeCanSkip; task.skip = chargeSkip;

// Szenario wählen. Danach respawn() aufrufen. real: in der echten Welt (Freiflug „real“ immer; Ringe ab Etappe T2)
export function setScenario(id, real = id === 'real') {
  if (!TASKS[id]) id = 'gates';
  game.tries = 0;   // neue Mission: der nächste Start ist Versuch 1
  scen.id = id; scen.version++;
  // Echte Welt nur mit geladenem Gelände; Start auf der flachsten Stelle (Werkzeug), Nase zur Mitte des Gebiets (Altstadt)
  rw.on = real && rw.ready;
  if (rw.on && (id === 'rings' || id === 'slalom')) rings.length = 0;   // neue Anordnung beim nächsten Neustart (reset)
  game.home = rw.on ? rw.meta.home.slice() : id === 'free' ? TOWN.start.slice() : id === 'vbs' ? DIS_PREVIEW.home.slice() : [0, 0];   // Startpunkt im Freiflug (TOWN.start), der Pilot steht dort
  // Blick beim Start: vorgegeben im Gebiet (meta.homeYaw, Grad nach Kompass; AXA Campus), sonst zur Mitte des Gebiets
  game.homeYaw = !rw.on ? 0 : rw.meta.homeYaw !== undefined ? -rw.meta.homeYaw*Math.PI/180 : Math.atan2(game.home[0], game.home[1]);
  const pp = placePilot(); PILOT[0] = pp[0]; PILOT[1] = pp[1] + PILOT_POS.antenna; PILOT[2] = pp[2];   // Signal geht von der Funke des Piloten aus
  // Bestzeit je Welt, Stufe (außer Mittel) und in der Jagd je Zahl der nötigen Treffer (Prüfung Nr. 9)
  game.bestScen = scenBestKey(id, cfg.diff, cfg.huntX);
  const chk = TASKS[id].check; task.check = /^hunt/.test(id) || id === 'real' ? (a, b, h) => { chargeArm(); chk(a, b, h); chargeTouch(); } : chk;   // Scharf machen in jedem Schritt, wo es eine Ladung gibt
  task.collide = TASKS[id].collide; task.early = !!TASKS[id].early;
  loadBest();
}

/* ---------- Anzeige ---------- */
// Aufgabe mit Ziel (nicht Freiflug, echte Welt frei, DIS-Grundtypen): dort zählt das OSD die Versuche (Prompt 197)
export const scenHasGoal = () => !['free', 'real', 'vbs'].includes(scen.id);
export function scenLabel() {
  const s = game.sim;
  if (scen.id === 'gates') return `TOR ${s.next + 1}/${gates.length}`;
  if (scen.id === 'free') return 'FREIFLUG';
  if (scen.id === 'vbs') return 'DIS-GRUNDTYPEN';
  if (scen.id === 'real') { const n = osdOn(cfg.osd, 'place') ? rwNearName(s.p[0], s.p[2]) : '', m = cfg.verbund ? 'DIS' : 'ECHTE WELT'; return n ? m + ' · ' + n.toUpperCase() : m; }   // DIS-Modus: echte Welt im Verbund
  if (scen.id === 'recon') return st.done ? 'ZIEL' : `AUFGEKLÄRT ${st.hits}/${RECON.need}` + (recon.o ? ' · ' + recon.t.toFixed(1) + 'S' : '');
  if (scen.id === 'deliver') return st.done ? 'ZIEL' : st.carry ? `LIEFERN ${st.deliv + 1}/${DELIVER_N}` : `PAKET HOLEN ${st.deliv + 1}/${DELIVER_N}`;
  if (scen.id === 'follow') return st.done ? 'ZIEL' : `FOLGEN ${Math.floor(st.inBand)}/${FOLLOW.need}S ${lead.ok ? 'OK' : Math.round(lead.dist) + 'M'}`;
  if (/^hunt/.test(scen.id)) return st.done ? 'ZIEL' : `${diff().balloons ? 'BALLONS' : 'TREFFER'} ${st.hits}/${huntNeed()}` + (scen.id === 'hunt3' ? ` ${st.score}P` : '');
  if (st.done) return scen.id === 'landing' ? 'GELANDET' : 'ZIEL';
  if (scen.id === 'rings') return `RING ${s.next + 1}/${rings.length}`;
  if (scen.id === 'slalom') return `SLALOM ${s.next + 1}/${poles.length} ${poles[s.next].side > 0 ? 'RECHTS' : 'LINKS'}`;
  return 'LANDEN';
}
// Nächster Schritt in einem Satz, für den Hinweis am Start des Flugs (F1), oder null.
export function scenHint() {
  const id = scen.id;
  if (st.done) return null;
  if (id === 'gates') return 'Durch das grün leuchtende Tor fliegen';
  if (id === 'rings') return 'Durch den grün leuchtenden Ring fliegen';
  if (id === 'slalom') return 'Die Stange auf der angezeigten Seite umfliegen';
  if (id === 'landing') return 'Zur Plattform fliegen, sanft landen, 1 s ruhig stehen';
  if (id === 'deliver') return st.carry ? 'Zur blauen Plattform: tief und langsam darüber schweben' : 'Zum orangen Platz: tief und langsam darüber schweben';
  if (id === 'follow') return 'Dem orangen Auto folgen: 4 bis 12 m Abstand';
  if (id === 'recon') return 'Fahrzeug, Vogel oder Boot 4 s im Fadenkreuz halten';
  if (/^hunt/.test(id)) return chargeOn() ? (game.sim.armed ? 'Ziel treffen: die Ladung zündet beim Aufprall' : 'Erst über 10 m steigen, dann ist die Ladung scharf') : diff().balloons ? 'Den Ballon über dem Ziel treffen' : 'Das Ziel berühren';
  return null;
}
// Punkt für den Zielmarker im OSD, oder null.
export function scenTarget() {
  const s = game.sim;
  if (scen.id === 'gates') return gates[s.next] ? gates[s.next].c : null;
  if (st.done || scen.id === 'free' || scen.id === 'vbs' || scen.id === 'real') return null;   // Freiflug: kein Ziel (vorher zeigte die echte Welt auf den Landeplatz der Spielkarte)
  if (scen.id === 'deliver') { const t = st.carry ? DROPS[dropOrder[st.deliv]] : PICKUP; return [t[0], t[1] + 0.6, t[2]]; }
  if (scen.id === 'follow') return [lead.x, lead.y + 1.5, lead.z];
  if (scen.id === 'recon' || /^hunt/.test(scen.id)) {   // nächstes offenes Ziel: Fahrzeug, Drohne, Luftziel oder Ziel der Aufklärung
    let best = null, bd = 1e9;
    const see = p => { const d = vLen(vSub(p, s.p)); if (d < bd) { bd = d; best = p; } };
    if (scen.id === 'recon') for (const [, p] of reconObjs()) see(p);
    else {
      if (huntCars()) for (const v of vehicles) if (v.state !== 'hit') see([v.x, v.y + VEH_HALF[1]*2, v.z]);
      if (huntDrones()) for (const t of targets) if (t.state === 'fly') see(t.p);
      if (scen.id === 'hunt3') for (const t of aircraft) if (t.state === 'fly') see(t.p);
    }
    return best;
  }
  if (scen.id === 'rings') return rings[s.next].c;
  if (scen.id === 'slalom') { const g = poles[s.next]; return [g.c[0] + g.r[0]*g.side*2, 2, g.c[2] + g.r[2]*g.side*2]; }
  return [PAD.c[0], PAD.c[1] + 0.5, PAD.c[2]];
}
// Welches Teil des Szenario-Modells grün leuchtet, oder -1.
export function scenHighlight() {
  if (st.done || scen.id === 'gates' || scen.id === 'free' || scen.id === 'vbs') return -1;
  if (scen.id === 'deliver') return st.carry ? 1 + st.deliv : 0;
  if (scen.id === 'follow') return -1;
  return scen.id === 'landing' ? 0 : game.sim.next;
}

/* ---------- Modell ---------- */
// Viereck mit Normale passend zu out (nach außen).
function quadOut(mb, a, b, c, d, out, col) {
  if (vDot(vCross(vSub(b, a), vSub(c, a)), out) < 0) mb.quad(a, d, c, b, col); else mb.quad(a, b, c, d, col);
}
function torus(mb, g, col) {
  const U = 40, V = 8;
  const at = (u, v) => {
    const cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
    const radial = vAdd(vScale(g.e1, cu), vScale(g.e2, su));
    const tb = ringTube();
    return { p: vAdd(g.c, vAdd(vScale(radial, diff().ringR + tb*cv), vScale(g.n, tb*sv))),
             o: vAdd(vScale(radial, cv), vScale(g.n, sv)) };
  };
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
    const u0 = i/U*Math.PI*2, u1 = (i+1)/U*Math.PI*2, v0 = j/V*Math.PI*2, v1 = (j+1)/V*Math.PI*2;
    const m = at((u0+u1)/2, (v0+v1)/2);
    quadOut(mb, at(u0, v0).p, at(u1, v0).p, at(u1, v1).p, at(u0, v1).p, m.o, col);
  }
}
// Modell der Szenario-Elemente: Vertexdaten und je Element ein Teil (start, count).
export function buildScenario() {
  const mb = new MeshBuilder(), parts = [];
  const part = f => { const start = mb.count; f(); parts.push({ start, count: mb.count - start }); };
  if (scen.id === 'rings') for (const g of rings) part(() => torus(mb, g, [1.0, 0.72, 0.1]));
  if (scen.id === 'slalom') for (const g of poles) part(() => {
    mb.box(g.c, [0.08, SLALOM_H/2, 0.08], g.yaw, [0.92, 0.92, 0.9]);
    const fc = [g.c[0] + g.r[0]*g.side*0.33, SLALOM_H - 0.25, g.c[2] + g.r[2]*g.side*0.33];
    mb.box(fc, [0.25, 0.18, 0.015], g.yaw, g.side > 0 ? [0.15, 0.4, 1.0] : [0.95, 0.15, 0.12]);
  });
  if (scen.id === 'deliver') {   // Teil 0: Abholplatz (orange, mit Paketstapel), Teile 1..3: Lieferplattformen in Reihenfolge (blau)
    const plate = (c, col) => {
      mb.box([c[0], c[1] + 0.003, c[2]], [dropR(), 0.003, dropR()], 0, col);   // flache Platten: Drohne steht physikalisch auf dem Boden (c[1])
      mb.box([c[0], c[1] + 0.007, c[2]], [dropR()*0.8, 0.001, dropR()*0.8], 0, [0.92, 0.92, 0.92]);
    };
    part(() => { plate(PICKUP, [1.0, 0.5, 0.1]); for (let k = 0; k < 3; k++) mb.box([PICKUP[0] + (k - 1)*0.5, PICKUP[1] + 0.106, PICKUP[2]], [0.18, 0.1, 0.18], k*0.4, [0.62, 0.45, 0.28]); });
    for (const i of dropOrder) part(() => plate(DROPS[i], [0.15, 0.4, 0.95]));
  }
  if (scen.id === 'landing') part(() => {
    const [x, y, z] = PAD.c, w = diff().padHalf, white = [0.95, 0.95, 0.95], orange = [1.0, 0.42, 0.08];
    mb.box([x, y + 0.003, z], [w, 0.003, w], 0, [0.25, 0.27, 0.3]);
    for (const [dx, dz, hx, hz] of [[0, -w, w, 0.05], [0, w, w, 0.05], [-w, 0, 0.05, w], [w, 0, 0.05, w]]) mb.box([x+dx, y + 0.007, z+dz], [hx, 0.001, hz], 0, orange);
    const k = w/1.0;   // H-Markierung mit der Plattform skalieren
    mb.box([x-0.3*k, y + 0.007, z], [0.06*k, 0.001, 0.45*k], 0, white);
    mb.box([x+0.3*k, y + 0.007, z], [0.06*k, 0.001, 0.45*k], 0, white);
    mb.box([x, y + 0.007, z], [0.3*k, 0.001, 0.06*k], 0, white);
  });
  return { data: new Float32Array(mb.d), parts };
}
