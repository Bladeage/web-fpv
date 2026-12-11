// Explosion der Sprengladung als weiche Teilchen (Nutzer, Prompt 283). Ohne DOM, damit es sich in Node prüfen lässt.
// Ablauf je Explosion (t in Sekunden nach der Zündung, alle Zeiten und Größen sind Schätzungen, so gewählt, dass man den
// Ablauf aus etwa 16 m Abstand gut sieht):
//   Blitz: kurz und klein (0,1 s, bis 2 m), nicht mehr das ganze Bild hell.
//   Feuerball: 10 Teile, die klein beginnen (etwa 0,2 m) und in grow Sekunden auf 2 bis 4 m wachsen, dabei nach außen
//     drängen, steigen und von Weißgelb über Orange zu Dunkelrot werden; nach fire Sekunden sind sie aus.
//   Rauch: 16 Wolken, die dunkel und vom Feuer angeleuchtet beginnen, wachsen, bis etwa 15 m steigen, mit dem Wind treiben
//     und nach smoke Sekunden vergehen.
//   Funken: 18 glühende Teilchen auf Wurfbahnen. Staubring: nur nah am Boden.
//   Trümmer: die Drohne zerfällt in 6 Teile (Arme mit Motor, Platte, Akku), ein getroffenes Objekt wirft 8 dunkle Brocken.
//   Wrack: auf dem zerstörten Objekt brennt ein kleines Feuer (wreckFire s), darüber steigt eine Rauchsäule (bis wreck s).
// Lage und Größe kommen aus seed: jede Explosion sieht etwas anders aus, ein Bild wie das nächste.
export const BLAST = { grow: 0.9, fire: 2.4, smoke: 8, debris: 12, wreckFire: 20, wreck: 30, wind: [0.7, 0, 0.3] };

// Zahl in 0..1 aus Explosion und Teil (wie ein Würfel, aber immer gleich)
function blastRnd(seed, i) { const k = Math.sin(seed*0.0137 + i*12.9898)*43758.5453; return k - Math.floor(k); }
const blastMix = (a, b, k) => [a[0] + (b[0] - a[0])*k, a[1] + (b[1] - a[1])*k, a[2] + (b[2] - a[2])*k];
// Richtung (Länge 1), etwas nach oben geneigt
function blastDir(seed, i, up = 0.35) {
  const a = blastRnd(seed, i)*Math.PI*2, y = up + (1 - up)*(blastRnd(seed, i + 1)*2 - 1)*0.8, c = Math.sqrt(Math.max(0, 1 - y*y));
  return [Math.cos(a)*c, y, Math.sin(a)*c];
}
// Teilchen ausgeben: Mitte, Halbmesser, Farbe, Deckung und Art. add = 1: leuchtet (wird zum Bild addiert), 0: Rauch (deckt).
function blastPut(out, p, r, c, a, add, seed) { if (a > 0.004 && r > 0) out.push([p[0], p[1], p[2], r, c[0], c[1], c[2], Math.min(1, a), add, seed]); }

