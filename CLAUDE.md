# Arbeitsregeln für Claude Code

- Stand 11.12.2026: Nach dem Feinschliff zum Release kamen Schwierigkeit als eine Wahl, Explosion und Einschlag, Leistung der echten Welt und der versteckte Demo-Flug dazu (PR #38 bis #46), danach Luftbild für Thüringen und Hamburg aus PR #26 (Prompt 290, PR #26 geschlossen) und der versteckte Taktische Flug (Prompt 292: 5 Klicks auf den Hintergrund des Hauptmenüs, 10 dazu DIS). Offen ist die Abnahme durch den Nutzer nach `docs/test-liste.md`. Lies zuerst `docs/abschluss-2026-12-11.md`, dann `docs/abschluss-2026-11-24.md` (mit Nachträgen), `docs/pruefung-2026-12-01.md`, `docs/leistung-2026-12-11.md`, `docs/plan-feinschliff.md` und `docs/plan-quellen.md` (Vorgeschichte: `docs/pruefung-2026-11-24.md`, `docs/abschluss-2026-11-13.md`, `docs/handover-2026-11-11.md`, `docs/PLAN.md`, `docs/handover-2026-11-06.md`, `docs/handover-2026-10-30.md`).
- Jeden Prompt des Nutzers in `docs/prompt-historie.md` eintragen (Nr., Datum, Auftrag, Ergebnis), auch Antworten auf Rückfragen. Als klar formulierten Auftrag redigieren (Nutzer, 10.12.2026): gleicher Inhalt, keine Tippfehler, Umgangssprache oder Ausrutscher, Kurzantworten wie „1“ oder „merge“ als vollständigen Satz. Mit dem nächsten Commit ablegen.
- Arbeite in Etappen. Pro Sitzung genau eine Etappe: umsetzen, prüfen, committen, kurz berichten, dann anhalten und auf Freigabe warten.
- Keine Bibliotheken, keine externen Quellen, keine CDNs. Nur HTML, CSS, JavaScript und WebGL2. Build und Tests nur mit Node-Standardmodulen.
- Die `.aspx`-Ausgabe muss reines ASCII sein und darf kein `<%` enthalten. Immer über den Konverter erzeugen (`npm run build` nutzt `tools/aspx.mjs`).
- Vor jedem Commit: `npm run build` und `npm test`.
- Commits und Branches ohne Claude (Nutzer, 05.11.2026): Autor ist der Nutzer (`Fabian G <7443801+Bladeage@users.noreply.github.com>`), keine Zeilen `Co-Authored-By` oder `Claude-Session`, Branch-Namen ohne „claude“.
- Regeln für Module in `src/` (der Build prüft sie): nur `import { a, b } from './x.js';` in einer Zeile, ohne `as`. Nur `export const|let|function|class`. Kein Name doppelt auf oberster Ebene über alle Module. Werte, die mehrere Module neu setzen, liegen in einem Objekt (zum Beispiel `game` in `state.js`).
- Module ohne DOM bleiben ohne DOM: `math`, `format`, `state`, `world`, `physics`, `gamepad`, `scenario`, `drone`, `osd`, `signal`, `targets`, `vehicles`, `bf`, `balloon`, `aircraft`, `town`, `eggs`, `birds`, `pilot`, `geo`, `realworld`, `rwload`, `rwdlm`, `rwworker`, `dis`, `distypes`, `verbund`, `demap`, `ambient`, `daylight`, `roads`, `traffic`, `rwroads`, `boats`, `rwmesh`, `geosearch`, `rwwms`, `place`, `rwstore`, `device`, `rws2`, `rwvt`, `blast`, `demo`. Der Test `test/domfree.test.mjs` prüft das. Ton und Vibration erreicht die Physik nur über `fx`.
- `test/fixtures/legacy-trace.json` ist die Referenz aus `legacy/`. Seit E1 vergleicht der Test nur noch Hindernisse, Tore und Propeller; Flugbahnen (E1) und Drohnenmodell (R1) weichen absichtlich ab.
- Physik von DOM und WebGL trennen, damit sie in Node testbar bleibt.
- Feste Physik-Schrittweite 1/240 s beibehalten, solange der Plan nichts anderes sagt.
- Zahlenwerte für Drohnen, Akkus und Motoren als Schätzung kennzeichnen und die Annahme im Kommentar nennen.
- `legacy/` nicht ändern. Es ist die Referenz für das Verhalten.
- Berichte an den Nutzer: einfaches Deutsch, kurze Sätze, gesichert und vermutet klar trennen. Der Nutzer hat wenig Code-Praxis. Erkläre Schritte, ohne zu vereinfachen.
- Bei offenen Entscheidungen den Vorschlag aus der Übergabe nehmen und im Bericht nennen.
- Jede Antwort an den Nutzer endet mit dem Link zur Seite: https://bladeage.github.io/web-fpv/ (Nutzer, 10.11.2026). Gibt es eine Sichtprobe mit Zusatz, auch diesen Link (zum Beispiel `?mesh=1`).
