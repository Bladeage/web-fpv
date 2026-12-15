/* Menü in Schritten: Hauptmenü -> Modus -> Parcours -> Drohne -> Start.
   Einstellungen (Kamera, Ton, Steuerung) sind über Esc oder ☰ von überall erreichbar. */
import { cfg, game, keys, ptr, saveCfg, KEY_FN, KEY_STICKS, keyOf, keyName, setKey, keyLearn, VERSION, say, LEVEL_RULES, levelRulesOk } from './state.js';
import { loadErrText } from './format.js';
import { NOTES, creditRows } from './notes.js';
import { respawn, toggleArm, rewind, toggleFreeze } from './physics.js';
import { GP_FN, GP_SW, gp, gpMap } from './gamepad.js';
import { toggleCam, meshAvail } from './render.js';
import { audioInit, audioPause } from './audio.js';
import { fmtTime, parseLatLon } from './format.js';
import { clamp } from './math.js';
import { bfRates } from './bf.js';
import { rw, rwLoadEmbedded, rwLoadLive, rwFlat, rwPlan, rwNet, rwSources, RW_SHOW, netStat } from './realworld.js';
import { rwRoads, roadLenNear } from './roads.js';
import { wmsProbe } from './rwwms.js';
import { SCENARIOS, DIFF, setScenario, scenBrief } from './scenario.js';
import { demoStart, demoStop, demoWord, demoDir } from './demo.js';
import { DRONES, applyDrone, droneSpec, DRONE_LIMITS } from './drone.js';
import { PHYS, DMG, hoverThrottle } from './physics.js';
import { OSD_ITEMS, OSD_STYLES, osdOn } from './osd.js';
import { mapInit, mapOpen, mapDraw } from './mapui.js';
import { storeUsage, storeClear } from './rwstore.js';
import { geoSearch } from './geosearch.js';
import { srcInit, srcOpen, devPersist } from './srcui.js';
import { RW_STORE, storeAll } from './rwstore.js';
import { VB, vb, vbBridge, vbCenter, vbSet, VB_BRUECKE } from './verbund.js';
import { browserHint } from './device.js';
let rwBusy = null;   // echte Welt: laufendes Laden (AbortController)
// Menüführung (Etappe T1, docs/plan-taktischer-flug.md): Flugart im Hauptmenü (cfg.flight: Parcours oder Taktisch), auf Schritt 1
// die Welt (cfg.world: Spielkarte oder echte Welt) und der Modus. Der Modus heißt intern weiter cfg.scen (Parcours) bzw. cfg.tac
// (Taktisch). In der echten Welt gibt es bis zu den Etappen T2 und T3 nur den Freiflug (Szenario 'real').
// Taktische Modi: die Jagd auf Fahrzeuge, Drohnen und Flugzeuge gehört nur in den Taktischen Flug (Nutzer, Prompt 176; vorher auch
// im Parcours). Seit Prompt 236 tragen die Aufträge zum Zerstören immer die Sprengladung; „Gemischt“ (hunt4) kam mit F2 dazu.
// info: Spielkarte, infoReal: echte Welt (Aufstellung über den Platzierungsdienst, bei jedem Start neu)
export const TAC = [
  { id: 'recon', name: 'Aufklärung', scen: 'recon', worlds: ['map', 'real'], info: 'Fahrzeuge und Vögel beobachten: ein Ziel 4 s am Stück im Fadenkreuz halten, bis 90 m Abstand. 3 Ziele aufklären. Ohne Sprengladung.',
    infoReal: 'Fahrzeuge auf den Straßen (wenn es welche gibt), Vögel und Boote beobachten: ein Ziel 4 s im Fadenkreuz halten, bis 90 m. 3 Ziele aufklären.' },
  { id: 'ground', name: 'Fahrzeuge', scen: 'hunt2', worlds: ['map', 'real'], roads: true, info: '7 Fahrzeuge: grau stehend, blau langsam, rot schnell. Die geforderte Anzahl treffen.',
    infoReal: '7 Fahrzeuge auf den Straßen: grau am Straßenrand, blau langsam, rot schnell. Bei jedem Start neu verteilt.' },
  { id: 'drones', name: 'Drohnen', scen: 'hunt', worlds: ['map', 'real'], info: '9 Ziel-Drohnen: weiß schwebend, gelb feste Route, blau zufällig, rot ausweichend.',
    infoReal: '9 Ziel-Drohnen über Häusern und Bäumen, bis 320 m vom Start, bei jedem Start neu verteilt.' },
  { id: 'air', name: 'Flugzeuge', scen: 'hunt3', worlds: ['map', 'real'], info: '6 Luftziele: Starrflügler (3 Punkte), Hubschrauber (2 Punkte), große Sechs-Rotoren (1 Punkt).',
    infoReal: 'Starrflügler kreisen hoch über dem höchsten Boden, Hubschrauber und Sechs-Rotoren auf freien Wegen. Bei jedem Start neu.' },
  { id: 'mix', name: 'Gemischt', scen: 'hunt4', worlds: ['map', 'real'], roads: true, info: '16 Ziele am Boden und in der Luft: 7 Fahrzeuge und 9 Ziel-Drohnen. Die geforderte Anzahl treffen.',
    infoReal: '7 Fahrzeuge auf den Straßen und 9 Ziel-Drohnen über Häusern und Bäumen. Bei jedem Start neu verteilt.' }
];
const COURSE_HUNT = ['hunt', 'hunt2', 'hunt3', 'hunt4', 'recon'];   // nicht im Parcours (Prompt 176)
const COURSE_REAL = ['free', 'rings', 'landing', 'deliver', 'follow'];   // Parcours in der echten Welt (T2: Ringe, T3: Landung, Lieferung; S3: Verfolgung)
const ROAD_MODES = ['hunt2', 'hunt4', 'follow'];   // brauchen in der echten Welt Straßen (S3)
// Straßen im Startgebiet: mindestens 500 m (AXA Campus eingebaut; geladene Orte in NRW einige Sekunden nach dem Laden)
const roadsOk = () => roadLenNear(rwRoads(true), rw.meta ? rw.meta.home : [0, 0], 400) >= 500;   // im selben Umkreis um den Start, in dem die Fahrzeuge aufgestellt werden (Prüfung Nr. 5)
const NO_ROADS = 'Für diesen Ort gibt es keine Straßen (nur NRW; nach dem Laden einige Sekunden warten)';
// Hinweise in der echten Welt: Aufstellung über den Platzierungsdienst, bei jedem Start neu
const REAL_INFO = {
  real: 'Freiflug in echtem Gelände.',
  rings: '8 Ringe zufällig im Gebiet verteilt, bei jedem Start neu. Die Raute zeigt den nächsten Ring.',
  landing: 'Plattform auf einem flachen, freien Platz 60 bis 150 m vom Start, bei jedem Start neu. Sanft landen, 1 s ruhig stehen.',
  deliver: 'Paket am orangen Platz neben dem Start holen, zu den blauen Plätzen bringen. Plätze flach und frei, bei jedem Start neu.',
  follow: 'Dem orangen Auto auf echten Straßen folgen: 4 bis 12 m Abstand, 1,5 bis 10 m über der Straße. 30 s im Band.' };
// DIS-Übung (Flugart im Hauptmenü, docs/plan-menue.md) ist immer echte Welt; cfg.world bleibt die Wahl für Parcours und Taktisch
const isDis = () => cfg.flight === 'dis';
let demoNext = false;   // Demo-Flug gewählt (verstecktes Menü, Prompt 285): Freiflug, beim Start fliegt die Demo
const isReal = () => cfg.world === 'real' || isDis();
// Szenario, das beim Start läuft
export function flightScen() {
  const s = flightScen0();
  return isReal() && ROAD_MODES.includes(s) && !roadsOk() ? 'real' : s;   // ohne Straßen: Freiflug statt Ziele auf der Spielkarte
}
function flightScen0() {
  if (demoNext) return isReal() ? 'real' : 'free';   // Demo-Flug (Prompt 285): Freiflug in der gewählten Welt
  if (isDis()) return 'real';   // DIS-Übung: nur der Inhalt des Partners, keine Parcours- oder Jagdziele (Nutzer, Prompt 173)
  if (cfg.flight === 'tactical') {   // echte Welt: Freiflug heißt dort 'real'; Modi ohne echte Welt fliegen frei
    const t = TAC.find(x => x.id === cfg.tac) || TAC[0], s = t.scen || 'free';
    return isReal() ? (s !== 'free' && t.worlds.includes('real') ? s : 'real') : s;
  }
  if (isReal()) return COURSE_REAL.includes(cfg.scen) && cfg.scen !== 'free' ? cfg.scen : 'real';
  return cfg.scen === 'real' || cfg.scen === 'vbs' || COURSE_HUNT.includes(cfg.scen) ? 'gates' : cfg.scen;
}

export const $ = id => document.getElementById(id);
export const menu = $('menu');
let screen = 'main';
let from = null;   // Bildschirm vor den Einstellungen; null = aus dem Flug geöffnet

const press = (sel, test) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', String(test(b))));
function addChoice(box, label, info, onClick) {
  const b = document.createElement('button'), t = document.createElement('b'), s = document.createElement('span');
  t.textContent = label; s.textContent = info; b.append(t, s);
  if (!info) s.remove();
  b.addEventListener('click', onClick); box.appendChild(b);
  return b;
}
/* ---------- Symbole (SVG, im Code gezeichnet) ---------- */
const SVGNS = 'http://www.w3.org/2000/svg';
function icon(w, h, inner) {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('width', w); s.setAttribute('height', h);
  s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ico'); s.innerHTML = inner;
  return s;
}
// Drehzahl als Farbe: 18000 U/min und weniger blau, 42000 und mehr rot
const rpmColor = rpm => `hsl(${Math.round(220*(1 - Math.min(1, Math.max(0, (rpm - 18000)/24000))))},85%,52%)`;
// Quad-Symbol: Größe nach Vorlage, Propeller in der Drehzahlfarbe
function droneIcon(p) {
  const f = 0.42 + 0.58*Math.min(1, p.size/1.35), c = 20, a = 13*f, r = 3 + 5*f, col = rpmColor(p.motor.rpm);
  let g = `<g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="${c-a}" y1="${c-a}" x2="${c+a}" y2="${c+a}"/><line x1="${c+a}" y1="${c-a}" x2="${c-a}" y2="${c+a}"/></g>`;
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g += `<circle cx="${c+x*a}" cy="${c+y*a}" r="${r}" fill="${col}" fill-opacity=".45" stroke="${col}" stroke-width="1.5"/>`;
  g += `<rect x="${c-3.5*f-1}" y="${c-5*f-1}" width="${7*f+2}" height="${10*f+2}" rx="1.5" fill="currentColor"/>`;
  return icon(40, 40, g);
}
// Akku-Symbol: Breite nach Kapazität, Segmente nach Zellen
function batteryIcon(cap, cells) {
  const w = Math.round(12 + 26*Math.pow(Math.min(1, Math.max(0, (cap - 200)/4800)), 0.6)), h = 14;
  let g = `<rect x="1" y="1" width="${w}" height="${h-2}" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="${w+1}" y="${h/2-2.5}" width="2.5" height="5" rx="1" fill="currentColor"/>`;
  const n = Math.max(1, cells), sw = (w - 4)/n;
  for (let i = 0; i < n; i++) g += `<rect x="${3 + i*sw + 0.6}" y="3" width="${sw - 1.2}" height="${h-6}" rx="1" fill="#3cb371"/>`;
  return icon(w + 5, h, g);
}
function setCapIcon() { const sp = droneSpec(cfg.drone), b = $('capIco'); b.textContent = ''; b.appendChild(batteryIcon(sp.cap, sp.cells)); }