const FIRE_HOT = [1, 0.93, 0.7], FIRE_MID = [1, 0.48, 0.12], FIRE_END = [0.5, 0.12, 0.04];
// Teilchen einer Explosion b ({ p, seed, low }) zur Zeit t (s nach der Zündung). ground(x, z): Bodenhöhe.
export function blastParticles(b, t, ground, out = []) {
  if (t < 0) return out;
  const p = b.p, sd = b.seed;
  if (t < 0.1) { const k = t/0.1; blastPut(out, [p[0], p[1] + 0.2, p[2]], 0.3 + 1.7*k, [1, 0.97, 0.85], 1 - k, 1, sd); }   // Blitz
  for (let i = 0; i < 10; i++) {   // Feuerball
    const t0 = 0.03*i*blastRnd(sd, i), L = BLAST.fire*(0.7 + 0.3*blastRnd(sd, i + 10)), a = t - t0, f = a/L;
    if (a < 0 || f >= 1) continue;
    const k = Math.min(1, a/BLAST.grow), g = k*(1.6 - 0.6*k), d = blastDir(sd, i + 20, 0.25);
    const r = (2 + 2*blastRnd(sd, i + 40))*(0.08 + 0.92*g), off = 0.15 + 1.8*g, rise = 0.9*Math.max(0, a - 0.3);
    const c = f < 0.3 ? blastMix(FIRE_HOT, FIRE_MID, f/0.3) : blastMix(FIRE_MID, FIRE_END, (f - 0.3)/0.7);
    blastPut(out, [p[0] + d[0]*off, p[1] + d[1]*off*0.7 + rise, p[2] + d[2]*off], r, c, Math.min(1, a/0.04)*Math.pow(1 - f, 1.4), 1, sd + i);
  }
  for (let i = 0; i < 16; i++) {   // Rauch
    const t0 = 0.2 + 0.5*blastRnd(sd, i + 60), L = BLAST.smoke*(0.7 + 0.3*blastRnd(sd, i + 80)), a = t - t0, f = a/L;
    if (a < 0 || f >= 1) continue;
    const d = blastDir(sd, i + 100, 0.1), up = 15*(1 - Math.exp(-a/2.4))*(0.6 + 0.6*blastRnd(sd, i + 120)), sp = 0.8 + 2.6*Math.sqrt(f);
    const r = (1.2 + 3.8*Math.sqrt(f))*(0.8 + 0.4*blastRnd(sd, i + 140)), W = BLAST.wind;
    const lit = Math.max(0, 1 - a/1.4), grey = 0.2 + 0.28*f, c = [grey + 0.55*lit, grey + 0.22*lit, grey + 0.06*lit];
    blastPut(out, [p[0] + d[0]*sp + W[0]*a, p[1] + 0.5 + up, p[2] + d[2]*sp + W[2]*a], r, c, 0.7*Math.min(1, a/0.3)*Math.pow(1 - f, 1.3), 0, sd + i + 60);
  }
  for (let i = 0; i < 18; i++) {   // Funken auf Wurfbahnen
    const L = 0.5 + 0.6*blastRnd(sd, i + 160); if (t >= L) continue;
    const d = blastDir(sd, i + 180, 0.45), v = 6 + 9*blastRnd(sd, i + 200), x = p[0] + d[0]*v*t, z = p[2] + d[2]*v*t;
    const y = p[1] + d[1]*v*t - 4.9*t*t; if (y < ground(x, z)) continue;
    blastPut(out, [x, y, z], 0.07 + 0.06*blastRnd(sd, i + 220), [1, 0.62, 0.22], 1 - t/L, 1, sd + i);
  }
  if (b.low && t < 1.6) {   // Staubring am Boden, breitet sich schnell aus
    const g = ground(p[0], p[2]), R = 0.5 + 7*(1 - Math.exp(-t/0.25));
    for (let i = 0; i < 12; i++) {
      const a = (i + blastRnd(sd, i + 240)*0.6)/12*Math.PI*2;
      blastPut(out, [p[0] + Math.cos(a)*R, g + 0.4 + 0.3*t, p[2] + Math.sin(a)*R], 0.9 + 1.4*t, [0.52, 0.47, 0.39], 0.5*(1 - t/1.6), 0, sd + i + 240);
    }
  }
  return out;
}

// Trümmer: Quader auf Wurfbahnen, die sich drehen und am Boden liegen bleiben.
// Ausgabe je Teil: { p, h (Halbachsen), ax (Drehachse), ang, c (Farbe), glow }.
// size: Größe der Drohne (PHYS.size); big: auch Brocken des getroffenen Objekts (Fahrzeug, Einheit).
const DRONE_BITS = [   // Halbachsen in m bei Größe 1, Farbe (Schätzung nach einem 5-Zoll-Kopter)
  [[0.07, 0.015, 0.02], [0.12, 0.12, 0.13]], [[0.07, 0.015, 0.02], [0.12, 0.12, 0.13]], [[0.07, 0.015, 0.02], [0.12, 0.12, 0.13]],
  [[0.07, 0.015, 0.02], [0.12, 0.12, 0.13]], [[0.06, 0.006, 0.08], [0.08, 0.08, 0.09]], [[0.035, 0.02, 0.055], [0.2, 0.32, 0.6]]];
