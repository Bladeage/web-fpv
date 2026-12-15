/* Versionshinweise und Quellen (Etappe F4). Ohne DOM. Die Versionshinweise stehen auch in docs/versionshinweise.md;
   der Test test/f4.test.mjs prüft, dass beide dieselben Überschriften und Punkte haben. */

// Neueste zuerst: [Überschrift, [Punkte]]
export const NOTES = [
  ['Dezember 2026: Aufgeräumtes Hauptmenü', [
    'Im Hauptmenü steht nur noch der Parcours-Flug; Taktischer Flug und DIS-Übung sind versteckt',
    'Wer zuletzt taktisch geflogen ist, sieht den Knopf weiter']],
  ['Dezember 2026: Thüringen und Hamburg', [
    'Luftbild für Thüringen und Hamburg; beide Länder sind auf der Karte jetzt gelb',
    'Damit hat jedes der 16 Bundesländer mindestens einen eigenen Dienst']],
  ['Dezember 2026: Demo-Flug', [
    'Versteckter Demo-Flug: Die Drohne fliegt von selbst eine zufällige Route und zeigt die Landschaft',
    'Einschalten: im Hauptmenü „demo“ tippen (oder 2 s auf den Titel drücken), dann „Demo-Flug“; im Freiflug „demo“ tippen',
    'Jede Taste, Berührung oder ein Knüppel der Funke übernimmt, mit deinem Flugmodus, deiner Kamera und deinem OSD; nach 30 s ohne Eingabe fliegt die Demo weiter',
    'Die Demo fliegt hoch: 50 bis 100 m über dem Boden',
    'Schönere Route: Die Demo meidet leeres Gelände und zieht zu Orten, Wald, Wasser und Hügeln; dort fliegt sie tiefer und in engeren Bögen',
    'Kameraregie: Alle 8 bis 14 s wechselt das Bild zwischen Verfolger, Drohnenkamera, Überblick, Seitenfahrt, Kreisflug und Vorbeiflug',
    'Nach einem Absturz kommt die Drohne nach 3 s am letzten freien Wegpunkt zurück']],
  ['Dezember 2026: Einschlag', [
    'Die Drohne fliegt ins Ziel und zerfällt in Teile; das Ziel springt hoch, brennt aus und raucht',
    'Kleiner Feuerball, der wächst; Rauch steigt und treibt mit dem Wind; weiche Teilchen statt Kanten',
    'Die Kamera gleitet aus der Drohnen- oder Verfolgerkamera zurück und zeigt den Einschlag 5 s lang',
    'DIS-Übung: nach der Explosion kommt von selbst eine neue Drohne am Start',
    'Wartezeit überspringen: nach 1 s holt R, Tippen oder eine Taste an der Funke die nächste Drohne sofort']],
  ['Dezember 2026: Schneller mit weiter Sicht', [
    'Echte Welt: Was nicht im Bild ist, wird nicht gezeichnet',
    'Ferne Bäume einfacher, fernes Gelände gröber; die Grenzen hängen vom Gerät ab',
    'Mit 3 x 3 km Kacheln etwa ein Viertel der Dreiecke von vorher']],
  ['Dezember 2026: Explosion und Mischwald', [
    'Nach dem Zünden zeigt das Bild die Explosion von außen, bis die nächste Drohne startet',
    'Neue Explosion: Blitz, Feuerball, Rauchwolke, Splitter und Staubring; neuer Knall mit Grollen und Echo',
    'Nadelbäume und Mischwald: reine und gemischte Bestände, an Häusern Laubbäume',
    'Stamm und Krone der Bäume hängen wieder zusammen']],
  ['Dezember 2026: Einfachere Wahl', [
    'Schwierigkeit und Spielstil sind eine Wahl: Lernen, Mittel, Schwer',
    'Lernen mit Ballons, Lernhilfen und durch Hindernisse; Mittel ohne Ballons; Schwer ohne Hilfen',
    'Echte Welt: Nachbarkacheln kommen gleich nach dem Start, beim Fliegen früher',
    'Hinweis im Hauptmenü, wenn der Browser nicht Edge oder Chrome ist']],
  ['Dezember 2026: Fehlersuche', [
    '16 Fehler behoben: Bestzeit nach Neustart, leere Einstellungen, Vögel und Boote, Foto 3D, echte Welt',
    'Alte Orte in Ländern ohne eigene Gewässerdaten (etwa Brandenburg, Berlin) laden einmal neu und bekommen Seen und Flüsse',
    'Fallen die OpenStreetMap-Kacheln kurz aus, bleibt der gespeicherte Ort erhalten']],
  ['November 2026: Feinschliff', [
    'Einführung beim ersten Start, Hilfe in vier Abschnitten',
    'Lagebild vor dem Start und Auswertung nach dem Auftrag',
    'Neue Aufträge „Aufklärung“ und „Gemischt“',
    'Sprengladung fest mit den Aufträgen zum Zerstören verbunden, scharf ab 10 m über Grund',
    'Touch-Knöpfe für scharf schalten, Flugmodus und Zurückspulen',
    'Menüs neu gegliedert, Begriffe vereinheitlicht',
    'Über 40 Fehler behoben: Aufträge, echte Welt, Drohne und Steuerung']],
  ['November 2026: Echte Welt in ganz Deutschland und weltweit', [
    'Höhen, Luftbild und Gebäude für weitere Bundesländer',
    'Weltweite Höhen und Satellitenbild als Rückfall',
    'Straßen und Wald aus OpenStreetMap',
    'Gebäude, Wald und Parks aus OpenStreetMap, wo ein Land keine eigenen Daten liefert',
    'Keine Bäume mehr auf Seen und Flüssen',
    'Seen und Flüsse aus OpenStreetMap, wo ein Land keine Gewässer liefert',
    'Bäume in Berlin und Brandenburg aus dem Oberflächenmodell',
    'Zwischenspeicher nach Leistung des Geräts',
    'Karte zur Ortswahl mit Farben je Bundesland']],
  ['Oktober und November 2026: Grundlage', [
    'Parcours: Tore, Ringe, Slalom, Landung, Lieferung, Verfolgung',
    'Taktischer Flug: Fahrzeuge, Drohnen, Flugzeuge',
    'Echte Welt in NRW mit Gebäuden, Bäumen und 3D-Mesh',
    'Betaflight als Flugregler, Funke per USB']]
];

