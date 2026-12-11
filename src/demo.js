// Demo-Flug (Nutzer, Prompt 284/285): versteckter Modus, in dem die Drohne von selbst eine zufällige Route abfliegt und die
// Landschaft zeigt, eine Art Bildschirmschoner. Ohne DOM, damit es sich mit der echten Flugphysik in Node prüfen lässt.
// Ablauf:
//   - Der Autopilot stellt die Knüppel wie ein Pilot, im Modus „Angle“ (die Drohne hält sich selbst gerade): Höhe halten,
//     auf den nächsten Wegpunkt lenken, ruhig mit cruise m/s fliegen. Flugbild, Ton und Absturz bleiben wie im Spiel.
//   - Die Route entsteht laufend: immer ahead Wegpunkte voraus, je leg m weiter in einem Bogen nach vorn (bis ±cone rad),
//     clear m über dem höchsten Boden darunter (Nutzer, Prompt 286: viel Höhe, damit man weit sieht), Weg frei von Gebäuden, Bäumen und Hindernissen. Von cand Vorschlägen gewinnt
//     der, der zu Orten führt, an denen die Drohne noch nicht war (Raster 100 m) und an denen es etwas zu sehen gibt.
//   - Schöne Route (Prompt 287, „leeres Gelände vermeiden“): demoSee bewertet die Umgebung eines Punkts (Gebäude, Bäume,
//     Wasser, Höhenunterschied). Gezählt wird am Wegpunkt und 120 m dahinter (das liegt dann im Bild). Dazu ein fernes Ziel
//     (goal m weit), die lohnendste noch nicht besuchte Gegend; die Route zieht dorthin, auch über leere Felder hinweg.
//     Über sehenswertem Gelände fliegt die Drohne eher tiefer, über leerem eher höher.
//   - Jede Eingabe (Taste, Berührung, Knüppel der Funke) übernimmt sofort, mit den eigenen Einstellungen (Flugmodus,
//     Kamera, Akku, Spur; Prompt 286). Nach idle s ohne Eingabe fliegt die Demo weiter:
//     von der Stelle aus, an der die Drohne ist; liegt sie zerstört, umgedreht oder fest, nach wait s neu am letzten freien
//     Wegpunkt, schwebend.
// Alle Zahlen sind Schätzungen, so gewählt, dass der Flug ruhig aussieht und die Landschaft gut zu sehen ist.
import { clamp, vAdd, vSub, vScale, vLen, qRot } from './math.js';
import { cfg, game, inp, say } from './state.js';
import { hoverThrottle, respawnDrone } from './physics.js';
import { pathClearW } from './place.js';
import { rw, solidH, placeReal, waterAt, rwTileAt } from './realworld.js';
import { colliders } from './world.js';
import { scen } from './scenario.js';
import { town } from './town.js';

export const DEMO = { idle: 30, cruise: 9, clear: [50, 100], leg: [80, 180], cone: 1.1, ahead: 3, near: 25, cand: 8, wait: 3,
  reach: 2500, map: 215, tilt: 0.5, yawMax: 0.3, padDev: 0.15, stuck: 5, words: 'demo',
  goal: [250, 1200], goalMap: [80, 300], goalN: 40, goalNear: 200 };
// Gewichte für demoSee und die Wahl des Wegpunkts (Schätzungen, im Test-Browser angesehen): r Umkreis in m; Anteile
// voll ab bld (Gebäude), tree (Bäume), wet (Wasser), relief m Höhenunterschied; Map: voll ab mapN Hindernissen im Umkreis
export const DEMO_SEE = { r: 64, bld: 0.35, tree: 0.6, wet: 0.3, relief: 40, mapN: 6, wB: 1, wT: 0.5, wW: 0.8, wR: 0.5,
  here: 1, ahead: 0.5, look: 120, goal: 0.7, empty: 0.4, emptyPen: 0.4, cone: 0.6, leg: 0.6 };   // cone, leg: über Sehenswertem
// on: Demo an; user: Mensch steuert gerade; idleT: s ohne Eingabe; wps: Wegpunkte, i: nächster; safe: letzter freier Punkt
export const demo = { on: false, user: false, idleT: 0, wps: [], i: 0, W: null, base: null, btn: false, downT: 0, slowT: 0, safe: null,
  seen: new Map(), saved: null, rnd: Math.random, last: '', dir: null, sim: null, inAt: 0, goal: null, cam: null };