export function blastDebris(b, t, ground, size = 1, big = false, out = []) {
  if (t < 0 || t > BLAST.debris) return out;
  const p = b.p, sd = b.seed, g0 = ground(p[0], p[2]), n = DRONE_BITS.length + (big ? 8 : 0);
  for (let i = 0; i < n; i++) {
    const bit = DRONE_BITS[i], s = bit ? size*1.6 : 0.12 + 0.22*blastRnd(sd, i + 300);   // Drohnenteile etwas größer, damit man sie sieht
    const h = bit ? bit[0].map(v => v*s) : [s, s*0.6, s*0.8];
    const d = blastDir(sd, i + 320, 0.5), v = (bit ? 5 : 4) + 7*blastRnd(sd, i + 340), vy = d[1]*v + 2;
    const tl = (vy + Math.sqrt(vy*vy + 19.62*Math.max(0, p[1] - g0)))/9.81, tt = Math.min(t, tl);   // Zeit bis zum Boden
    const x = p[0] + d[0]*v*tt, z = p[2] + d[2]*v*tt, y = Math.max(ground(x, z) + h[1], p[1] + vy*tt - 4.905*tt*tt);
    const hot = bit ? Math.max(0, 1 - t/0.5) : Math.max(0, 1 - t/1.2);
    const c = blastMix(bit ? bit[1] : [0.07, 0.065, 0.06], [1, 0.5, 0.15], hot);   // glüht erst, wird dann dunkel
    out.push({ p: [x, y, z], h, ax: blastDir(sd, i + 360, 0), ang: (6 + 10*blastRnd(sd, i + 380))*tt, c, glow: 1.4*hot });
  }
  return out;
}

// Wrack: kleines Feuer auf dem zerstörten Objekt und eine Rauchsäule darüber. pos: Oberseite des Wracks, age: s seit der
// Zündung, size: 1 Fahrzeug, 0,5 Drohne oder Flugzeug.
export function wreckParticles(pos, age, seed, size = 1, out = []) {
  if (age < 0.4 || age > BLAST.wreck) return out;
  const fk = Math.min(1, (age - 0.4)/0.6)*Math.max(0, Math.min(1, (BLAST.wreckFire - age)/5));
  const sk = Math.min(1, (age - 0.4)/1.5)*Math.max(0, Math.min(1, (BLAST.wreck - age)/6)), W = BLAST.wind;
  for (let i = 0; fk > 0 && i < 4; i++) {
    const fl = 0.75 + 0.25*Math.sin(age*(11 + i*3) + i*2.1), o = [(blastRnd(seed, i + 400) - 0.5)*1.2*size, 0, (blastRnd(seed, i + 420) - 0.5)*1.2*size];
    blastPut(out, [pos[0] + o[0], pos[1] + 0.25*size + 0.25*fl*size, pos[2] + o[2]], (0.45 + 0.25*fl)*size*fk, blastMix(FIRE_MID, FIRE_HOT, 0.35*fl), 0.8*fk, 1, seed + i);
  }
  for (let i = 0; i < 10 && sk > 0; i++) {
    const ph = (age*0.3 + i/10) % 1;
    blastPut(out, [pos[0] + W[0]*ph*7 + (blastRnd(seed, i + 440) - 0.5)*0.6, pos[1] + 0.6 + ph*10*size, pos[2] + W[2]*ph*7], (0.5 + 2.4*ph)*size,
      [0.1 + 0.2*ph, 0.1 + 0.19*ph, 0.1 + 0.18*ph], 0.6*(1 - ph)*Math.min(1, ph*6)*sk, 0, seed + i + 440);
  }
  return out;
}
