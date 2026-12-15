# FPV-Simulator

## ▶ Jetzt fliegen: https://bladeage.github.io/web-fpv/

Läuft direkt im Browser, ohne Installation. Empfohlen: Chrome oder Edge (PC), Chrome (Android). Funke per USB als Gamepad, sonst Tastatur oder Touch.

Browser-Simulator für FPV-Drohnen. Reines HTML, CSS, JavaScript, WebGL2. Keine fremden Bibliotheken, einzige Ausnahme: Betaflight als Flugregler (GPLv3, siehe Lizenz).
Ausgaben: `dist/fpvsim.html` und `dist/fpvsim.aspx` (für SharePoint, reines ASCII).

## Anleitung

### Starten

1. Die Seite öffnen: https://bladeage.github.io/web-fpv/
2. Beim ersten Start erklärt eine Einführung in drei Schritten die Bedienung.
3. Flugart wählen: „Parcours-Flug“ zum Üben oder „Taktischer Flug“ mit Aufträgen.
4. Schritt 1: Welt (Spielkarte oder echte Welt) und Auftrag wählen.
5. Schritt 2: Drohne, Flugmodus und Schwierigkeit wählen, das Lagebild lesen, dann „Start“.

### Steuern

| Gerät | Gas und Drehen | Vor, zurück, seitlich | Neustart | Menü |
|---|---|---|---|---|
| Tastatur | W, S und A, D | Pfeiltasten | R | Esc |
| Handy, Tablet | linker Daumen | rechter Daumen | Tippen nach einem Absturz | Knopf ☰ |
| Funke, Gamepad | linker Knüppel | rechter Knüppel | freie Taste | Knopf ☰ oder Esc |

- Flugmodus „Angle“ richtet die Drohne selbst gerade aus. „Acro“ steuert die Drehrate.
- Nach dem Zünden einer Sprengladung zeigt das Bild den Einschlag von außen. Nach 1 s holt R, Tippen oder eine Taste an der Funke die nächste Drohne sofort.
- Schwierigkeit „Lernen“ ist voreingestellt: Ballons in der Jagd, kein Schaden, Akku unendlich, durch Hindernisse. „Mittel“: ohne Ballons und Lernhilfen. „Schwer“: ohne Hilfen, mit Schaden und scharf schalten.
- Mit Firefox oder Safari zeigt das Hauptmenü einmal einen Hinweis auf Edge oder Chrome (meist flüssiger).
- Alle Tasten und die übrigen Funktionen stehen im Programm unter Einstellungen, Hilfe.

### Echte Welt

1. In Schritt 1 „Echte Welt“ wählen. Der AXA Campus Köln ist eingebaut und geht ohne Netz.
2. Für einen anderen Ort „Ort laden“ wählen und einen Ort, eine Adresse oder Breite und Länge eingeben. „Karte“ öffnet die Karte zur Auswahl.
3. Die Farben der Karte zeigen, welche amtlichen Daten es je Bundesland gibt: blau dazu das 3D-Mesh (NRW), grün Höhen oder Luftbild mit Bäumen und Gebäuden, gelb Höhen oder Luftbild mit Bäumen, rot nur Höhen oder Luftbild, dunkelgrau keine eigenen Daten. Wo ein Land Gebäude, Wald oder Gewässer nicht liefert, kommen sie aus OpenStreetMap.
4. Ein Ort lädt 15 bis 200 MB und bleibt danach im Browser gespeichert. Gespeicherte Orte, Export und die Quellen der Länder stehen unter „Daten und Quellen“.

### Versteckte Flugarten

Im Hauptmenü steht nur „Parcours-Flug“. Fünf Klicks auf den Hintergrund des Hauptmenüs zeigen „Taktischer Flug“, zehn Klicks dazu „DIS-Übung“. Das gilt bis zum Neuladen. Die zuletzt gewählte Flugart bleibt sichtbar.

### Demo-Flug (versteckt)