// Kameraregie (Prompt 288): Während die Demo fliegt, wechselt das Bild alle shot s die Einstellung, wie im Fernsehen.
//   chase  Verfolger (wie sonst)              fpv    Drohnenkamera (wie sonst)
//   high   Überblick: back m hinter, up m über der Drohne, Blick ahead m voraus (die Landschaft, in die sie fliegt)
//   side   Seitenfahrt: off m neben der Drohne, up m höher, fährt mit
//   orbit  Kreisflug: r m um die Drohne, up m höher, rate rad/s
//   fly    Vorbeiflug: feste Kamera ahead m weiter auf der geplanten Route, side m daneben, up m höher; Schnitt, wenn die
//          Drohne past m vorbei oder weiter als far m weg ist
// Bei chase und fpv zeichnet render.js wie sonst (cfg.cam), sonst nimmt es Auge, Blickpunkt und Blickfeld aus demo.cam.
// Mitfahrende Einstellungen gleiten weich nach (ease 1/s). Sieht die Kamera die Drohne hidden s lang nicht (Gebäude, Bäume,
// Gelände dazwischen) oder steckt sie in etwas, wird früher geschnitten. Nie zweimal dieselbe Einstellung hintereinander.
// Gewichte w: wie oft eine Einstellung kommt; fov: Blickfeld in Grad (enger als die Drohnenkamera, ruhiger). Schätzungen.
export const DEMO_CAM = { shot: [8, 14], w: { chase: 3, high: 3, side: 2, orbit: 2, fly: 2, fpv: 1 },
  high: { back: 12, up: 6, ahead: 12, fov: 60 }, side: { off: 7, up: 1.5, fov: 60 }, orbit: { r: 8, up: 2.5, rate: 0.25, fov: 65 },
  fly: { ahead: 45, side: 9, up: 1.5, past: 30, far: 70, fov: 60, zoom: 4, fovMin: 20 }, ease: 1.5, check: 0.5, hidden: 1, ground: 3 };
// fly zoomt: Bildbreite an der Drohne etwa 2 x zoom m (Drohne gut sichtbar), Blickfeld fovMin bis fov Grad