export function setMode(m) {
  cfg.mode = m; saveCfg();
  $('bMode').textContent = m === 'acro' ? 'ACR' : 'ANG';   // Touch-Knopf zeigt den Flugmodus
  press('#modeSeg button', b => b.dataset.mode === m);
}
// Schwierigkeit (Prompt 271): eine Wahl für Stufe und Regeln. Weicht eine Regel ab (Einstellungen, Spiel), sagt der Hinweis das.
function syncLevel() {
  const d = DIFF[cfg.diff] || DIFF.mid;
  press('#lvlSeg button', b => b.dataset.id === cfg.diff);
  $('lvlHint').textContent = d.name + ': ' + (levelRulesOk(cfg) ? d.info : 'Regeln einzeln geändert (Einstellungen, Spiel).');
}
export function syncMenu() {
  press('#fcSeg button', b => b.dataset.fc === (cfg.fc || 'own'));
  setMode(cfg.mode);
  // Schritt 1 „mode“: Titel nach Flugart, Welt-Schalter, Modus-Liste (nach Flugart und Welt gefiltert), Startort in der echten Welt.
  // DIS-Übung: eigene Seite „dis“ als Schritt 1 (Flugart im Hauptmenü, docs/plan-menue.md).
  const tac = cfg.flight === 'tactical', real = isReal(), dis = isDis(), run = flightScen(), sc = SCENARIOS.find(x => x.id === run);
  $('modeTitle').textContent = tac ? 'Taktischer Flug' : 'Parcours';
  document.querySelectorAll('#modeTabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.world === cfg.world)));
  buildModeList();
  const t = TAC.find(x => x.id === cfg.tac) || TAC[0];
  $('courseInfo').textContent = tac ? (real && t.infoReal || t.info) + (/^hunt/.test(t.scen) ? ' Immer mit Sprengladung: scharf ab 10 m über Grund, zündet bei Aufprall, danach neue Drohne (Lernen: Ballons ohne Ladung).' : '') : real && REAL_INFO[run] ? REAL_INFO[run] : sc.info;
  if (demoNext) {   // Demo-Flug (Prompt 285): nur die Welt wählen
    $('modeTitle').textContent = 'Demo-Flug';
    $('courseInfo').textContent = 'Die Drohne fliegt von selbst eine zufällige Route und zeigt die Landschaft. Welt wählen, dann starten. Eingreifen mit Taste, Berührung oder Knüppel; nach 30 s ohne Eingabe fliegt die Demo weiter.';
  }
  $('scenList').hidden = demoNext;
  $('modeSpec').hidden = !real;
  if (dis) syncDis();
  $('droneBack').dataset.go = dis ? 'dis' : 'mode';   // Schritt 2 zurück zu Schritt 1 der Flugart
  $('disKeep').checked = !!cfg.disKeep;
  $('droneHint').textContent = (DRONES[cfg.drone.preset] || DRONES['5']).info + ' Propeller: blau = langsam, rot = schnell.';
  $('courseOpts').hidden = run === 'gates' || run === 'free' || run === 'real' || run === 'vbs';
  press('#rwSeg button', b => b.dataset.start === (cfg.rwSrc === 'live' ? 'live' : 'emb'));
  $('rwLive').hidden = cfg.rwSrc !== 'live';
  if (document.activeElement !== $('rwLL')) $('rwLL').value = cfg.rwLL || '';
  if (!rwBusy && dis) disMsg(true);
  if (!rwBusy && !dis) $('rwMsg').textContent = cfg.rwSrc !== 'live' ? 'Der AXA Campus Köln ist eingebaut und geht ohne Netz: 1 x 1 km fein, Umgebung bis 5 km. Mit Netz kommen nach dem Start die Nachbarkacheln dazu: fein 3 x 3 km.'
    : rw.live && rw.liveAt ? 'Geladen: ' + rw.meta.place + ', ' + rw.meta.buildings + ' Gebäude, ' + rw.meta.trees + ' Bäume'
      + (rw.fromStore ? ', aus dem Speicher.' : rw.stored ? ', gespeichert.' : rw.stored === false ? ', nicht gespeichert: Speicher im Browser voll oder gesperrt (Daten und Quellen → Daten).' : '.') + (!rw.water && rw.liveDlm ? ' Ohne Gewässer: Optionen → Daten.' : '')
      + (!rw.far ? ' Ohne Umgebung, kein Nachladen (offline?).' : '')
      + (rw.meta.treeErr ? ' Ohne Bäume: OpenStreetMap hat nicht geantwortet. Später den Ort löschen (Daten und Quellen → Daten) und neu laden.' : '')
      + (rw.meta.vtErr && !rw.meta.treeErr ? ' Gebäude, Wald oder Wasser fehlen vielleicht: OpenStreetMap-Kacheln haben nicht geantwortet. Später den Ort löschen (Daten und Quellen → Daten) und neu laden.' : '')
    : 'Zum Beispiel 50.7753, 6.0839, oder auf der Karte wählen. 15 bis 200 MB, danach gespeichert.';
  rwLock();
  $('huntOpts').hidden = !/^hunt/.test(run);
  const total = run === 'hunt4' ? 16 : run === 'hunt2' ? 7 : run === 'hunt3' ? 6 : 9;
  // Lagebild vor dem Start (F2): Ziel und Regeln des gewählten Auftrags
  const br = scenBrief(run, { tactical: tac, diff: cfg.diff, huntX: cfg.huntX });
  $('briefBox').hidden = !br; $('briefGoal').textContent = br ? br[0] : ''; $('briefRule').textContent = br ? br[1] : '';
  $('huntX').max = total; cfg.huntX = Math.min(cfg.huntX, total);
  $('huntX').value = cfg.huntX; $('huntXV').textContent = cfg.huntX + ' von ' + total;
  press('#droneSeg button', b => b.dataset.id === cfg.drone.preset);
  // Grenzen der Feinwerte je Vorlage (drone.js): Regler-Bereiche, gesperrte Zellen, wirksame Werte anzeigen
  const sp = droneSpec(cfg.drone);
  $('mass').min = Math.round(sp.massMin*1000); $('mass').max = Math.round(sp.massMax*1000); $('mass').step = sp.massMax < 0.2 ? 1 : 5;
  $('mass').value = Math.round(sp.mass*1000); $('massV').textContent = Math.round(sp.mass*1000) + ' g';
  $('cap').min = Math.round(sp.capMin); $('cap').max = Math.round(sp.capMax); $('cap').step = sp.capMax < 1000 ? 10 : 50;
  $('twr').min = DRONE_LIMITS.twrMin; $('twr').max = DRONE_LIMITS.twrMax;
  document.querySelectorAll('#cellSeg button').forEach(b => { const ok = sp.p.cellsOk.includes(+b.dataset.cells); b.disabled = !ok; b.title = ok ? '' : 'Passt nicht zu dieser Vorlage'; });
  applyDrone(cfg.drone);   // nur zur Anzeige der Trägheit; beim Start wird ohnehin neu angewendet
  $('twr').value = PHYS.twr; $('twrV').textContent = PHYS.twr.toFixed(1);   // berechnet aus Motor und Gewicht
  $('droneInfo').textContent = 'Schub zu Gewicht ' + PHYS.twr.toFixed(1) + ', Schweben bei ' + Math.round(hoverThrottle()*100) + ' % Gas. Trägheit Nicken/Gieren/Rollen: ' + PHYS.I.map(x => (x*1e4).toFixed(1)).join(' / ') + ' kg·cm²';
  $('cap').value = sp.cap; $('capV').textContent = sp.cap + ' mAh'; setCapIcon();
  press('#cellSeg button', b => +b.dataset.cells === sp.cells);
  $('batWarn').value = cfg.batWarn; $('batWarnV').textContent = cfg.batWarn.toFixed(2) + ' V';
  $('batMin').value = cfg.batMin; $('batMinV').textContent = cfg.batMin.toFixed(2) + ' V';
  $('fov').value = cfg.fov; $('fovV').textContent = cfg.fov + '°';
  $('vol').value = Math.round((cfg.vol ?? 0.7)*100); $('volV').textContent = Math.round((cfg.vol ?? 0.7)*100) + ' %';
  $('needArm').checked = cfg.needArm; $('night').checked = !!cfg.night;
  $('autoRes').checked = cfg.autoRes;
  $('infBat').checked = cfg.infBat;
  $('ghost').checked = cfg.ghost; $('trail').checked = cfg.trail;
  syncLevel();
  $('tilt').value = cfg.tilt; $('tiltV').textContent = cfg.tilt + '°';
  document.querySelectorAll('#rates input').forEach(el => { const [k, i] = el.dataset.r.split(','); el.value = cfg.rates[k][+i]; });
  $('sound').checked = cfg.sound;
  press('#videoSeg button', b => b.dataset.video === cfg.video);
  press('#visionSeg button', b => b.dataset.vision === (cfg.vision || 'normal'));
  const m3d = meshAvail(), mb = document.querySelector('#gfxSeg button[data-gfx="mesh"]');   // Foto 3D nur, wo es das Mesh gibt; sonst Schön (Prompt 223)
  mb.disabled = !m3d; mb.title = m3d ? mb.dataset.t || (mb.dataset.t = mb.title) : 'Hier nicht verfügbar: Foto 3D gibt es nur in der echten Welt in NRW. Grafik wie Schön.';
  press('#gfxSeg button', b => b.dataset.gfx === (cfg.gfx === 'mesh' && !m3d ? 'nice' : cfg.gfx));
  press('#dmgSeg button', b => b.dataset.id === cfg.dmg);
  document.querySelectorAll('#osdList input').forEach(el => { el.checked = osdOn(cfg.osd, el.dataset.osd); });
  press('#osdStyleSeg button', b => b.dataset.style === (cfg.osdStyle || 'bf'));
  $('propsView').checked = cfg.propsView;
  $('gpPreset').value = cfg.gpPreset;
  syncGpRows();
  $('bResume').hidden = !game.started;
  $('go').classList.toggle('primary', !game.started); $('go').classList.toggle('secondary', game.started);   // nach dem ersten Flug ist „Weiterfliegen“ der Hauptknopf
  // Einstellungen: im Flug „Pause“ mit „Weiterfliegen“; aus dem Hauptmenü nur „Fertig“; aus einem anderen Schritt „Fertig“ (zurück dorthin) und „Hauptmenü“
  const inFlight = from === null && game.started;
  $('pauseData').hidden = !(inFlight && rw.on); if (inFlight && rw.on) pauseDataFill();
  $('setTitle').textContent = inFlight ? 'Pause' : 'Einstellungen';
  $('bBack').textContent = inFlight ? 'Weiterfliegen' : 'Fertig';
  $('bMain').hidden = !inFlight && (from === null || from === 'main');
  $('setNav').style.gridTemplateColumns = $('bMain').hidden ? '1fr' : '';
  $('firstHint').hidden = game.started || game.best !== null;
  const cur = SCENARIOS.find(x => x.id === (game.started ? game.scenRun : cfg.scen)) || sc;
  $('bestTxt').textContent = game.best !== null ? 'Bestzeit ' + cur.name + ': ' + fmtTime(game.best) : '';
}
// Menügröße an den Bildschirm anpassen (CSS zoom, Chromium): erst in Grundgröße messen, dann so weit vergrößern,
// wie Breite und Höhe erlauben (höchstens 1,35-fach, damit die Seiten ähnlich groß bleiben). Passt es nicht, etwas verkleinern (bis 0,8), sonst scrollt das Menü.
export function fitPanel() {
  const pn = document.querySelector('#menu .panel');
  if (!pn || menu.hidden) return;
  pn.style.zoom = '1'; pn.style.maxHeight = 'none';
  const cs = getComputedStyle(menu);
  const aw = menu.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const ah = menu.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  let z = Math.floor(clamp(Math.min(ah/pn.scrollHeight, aw/pn.offsetWidth, 1.15), 0.72, 1.15)*100)/100;   // höchstens 1,15: Seiten springen weniger in der Größe
  const set = () => { pn.style.zoom = String(z); pn.style.maxHeight = Math.floor(ah/z) + 'px'; };
  set();
  // Nachmessen: Mit anderer Größe brechen Zeilen anders um. In 3-%-Schritten verkleinern, bis nichts mehr scrollt.
  for (let i = 0; i < 10 && z > 0.72 && pn.scrollHeight > pn.clientHeight + 1; i++) { z = Math.round((z - 0.03)*100)/100; set(); }
}
addEventListener('resize', () => fitPanel());
// Version ohne Kurz-Hash anzeigen (der steht in der Konsole)
$('verTxt').textContent = VERSION.startsWith('%%') ? 'Version dev' : VERSION.replace(/, [0-9a-f]{6,}\)$/, ')');
if (!VERSION.startsWith('%%')) console.info('FPV-Simulator', VERSION);
export function show(name) {
  screen = name;
  document.body.classList.toggle('menuopen', !menu.hidden);   // Flug-Knöpfe oben nur ohne Menü
  if (name === 'drone') showFine(false);
  if (name === 'intro') introShow(0);
  document.querySelectorAll('#menu section').forEach(s => { s.hidden = s.dataset.screen !== name; });
  syncMenu();
  menu.scrollTop = 0;
  if (name === 'map') requestAnimationFrame(mapDraw);   // Quellen können sich geändert haben (grüne Länder)
  const f = document.querySelector(`#menu section[data-screen="${name}"] .primary:not([hidden])`);
  if (f) f.focus({ preventScroll: true });
  fitPanel();
}
export function openMenu(name = 'settings') {
  if (menu.hidden) from = null; else if (name === 'settings' && screen !== 'settings') from = screen;
  if (menu.hidden && name === 'settings') showTab('view');   // Pause beginnt immer beim ersten Reiter (Bild)
  game.paused = true; keys.clear(); ptr.clear(); menu.hidden = false; document.body.classList.add('menuopen'); show(name);
  audioPause();
}
// Andere Drohne im Menü gewählt und dann „Weiterfliegen“: der alte Flug bekäme die neue Drohne. Dann neu starten (Prüfung Drohne Nr. 8).
const droneKey = () => JSON.stringify(cfg.drone);
export function resume() { if (game.started && game.droneKey && game.droneKey !== droneKey()) { game.droneKey = droneKey(); applyDrone(cfg.drone); respawn(); say('Neue Drohne: Flug neu gestartet', 2); }
  keyLearn.fn = null; audioInit(); game.paused = false; game.started = true; menu.hidden = true; document.body.classList.remove('menuopen'); game.last = performance.now(); }