1. Im Hauptmenü „demo“ tippen oder 2 s auf den Titel drücken. Der Knopf „Demo-Flug“ erscheint.
2. Spielkarte oder echte Welt wählen und starten. Die Drohne fliegt von selbst durch die Landschaft, das Bild wechselt die Ansicht.
3. Jede Taste, Berührung oder ein Knüppel der Funke übernimmt, mit deinen Einstellungen. Nach 30 s ohne Eingabe fliegt die Demo weiter.
4. Im Freiflug schaltet „demo“ den Demo-Flug an und aus.

### Funke anschließen

1. Die Funke per USB anstecken und als Gamepad (Joystick) anmelden. Bei EdgeTX: beim Anstecken „USB Joystick (HID)“ wählen.
2. Einen Knüppel bewegen. Das Programm meldet „Erkannt: …“.
3. Stimmt eine Achse nicht: Einstellungen, Steuerung. Dort gibt es Vorlagen, „Lernen“ je Achse und „Kalibrieren“.
4. Beim Kalibrieren die Knüppel erst loslassen, dann 6 s lang in alle Ecken bewegen.
5. Fällt die Funke im Flug aus, geht das Gas auf null.

## Für die Entwicklung

- Stand 11.12.2026: Feinschliff zum Release, danach echte Welt nachgebessert, Fehlersuche, Schwierigkeit als eine Wahl, Einschlag mit Explosion, schnellere echte Welt, der versteckte Demo-Flug, Luftbild für Thüringen und Hamburg und der versteckte Taktische Flug. Zusammenfassung und offene Punkte in `docs/abschluss-2026-12-11.md` (davor `docs/abschluss-2026-11-24.md`). Versionshinweise: `docs/versionshinweise.md`. Test-Liste für echte Geräte: `docs/test-liste.md`.
- Fehlersuche: `docs/pruefung-2026-12-01.md`. Bildrate der echten Welt: `docs/leistung-2026-12-11.md`. Plan des Feinschliffs: `docs/plan-feinschliff.md`.
- Prüfung der Funktionen: `docs/pruefung-2026-11-24.md`. Funktionsprüfung zum Abschluss (25.11.2026): `docs/pruefung-2026-11-25.md`. Quellen der echten Welt: `docs/plan-quellen.md`.
- Früherer Abschluss (13.11.2026): `docs/abschluss-2026-11-13.md`
- Aufbau und Hintergrund: `docs/handover-2026-11-11.md` (ältere Übergaben: `docs/handover-2026-11-06.md`, `docs/handover-2026-10-30.md`)
- Echte Welt (Daten, Quellen, Etappen L1 bis L5): `docs/echte-welt.md`
- Etappenplan: `docs/PLAN.md`
- Prompt-Historie: `docs/prompt-historie.md`
- Bisheriger Stand als Einzeldatei (Referenz, wird nicht mehr geändert): `legacy/fpv-sim-stufe1.html`
- SharePoint-Technik-Probe: `sharepoint-poc/`

## Bauen und testen

Voraussetzung: Node.js 22 oder neuer. Sonst nichts.

```bash
npm run build
```

```bash
npm test
```

Der Build schreibt `dist/fpvsim.html` und `dist/fpvsim.aspx`. `dist/` liegt nicht im Repo.
Die CI baut bei jedem Push und legt `dist/` als Artefakt `fpvsim-dist` ab
(GitHub, Reiter „Actions“, Lauf öffnen, unten bei „Artifacts“).

Bei jedem Push auf den Standard-Branch veröffentlicht die CI die Seite auf GitHub Pages:
https://bladeage.github.io/web-fpv/ (Simulator) und
https://bladeage.github.io/web-fpv/fpvsim.aspx (Download der .aspx).
Einmalig nötig: GitHub, Settings, Pages, Source auf „GitHub Actions“ stellen.