// Welt für die Planung: Boden, frei (Kugel um p mit Radius r) und Grenzen. Echte Welt: geladene Kacheln bis reach m vom Start.
// Spielkarte: Hindernisse und die kleine Stadt (Quader mit Drehung), Rand map m.
function demoBoxFree(p, r, list) {
  for (const b of list) {
    const dx = p[0] - b.c[0], dz = p[2] - b.c[2], lx = dx*b.cs - dz*b.sn, lz = dx*b.sn + dz*b.cs;
    const ex = Math.max(0, Math.abs(lx) - b.h[0]), ey = Math.max(0, Math.abs(p[1] - b.c[1]) - b.h[1]), ez = Math.max(0, Math.abs(lz) - b.h[2]);
    if (ex*ex + ey*ey + ez*ez < r*r) return false;
  }
  return true;
}
export function demoWorld() {
  if (rw.on && rw.meta) {
    const W = placeReal(), h = rw.meta.home;
    W.inside = (x, z) => !!rwTileAt(x, z) && Math.hypot(x - h[0], z - h[1]) < DEMO.reach;   // home: [x, z]
    W.home = [h[0], h[1]];
    W.see = (x, z) => demoSee(W, x, z, demoGridCount(x, z));
    W.far = DEMO.goal;
    return W;
  }
  const W = { groundH: solidH, wet: () => false, free: (p, r) => p[1] - r > solidH(p[0], p[2]) && demoBoxFree(p, r, colliders) && demoBoxFree(p, r, town),
    inside: (x, z) => Math.abs(x) < DEMO.map && Math.abs(z) < DEMO.map, home: [0, 0], bounds: [-DEMO.map, -DEMO.map, DEMO.map, DEMO.map], far: DEMO.goalMap };
  W.see = (x, z) => demoSee(W, x, z, demoBoxCount(x, z));
  return W;
}
// Echte Welt: Anteil der 8-m-Zellen im Umkreis mit Gebäude (Dreiecke aus LoD2 oder OpenStreetMap) und mit Bäumen
function demoGridCount(x, z) {
  const g = rw.grid, R = DEMO_SEE.r;
  if (!g) return { b: 0, t: 0 };
  let n = 0, nb = 0, nt = 0;
  for (let j = g.ci(z - R); j <= g.ci(z + R); j++) for (let i = g.ci(x - R); i <= g.ci(x + R); i++) {
    n++; const c = g.cells.get(j*g.m + i);
    if (c) { if (c.t.length) nb++; if (c.b.length) nt++; }
  }
  return { b: nb/n/DEMO_SEE.bld, t: nt/n/DEMO_SEE.tree };
}
// Spielkarte: Hindernisse und Häuser im Umkreis
function demoBoxCount(x, z) {
  let n = 0;
  for (const L of [colliders, town]) for (const b of L) if (Math.hypot(b.c[0] - x, b.c[2] - z) < DEMO_SEE.r + Math.max(b.h[0], b.h[2])) n++;
  return { b: n/DEMO_SEE.mapN, t: 0 };
}
// Wie viel gibt es um (x, z) zu sehen? 0 = leeres Feld; Ort, Wald, Wasser, Hügel zählen, gemischt am meisten (bis etwa 2,8).
// cnt: { b, t } schon auf 1 = voll bezogen. Wasser und Höhenunterschied aus 5 x 5 Proben im Umkreis.
export function demoSee(W, x, z, cnt) {
  const R = DEMO_SEE.r, S = DEMO_SEE;
  let wet = 0, lo = 1e9, hi = -1e9;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const px = x + i*R/2, pz = z + j*R/2, h = W.groundH(px, pz);
    if (W.wet(px, pz)) wet++;
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return S.wB*Math.min(1, cnt.b) + S.wT*Math.min(1, cnt.t) + S.wW*Math.min(1, wet/25/S.wet) + S.wR*Math.min(1, (hi - lo)/S.relief);
}
// Fernes Ziel ab a: die lohnendste Gegend in W.far m, an der die Drohne noch nicht war (je Besuch abgewertet). Liefert [x, z]
// oder null.
export function demoGoal(W, a, R = demo.rnd) {
  const see = W.see || (() => 0), far = W.far || DEMO.goal;
  let best = null, bs = -1e9;
  for (let k = 0; k < DEMO.goalN; k++) {
    const an = R()*Math.PI*2, d = far[0] + R()*(far[1] - far[0]), x = a[0] + Math.sin(an)*d, z = a[2] + Math.cos(an)*d;
    if (!W.inside(x, z)) continue;
    const sc = see(x, z) - (demo.seen.get(demoCell(x, z)) || 0)*0.5 + R()*0.2;
    if (sc > bs) { bs = sc; best = [x, z]; }
  }
  return bs > DEMO_SEE.empty ? best : null;   // nichts Lohnendes in Reichweite: kein Ziel, dann zählt nur die Umgebung
}
const demoCell = (x, z) => Math.floor(x/100)*100003 + Math.floor(z/100);
// Höchster Boden auf der Strecke a -> b (alle 8 m)
function demoTop(W, a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2])/8));
  let m = -1e9;
  for (let i = 0; i <= n; i++) m = Math.max(m, W.groundH(a[0] + (b[0] - a[0])*i/n, a[2] + (b[2] - a[2])*i/n));
  return m;
}
// Nächster Wegpunkt nach a in Richtung dir (waagrecht, Länge 1). Liefert [x, y, z].
export function demoWp(W, a, dir, R = demo.rnd) {
  let best = null, bs = -1e9;
  const see = W.see || (() => 0), stay = see(a[0], a[2]) > DEMO_SEE.empty;   // hier gibt es etwas zu sehen: kürzer, engere Bögen
  for (const cone of [DEMO.cone + (stay ? DEMO_SEE.cone : 0), Math.PI]) {   // erst nach vorn, notfalls rundherum (Rand, Sackgasse)
    for (let k = 0; k < DEMO.cand; k++) {
      const an = (R()*2 - 1)*cone, d = DEMO.leg[0]*(stay ? DEMO_SEE.leg : 1) + R()*(DEMO.leg[1] - DEMO.leg[0])*(stay ? DEMO_SEE.leg : 1), c = Math.cos(an), s = Math.sin(an);
      const x = a[0] + (dir[0]*c - dir[2]*s)*d, z = a[2] + (dir[0]*s + dir[2]*c)*d;
      if (!W.inside(x, z)) continue;
      const S = DEMO_SEE, l = Math.hypot(x - a[0], z - a[2]) || 1;
      const here = see(x, z), ahead = see(x + (x - a[0])/l*S.look, z + (z - a[2])/l*S.look), look = Math.max(here, ahead);
      const h = DEMO.clear[0] + R()*(DEMO.clear[1] - DEMO.clear[0])*(1 - 0.5*Math.min(1, look));   // Sehenswertes: eher tiefer
      let p = [x, demoTop(W, a, [x, 0, z]) + h, z];
      if (!(W.free(p, 5) && pathClearW(W, a, p, 5, 3))) { p = [x, p[1] + 15, z]; if (!(W.free(p, 5) && pathClearW(W, a, p, 5, 3))) continue; }
      const G = demo.goal, prog = G ? (Math.hypot(G[0] - a[0], G[1] - a[2]) - Math.hypot(G[0] - x, G[1] - z))/DEMO.leg[1] : 0;
      const sc = -(demo.seen.get(demoCell(x, z)) || 0) + S.here*here + S.ahead*ahead + S.goal*prog - (look < S.empty ? S.emptyPen : 0)
        - Math.abs(an)*0.3 + R()*0.3;
      if (sc > bs) { bs = sc; best = p; }
    }
    if (best) return best;
  }
  // Nichts frei: Liegt a außerhalb (der Mensch ist weit weggeflogen), zurück zur Mitte; sonst steigen und neu suchen
  const h = W.home || [a[0], a[2]], dx = h[0] - a[0], dz = h[1] - a[2], l = Math.hypot(dx, dz);
  if (W.inside(a[0], a[2]) || l < 1) return [a[0], a[1] + 15, a[2]];
  const d = Math.min(l, DEMO.leg[1]), b = [a[0] + dx/l*d, 0, a[2] + dz/l*d];
  b[1] = Math.max(a[1], demoTop(W, a, b) + DEMO.clear[0]);
  for (let k = 0; k < 6 && !(W.free(b, 5) && pathClearW(W, a, b, 5, 3)); k++) b[1] += 15;
  return b;
}
// Route ab der Lage p mit Blickrichtung dir neu beginnen: erst senkrecht auf Flughöhe, dann weiter
export function demoReplan(W, p, dir) {
  demo.goal = null;
  demo.wps = [[p[0], Math.max(p[1], W.groundH(p[0], p[2]) + DEMO.clear[0]), p[2]]]; demo.i = 0;
  demo.dir = dir;
  demoFill(W);
}
function demoFill(W) {
  while (demo.wps.length - demo.i < DEMO.ahead + 1) {
    const n = demo.wps.length, a = demo.wps[n - 1], b = n > 1 ? demo.wps[n - 2] : null;
    let d = b ? [a[0] - b[0], 0, a[2] - b[2]] : demo.dir || [0, 0, -1];
    const l = Math.hypot(d[0], d[2]) || 1; d = [d[0]/l, 0, d[2]/l];
    if (!demo.goal || Math.hypot(demo.goal[0] - a[0], demo.goal[1] - a[2]) < DEMO.goalNear) demo.goal = demoGoal(W, a);   // Ziel erreicht: neues
    demo.wps.push(demoWp(W, a, d));
  }
  if (demo.i > 20) { demo.wps.splice(0, demo.i - 2); demo.i = 2; }
}