function back() { if (from === null && game.started) resume(); else show(from || 'main'); }
// Esc, P und ☰: Einstellungen öffnen oder wieder schließen
// Umschauen am Ort der Übung (Freiflug ohne Aufgabe im DIS-Modus, Prompt 172): Esc öffnet die Auswahl mit dem DIS-Block (Gelände
// wechseln, Mission starten), ein zweites Esc fliegt weiter. Sonst Esc wie bisher: Pause.
const disLooking = () => game.started && game.scenRun === 'real' && isDis();
export function toggleMenu() {
  if (menu.hidden && disLooking()) openMenu('dis');
  else if (!menu.hidden && screen === 'dis' && from === null && disLooking()) back();
  else if (!menu.hidden && screen === 'settings') back(); else openMenu('settings');
}
// Echte Welt, Ort laden: Fortschritt im Menü. Knopf „Laden“: ein zweiter Klick bricht ab (rwBusy oben).
// Solange geladen wird, sind „Weiter“ und „Start“ gesperrt (Nutzer, Prompt 148): sonst startet man mit halbem Gebiet.
// Die Karte, ein gespeicherter Ort und „Dorthin“ ersetzen das laufende Laden; ein anderer Startort oder Modus bricht es ab.
let rwJob = null;
function rwLive() {
  if (rwBusy) { rwBusy.abort(); return Promise.resolve(false); }
  return rwLiveRun();
}
async function rwReplace() { if (rwBusy) { rwBusy.abort(); await rwJob; } return rwLiveRun(); }
function rwLiveRun() { rwJob = rwLiveDo(); return rwJob; }
function rwAbort() { if (rwBusy) rwBusy.abort(); }
// „Weiter“ (Modus) und „Start“ (Drohne) während des Ladens gesperrt, mit Beschriftung „Lädt …“
function rwLock() {
  for (const [id, t] of [['modeNext', 'Weiter'], ['disNext', 'Weiter'], ['bStart', 'Start']]) { $(id).disabled = !!rwBusy; $(id).textContent = rwBusy ? 'Lädt …' : t; }
  if (cfg.verbund) syncDis();   // „Dorthin“ ist während des Ladens auch gesperrt
}
// Meldungen des Ladens: in der DIS-Übung in die Geländezeile der DIS-Seite, sonst unter „Ort laden“
const msgEl = () => isDis() ? $('disGround') : $('rwMsg');   // vorher rief sich msgEl hier selbst auf (Endlosschleife beim Laden eines Orts, seit dem Menü-Umbau)
async function rwLiveDo() {
  let ll = parseLatLon(cfg.rwLL);
  if (!ll && /\p{L}/u.test(cfg.rwLL || '')) {   // Name oder Adresse (Prompt 192): erst suchen, dann laden
    msgEl().textContent = 'Suche „' + cfg.rwLL + '“ …';
    const hits = await geoSearch(cfg.rwLL, rwNet(null, 15000)).catch(e => { msgEl().textContent = 'Die Ortssuche ist nicht erreichbar. Prüfe deine Internetverbindung oder gib Breite und Länge ein, zum Beispiel 50.7753, 6.0839.'; return null; });
    if (!hits) return false;
    if (!hits.length) { msgEl().textContent = 'Nichts gefunden für „' + cfg.rwLL + '“. Anders schreiben oder die Karte nutzen.'; return false; }
    ll = [hits[0].lat, hits[0].lon]; cfg.rwLL = ll[0].toFixed(5) + ', ' + ll[1].toFixed(5); saveCfg(); syncMenu();
    msgEl().textContent = 'Gefunden: ' + hits[0].name;
  }
  if (!ll) { msgEl().textContent = 'Bitte einen Ort, eine Adresse oder Breite und Länge eingeben, zum Beispiel Kölner Dom oder 50.7753, 6.0839.'; return false; }
  rwBusy = new AbortController(); $('rwGo').textContent = 'Abbrechen'; rwLock();
  if (cfg.mem !== 'low') devPersist();   // Geräteprofil (G3): Browser um dauerhaften Speicher bitten
  const t0 = performance.now();
  let ok = false;
  try {
    await rwLoadLive(ll[0], ll[1], (step, f) => { msgEl().textContent = (step.startsWith('Hinweis') ? '' : 'Lade ') + step + ' … ' + Math.round(f*100) + ' %'; }, rwBusy.signal, mergeImg, RW_STORE,
      disWms() ? { wms: rw.wms.src } : {});   // Ort der DIS-Übung mit gefundenem Höhendienst (W3)
    if (rw.meta) { if (cfg.rwYaw != null && !isDis()) rw.meta.homeYaw = cfg.rwYaw; else delete rw.meta.homeYaw; }   // Blickrichtung von der Karte (Prompt 202)
    rwSavedFill(); ok = true;
    // Flug in der echten Welt läuft (Menü offen): neu beginnen, sonst steht die Drohne an der alten Stelle im neuen Gelände
    if (game.started && rw.on) { setScenario(game.scenRun, true); respawn(); }
  } catch (e) {
    msgEl().textContent = loadErrText(e.message || e); msgEl().dataset.dis = 'err';   // Ursache und was zu tun ist (F1)
    if (/Keine Verbindung|antwortet 5\d\d/.test(String(e.message))) {   // Server nicht erreichbar: Import gespeicherter Geodaten anbieten
      const b = document.createElement('button'); b.className = 'secondary linkbtn'; b.textContent = 'Geodaten importieren';
      b.addEventListener('click', () => { srcFrom = isDis() ? 'dis' : 'mode'; srcOpen('data'); }); msgEl().append(' ', b);
    }
  } finally {
    rwBusy = null; rwJob = null; $('rwGo').textContent = 'Laden'; rwLock();
    // Geladen: Hinweis zum Ort mit Dauer. Startort inzwischen gewechselt (Abbruch): Hinweis des neuen Startorts statt der Fehlermeldung
    if (ok || cfg.rwSrc !== 'live') { syncMenu(); if (ok && !cfg.verbund) msgEl().textContent += ' (' + ((performance.now() - t0)/1000).toFixed(0) + ' s)'; }
    fitPanel();
  }
  return ok;
}
// Luftbilder mehrerer Quellen (Landesgrenze) zusammensetzen: erst ein Bild als Grund, darüber je Quelle ihre Zellen.
// imgs: JPEG/PNG-Bytes je Quelle (oder null), cells: Quelle je Zelle (RW_CELLS²). Ergebnis: JPEG-Bytes.
async function mergeImg(imgs, cells) {
  const bm = await Promise.all(imgs.map(b => b ? createImageBitmap(new Blob([b])).catch(() => null) : null)), first = bm.find(Boolean);
  if (!first) return null;
  const N = first.width, C = Math.round(Math.sqrt(cells.length)), cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'), k = N/C;
  c.drawImage(first, 0, 0, N, N);
  bm.forEach((b, i) => {
    if (!b) return;
    c.save(); c.beginPath();
    for (let j = 0; j < C; j++) for (let x = 0; x < C; x++) if (cells[j*C + x] === i) c.rect(x*k, j*k, k + 0.5, k + 0.5);
    c.clip(); c.drawImage(b, 0, 0, N, N); c.restore();
  });
  return new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
}
// Luftbild des Höhendienstes entzerren (Prompt 173): Kacheln (geografisch, EPSG:4326) zum Mosaik zusammensetzen und affin auf das
// UTM-Quadrat abbilden. ph.corners: Ecken NW, NE, SW des Quadrats im Mosaik. Ergebnis: JPEG N x N (Zeile 0 = Norden).
async function photoWarp(ph, N) {
  const W = ph.nx*ph.T, H = ph.ny*ph.T, mos = document.createElement('canvas'); mos.width = W; mos.height = H;
  const mc = mos.getContext('2d');
  for (const t of ph.tiles) { const bm = await createImageBitmap(new Blob([t.bytes])).catch(() => null); if (bm) { mc.drawImage(bm, t.tx*ph.T, t.ty*ph.T); bm.close && bm.close(); } }
  // Mosaik = P0 + A·Ausgabe mit A = [(P1 - P0)/N, (P2 - P0)/N]; der Canvas braucht die Umkehrung (Mosaik -> Ausgabe)
  const [P0, P1, P2] = ph.corners, a = (P1[0] - P0[0])/N, b = (P1[1] - P0[1])/N, c = (P2[0] - P0[0])/N, d = (P2[1] - P0[1])/N, det = a*d - b*c;
  const ia = d/det, ib = -b/det, ic = -c/det, id = a/det, out = document.createElement('canvas'); out.width = out.height = N;
  const oc = out.getContext('2d');
  oc.fillStyle = '#6f8f4f'; oc.fillRect(0, 0, N, N);   // Lücken: Grasgrün
  oc.setTransform(ia, ib, ic, id, -(ia*P0[0] + ic*P0[1]), -(ib*P0[0] + id*P0[1]));
  oc.drawImage(mos, 0, 0);
  return new Uint8Array(await (await new Promise(r => out.toBlob(r, 'image/jpeg', 0.88))).arrayBuffer());
}
rw.photoWarp = photoWarp;
// Gespeicherte Orte (L4): Auswahl lädt sofort aus dem Speicher
async function rwSavedFill() {
  const list = (await storeAll('info')).filter(x => !x.tile).sort((a, b) => b.date - a.date), sel = $('rwSaved');   // ohne nachgeladene Kacheln
  sel.textContent = '';
  const add = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); };
  add('', 'Gespeicherte Orte (' + list.length + ')');
  for (const x of list) add(x.lat + ', ' + x.lon, x.place + ' · ' + (x.buildings || 0) + ' Gebäude · ' + (x.size/1e6).toFixed(0) + ' MB');
  sel.hidden = !list.length || cfg.rwSrc !== 'live';
  fitPanel();
}
const rwWanted = () => { const ll = parseLatLon(cfg.rwLL); return ll && rw.live && rw.liveAt && rw.liveAt[0] === ll[0] && rw.liveAt[1] === ll[1]; };
async function start() {
  const real = isReal();
  if (real && cfg.rwSrc === 'live' && rwJob) { say('Lade Gebiet …', 60); await rwJob; }   // läuft schon: abwarten
  if (real && cfg.rwSrc === 'live' && !rwWanted()) {   // noch nicht geladen: jetzt laden, sonst der eingebaute AXA Campus
    say('Lade Gebiet …', 60);
    if (!await rwLiveRun()) { say('Ort nicht geladen, fliege den AXA Campus. ' + msgEl().textContent, 5); await rwLoadEmbedded(); }
    else say('Gebiet geladen', 1.5);
  }
  if (real && cfg.rwSrc === 'dis') disFlat();   // Ort der DIS-Übung ohne Kartendaten
  if (real && cfg.rwSrc === 'emb' && rw.live) await rwLoadEmbedded();   // zurück zum eingebauten AXA Campus
  if (real && !rw.ready) await rwLoadEmbedded();   // Gelände entpacken (dauert nur kurz)
  if (real && !rw.ready) say('Gelände konnte nicht geladen werden: ' + rw.err, 4);
  run(flightScen(), real);
  if (real && rw.ready && rw.showOff) say('Debug: ' + RW_SHOW.filter(([k]) => !rw.show[k]).map(x => x[1]).join(', ') + ' ausgeblendet. Keine Bestzeit.', 4);   // Reiter „Debug“
}
// Flug mit Szenario id beginnen, real: in der echten Welt (auch die Vorschau der Grundtypen, ohne die Wahl im Menü zu ändern)
function run(id, real = false) {
  demoStop();   // alte Demo aus, Einstellungen zurück (Prompt 285)
  setScenario(id, real); applyDrone(cfg.drone); saveCfg();
  game.scenRun = id; game.droneKey = droneKey();
  respawn();
  if (demoNext && (id === 'free' || id === 'real')) demoStart(game.sim.p, demoDir(game.sim));
  resume();
}
// Modus-Liste nach Flugart und Welt: Parcours auf der Spielkarte alle Modi außer echte Welt und Vorschau; Parcours in der
// echten Welt die platzierbaren (heute Freiflug); Taktisch die vier Aufgaben, nicht verfügbare gesperrt mit Grund im Titel
let listKey = '';
function buildModeList() {
  const tac = cfg.flight === 'tactical', real = isReal(), rok = !real || roadsOk(), key = cfg.flight + '|' + cfg.world + '|' + rok, box = $('scenList');
  if (key !== listKey) {
    listKey = key; box.textContent = '';
    const items = tac ? TAC.map(t => ({ id: t.id, name: t.name, off: !t.worlds.includes(cfg.world) || (t.roads && !rok), why: t.roads && !rok && t.worlds.includes(cfg.world) ? NO_ROADS : '' }))
      : SCENARIOS.filter(x => x.id !== 'real' && x.id !== 'vbs' && !COURSE_HUNT.includes(x.id) && (!real || COURSE_REAL.includes(x.id))).map(x => ({ id: x.id, name: x.name, off: ROAD_MODES.includes(x.id) && !rok, why: NO_ROADS }));
    for (const it of items) {
      const b = addChoice(box, it.name, '', () => { if (tac) cfg.tac = it.id; else cfg.scen = it.id; saveCfg(); syncMenu(); fitPanel(); });
      b.dataset.id = it.id; b.disabled = it.off; if (it.off) b.title = it.why || 'Folgt mit einer der nächsten Etappen';
    }
  }
  // gewählter Modus muss in der Liste sein; sonst den ersten verfügbaren nehmen
  const ok = [...box.querySelectorAll('button')].filter(b => !b.disabled).map(b => b.dataset.id), cur = tac ? cfg.tac : cfg.scen;
  if (!ok.includes(cur) && ok.length) { if (tac) cfg.tac = ok[0]; else if (!real) cfg.scen = ok[0]; }
  press('#scenList button', b => b.dataset.id === (tac ? cfg.tac : real && !COURSE_REAL.includes(cfg.scen) ? 'free' : cfg.scen));
}