Zum Entwickeln ohne Build: einen Webserver im Repo starten, zum Beispiel
`python3 -m http.server`, dann `http://localhost:8000/src/index.html` öffnen.
Per Doppelklick (`file://`) laden Browser keine ES-Module.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/index.html`, `src/style.css` | Seite und Aussehen |
| `src/main.js` | Einstieg, Hauptschleife, Testzugang `window.__fpv` |
| `src/state.js` | Gemeinsamer Zustand: Einstellungen, Spielzustand, Eingabewerte, Meldungen |
| `src/math.js`, `src/format.js` | Vektoren, Quaternionen, Matrizen, Zeitformate |
| `src/world.js` | Welt, Tore, Hindernisse, Drohnenmodell |
| `src/physics.js` | Flugmodell, Akku, Kollision, Tore |
| `src/scenario.js` | Szenarien: Torkurs, Ringe, Slalom, Landung, Jagd, Paketlieferung, Verfolgung, Freiflug; Anordnung, Schwierigkeit |
| `src/drone.js` | Drohnen-Vorlagen 3", 5", 7" (Schätzwerte) |
| `src/osd.js` | OSD-Inhalt: Elemente, Beschriftung, Warnungen |
| `src/targets.js` | Ziel-Drohnen der Jagd Luft: Routen, Verhalten, Treffer |
| `src/vehicles.js` | Fahrzeuge der Jagd Boden: Fahrspur, Tempo, Treffer |
| `src/signal.js` | Funkstrecke: Video und Steuerverbindung, Dämpfung durch Hindernisse |
| `src/gamepad.js`, `src/input.js` | Funke/Gamepad, Tastatur, Touch |
| `src/bf.js` | Betaflight als Flugregler (WebAssembly aus `sitl/`, GPLv3) |
| `src/town.js`, `src/aircraft.js`, `src/balloon.js` | Kleine Stadt mit Testecken, Flugzeuge der Jagd, Ballon |
| `src/eggs.js`, `src/birds.js`, `src/pilot.js` | Ostereier, Vögel, Pilot mit Funke hinter dem Startplatz |
| `src/ambient.js` | Belebung der echten Welt (nicht DIS): Gänse und Vogelschwärme, kreisende Greifvögel, Flugzeuge mit Kondensstreifen (im Himmel-Shader) |
| `src/render.js`, `src/hud.js`, `src/audio.js`, `src/menu.js` | WebGL, OSD, Ton, Menü |
| `src/geo.js` | GeoTIFF lesen, UTM und WGS84 umrechnen, CityGML (LoD2) lesen |
| `src/realworld.js` | Echte Welt: Gelände, Gebäude, Bäume, Wasser, Netze; Laden eingebettet oder live, Quellenplanung an Grenzen |
| `src/rwload.js` | Echte Welt: Quellen (NRW-Vorlage), Abruf-Adressen, Laden und Packen eines Gebiets, Zusammensetzen an Landesgrenzen, Prüfen, Quellen-Datei |
| `src/rwwms.js` | Echte Welt: WMS-Höhendienst (OGC WMS 1.3.0, EPSG:4326) lesen, Höhenebene wählen, auf unser UTM-Gitter abtasten, prüfen; Daten nur im Arbeitsspeicher |
| `src/rwdlm.js` | Echte Welt: Basis-DLM (ZIP, Shape, DBF) für Gewässer und Ortsnamen |
| `src/rwstore.js` | Echte Welt: Speicher im Browser (IndexedDB) für Orte und Landesdaten |
| `src/rwworker.js` | Echte Welt: Aufträge im Hintergrund-Thread (Gebiet laden, Netz der Gebäude), läuft im Worker |
| `src/dis.js` | DIS-Kodierer für die VBS-Anbindung: WGS84/ECEF, Lage, Entity State PDU (DIS 6/7), Vorhersage, Senderegel (noch nicht im Spiel) |
| `src/distypes.js` | VBS-Grundtypen: 18 einfache Modelle, Zuordnung nach DIS-Entitätsart, Aufstellung der Vorschau (Modus „VBS-Grundtypen“) |
| `src/place.js` | Platzierungsdienst: zufällige Orte für Ereignisse (Ringketten, Bereiche und Strecken der Luftziele, flache Plätze für Landung und Lieferung) in Spielkarte und echter Welt über eine kleine Welt-Schnittstelle |
| `src/verbund.js` | DIS-Übung (Hauptmenü → DIS-Übung, experimentell): eigene PDU bauen, DIS lesen, Einheiten in Kartenkoordinaten, Ort der Übung, Zustand der Brücke |
| `bruecke/fpv-dis-bruecke.cmd` | DIS-Brücke für Windows (PowerShell, Doppelklick): reicht DIS-PDUs zwischen Simulator und UDP durch, Port einstellbar; der Simulator bietet sie im DIS-Modus zum Download an |
| `tools/dis-bruecke.mjs` | Dieselbe Brücke in Node für Entwicklung und Tests |
| `src/rwthread.js` | Echte Welt: Hintergrund-Thread aus dem eigenen Script anlegen, Aufträge abgeben; ohne ihn rechnet das Hauptprogramm |
| `src/demap.js`, `src/mapui.js`, `src/srcui.js` | Deutschlandkarte (Daten und Bedienung), Seiten „Quellen“ und „Quelle bearbeiten“ |
| `src/rws2.js` | Echte Welt: Luftbild aus Sentinel-2 als Rückfall, wo eine Quelle kein Luftbild liefert |
| `src/rwvt.js` | Echte Welt: Vektorkacheln aus OpenStreetMap (OpenFreeMap): Gebäude, Wald, Parks, Gewässer |
| `src/rwroads.js`, `src/roads.js`, `src/traffic.js` | Echte Welt: Straßen (ALKIS oder OpenStreetMap), Straßengraph, Verkehr |
| `src/boats.js`, `src/daylight.js` | Boote auf Gewässern, Tag und Nacht |
| `src/rwmesh.js` | 3D-Mesh NRW (Grafik „Foto 3D“) |
| `src/geosearch.js` | Ortssuche (Nominatim) |
| `src/device.js` | Geräteprofil: Größe der Zwischenspeicher nach Leistung des Rechners |
| `src/blast.js` | Explosion und Einschlag: Feuerball, Rauch, Funken, Trümmer, brennendes Wrack (Teilchen) |
| `src/demo.js` | Demo-Flug: Autopilot, Zufallsroute mit Bewertung der Umgebung, Übernahme und Rückgabe, Kameraregie |
| `src/notes.js` | Versionshinweise und Quellen für die Seite „Über das Programm“ |
| `tools/build.mjs` | Build ohne Abhängigkeiten |
| `tools/aspx.mjs` | ASPX-Konverter (Node-Port von `tools/to_aspx.py`) |
| `tools/realworld.mjs` | Eingebaute Gebiete laden und in `realworld/` ablegen (`RW_AREA=axa` oder `monschau`; derselbe Code wie das Live-Laden) |
| `tools/water.mjs`, `tools/features.mjs` | Gewässer und Kartenebenen für das eingebaute Gebiet aus dem Basis-DLM (`RW_AREA` wie oben) |
| `tools/germany.mjs` | Ländergrenzen für die Deutschlandkarte (BKG VG2500) |
| `tools/quellen.mjs` | Quellen prüfen wie der Browser (CORS, Teilabruf, Format) |
| `tools/record-legacy-trace.mjs` | Nimmt Referenzdaten aus `legacy/` auf. Braucht Playwright, nicht Teil von Build und Tests. |
| `sitl/` | Quellen und Build-Skript für Betaflight als WebAssembly |
| `test/` | Tests mit `node:test` |

`math`, `format`, `state`, `world`, `physics`, `gamepad`, `scenario`, `drone`, `osd`, `signal`, `targets`, `vehicles`, `bf`, `balloon`, `aircraft`, `town`, `eggs`, `birds`, `ambient`, `pilot`, `geo`, `realworld`, `rwload`, `rwwms`, `rwdlm`, `rwworker`, `rwstore`, `dis`, `distypes`, `verbund`, `place`, `demap`, `daylight`, `roads`, `traffic`, `rwroads`, `boats`, `rwmesh`, `geosearch`, `device`, `rws2`, `rwvt`, `blast` und `demo` laufen ohne DOM und WebGL. Die Tests importieren sie direkt in Node; `test/domfree.test.mjs` prüft die Regel.

## Daten „Echte Welt“

Eingebautes Gebiet AXA Campus Köln (dazu Monschau für die Tests): Geobasis NRW, Datenlizenz Deutschland – Zero 2.0 (https://www.govdata.de/dl-de/zero-2-0). Abgelegt in `realworld/`, geladen mit `node tools/realworld.mjs`, beim Build eingebettet (AXA). Plan: `docs/echte-welt.md`.

Grafik „Foto 3D“: 3D-Mesh NRW (Digitaler Zwilling, Geobasis NRW, dl-de/zero-2.0), live geladen und im Browser zwischengespeichert. Ortssuche: Nominatim; Gebäude, Wald, Gewässer und Straßen außerhalb der amtlichen Daten: Overpass und OpenFreeMap (Schema OpenMapTiles); alles © OpenStreetMap-Mitwirkende (ODbL). Rückfall für Luftbild: Copernicus Sentinel-2. Alle Quellen und Lizenzen zeigt das Programm unter „Neuerungen, Quellen und Lizenzen“.

Andere Orte lädt der Browser live (1 x 1 km): Modus „Echte Welt“ → „Ort laden“, Breite und Länge eintragen oder „Karte“ öffnen und klicken. Für NRW sind die Dienste von Geobasis NRW hinterlegt (dl-de/zero-2.0). Für die anderen Bundesländer sind die offenen Dienste eingetragen, die sich aus dem Browser abrufen lassen (Übersicht in `docs/plan-quellen.md`); fehlt etwas, nimmt das Programm weltweite Höhen, Sentinel-2 und OpenStreetMap. Eigene Dienste trägt man unter Karte → „Quellen“ ein (Höhen als WCS, Luftbild als WMS, Gebäude als LoD2-Kacheln); „Prüfen“ testet sie, „Exportieren“ und „Importieren“ geben sie weiter. Als zweite Art gibt es den WMS-Höhendienst (etwa den Gelände-Server einer DIS-Übung): nur Höhen, gilt für die DIS-Übung, überall oder nie, und wird nie gespeichert. An Landesgrenzen setzt das Programm mehrere Quellen zusammen. Um jedes Gebiet liegen 10 x 10 km grobes Gelände mit Luftbild; beim Fliegen lädt das Programm Gebäude und Bäume in 1-km-Kacheln nach. Geladene Orte bleiben im Browser gespeichert und öffnen sich später ohne Netz („Gespeicherte Orte“). Gewässer und Ortsnamen für NRW lädt man einmal unter Echte Welt → Optionen → Daten (etwa 60 MB). Dort lassen sich alle Geodaten als eine Datei exportieren und an einem anderen Rechner ohne Netz importieren.

Deutschlandkarte zur Auswahl:
- Ländergrenzen: © BKG 2026 dl-de/by-2-0 (https://www.govdata.de/dlde/by-2-0), VG2500, vereinfacht; Datenquellen: https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_vg_nuts.pdf. Abgelegt in `realworld/germany.json` (`node tools/germany.mjs`).
- Hintergrundkarte (nur online): basemap.de, © GeoBasis-DE / BKG 2026, CC BY 4.0.

## Lizenz

GNU General Public License Version 3 (GPLv3), Text in `LICENSE`.

Grund: Der Simulator enthält Betaflight (https://github.com/betaflight/betaflight, GPLv3), als WebAssembly kompiliert und in `dist/fpvsim.html` eingebettet.
Damit steht das Gesamtpaket unter GPLv3. Der zugehörige Quellcode ist dieses Repository: Betaflight-Stand, Änderungen und Bauweg in `sitl/` (siehe `sitl/README.md`).
Wer die Datei weitergibt, muss den Quellcode mit anbieten (etwa als Link auf dieses Repository) und die Lizenz beibehalten.