// Knüppel aus Lage s (game.sim) und Route. Liefert { pitch, roll, yaw, thr }. dt: s seit dem letzten Aufruf.
export function demoSticks(s, dt, W = demo.W) {
  demoFill(W);
  let T = demo.wps[demo.i];
  const hd = Math.hypot(T[0] - s.p[0], T[2] - s.p[2]);
  if (hd < DEMO.near && demo.i < demo.wps.length - 1) {   // Wegpunkt erreicht: weiter, als freien Punkt merken
    demo.safe = T.slice(); demo.i++;
    const c = demoCell(T[0], T[2]); demo.seen.set(c, (demo.seen.get(c) || 0) + 1);
    T = demo.wps[demo.i];
  }
  // Runde Kurven ergeben sich aus der begrenzten Drehrate (yawMax) und dem Umschalten near m vor dem Wegpunkt
  const aim = T;
  const f = qRot(s.q, [0, 0, -1]), r = qRot(s.q, [1, 0, 0]), u = qRot(s.q, [0, 1, 0]);
  const fl = Math.hypot(f[0], f[2]) || 1, fh = [f[0]/fl, 0, f[2]/fl], rh = [-fh[2], 0, fh[0]];   // waagrecht vorn und rechts
  const to = [aim[0] - s.p[0], 0, aim[2] - s.p[2]], tl = Math.hypot(to[0], to[2]) || 1;
  const err = Math.atan2(to[0]*rh[0] + to[2]*rh[2], to[0]*fh[0] + to[2]*fh[2]);   // + = Ziel rechts
  const yaw = clamp(err*0.9, -DEMO.yawMax, DEMO.yawMax);
  // Wunschtempo: langsamer bei großem Winkel zum Ziel; vor einem Hindernis bremsen und steigen
  const ahead = vAdd(s.p, vScale([s.v[0], 0, s.v[2]], 1.4)), blocked = !W.free(ahead, 3.5) || !W.free(vAdd(s.p, vScale([s.v[0], 0, s.v[2]], 0.6)), 2.5);
  const sp = blocked ? 1 : DEMO.cruise*clamp(Math.cos(err), 0.25, 1)*clamp(tl/15, 0.3, 1);
  const vd = [to[0]/tl*sp, 0, to[2]/tl*sp], ev = [vd[0] - s.v[0], 0, vd[2] - s.v[2]];
  const pitch = clamp(0.14*(ev[0]*fh[0] + ev[2]*fh[2]) + 0.025*sp, -DEMO.tilt, DEMO.tilt);   // dazu etwas Neigung gegen den Luftwiderstand
  const roll = clamp(0.14*(ev[0]*rh[0] + ev[2]*rh[2]), -DEMO.tilt, DEMO.tilt);
  // Höhe: Ziel ist die Höhe des Wegpunkts, aber nie weniger als clear[0] über dem Boden hier und 20 m voraus
  const look = vAdd(s.p, vScale(fh, 20)), floor = Math.max(W.groundH(s.p[0], s.p[2]), W.groundH(look[0], look[2])) + DEMO.clear[0]*0.7;
  const hT = Math.max(T[1], floor) + (blocked ? 8 : 0);
  const vz = clamp((hT - s.p[1])*0.6, -3, 5), az = clamp(1.8*(vz - s.v[1]), -6, 6);
  const tilt = Math.max(0.3, u[1]), thr = clamp(hoverThrottle()*Math.sqrt(Math.max(0.2, (9.81 + az)/(9.81*tilt))), 0.06, 0.95);
  demo.slowT = Math.hypot(s.v[0], s.v[2]) < 0.6 && hd > 8 ? demo.slowT + dt : 0;
  return { pitch, roll, yaw, thr };
}