// DIS-Übung (Nutzer, Prompt 143, 145, 174): echte Welt im Verbund mit einem DIS-Partner, Flugart im Hauptmenü mit eigener Seite
// „dis“ (docs/plan-menue.md). Zeigt, ob die Brücke läuft (die Verbindung hält vbStep in der Hauptschleife), sonst Download der
// Windows-Brücke. Ein Browser sieht nur, ob die Brücke läuft, nicht ob sie installiert ist. „Dorthin“: Flug am Ort der Einheiten
// (Höhendienst, sonst Kartendaten, sonst ebene Fläche auf der Höhe der Einheiten). Experimentell (docs/dis-abschluss.md).
vbSet({ port: cfg.disPort || 3000, exercise: cfg.disEx || 1, keep: !!cfg.disKeep });
// Frage des Browsers nach dem lokalen Netz (Chrome: „local-network-access“): 'prompt', 'denied', 'granted' oder '' (unbekannt)
let lna = '';
function lnaCheck() {
  try { navigator.permissions.query({ name: 'local-network-access' }).then(p => { lna = p.state; }, () => { lna = ''; }); } catch (e) { lna = ''; }
}
// Letzter Ort der Übung (D5: pausiert der Partner, etwa VBS ohne Fokus, kommen keine Meldungen; nach 13 s wären die Einheiten
// weg und „Dorthin“ aus). Bleibt bis zum Wechsel von Übung oder Port; das Menü nennt das Alter.
let disLast = null;
const disN = n => n + (n === 1 ? ' Einheit' : ' Einheiten');
function syncDis() {
  const st = vbBridge(), cur = vbCenter(), c = st !== 'läuft' ? null : cur || (disLast && disLast.c);
  if (cur) disLast = { c: cur, t: performance.now() - (vb.now - cur.tNew)*1000 };   // t: Zeit der jüngsten Meldung
  const now = cur && vb.now - cur.tNew < 6 ? cur : null;   // 6 s ohne Meldung (Herzschlag 5 s): Partner schweigt
  if (st === 'wartet') lnaCheck();
  const where = c ? ' bei ' + c.lat.toFixed(5) + ', ' + c.lon.toFixed(5) : '', skip = c && c.skipped ? ' (' + c.skipped + ' Platzhalter übergangen)' : '';
  const many = vb.info && vb.info.clients > 1 ? ' Achtung: ' + vb.info.clients + ' Simulatoren an der Brücke, dieser sendet als FPV' + VB.entity + '.' : '';
  $('disSt').textContent = st === 'läuft' ? 'Brücke läuft.' + many + ' ' + (now ? 'Übung ' + VB.exercise + ': ' + disN(c.n) + where + skip + '.'
      : c ? 'Übung ' + VB.exercise + ': keine neuen Meldungen, zuletzt ' + disN(c.n) + where + ', vor ' + Math.round((performance.now() - disLast.t)/1000) + ' s.'
      : 'Noch keine Einheiten in Übung ' + VB.exercise + ' auf Port ' + VB.port + '.')
    : st === 'wartet' && lna === 'prompt' ? 'Der Browser fragt nach dem Zugriff auf das lokale Netz. Bitte „Zulassen“ wählen.'
    : st === 'wartet' && lna === 'denied' ? 'Zugriff auf das lokale Netz ist gesperrt: links neben der Adresse die Website-Einstellungen öffnen und erlauben.'
    : st === 'nicht gefunden' || st === 'wartet' ? 'Brücke nicht gefunden. Datei herunterladen und doppelklicken. Fragt Windows nach: „Ausführen“ oder „Weitere Informationen“, „Trotzdem ausführen“.'
    : 'Suche Brücke …';
  $('disGet').hidden = !(st === 'nicht gefunden' || (st === 'wartet' && lna !== 'prompt' && lna !== 'denied'));
  $('disSets').hidden = st !== 'läuft';
  $('disKeepRow').hidden = st !== 'läuft';
  $('disHere').disabled = !c || !!rwBusy;
  // „Dorthin“ gewählt: ebene Fläche am Ort der Übung oder Kartendaten an genau diesem Ort (dann ist auch „Ort laden“ gewählt)
  $('disHere').setAttribute('aria-pressed', String(cfg.rwSrc === 'dis' || (cfg.rwSrc === 'live' && !!cfg.disLL && cfg.rwLL === cfg.disLL)));
  if (document.activeElement !== $('disPort')) $('disPort').value = VB.port;
  if (document.activeElement !== $('disEx')) $('disEx').value = VB.exercise;
}
// ---- Höhendienst für die DIS-Übung (Etappe W3, docs/plan-gelaende-wms.md, Abschnitt 3) ----
// Suche beim Öffnen des DIS-Blocks, ohne Fund alle 30 s, vor „Dorthin“ erneut, wenn älter als 60 s. Ergebnis in rw.wms
// (Laufzeit, nicht gespeichert). Reihenfolge der Quellen wie in der Liste: eigene vor der Vorlage „lokaler Rechner“.
const WMS_RETRY = 30, WMS_FRESH = 60;
let wmsBusy = null, wmsT = -1e9;
const disWmsList = () => rwSources().filter(s => s.kind === 'wms' && !s.tiles && (s.use === 'dis' || s.use === 'all'));
// disLand: am Ort der Übung die Kartendaten des Landes statt des Höhendienstes (Knopf „Kartendaten laden“, Nutzer Prompt 172)
let disLand = false;
const disWms = () => !!(cfg.verbund && isReal() && cfg.rwLL === cfg.disLL && rw.wms && rw.wms.src && !disLand);
function disProbe() {
  if (wmsBusy) return wmsBusy;
  const c = vbCenter() || (disLast && disLast.c), ll = c ? [c.lat, c.lon] : parseLatLon(cfg.disLL) || [null, null];
  wmsT = performance.now();
  wmsBusy = wmsProbe(disWmsList(), ll[0], ll[1], ms => rwNet(null, ms).get).catch(() => null)
    .then(r => { rw.wms = r; wmsBusy = null; wmsT = performance.now(); disMsg(); return r; });
  disMsg();
  return wmsBusy;
}
// Geländezeile im DIS-Block: was „Dorthin“ nimmt oder genommen hat. Nach dem Laden ein Knopf zum Wechsel des Geländes
// (Höhendienst <-> Kartendaten des Landes, Prompt 172), dazu „Gelände ›“ (Quellen)
const disHost = u => String(u).split('/')[2];
function disMsg(force = false) {
  if (rwBusy || !isDis() || (!force && $('disGround').dataset.dis === 'err')) return;   // Fehlermeldung bleibt bis zur nächsten Eingabe
  const w = rw.wms, here = parseLatLon(cfg.disLL), flown = cfg.rwSrc === 'live' && here && cfg.rwLL === cfg.disLL && rw.live && rw.liveAt && rw.liveAt[0] === here[0] && rw.liveAt[1] === here[1];
  const land = here && !!rwPlan(here[0], here[1]), viaWms = flown && rw.liveDis && rw.liveDis.wms;
  const t = cfg.rwSrc === 'dis' ? 'Gelände: ebene Fläche, keine Daten.'
    : viaWms ? 'Gelände: Höhendienst ' + disHost(rw.liveDis.wms.hgt.url) + (rw.photoOk ? ', mit Luftbild, ohne Häuser.' : ', ohne Luftbild und Häuser.') + (rw.meta && rw.meta.hMax - rw.meta.hMin < 2 ? ' Hier nur flach.' : '')
      + (rw.photoErr ? ' Luftbild: ' + rw.photoErr.slice(0, 70) : '')
    : flown ? 'Gelände: Kartendaten ' + (rw.liveSrcs || []).map(x => x.split(' (')[0]).join(', ') + '.' + (w && w.src ? ' Höhen können von VBS abweichen.' : '')
    : !here && !vbCenter() && !(disLast && disLast.c) ? 'Noch kein Ort der Übung. „Dorthin“ holt ihn; ohne ihn startet der Flug am AXA Campus.'
    : !disWmsList().length ? 'Kein Höhendienst eingetragen. „Dorthin“ nimmt Kartendaten oder eine ebene Fläche.'
    : wmsBusy && !w ? 'Suche Höhendienst …'
    : w && w.src ? 'Höhendienst gefunden: ' + disHost(w.url) + ', Ebene ' + w.layer + '. „Dorthin“ nimmt ihn.'
    : w && w.err ? 'Höhendienst auf ' + disHost(w.url) + ', aber ' + w.text + '. Ebene unter Gelände › eintragen.'
    : 'Kein Höhendienst gefunden. „Dorthin“ nimmt Kartendaten oder eine ebene Fläche.';
  const swap = (viaWms || cfg.rwSrc === 'dis') && land ? 'Kartendaten laden' : flown && !viaWms && w && w.src ? 'Höhendienst laden' : '';
  const m = $('disGround');
  if (m.dataset.dis === t + swap && m.querySelector('button')) return;
  m.textContent = t; m.dataset.dis = t + swap;
  if (swap) {
    const s = document.createElement('button'); s.className = 'secondary linkbtn'; s.id = 'disSwap'; s.textContent = swap;
    s.addEventListener('click', () => disTerrain(swap === 'Kartendaten laden')); m.append(' ', s);
  }
  const b = document.createElement('button'); b.className = 'secondary linkbtn'; b.textContent = 'Gelände ›';
  b.addEventListener('click', () => { srcFrom = 'dis'; srcOpen('src'); }); m.append(' ', b);
  fitPanel();
}
// Gelände am Ort der Übung wechseln, ohne die Mission zu starten; läuft das Umschauen (Freiflug), geht es dort im neuen Gelände weiter
async function disTerrain(land) {
  if (rwBusy || !parseLatLon(cfg.disLL)) return;
  disLand = land; cfg.rwLL = cfg.disLL; cfg.rwSrc = 'live'; saveCfg(); syncMenu();
  await rwReplace();
}
let disShown = '';
// Straßen kommen bei geladenen Orten einige Sekunden nach dem Laden (S2): Modusliste dann neu, damit Fahrzeuge und Verfolgung frei werden
let roadsShown = null;
setInterval(() => { if (menu.hidden || !isReal() || isDis()) return; const r = roadsOk(); if (r !== roadsShown) { roadsShown = r; syncMenu(); } }, 1000);
setInterval(() => {   // jede Sekunde, solange der DIS-Modus im Menü gewählt ist
  if (menu.hidden || screen !== 'dis' || !isDis()) return;
  syncDis();
  if (!wmsBusy && (!rw.wms || !rw.wms.src) && performance.now() - wmsT > WMS_RETRY*1000) disProbe();
  disMsg();
  const k = $('disOpts').textContent + $('disGet').hidden + $('disSets').hidden + $('disKeepRow').hidden;
  if (k !== disShown) { disShown = k; fitPanel(); }
}, 1000);
$('disGet').addEventListener('click', () => {
  if (VB_BRUECKE.startsWith('%%')) { $('disSt').textContent = 'Brücke nur in der fertigen Datei enthalten (npm run build).'; return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([VB_BRUECKE], { type: 'application/octet-stream' })); a.download = 'fpv-dis-bruecke.cmd';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
// Port und Übung: übernehmen, wenn gültig (Port an die Brücke, Übung filtert den Empfang)
for (const [id, key, lo, hi] of [['disPort', 'disPort', 1, 65535], ['disEx', 'disEx', 1, 255]]) {
  $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });   // Tippen steuert nicht die Drohne; Enter übernimmt
  $(id).addEventListener('change', e => {
    const v = Math.round(+e.target.value), old = key === 'disPort' ? VB.port : VB.exercise;
    if (!(v >= lo && v <= hi)) { e.target.value = old; return; }
    cfg[key] = v; saveCfg();
    if (v !== old) disLast = null;   // andere Übung oder anderer Port: alte Einheiten und alter Ort weg (vbSet leert die Liste)
    vbSet(key === 'disPort' ? { port: v } : { exercise: v });
    syncDis();
  });
}
// Am Ort der Übung fliegen (Nutzer, Prompt 148: ein Klick lädt und startet): Ort festhalten; mit Quelle (zum Beispiel NRW)
// die Kartendaten laden wie „Ort laden“ (Abbrechen bleibt möglich), sonst ebene Fläche; dann der Flug dort, auch aus einem
// laufenden Flug heraus. Schlägt das Laden fehl, bleibt das Menü mit der Meldung offen, kein Start am eingebauten Ort.
// „Dorthin“ (Nutzer, Prompt 172): nicht mehr sofort die Mission. Gelände laden, dann Freiflug ohne Aufgabe am Ort der Übung zum
// Umschauen (die Drohne erscheint dabei schon beim Partner). Im Menü lässt sich das Gelände wechseln; „Weiter“ und „Start“
// beginnen die Mission am selben Ort, ohne neu zu laden.
$('disHere').addEventListener('click', async () => {
  const c = vbCenter() || (disLast && disLast.c);
  if (!c || rwBusy) return;
  const ll = c.lat.toFixed(5) + ', ' + c.lon.toFixed(5);
  if (ll !== cfg.disLL) disLand = false;   // neuer Ort: wieder zuerst der Höhendienst
  cfg.disLL = ll; cfg.disH = Math.round(c.h*100)/100;
  // Reihenfolge (W3): Höhendienst, dann Landesquelle, dann ebene Fläche. Suche erneuern, wenn älter als 60 s oder ohne Fund
  if (!rw.wms || !rw.wms.src || performance.now() - wmsT > WMS_FRESH*1000) { $('disHere').disabled = true; await disProbe(); }
  if (rw.wms && rw.wms.src && !disLand || rwPlan(c.lat, c.lon)) {
    cfg.rwLL = ll; cfg.rwSrc = 'live'; saveCfg(); syncMenu();
    if (!await rwReplace()) return;
  } else { rwAbort(); cfg.rwSrc = 'dis'; saveCfg(); syncMenu(); fitPanel(); }
  if (cfg.rwSrc === 'dis') disFlat();
  if (!rw.ready) await rwLoadEmbedded();
  run('real', true);   // Freiflug ohne Aufgabe am Ort der Übung
  say('Am Ort der Übung, ohne Auftrag. Esc: Auswahl, dort Gelände wechseln oder mit Weiter den Auftrag starten.', 6);
});
function disFlat() {
  const ll = parseLatLon(cfg.disLL);
  if (!ll) return;
  if (!(rw.live && rw.meta && rw.meta.flat && rw.liveAt && rw.liveAt[0] === ll[0] && rw.liveAt[1] === ll[1] && rw.meta.hHome === cfg.disH)) rwFlat(ll[0], ll[1], cfg.disH || 0);
}
// Welt wechseln (Spielkarte, echte Welt); beim Verlassen der echten Welt laufendes Laden abbrechen
document.querySelectorAll('#modeTabs button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.world === cfg.world) return;
  if (b.dataset.world !== 'real') rwAbort();
  cfg.world = b.dataset.world; saveCfg(); syncMenu(); rwSavedFill(); fitPanel();
}));
// Flugart aus dem Hauptmenü
// DIS-Übung als dritte Flugart (docs/plan-menue.md): eigene Seite, cfg.verbund folgt der Flugart; die ebene Fläche der Übung gilt
// nicht für Parcours und Taktisch
// Versteckte Flugarten, gestuft (Prompt 231 und 291): Klicks auf den Hintergrund des Hauptmenüs, 5 zeigen den Taktischen Flug
// (mit seinem Text in Hilfe und Einführung), 10 dazu die DIS-Übung; bis zum Neuladen. War eine davon zuletzt gewählt, gleich sichtbar
let bgTaps = 0;
const tacShow = () => { if ($('goTac').hidden) { $('goTac').hidden = false; $('helpTac').hidden = false; fitPanel(); } };
const disShow = () => { tacShow(); if ($('goDis').hidden) { $('goDis').hidden = false; fitPanel(); } };
if (cfg.flight === 'tactical') tacShow();
if (cfg.flight === 'dis') disShow();
menu.addEventListener('click', e => {
  if (e.target !== menu || document.querySelector('[data-screen=main]').hidden) return;
  if (++bgTaps >= 10) disShow(); else if (bgTaps >= 5) tacShow();
});
// Demo-Flug versteckt (Prompt 285): im Hauptmenü das Wort „demo“ tippen oder den Titel 2 s gedrückt halten, bis zum Neuladen
const demoShow = () => { if ($('goDemo').hidden) { $('goDemo').hidden = false; fitPanel(); } };
addEventListener('keydown', e => { if (!menu.hidden && !document.querySelector('[data-screen=main]').hidden && demoWord(e.key)) demoShow(); });
{ let tm = 0; $('mt').addEventListener('pointerdown', () => { clearTimeout(tm); tm = setTimeout(demoShow, 2000); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('mt').addEventListener(ev, () => clearTimeout(tm)); }
for (const id of ['go', 'goTac', 'goDis', 'goDemo']) $(id).addEventListener('click', () => {
  demoNext = id === 'goDemo'; listKey = '';
  cfg.flight = $(id).dataset.flight; cfg.verbund = isDis();
  if (!isDis() && cfg.rwSrc === 'dis') { rwAbort(); cfg.rwSrc = 'emb'; }
  saveCfg(); syncMenu(); show(isDis() ? 'dis' : 'mode');
});
// Hinweis auf Edge oder Chrome (Prompt 271): nur ohne Chromium, weggeklickt bleibt er für immer aus (Browser-Speicher)
const BR_NOTE = 'fpvsim1.brNote';
try {
  const nav = navigator, touchMac = /Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1;
  if (browserHint(nav.userAgent, nav.userAgentData && nav.userAgentData.brands, touchMac) && !localStorage.getItem(BR_NOTE)) $('brNote').hidden = false;
} catch (e) {}
$('brNoteX').addEventListener('click', () => { $('brNote').hidden = true; try { localStorage.setItem(BR_NOTE, '1'); } catch (e) {} fitPanel(); });
$('disKeep').addEventListener('change', e => { cfg.disKeep = e.target.checked; saveCfg(); vbSet({ keep: cfg.disKeep }); });   // vorher unter Optionen → Daten
// Vorschau der DIS-Grundtypen (aus dem DIS-Block): Spielkarte mit den 18 Modellen, Wahl im Menü bleibt
$('disBases').addEventListener('click', () => { rwAbort(); run('vbs'); });
// Startort: AXA Campus (eingebaut) oder Ort laden (die DIS-Übung ist eine eigene Flugart)
document.querySelectorAll('#rwSeg button[data-start]').forEach(b => b.addEventListener('click', () => {
  const v = b.dataset.start;
  if (v !== cfg.rwSrc) rwAbort(); cfg.rwSrc = v;
  saveCfg(); syncMenu(); rwSavedFill(); fitPanel();
}));
let srcFrom = 'mode';   // Optionen der echten Welt: „Fertig“ führt dorthin zurück, woher man kam
$('rwOpt').addEventListener('click', () => { srcFrom = 'mode'; srcOpen('data'); });   // Optionen der echten Welt (Daten, Quellen)
$('srcDone').addEventListener('click', () => show(srcFrom));
$('rwLL').addEventListener('input', e => { cfg.rwLL = e.target.value; cfg.rwYaw = null; saveCfg(); });   // getippter Ort: Blick wieder zur Gebietsmitte
$('rwLL').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') rwLive(); });   // Tippen steuert nicht die Drohne
$('rwGo').addEventListener('click', () => rwLive());
$('rwSaved').addEventListener('change', e => { if (!e.target.value) return; cfg.rwLL = e.target.value; cfg.rwSrc = 'live'; saveCfg(); e.target.value = ''; syncMenu(); rwReplace(); });
rwSavedFill();
// Karte (L2): Punkt wählen, übernehmen lädt sofort
$('rwMap').addEventListener('click', () => { show('map'); mapOpen(); });
srcInit(show, () => fitPanel(), () => rwSavedFill());
$('mapSrc').addEventListener('click', () => { srcFrom = 'map'; srcOpen('src'); });
mapInit((lat, lon, yaw) => { cfg.rwLL = lat.toFixed(5) + ', ' + lon.toFixed(5); cfg.rwYaw = yaw ?? null; cfg.rwSrc = 'live'; saveCfg(); show('mode'); rwReplace(); }, () => fitPanel());   // yaw: Blickrichtung beim Start (Grad), null = zur Gebietsmitte
for (const [id, d] of Object.entries(DIFF)) { const b = addChoice($('lvlSeg'), d.name, '', () => { cfg.diff = id; Object.assign(cfg, LEVEL_RULES[id]); saveCfg(); syncMenu(); }); b.dataset.id = id; b.title = d.info || ''; }
for (const [id, d] of Object.entries(DMG)) addChoice($('dmgSeg'), d.name, '', () => { cfg.dmg = id; saveCfg(); syncMenu(); }).dataset.id = id;
for (const [id, d] of Object.entries(DRONES)) {
  const b = addChoice($('droneSeg'), d.name, '', () => { cfg.drone = { preset: id }; saveCfg(); syncMenu(); });
  b.dataset.id = id; b.classList.add('withico'); b.prepend(droneIcon(d));
}
document.querySelectorAll('#cellSeg button').forEach(b => b.prepend(batteryIcon(600 + +b.dataset.cells*400, +b.dataset.cells)));
document.querySelectorAll('#cellSeg button').forEach(b => b.addEventListener('click', () => { cfg.drone.cells = +b.dataset.cells; saveCfg(); syncMenu(); }));
document.querySelectorAll('#modeSeg button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
// Regler: eigener oder Betaflight (P4). Wechsel startet die Drohne neu, damit Betaflight sauber anläuft.
document.querySelectorAll('#fcSeg button').forEach(b => b.addEventListener('click', () => {
  cfg.fc = b.dataset.fc; saveCfg(); press('#fcSeg button', x => x.dataset.fc === cfg.fc);
  if (game.started) respawn();
}));
$('twr').addEventListener('input', e => { cfg.drone.twr = +e.target.value; $('twrV').textContent = cfg.drone.twr.toFixed(1); saveCfg(); });
$('twr').addEventListener('change', () => syncMenu());   // nach dem Loslassen: wirksamen Wert zeigen (begrenzt)
$('mass').addEventListener('input', e => { cfg.drone.mass = +e.target.value/1000; saveCfg(); syncMenu(); });
$('cap').addEventListener('input', e => { cfg.drone.cap = +e.target.value; saveCfg(); syncMenu(); });   // Akku ändert auch das Gewicht
$('huntX').addEventListener('input', e => { cfg.huntX = +e.target.value; $('huntXV').textContent = cfg.huntX + ' von ' + e.target.max; saveCfg(); });
$('huntX').addEventListener('change', () => syncMenu());   // Lagebild mit der neuen Zahl der Treffer (Fehlersuche 01.12.2026)
$('batWarn').addEventListener('input', e => { cfg.batWarn = +e.target.value; $('batWarnV').textContent = cfg.batWarn.toFixed(2) + ' V'; saveCfg(); });
$('batMin').addEventListener('input', e => { cfg.batMin = +e.target.value; $('batMinV').textContent = cfg.batMin.toFixed(2) + ' V'; saveCfg(); });
$('fov').addEventListener('input', e => { cfg.fov = +e.target.value; $('fovV').textContent = cfg.fov + '°'; saveCfg(); });
$('vol').addEventListener('input', e => { cfg.vol = +e.target.value/100; $('volV').textContent = e.target.value + ' %'; saveCfg(); });
$('infBat').addEventListener('change', e => { cfg.infBat = e.target.checked; saveCfg(); });
$('ghost').addEventListener('change', e => { cfg.ghost = e.target.checked; saveCfg(); });
$('trail').addEventListener('change', e => { cfg.trail = e.target.checked; saveCfg(); });
$('autoRes').addEventListener('change', e => { cfg.autoRes = e.target.checked; saveCfg(); });
$('needArm').addEventListener('change', e => { cfg.needArm = e.target.checked; saveCfg(); });
$('night').addEventListener('change', e => { cfg.night = e.target.checked; saveCfg(); });   // Tageszeit (N1), auch im Flug über das Pause-Menü
$('tilt').addEventListener('input', e => { cfg.tilt = +e.target.value; $('tiltV').textContent = cfg.tilt + '°'; saveCfg(); });
// Raten: Zahl begrenzen, speichern und an Betaflight geben. Maximum nie unter der Mitte.
document.querySelectorAll('#rates input').forEach(el => el.addEventListener('change', () => {
  const [k, i] = el.dataset.r.split(','), r = cfg.rates[k];
  r[+i] = clamp(Math.round(+el.value || 0), +el.min, +el.max);
  if (r[1] < r[0]) r[1] = r[0];
  document.querySelectorAll('#rates input').forEach(x => { const [k2, j] = x.dataset.r.split(','); x.value = cfg.rates[k2][+j]; });
  saveCfg(); bfRates();
}));
$('sound').addEventListener('change', e => { cfg.sound = e.target.checked; saveCfg(); });
document.querySelectorAll('#gfxSeg button').forEach(b => b.addEventListener('click', () => { cfg.gfx = b.dataset.gfx; saveCfg(); syncMenu(); }));
document.querySelectorAll('#videoSeg button').forEach(b => b.addEventListener('click', () => { cfg.video = b.dataset.video; saveCfg(); syncMenu(); }));
document.querySelectorAll('#visionSeg button').forEach(b => b.addEventListener('click', () => { cfg.vision = b.dataset.vision; saveCfg(); syncMenu(); }));
// OSD-Stile: ein Klick setzt alle Häkchen und die Schrift
for (const [id, st] of Object.entries(OSD_STYLES)) {
  const b = addChoice($('osdStyleSeg'), st.name, '', () => { cfg.osdStyle = id; cfg.osd = { ...st.osd }; saveCfg(); syncMenu(); });
  b.dataset.style = id;
}
// Gruppen im OSD-Reiter: Überschrift vor dem ersten Eintrag jeder Gruppe (Reihenfolge wie OSD_ITEMS)
const OSD_GROUPS = { lq: 'Allgemein', volt: 'Akku', flytime: 'Flug', ahi: 'Anzeige', mapLayers: 'Echte Welt' };
for (const [id, name] of OSD_ITEMS) {
  if (OSD_GROUPS[id]) { const h = document.createElement('span'); h.className = 'osdgrp'; h.textContent = OSD_GROUPS[id]; $('osdList').appendChild(h); }
  const lab = document.createElement('label'), cb = document.createElement('input');
  lab.className = 'check'; cb.type = 'checkbox'; cb.dataset.osd = id;
  cb.addEventListener('change', () => { cfg.osd[id] = cb.checked; saveCfg(); });
  lab.append(cb, ' ' + name); $('osdList').appendChild(lab);
}
$('propsView').addEventListener('change', e => { cfg.propsView = e.target.checked; saveCfg(); });

// Zuordnung im Menü: Knüppel-Achsen (Reiter Knüppel) und Schalter-Funktionen (Reiter Funktionen, Nutzer Prompt 169)
// Lernen: nach Klick wird die Achse mit der größten Bewegung (oder die gedrückte Taste) übernommen.
const learn = { fn: null, sw: false, base: null, btn: null };
function learnBtn(fn, sw) {
  const b = document.createElement('button'); b.className = 'learn'; b.textContent = 'Lernen'; b.dataset.learn = fn;
  b.addEventListener('click', () => {
    if (learn.fn === fn) { learn.fn = null; } else { learn.fn = fn; learn.sw = sw; learn.base = gp.axes.slice(); learn.btn = gp.buttons.map(x => x.pressed); }
    document.querySelectorAll('.learn').forEach(x => x.classList.toggle('on', x.dataset.learn === learn.fn));
  });
  return b;
}
function buildGpRows() {
  const box = $('gpRows'); box.textContent = '';
  for (const [fn, label] of GP_FN) {
    const row = document.createElement('div'); row.className = 'gprow';
    const lab = document.createElement('span'); lab.textContent = label;
    const sel = document.createElement('select'); sel.dataset.fn = fn; sel.setAttribute('aria-label', 'Achse für ' + label);
    for (let i = 0; i < 8; i++) { const o = document.createElement('option'); o.value = i; o.textContent = 'A' + i; sel.appendChild(o); }
    const inv = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.dataset.inv = fn;
    inv.title = 'umkehren'; inv.appendChild(cb); { const t = document.createElement('span'); t.className = 'invtxt'; t.textContent = 'umkehren'; inv.appendChild(t); }
    const bar = document.createElement('i'); bar.className = 'gpbar'; bar.dataset.bar = fn; bar.appendChild(document.createElement('b'));
    row.append(lab, sel, inv, bar, learnBtn(fn, false)); box.appendChild(row);
    sel.addEventListener('change', gpFromUI); cb.addEventListener('change', gpFromUI);
  }
  const sb = $('swRows'); sb.textContent = '';
  for (const [fn, label] of GP_SW) {
    const row = document.createElement('div'); row.className = 'gprow';
    const lab = document.createElement('span'); lab.textContent = label;
    const sel = document.createElement('select'); sel.dataset.sw = fn; sel.setAttribute('aria-label', 'Quelle für ' + label);
    const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); };
    opt('', 'Aus'); for (let i = 0; i < 8; i++) opt('a' + i, 'A' + i); for (let i = 0; i < 16; i++) opt('b' + i, 'T' + i);
    const inv = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.dataset.swinv = fn;
    inv.title = 'umkehren'; inv.appendChild(cb); { const t = document.createElement('span'); t.className = 'invtxt'; t.textContent = 'umkehren'; inv.appendChild(t); }
    const lamp = document.createElement('i'); lamp.className = 'lamp'; lamp.dataset.lamp = fn;
    row.append(lab, sel, inv, lamp, learnBtn(fn, true)); sb.appendChild(row);
    const save = () => { cfg.gpSw = { ...cfg.gpSw, [fn]: { src: sel.value, inv: cb.checked } }; saveCfg(); };
    sel.addEventListener('change', save); cb.addEventListener('change', save);
  }
}
function syncGpRows() {
  const m = gpMap();
  document.querySelectorAll('#gpRows select').forEach(el => { el.value = m[el.dataset.fn][0]; });
  document.querySelectorAll('#gpRows input[type=checkbox]').forEach(el => { el.checked = m[el.dataset.inv][1]; });
  document.querySelectorAll('#swRows select').forEach(el => { el.value = (cfg.gpSw[el.dataset.sw] || {}).src || ''; });
  document.querySelectorAll('#swRows input[type=checkbox]').forEach(el => { el.checked = !!(cfg.gpSw[el.dataset.swinv] || {}).inv; });
}
function gpFromUI() {
  const m = {};
  for (const [fn] of GP_FN) m[fn] = [+document.querySelector(`#gpRows select[data-fn="${fn}"]`).value,
                                     document.querySelector(`#gpRows input[data-inv="${fn}"]`).checked];
  cfg.gpMap = m; cfg.gpPreset = 'custom'; $('gpPreset').value = 'custom'; saveCfg();
}
// Lernen auswerten (jedes Bild, solange das Menü offen ist)
function learnStep() {
  if (!learn.fn || !gp.connected) return;
  if (learn.sw) {
    const bi = gp.buttons.findIndex((x, i) => x.pressed && !learn.btn[i]);
    if (bi >= 0) return learnDone('b' + bi, false);
  }
  let best = -1, bd = 0.5;
  gp.axes.forEach((v, i) => { const d = Math.abs(v - (learn.base[i] || 0)); if (d > bd) { bd = d; best = i; } });
  if (best < 0) return;
  const up = gp.axes[best] - (learn.base[best] || 0) > 0;   // Knüppel nach oben/rechts oder Schalter auf „an“
  learnDone(learn.sw ? 'a' + best : best, !up);
}
function learnDone(src, inv) {
  const fn = learn.fn; learn.fn = null;
  document.querySelectorAll('.learn').forEach(x => x.classList.remove('on'));
  if (learn.sw) cfg.gpSw = { ...cfg.gpSw, [fn]: { src, inv } };
  else { const m = JSON.parse(JSON.stringify(gpMap())); m[fn] = [src, inv]; cfg.gpMap = m; cfg.gpPreset = 'custom'; $('gpPreset').value = 'custom'; }
  saveCfg(); syncGpRows();
}
// Kalibrieren: 6 s lang alle Knüppel in alle Ecken bewegen und Schalter umlegen; kleinster und größter Wert je Achse
const calib = { until: 0, min: [], max: [], rest: [] };
$('bCal').addEventListener('click', () => {
  calib.until = performance.now() + 6000; calib.min = gp.axes.slice(); calib.max = gp.axes.slice(); calib.rest = gp.axes.slice();   // Ruhelage: Knüppel beim Antippen losgelassen
  $('gpHint').textContent = 'Kalibrieren: Knüppel jetzt loslassen, dann 6 s lang alle Knüppel in alle Ecken bewegen und Schalter umlegen.';
});
$('bCalReset').addEventListener('click', () => { cfg.gpCal = {}; saveCfg(); $('gpHint').textContent = 'Kalibrierung gelöscht.'; });
function calibStep() {
  if (!calib.until) return;
  gp.axes.forEach((v, i) => { calib.min[i] = Math.min(calib.min[i] ?? v, v); calib.max[i] = Math.max(calib.max[i] ?? v, v); });
  if (performance.now() < calib.until) return;
  calib.until = 0;
  const cal = {};
  // Nur Achsen mit vollem Weg (über 1,2 von 2): ein nur in eine Richtung bewegter Knüppel bekäme sonst eine falsche Mitte
  calib.min.forEach((mn, i) => { if (calib.max[i] - mn > 1.2) cal[i] = [mn, calib.max[i], calib.rest[i] ?? 0]; });
  cfg.gpCal = cal; saveCfg();
  $('gpHint').textContent = 'Kalibriert: ' + Object.keys(cal).length + ' Achsen.';
}
$('gpPreset').addEventListener('change', e => {
  const prev = JSON.parse(JSON.stringify(gpMap()));
  cfg.gpPreset = e.target.value;
  if (cfg.gpPreset === 'custom' && !cfg.gpMap) cfg.gpMap = prev;
  syncGpRows(); saveCfg();
});
export function updGpUI() {
  learnStep(); calibStep();
  for (const [fn] of GP_SW) { const l = document.querySelector(`[data-lamp="${fn}"]`); if (l) l.classList.toggle('on', !!gp.sw[fn]); }
  const st = $('gpStat');
  if (!gp.connected) {
    st.textContent = 'Kein Gerät erkannt. Funke oder Gamepad per USB anstecken und einen Knüppel bewegen.';
  } else {
    st.textContent = 'Erkannt: ' + gp.id;
    const sm = document.createElement('small');
    sm.textContent = 'Rohwerte: ' + gp.axes.slice(0, 8).map((v, i) => i + ':' + (v >= 0 ? '+' : '') + v.toFixed(2)).join(' ');
    st.appendChild(sm);
  }
  for (const [fn] of GP_FN) {
    const b = document.querySelector(`#gpRows [data-bar="${fn}"] b`);
    if (!b) continue;
    const v = !gp.connected ? 0 : fn === 'throttle' ? gp.throttle*2 - 1 : gp[fn];
    b.style.left = ((v + 1)*50) + '%';
  }
}
buildGpRows();
document.querySelectorAll('#menu [data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));
// Drohne: Feinwerte als eigene Ansicht statt der Vorlagen
function showFine(on) {
  document.querySelector('section[data-screen=drone] .basic').hidden = on;
  document.querySelector('section[data-screen=drone] .fine').hidden = !on;
  $('bFine').textContent = on ? '‹ Zurück zu Vorlage und Flugmodus' : 'Feinwerte ändern ›';
  fitPanel();
}
$('bFine').addEventListener('click', () => showFine(document.querySelector('section[data-screen=drone] .fine').hidden));
// Reiter in den Einstellungen
function showTab(id) {
  document.querySelectorAll('.tabs button[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === id)));   // nur Reiter der Einstellungen (nicht Welt, nicht Quellen)
  document.querySelectorAll('.tabpane').forEach(p => { p.hidden = p.dataset.pane !== id; });
  keyLearn.fn = null;
  fitPanel();
}
document.querySelectorAll('.tabs button[data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));   // nicht Welt- und Quellen-Reiter (Fehlersuche 01.12.2026)
showTab('view');
// Reiter Steuerung (Knüppel und Funktionen zusammengelegt, Nutzer Prompt 174, docs/plan-menue.md): Gerät [Funke / Gamepad |
// Tastatur] und Bereich [Knüppel | Funktionen], für beide Geräte gleich. Der Bereich ist Laufzeit-Zustand (Vorgabe Knüppel).
const ctl = { dev: 'pad', grp: 'sticks' };
function syncCtl() {
  press('#ctlSeg button', b => b.dataset.ctl === ctl.dev);
  press('#grpSeg button', b => b.dataset.grp === ctl.grp);
  const pad = ctl.dev === 'pad', st = ctl.grp === 'sticks';
  $('gpStat').hidden = !pad;
  $('padSticks').hidden = !(pad && st); $('padFns').hidden = !(pad && !st);
  $('keySticks').hidden = pad || !st; $('keyFns').hidden = pad || st; $('keyHint').hidden = pad;
  keyLearn.fn = null; learn.fn = null; document.querySelectorAll('.learn').forEach(x => x.classList.remove('on'));
  buildKeyRows();
  fitPanel();
}
function showCtl(id) { ctl.dev = id; syncCtl(); }
document.querySelectorAll('#ctlSeg button').forEach(b => b.addEventListener('click', () => showCtl(b.dataset.ctl)));
document.querySelectorAll('#grpSeg button').forEach(b => b.addEventListener('click', () => { ctl.grp = b.dataset.grp; syncCtl(); }));
// Tastenbelegung: Taste antippen, dann neue Taste drücken. Knüppel als Paare (KEY_STICKS), die übrigen Funktionen im Raster;
// jede Funktion steht genau einmal da
function keyBtn(fn) {
  const b = document.createElement('button'); b.className = 'keybtn'; b.type = 'button';
  b.textContent = keyLearn.fn === fn ? 'Taste …' : keyName(keyOf(fn));
  b.classList.toggle('on', keyLearn.fn === fn);
  b.addEventListener('click', () => { keyLearn.fn = keyLearn.fn === fn ? null : fn; buildKeyRows(); });
  return b;
}
function buildKeyRows() {
  const pairs = $('keyPairs'); pairs.textContent = '';
  for (const [name, a, b, label] of KEY_STICKS) {
    const n = document.createElement('span'); n.textContent = name;
    const sm = document.createElement('small'); sm.textContent = label;
    pairs.append(n, keyBtn(a), keyBtn(b), sm);
  }
  const stick = new Set(KEY_STICKS.flatMap(r => [r[1], r[2]])), box = $('keyRows'); box.textContent = '';
  for (const [fn, label] of KEY_FN) {
    if (stick.has(fn)) continue;
    const lab = document.createElement('span'); lab.textContent = label;
    box.append(lab, keyBtn(fn));
  }
  const r = document.createElement('button'); r.className = 'secondary keyreset'; r.type = 'button'; r.textContent = 'Standard-Tasten';
  r.addEventListener('click', () => { cfg.keys = {}; keyLearn.fn = null; saveCfg(); buildKeyRows(); });
  box.appendChild(r);   // im freien Feld neben der letzten Taste
  buildHelpKeys();
}
// Beim Lernen: Taste abfangen, bevor das Spiel sie sieht (Erfassungsphase)
addEventListener('keydown', e => {
  if (!keyLearn.fn) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code === 'Escape') keyLearn.fn = null;
  else if (setKey(keyLearn.fn, e.code)) { keyLearn.fn = null; saveCfg(); }
  else $('keyHint').textContent = 'Esc und P sind für das Menü reserviert. Bitte eine andere Taste drücken.';
  buildKeyRows();
}, true);
// Hilfe: aktuelle Belegung
function buildHelpKeys() {
  const rows = [...KEY_STICKS.map(([n, a, b, l]) => [a, b, n + ' ' + l]), ['reset', null, 'Neustart'], ['cam', null, 'Kamera wechseln'], ['mode', null, 'Angle / Acro'],
    ['arm', null, 'Scharf schalten / aus (nur mit Gas unten)'], ['tiltUp', 'tiltDown', 'Kamerawinkel höher / tiefer'], ['rewind', null, '5 s zurückspulen'], ['freeze', null, 'Einfrieren / weiter (Lernen)'], ['vision', null, 'Bild: normal, Wärmebild, Nachtsicht']];
  const box = $('helpKeys'); box.textContent = '';
  const add = (k, t) => { const a = document.createElement('kbd'); a.textContent = k; const b = document.createElement('span'); b.textContent = t; box.append(a, b); };
  for (const [a, b, t] of rows) add(keyName(keyOf(a)) + (b ? ' / ' + keyName(keyOf(b)) : ''), t);
  add('+ / −', 'Blickfeld'); add('Esc / P', 'Einstellungen');
}
syncCtl();
// Einführung beim ersten Start (F1): drei Schritte, je nach Gerät. Danach nie wieder (cfg.intro); erneut über Hilfe.
const INTRO = [
  ['Steuern', () => gp.connected ? ['Die Funke ist erkannt. Linker Knüppel: Gas und Drehen. Rechter Knüppel: vor, zurück und seitlich.', 'Stimmt eine Richtung nicht, änderst du sie unter Einstellungen, Steuerung.', 'Eine freie Taste an der Funke startet nach einem Absturz neu.']
    : matchMedia('(pointer: coarse)').matches ? ['Linker Daumen: hoch und runter ist Gas, links und rechts dreht die Drohne.', 'Rechter Daumen: vor, zurück und seitlich fliegen.', 'Tippen startet nach einem Absturz neu.']
    : ['W und S: mehr und weniger Gas. A und D: die Drohne drehen.', 'Pfeiltasten: vor, zurück und seitlich fliegen.', 'R startet neu. Esc öffnet das Menü.', 'Eine Funke oder ein Gamepad per USB wird von selbst erkannt.']],
  ['Auftrag wählen', () => ['Parcours-Flug: Tore, Ringe, Landung und mehr zum Üben.', ...($('goTac').hidden ? [] : ['Taktischer Flug: aufklären und Ziele treffen.']), 'Jeder Auftrag geht auf der Spielkarte oder in der echten Welt.', 'Die Schwierigkeit „Lernen“ ist voreingestellt: kein Schaden, Akku unendlich, durch Hindernisse.']],
  ['Hilfe finden', () => ['Im Flug öffnet der Knopf ☰ oben links (oder Esc) die Pause mit den Einstellungen.', 'Einstellungen, Hilfe erklärt Steuerung, Aufträge, echte Welt und Funke.', 'Dort findest du auch diese Einführung wieder.']]
];
// Über das Programm (F4): Neuerungen und alle Quellen mit Lizenz; die Dienste der Länder kommen aus der aktuellen Quellenliste
let aboutFrom = 'main';
function aboutShow(from) {
  aboutFrom = from; show('about');
  $('aboutVer').textContent = $('verTxt').textContent;
  const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
  const nb = $('aboutNotes'); nb.textContent = '';
  for (const [title, items] of NOTES) { const ul = document.createElement('ul'); for (const t of items) ul.append(el('li', t)); nb.append(el('h3', title), ul); }
  const cb = $('aboutCredits'); cb.textContent = '';
  for (const [what, src] of creditRows(rwSources())) cb.append(el('dt', what), el('dd', src));
  fitPanel(); menu.scrollTop = 0;
}
$('bAbout').addEventListener('click', () => aboutShow('main'));
$('bAbout2').addEventListener('click', () => aboutShow('settings'));
$('aboutBack').addEventListener('click', () => show(aboutFrom));
let introAt = 0;
function introShow(k) {
  introAt = k;
  $('introNo').textContent = 'Einführung ' + (k + 1) + ' von ' + INTRO.length; $('introTitle').textContent = INTRO[k][0];
  const ul = $('introList'); ul.textContent = '';
  for (const t of INTRO[k][1]()) { const li = document.createElement('li'); li.textContent = t; ul.append(li); }
  $('introNext').textContent = k === INTRO.length - 1 ? 'Los geht es' : 'Weiter';
  fitPanel();
}
const introEnd = () => { cfg.intro = false; saveCfg(); show('main'); };
$('introSkip').addEventListener('click', introEnd);
$('introNext').addEventListener('click', () => { if (introAt < INTRO.length - 1) introShow(introAt + 1); else introEnd(); });
$('introAgain').addEventListener('click', () => { show('intro'); });
$('bResume').addEventListener('click', resume);
$('bStart').addEventListener('click', start);
$('bBack').addEventListener('click', back);
$('bMenu').addEventListener('click', toggleMenu);
$('bReset').addEventListener('click', () => { respawn(); if (game.paused) resume(); });
$('bCam').addEventListener('click', toggleCam);
// Touch-Knöpfe (F3): was am PC die Tasten Leertaste, M und Z tun
$('bArm').addEventListener('click', () => { if (game.state === 'fly') toggleArm(); });
$('bMode').addEventListener('click', () => { setMode(cfg.mode === 'acro' ? 'angle' : 'acro'); say(cfg.mode === 'acro' ? 'Acro' : 'Angle', 1); });
$('bRew').addEventListener('click', () => rewind(5));
$('bFreeze').addEventListener('click', toggleFreeze);
// Zustand an den Knöpfen zeigen: Ein/Aus gelb, solange nicht scharf; Einfrieren orange, solange eingefroren. Je Bild geprüft, nur bei Wechsel geschrieben.
let flyKey = '';
export function syncFlyBtns() {
  const k = (game.armed ? 'a' : 'd') + (game.frozen ? 'f' : '') + cfg.mode;   // Flugmodus: setzt auch der Demo-Flug
  if (k === flyKey) return;
  flyKey = k; $('bArm').classList.toggle('warn', !game.armed); $('bFreeze').classList.toggle('on', !!game.frozen);
  $('bMode').textContent = cfg.mode === 'acro' ? 'ACR' : 'ANG';
}
// App im Hintergrund oder Bildschirm gesperrt: Einstellungen zeigen, Simulation pausieren, Ton aus
function toBackground() { if (!game.paused) openMenu('settings'); audioPause(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) toBackground(); });
addEventListener('pagehide', toBackground);
addEventListener('freeze', toBackground);

// Pause in der echten Welt (Prompt 204): in dieser Sitzung geladene Daten (alle Abrufe der echten Welt, auch im Hintergrund) und der
// belegte Speicher im Browser; „Speicher leeren“ fragt nach: Zwischenspeicher oder alles (auch gespeicherte Orte und Landesdaten).
const MBt = b => b < 1e6 ? Math.round(b/1e3) + ' KB' : (b/1e6).toFixed(b < 1e8 ? 1 : 0).replace('.', ',') + ' MB';
async function pauseDataFill() {
  const u = await storeUsage();
  $('pdTxt').textContent = MBt(netStat.bytes) + ' geladen' + (u && u.usage ? ' · ' + MBt(u.usage) + ' gespeichert' : '');   // geladen: in dieser Sitzung
  $('pdClear').hidden = false; $('pdCache').hidden = $('pdAll').hidden = true;
}
$('pdClear').addEventListener('click', () => { $('pdClear').hidden = true; $('pdCache').hidden = $('pdAll').hidden = false; });
for (const [id, all] of [['pdCache', false], ['pdAll', true]]) $(id).addEventListener('click', async () => {
  $('pdTxt').textContent = 'Lösche, kann einige Sekunden dauern …';
  const n = await storeClear(all);
  await pauseDataFill(); $('pdTxt').textContent = n + ' gelöscht · ' + $('pdTxt').textContent;
});