// Feste Quellen: [Was, Quelle und Lizenz]. Die Dienste der Länder kommen aus der Quellenliste dazu (creditRows).
export const CREDITS = [
  ['Programm', 'FPV-Simulator, GNU General Public License Version 3 (GPLv3). Quelltext: github.com/Bladeage/web-fpv'],
  ['Flugregler Betaflight', 'betaflight.com, GPLv3, als WebAssembly eingebaut'],
  ['Eingebautes Gebiet AXA Campus Köln', 'Geobasis NRW, Datenlizenz Deutschland – Zero 2.0'],
  ['3D-Mesh NRW (Grafik „Foto 3D“)', 'Digitaler Zwilling NRW, Geobasis NRW, Datenlizenz Deutschland – Zero 2.0'],
  ['Straßen in NRW', 'ALKIS vereinfacht, Geobasis NRW, Datenlizenz Deutschland – Zero 2.0'],
  ['Gewässer und Ortsnamen', 'Basis-DLM: Geobasis NRW (Datenlizenz Deutschland – Zero 2.0) und LGLN Niedersachsen (CC BY 4.0)'],
  ['Straßen und einzelne Bäume außerhalb von NRW', '© OpenStreetMap-Mitwirkende, Open Database License (ODbL), Abruf über Overpass'],
  ['Gebäude, Wald und Parks, wo ein Land keine eigenen liefert', '© OpenStreetMap-Mitwirkende, Open Database License (ODbL); Vektorkacheln von OpenFreeMap im Schema © OpenMapTiles'],
  ['Ortssuche', '© OpenStreetMap-Mitwirkende, Open Database License (ODbL), Suche über Nominatim'],
  ['Satellitenbild, wo ein Luftbild fehlt', 'Enthält veränderte Copernicus-Sentinel-Daten (Sentinel-2), Abruf über Earth Search (Element 84)'],
  ['Grenzen der Bundesländer auf der Karte', '© BKG 2026, Datenlizenz Deutschland – Namensnennung 2.0 (dl-de/by-2-0), vereinfacht']
];
// Alle Zeilen für die Seite „Quellen und Lizenzen“: feste Quellen, dann jede Quelle der Liste mit ihrem Vermerk
export function creditRows(sources) {
  return [...CREDITS, ...sources.filter(s => s.attribution).map(s => [s.name, s.attribution])];
}