// Hat der Mensch an der Funke etwas getan? Ruhelage base: Achsen beim Einschalten der Demo. Abweichung über padDev oder eine
// neu gedrückte Taste zählt. Kleine Ausschläge (Rauschen, Gashebel in Ruhe nicht auf null) zählen nicht.
export function demoPadMoved(axes, buttons, base) {
  if (!base) return false;
  for (let i = 0; i < axes.length; i++) if (Math.abs((axes[i] || 0) - (base.axes[i] || 0)) > DEMO.padDev) return true;
  return buttons.some((b, i) => b && b.pressed && !base.buttons[i]);
}
export const demoBase = (axes, buttons) => ({ axes: axes.slice(), buttons: buttons.map(b => !!(b && b.pressed)) });

// Einstellungen, die die Demo für ihren Flug setzt. fc (Regler) bleibt auch beim Eingreifen der eigene: Betaflight müsste
// mit Gas ganz unten neu scharf geschaltet werden, in der Luft fiele die Drohne.
const DEMO_CFG = { mode: 'angle', infBat: true, fc: 'own', cam: 'chase', trail: false };
// Eingabe vom Menschen (Taste, Berührung): übernimmt sofort, Uhr für die Rückgabe von vorn. Eigene Einstellungen zurück
// (Prompt 286: Flugmodus, Kamera, OSD). Gas auf Schweben: Die Tastatur ändert das Gas nur schrittweise; sonst stiege die
// Drohne mit dem Gas der Demo (Steigflug) weiter, bis man gegensteuert.
export function demoPoke(now = performance.now()) {
  if (!demo.on) return;
  if (!demo.user) {
    demo.user = true; game.throttle = hoverThrottle();
    if (demo.saved) { Object.assign(cfg, demo.saved, { fc: DEMO_CFG.fc }); game.cfgKeep = { fc: demo.saved.fc }; }   // gespeichert wird, was der Mensch jetzt wählt
    say('Du steuerst. Nach ' + DEMO.idle + ' s ohne Eingabe fliegt die Demo weiter.', 2.5);
  }
  demo.idleT = 0; demo.inAt = now;
}
// Demo ein: Einstellungen für den Flug merken und setzen (Angle, Akku unendlich, eigener Regler, Verfolgerkamera, ohne Flugspur). Gespeichert
// werden die alten Werte (game.cfgKeep, saveCfg in state.js), damit die Demo die Einstellungen nicht verändert.
export function demoStart(p, dir) {
  if (!demo.on) { demo.saved = { mode: cfg.mode, infBat: cfg.infBat, fc: cfg.fc, cam: cfg.cam, trail: cfg.trail }; game.cfgKeep = demo.saved; }
  demo.on = true; demo.user = false; demo.idleT = 0; demo.base = null; demo.seen.clear(); demo.slowT = 0; demo.downT = 0;
  Object.assign(cfg, DEMO_CFG);
  demo.W = demoWorld(); demo.safe = null; demo.cam = null;
  demoReplan(demo.W, p, dir); demo.sim = game.sim;
}
// Demo im Flug ein- oder ausschalten (Geheimwort): nur im Freiflug auf der Spielkarte oder in der echten Welt, nicht in der DIS-Übung
export const demoOk = () => (scen.id === 'free' || scen.id === 'real') && !cfg.verbund;
export function demoToggle() {
  if (demo.on) { demoStop(); say('Demo-Flug aus', 2); return; }
  if (!demoOk()) { say('Demo-Flug nur im Freiflug', 2); return; }
  demoStart(game.sim.p, demoDir(game.sim)); say('Demo-Flug: Die Drohne fliegt von selbst. Eingreifen jederzeit.', 3);
}
export function demoStop() {
  if (!demo.on) return;
  demo.on = false; demo.user = false;
  if (demo.saved) Object.assign(cfg, demo.user ? { fc: demo.saved.fc } : demo.saved);   // steuert der Mensch gerade: seine Wahl bleibt
  demo.saved = null; game.cfgKeep = null;
}
// Waagrechte Flugrichtung: aus dem Tempo, langsam aus der Nase
function demoHead(s) {
  const l = Math.hypot(s.v[0], s.v[2]);
  return l > 2 ? [s.v[0]/l, 0, s.v[2]/l] : demoDir(s);
}
// Gewünschtes Auge und Blickpunkt der Einstellung C für die Lage s; null bei chase und fpv (zeichnet render.js)
export function demoCamWant(C, s, W = demo.W) {
  const p = s.p, h = demoHead(s), r = [-h[2]*C.side, 0, h[0]*C.side], K = DEMO_CAM[C.kind];
  let eye, look = p;
  if (C.kind === 'high') { eye = [p[0] - h[0]*K.back, p[1] + K.up, p[2] - h[2]*K.back]; look = [p[0] + h[0]*K.ahead, p[1], p[2] + h[2]*K.ahead]; }
  else if (C.kind === 'side') eye = [p[0] + r[0]*K.off, p[1] + K.up, p[2] + r[2]*K.off];
  else if (C.kind === 'orbit') eye = [p[0] + Math.cos(C.a)*K.r, p[1] + K.up, p[2] + Math.sin(C.a)*K.r];
  else if (C.kind === 'fly') eye = C.fix;
  else return null;
  if (W) eye = [eye[0], Math.max(eye[1], W.groundH(eye[0], eye[2]) + DEMO_CAM.ground), eye[2]];
  return { eye, look };
}
// Sieht das Auge die Drohne? Strecke alle 4 m frei (Kugel 0,5 m), die letzten 3 m vor der Drohne zählen nicht
export function demoCamSees(W, eye, p) {
  const d = vSub(p, eye), l = vLen(d);
  if (!W.free(eye, 1)) return false;
  for (let x = 0; x < l - 3; x += 4) if (!W.free(vAdd(eye, vScale(d, x/l)), 0.5)) return false;
  return true;
}
// Punkt d m weiter auf der geplanten Route ab p, mit der Richtung des Abschnitts dort: { q, h }
export function demoRouteAt(p, d) {
  let a = p, h = null;
  for (let i = demo.i; i < demo.wps.length; i++) {
    const b = demo.wps[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (l < 1e-3) continue;
    h = [(b[0] - a[0])/l, 0, (b[2] - a[2])/l];
    if (l >= d) return { q: [a[0] + h[0]*d, a[1] + (b[1] - a[1])*d/l, a[2] + h[2]*d], h };
    d -= l; a = b;
  }
  return h ? { q: a.slice(), h } : null;
}
// Nächste Einstellung (zufällig nach Gewicht, nicht dieselbe), mit freier Sicht; sonst Verfolger
export function demoCamPick(s, W = demo.W, R = demo.rnd) {
  const last = demo.cam ? demo.cam.kind : '', w = DEMO_CAM.w, h = demoHead(s);
  for (let k = 0; k < 6; k++) {
    let tot = 0; for (const n in w) if (n !== last) tot += w[n];
    let x = R()*tot, kind = 'chase';
    for (const n in w) { if (n === last) continue; x -= w[n]; if (x <= 0) { kind = n; break; } }
    const side = R() < 0.5 ? -1 : 1, F = DEMO_CAM.fly;
    const C = { kind, t: 0, dur: DEMO_CAM.shot[0] + R()*(DEMO_CAM.shot[1] - DEMO_CAM.shot[0]), side, a: Math.atan2(h[0]*side, -h[2]*side), hd: h,
      fix: null, eye: null, look: null, fov: (DEMO_CAM[kind] || {}).fov || 0, hid: 0, chk: 0 };
    let at = null;
    if (kind === 'fly') {
      at = demoRouteAt(s.p, F.ahead) || { q: [s.p[0] + h[0]*F.ahead, s.p[1], s.p[2] + h[2]*F.ahead], h };
      C.fix = [at.q[0] - at.h[2]*side*F.side, at.q[1] + F.up, at.q[2] + at.h[0]*side*F.side]; C.hd = at.h;
    }
    const e = demoCamWant(C, s, W);
    if (e) {
      if (W && !demoCamSees(W, e.eye, s.p)) continue;
      if (at && W && !demoCamSees(W, e.eye, at.q)) continue;   // auch die Stelle, an der sie vorbeikommt
      C.eye = e.eye; C.look = e.look.slice();
    }
    return C;
  }
  return { kind: last === 'chase' ? 'high' : 'chase', t: 0, dur: DEMO_CAM.shot[0], side: 1, a: 0, hd: h, fix: null, eye: null, look: null, fov: 0, hid: 0, chk: 0 };
}
// Schnitt auf C: Verfolger und Drohnenkamera über cfg.cam (die gespeicherten Einstellungen bleiben, game.cfgKeep)
function demoCamCut(C, s) {
  demo.cam = C;
  cfg.cam = C.kind === 'fpv' ? 'fpv' : 'chase';
  if (C.kind === 'chase') { const h = demoHead(s); game.camPos = [s.p[0] - h[0]*3, s.p[1] + 1, s.p[2] - h[2]*3]; game.camHeading = h; }   // gleich hinter der Drohne
}
// Je Bild, solange die Demo fliegt
export function demoCamTick(dt, s, W = demo.W) {
  let C = demo.cam;
  if (!C) { demoCamCut(demoCamPick(s, W), s); return; }
  C.t += dt;
  if (C.kind === 'orbit') C.a += DEMO_CAM.orbit.rate*C.side*dt;
  let done = C.t > C.dur;
  if (C.kind === 'fly') done = done || (s.p[0] - C.fix[0])*C.hd[0] + (s.p[2] - C.fix[2])*C.hd[2] > DEMO_CAM.fly.past || vLen(vSub(s.p, C.fix)) > DEMO_CAM.fly.far;
  const e = demoCamWant(C, s, W);
  if (e) {
    const k = C.kind === 'fly' ? 1 : Math.min(1, dt*DEMO_CAM.ease), kl = Math.min(1, dt*4);
    C.eye = C.eye ? vAdd(C.eye, vScale(vSub(e.eye, C.eye), k)) : e.eye.slice();
    C.look = C.look ? vAdd(C.look, vScale(vSub(e.look, C.look), kl)) : e.look.slice();
    if (C.kind === 'fly') {   // mitzoomen: weit weg eng, beim Vorbeiflug weit
      const F = DEMO_CAM.fly, want = clamp(2*Math.atan(F.zoom/Math.max(1, vLen(vSub(s.p, C.eye))))*180/Math.PI, F.fovMin, F.fov);
      C.fov += (want - C.fov)*Math.min(1, dt*3);
    }
    if (W && (C.chk += dt) >= DEMO_CAM.check) { C.hid = demoCamSees(W, C.eye, s.p) ? 0 : C.hid + C.chk; C.chk = 0; }
    done = done || C.hid >= DEMO_CAM.hidden;
  }
  if (done) demoCamCut(demoCamPick(s, W), s);
}
// Für render.js: Auge, Blickpunkt, Blickfeld der Einstellung, wenn sie nicht Verfolger oder Drohnenkamera ist; sonst null
export const demoView = () => (demo.on && !demo.user && game.state === 'fly' && demo.cam && demo.cam.eye ? demo.cam : null);
export const demoDir = s => { const f = qRot(s.q, [0, 0, -1]), l = Math.hypot(f[0], f[2]) || 1; return [f[0]/l, 0, f[2]/l]; };
// Je Bild nach der Eingabe (main.js): Rückgabe nach idle s, Neustart nach Absturz, sonst Knüppel setzen.
// pad: { connected, axes, buttons } der Funke. Liefert true, wenn die Demo gerade fliegt.
export function demoTick(dt, pad, now = performance.now()) {
  if (!demo.on) return false;
  if (demo.sim !== game.sim) { demo.sim = game.sim; demo.safe = null; demoReplan(demo.W, game.sim.p, demoDir(game.sim)); }   // Neustart (R, Menü): Route ab dem Startplatz
  if (pad && pad.connected) {
    if (!demo.base) demo.base = demoBase(pad.axes, pad.buttons);
    else if (demoPadMoved(pad.axes, pad.buttons, demo.base)) { demoPoke(now); demo.base = demoBase(pad.axes, pad.buttons); }
  }
  if (demo.user) {
    demo.idleT = (now - demo.inAt)/1000;   // echte Zeit: bei wenigen Bildern je Sekunde ist dt begrenzt (0,1 s)
    if (demo.idleT < DEMO.idle) return false;
    // Demo übernimmt wieder: was der Mensch inzwischen gewählt hat (etwa Acro, andere Kamera), gilt beim nächsten Eingreifen
    if (demo.saved) { for (const k in demo.saved) if (k !== 'fc') demo.saved[k] = cfg[k]; game.cfgKeep = demo.saved; }
    demo.user = false; demo.base = null; Object.assign(cfg, DEMO_CFG); demo.downT = 0; demo.cam = null;
    say('Demo fliegt weiter', 2);
    if (game.state === 'fly') demoReplan(demo.W, game.sim.p, demoDir(game.sim));
  }
  const s = game.sim, up = qRot(s.q, [0, 1, 0]);
  // Zerstört, umgedreht oder fest: nach wait s neu, schwebend am letzten freien Wegpunkt (sonst über dem Startplatz)
  const stuck = game.state === 'crashed' || (up[1] < 0.2 && vLen(s.v) < 1) || demo.slowT > DEMO.stuck;
  demo.downT = stuck ? demo.downT + dt : 0;
  if (stuck) {
    if (demo.downT < DEMO.wait) { inp.pitch = inp.roll = inp.yaw = 0; game.throttle = 0; return true; }
    const at = demo.safe || [s.p[0], solidH(s.p[0], s.p[2]) + DEMO.clear[0], s.p[2]], dir = demoDir(s);
    game.state = 'fly'; respawnDrone(true);
    const n = game.sim; n.p = at.slice(); n.v = [0, 0, 0]; n.grounded = false;
    const yaw = Math.atan2(-dir[0], -dir[2]); n.q = [0, Math.sin(yaw/2), 0, Math.cos(yaw/2)];
    game.camPos = [at[0] - dir[0]*3, at[1] + 1, at[2] - dir[2]*3];   // Verfolgerkamera gleich hinter der Drohne, nicht vom Startplatz her
    demo.downT = 0; demo.slowT = 0; demo.sim = n; demo.cam = null; cfg.cam = 'chase';
    demoReplan(demo.W, n.p, dir);
    return true;
  }
  if (game.state !== 'fly') return false;
  const c = demoSticks(s, dt);
  demoCamTick(dt, s);
  inp.pitch = c.pitch; inp.roll = c.roll; inp.yaw = c.yaw; game.throttle = c.thr; game.armed = true;
  return true;
}
// Geheimwort: liefert true, wenn die letzten Buchstaben DEMO.words ergeben (Taste für Taste, ohne Groß/klein)
export function demoWord(key) {
  demo.last = (demo.last + String(key || '').toLowerCase()).slice(-DEMO.words.length);
  return demo.last === DEMO.words;
}
