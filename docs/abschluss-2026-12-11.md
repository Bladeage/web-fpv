# Abschluss 11.12.2026

Fortsetzung von `docs/abschluss-2026-11-24.md` (mit Nachträgen bis 01.12.2026). Alle Änderungen sind auf `main` und live: https://bladeage.github.io/web-fpv/ (Version 1.345 am 11.12.2026).

## Was seit dem 01.12.2026 dazukam

| PR | Prompt | Inhalt |
|---|---|---|
| #38 | 271, 272 | Schwierigkeit als eine Wahl (Lernen, Mittel, Schwer), Nachbarkacheln gleich nach dem Start, Hinweis auf Edge oder Chrome |
| #39 | 277 bis 280 | Prompt-Historie redigiert; Explosion von außen, Nadelbäume und Mischwald |
| #40 | 282 | Echte Welt schneller: Sichtprüfung und Detailstufen (Bericht `docs/leistung-2026-12-11.md`) |
| #41 | 283 | Einschlag: Drohne fliegt ins Ziel, Feuerball wächst, Wrack brennt, Kamera gleitet zurück (`src/blast.js`) |
| #42 | 285 | Wartezeit nach der Zündung überspringen (nach 1 s: R, Tippen oder Taste an der Funke) |
| #43 | 285 | Demo-Flug Etappe 1: versteckter Autopilot mit Zufallsroute (`src/demo.js`) |
| #44 | 286 | Demo-Flug: 50 bis 100 m Höhe, eigene Einstellungen beim Eingreifen |
| #45 | 287 | Demo-Flug: schönere Route, leeres Gelände meiden |
| #46 | 288 | Demo-Flug: Kameraregie (sechs Einstellungen) |

Einzelheiten je Auftrag in `docs/prompt-historie.md`, für Spieler in `docs/versionshinweise.md`.

## Demo-Flug in Kürze

- Einschalten: im Hauptmenü „demo“ tippen oder 2 s auf den Titel drücken, dann „Demo-Flug“ und Spielkarte oder echte Welt. Im Freiflug schaltet „demo“ die Demo an und aus.
- Die Drohne fliegt im Modus „Angle“ eine fortlaufende Zufallsroute, 50 bis 100 m über dem Boden. Sie meidet leeres Gelände und zieht zu Orten, Wald, Wasser und Hügeln (`demoSee`).
- Jede Taste, Berührung oder ein deutlicher Ausschlag an der Funke übernimmt, mit den eigenen Einstellungen. Nach 30 s ohne Eingabe fliegt die Demo weiter. Nach einem Absturz kommt die Drohne nach 3 s am letzten freien Wegpunkt zurück.
- Kameraregie: alle 8 bis 14 s Verfolger, Drohnenkamera, Überblick, Seitenfahrt, Kreisflug oder Vorbeiflug.
- Alle Zahlen sind Schätzungen und stehen gesammelt in `DEMO`, `DEMO_SEE` und `DEMO_CAM` (`src/demo.js`).

## Nachtrag 15.12.2026

- Erfurt und Hamburg im Test-Browser geladen und angesehen: Luftbild des Landes, 19 s und 15 s (Prompt 291).
- Taktischer Flug versteckt, gestuft mit der DIS-Übung: 5 Klicks auf den Hintergrund des Hauptmenüs zeigen ihn, 10 Klicks dazu die DIS-Übung (Prompt 292). Die Hilfe nennt ihn erst, wenn er sichtbar ist.

## Zahlen

- `npm test`: 433 Tests, 432 grün, 1 übersprungen (Windows-Brücke).
- Echte Welt (Köln, 8 Nachbarkacheln): 0,63 statt 3,0 Mio. Dreiecke je Bild.
- Demo, echte Welt (Köln, vier Testrouten): leere Wegpunkte 27 auf 2 %.

## Offen

1. **Abnahme durch den Nutzer** nach `docs/test-liste.md`. Neu seit dem 01.12.2026: A7d bis A7h (Einschlag, Überspringen), A15 (versteckte Flugarten, geändert am 15.12.2026), A16 bis A18 mit A17a und A17b (Demo-Flug), C6a (Demo mit Funke).
2. **PR #26** (andere Sitzung, 25.11.2026): erledigt am 11.12.2026 (Prompt 290). Das Luftbild für Thüringen und Hamburg ist übernommen, der Rest war durch die Vektorkacheln (PR #33) überholt. PR #26 ist geschlossen.
3. **Demo-Flug, Etappe „Start im Leerlauf“** (Demo startet von selbst nach einigen Minuten im Hauptmenü): nicht umgesetzt. Offen sind Welt und Ort für den Selbststart.
4. **Nicht mit echtem Gerät geprüft:** Demo mit Funke (Schwelle 15 % je Achse ist geschätzt), Bildrate der echten Welt auf einer echten Grafikkarte (B8), die übrigen Punkte aus `docs/abschluss-2026-11-24.md`, Abschnitt „Offen“, Punkt 2.
5. **Offene Punkte der Fehlersuche** vom 01.12.2026 (`docs/pruefung-2026-12-01.md`): Punkt 3 (Neustart während „Neue Drohne kommt gleich“) ist mit PR #42 zum Teil erledigt: R, Tippen und die Funke holen nach 1 s die nächste Drohne, statt den Auftrag neu zu starten. Der Knopf Neustart oben startet den Auftrag weiter neu (vermutlich gewollt, Entscheidung beim Nutzer). Die übrigen Punkte sind unverändert offen.
6. **Lizenzangaben** weiter nicht rechtlich geprüft (siehe Abschluss 24.11.2026, Punkt 4).

## Arbeitsweise

Wie in `CLAUDE.md`. Neu seit Prompt 281: Beauftragte Entwicklungen merged Claude nach dem Push selbst, sobald Build, Tests und die Prüfung auf GitHub grün sind, und prüft danach die Live-Seite. Eigene Ideen ohne Auftrag und PRs aus anderen Sitzungen gehören nicht dazu.
