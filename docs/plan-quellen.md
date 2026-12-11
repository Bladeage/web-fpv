# Plan: mehr mitgelieferte Quellen für Kartenmaterial (Stand 20.11.2026)

Auftrag (Prompt 208 bis 212): Die Vorlagen für die echte Welt erweitern, für weitere Bundesländer und weltweit. Grundlage ist die Liste des Nutzers `docs/quellen-geodaten.md` (aus aoi2vbs4, Stand 20.11.2026, unverändert abgelegt). Der Unterschied („Delta“) zwischen dieser Liste und dem, was der Simulator lesen kann, soll ausgeglichen werden.

## Das Delta in einem Satz

aoi2vbs4 lädt ganze Kacheldateien mit GDAL auf einem Rechner. Der Simulator läuft im Browser und fragt heute nur Dienste ab, die das Gebiet zuschneiden (Höhen per WCS, Luftbild per WMS). Daraus folgen vier Hürden: Der Browser braucht die Erlaubnis des Servers (CORS). Er braucht Teilabrufe (Range), sonst lädt er ganze Dateien. Er kann nur Formate lesen, die wir selbst programmieren. Und Luftbild-Kacheln sind für den Browser oft zu groß.

## Gemessen (gesichert, 20.11.2026)

Abruf aus der Cloud-Umgebung mit `Origin: https://bladeage.github.io`, so wie der Browser fragt. „CORS ja“ heißt: Der Server antwortet mit `Access-Control-Allow-Origin` (`*` oder unsere Seite). Testorte: München, Potsdam, Berlin Mitte, Hannover, Mainz, Monschau, Dresden, Rostock.

| Quelle | CORS | Range | Format (gemessen) | Größe |
|---|---|---|---|---|
| Brandenburg Höhe (ZIP) | ja | ja | ZIP Deflate, darin TIFF LZW, Prädiktor 2, Float32, 1000² | 1,3 MB je km² |
| Brandenburg Luftbild (ZIP) | ja | ja | ZIP Deflate, darin TIFF RGBI | 91 MB je km² |
| Brandenburg Gebäude (ZIP) | ja | ja | ZIP Deflate, darin CityGML | 3,6 MB je km² |
| Berlin Höhe (ZIP) | ja | ja | ZIP Deflate, darin XYZ-Text | 17 MB je 2 x 2 km |
| Berlin Gebäude (ZIP) | ja | ja | ZIP Deflate, darin CityGML | 2,9 MB je km² |
| Niedersachsen Höhe (STAC) | ja | ja | Cloud-optimiertes TIFF (COG), LZW, Float32, Kacheln 512, Übersicht 500² | etwa 1,5 MB je km² (Schätzung) |
| Niedersachsen Luftbild (STAC) | ja | ja | COG, JPEG in TIFF (YCbCr), 10000² je 2 x 2 km, Übersichten 5000², 2500², 1250² | 28 MB je 2 x 2 km in voller Schärfe |
| Niedersachsen Gebäude (S3) | ja | ja | CityGML, nicht gepackt | 36,7 MB je km² (Hannover Mitte) |
| Niedersachsen Basis-DLM | ja | ja | ZIP | 547 MB |
| Rheinland-Pfalz Höhe (Liste) | ja | ja | TIFF LZW, Prädiktor 2, Float32, 1000² | 1,5 MB je km²; die Dateiliste selbst ist 9 MB groß |
| Rheinland-Pfalz Luftbild | ja | ja | JPEG 2000 (`.jp2`) | |
| Rheinland-Pfalz Gebäude | ja | ja | CityGML je 2 x 2 km | |
| Mecklenburg-Vorpommern Höhe | ja | nein | TIFF ohne Kompression, Float32, 2000² | 16 MB je 2 x 2 km |
| NRW Höhe (Liste) | ja | ja | TIFF LZW, Float32, 1000² | 2,8 MB je km² (heute nicht nötig: WCS läuft) |
| Bayern Höhe, Luftbild, Gebäude (`download1.bayernwolke.de`) | **nein** | ja | TIFF LZW | |
| Bayern Basis-DLM | **nein** | ja | ZIP mit Deflate64 | 1,3 GB |
| Bayern Luftbild als WMS (`geoservices.bayern.de/od/wms/dop/v1/dop40`) | ja | | WMS (GetCapabilities geprüft) | |
| Sachsen alle (`geocloud.landesvermessung.sachsen.de`) | **nein** | ja | ZIP | |
| Copernicus DEM GLO-30 (S3) | **nein** (Vorabfrage 403) | ja | COG Deflate, Prädiktor 3 | |
| ESA WorldCover (S3) | **nein** | ja | COG Deflate | |
| Sentinel-2 Katalog (earth-search) | ja | | STAC-Suche | |
| Sentinel-2 Bild `TCI.tif` (S3) | ja | ja | COG Deflate, Prädiktor 2, RGB 8 Bit, Übersichten | |
| PROJ-Gitter (`cdn.proj.org`) | ja | ja | COG Deflate | |
| Overpass (alle drei Spiegel) | nicht geprüft | | | Die Cloud-Umgebung erreicht die Server nicht |
| Ersatz: AWS Terrain Tiles (`elevation-tiles-prod`) | ja | | GeoTIFF Deflate 512², Int16, und Terrarium-PNG | |

Folgerungen (gesichert, aus den Messwerten):

- **Gesperrt im Browser:** Bayern (Kachelserver und Basis-DLM), Sachsen, Copernicus DEM, ESA WorldCover. Das ist eine Einstellung der Server. Wir können sie nicht umgehen. Ein eigener Weiterleitungsdienst wäre ein Server, und den hat das Projekt nicht.
- **Nicht lesbar ohne Bibliothek:** JPEG 2000 (Luftbild NRW-Liste, Rheinland-Pfalz), ZIP mit Deflate64 (Bayern Basis-DLM, Hamburg Gebäude).
- **Zu groß je Gebiet:** Luftbild als ganze Kachel (91 MB Brandenburg, 400 MB Mecklenburg-Vorpommern je Kachel). Ausnahme: COG mit Übersichten (Niedersachsen, Sentinel-2). Dort lädt man nur die nötige Schärfe und nur die nötigen Teile.
- **Umgebung 10 x 10 km:** Aus 1-km-Kacheln wären das 100 Dateien, bei Brandenburg etwa 130 MB (Schätzung: 100 x 1,3 MB). Zu viel. Die Umgebung braucht eine grobe Quelle: eine weltweite Höhe oder die Übersichten eines COG.

## Was der Simulator heute lesen kann (gesichert, Code)

- Höhen: WCS 2.0.1, TIFF ohne Kompression oder mit LZW (`src/geo.js`, `readTiff`). Prädiktor 2 ist nur für 8 Bit genau (Kommentar im Code). Brandenburg und Rheinland-Pfalz nutzen Prädiktor 2 mit 32 Bit.
- Luftbild: WMS 1.3.0 als JPEG oder PNG.
- Gebäude: CityGML je Kachel unter fester Adresse, nicht gepackt.
- Landesdaten: Teilabruf aus einem großen ZIP (`src/rwdlm.js`), Ebenen nach dem Schema von NRW (`gew01_f`, `sie01_f`).
- Straßen: ALKIS-WFS NRW.
- Weltweit: nur der WMS-Höhendienst (geografisch, wird auf das UTM-Gitter umgerechnet, `src/rwwms.js`). Diese Umrechnung kann jede UTM-Zone.
- Quellenformat: `rwSourcesParse` in `src/rwload.js` erlaubt nur EPSG:25832 und 25833 und nur WCS für Höhen.

## Delta je Land

„Liste“ ist der Weg aus `quellen-geodaten.md`. „Ersatz“ ist ein anderer Weg zum selben Ziel, wenn die Liste im Browser nicht geht.

| Land | Höhe | Luftbild | Gebäude | Landesdaten |
|---|---|---|---|---|
| Baden-Württemberg | Liste: nur 2-km-ZIP mit XYZ. Ersatz: WCS suchen, sonst weltweit | Ersatz: WMS suchen | Liste: ZIP mit vier GML; Name nur über Vektorkacheln | Liste: ZIP 775 MB, CORS nicht geprüft |
| Bayern | Liste gesperrt (CORS). Ersatz: WCS suchen, sonst weltweit | Ersatz: WMS DOP40 (CORS ja) | Liste gesperrt | Liste gesperrt, dazu Deflate64 |
| Berlin | Liste: ZIP mit XYZ (17 MB je 4 km²). Lesbar mit neuem XYZ-Leser | Ersatz: WMS suchen | Liste: ZIP, lesbar | keins |
| Brandenburg | Liste: ZIP mit TIFF, lesbar nach Q1 | Ersatz: WMS suchen (Kachel 91 MB zu groß) | Liste: ZIP, lesbar | keins |
| Bremen | Ersatz: WCS suchen, sonst weltweit | Ersatz: WMS suchen | keins | vermutet in der Datei von Niedersachsen |
| Hamburg | Ersatz: WCS suchen, sonst weltweit | Ersatz: WMS DOP (eingebaut, Prompt 290) | Liste: Deflate64, nicht lesbar | keins |
| Hessen | Ersatz: WCS suchen, sonst weltweit | Ersatz: WMS suchen | Liste: nur Kreis-ZIP | anderes Schema |
| Mecklenburg-Vorpommern | Liste: TIFF 16 MB je 4 km², ohne Range, lesbar | Ersatz: WMS suchen | Liste: ZIP, CORS noch prüfen | keins |
| Niedersachsen | Liste: STAC und COG, lesbar nach Q1 | Liste: COG mit JPEG, Übersicht 0,4 m | Liste: S3, lesbar (groß) | Liste: ZIP, Schema prüfen |
| NRW | heute WCS, bleibt | heute WMS, bleibt | heute, bleibt | heute, bleibt |
| Rheinland-Pfalz | Liste: TIFF, lesbar nach Q1; Dateiliste 9 MB einmal laden und merken | Liste: JPEG 2000, nicht lesbar. Ersatz: WMS suchen | Liste: GML je 2 km, lesbar | Liste: ZIP, Schema prüfen |
| Saarland | Liste: nur WCS. Für uns passend, Dienst suchen | Liste: nur WMS. Für uns passend | keins | keins |
| Sachsen | Liste gesperrt (CORS). Ersatz: WCS suchen | Ersatz: WMS suchen | Liste gesperrt | Liste gesperrt |
| Sachsen-Anhalt | Ersatz: WCS suchen, sonst weltweit | Ersatz: WMS (laut Liste vorhanden) | keins | Liste: ZIP, Schema prüfen |
| Schleswig-Holstein | Ersatz: WCS suchen, sonst weltweit | Ersatz: WMS suchen | keins | keins |
| Thüringen | nicht geprüft (Captcha) | Ersatz: WMS DOP (eingebaut, Prompt 290) | nicht geprüft | nicht geprüft |

## Delta weltweit

| Datenart | Liste | Im Browser | Vorschlag |
|---|---|---|---|
| Höhe | Copernicus DEM GLO-30 | gesperrt (CORS) | Ersatz AWS Terrain Tiles (CORS ja, GeoTIFF Deflate). Auflösung und Lizenz je Gebiet noch prüfen; vermutet: in Europa aus EU-DEM etwa 30 m, sonst SRTM |
| Luftbild | Sentinel-2 L2A `visual` | geht (CORS ja, COG) | übernehmen; 10 m, also nur für Umgebung und Ferne scharf genug; Bild mit wenig Wolken über die STAC-Suche wählen |
| Bodenbedeckung | ESA WorldCover | gesperrt (CORS) | später; Ersatz offen |
| Straßen | Overpass (OSM) | nicht geprüft | später; Prüfung aus dem Browser des Nutzers |
| Höhenbezug | PROJ-Gitter EGM96 | geht | nur falls die Höhen über dem Ellipsoid liegen (für Terrain Tiles vermutet nicht nötig) |

## Etappen (Vorschlag)

Jede Etappe einzeln, mit Tests in Node und Freigabe durch den Nutzer.

| Etappe | Inhalt | Sichtbar für den Nutzer |
|---|---|---|
| **Q1 Leser** (erledigt 21.11.2026) | TIFF mit Deflate, Prädiktor 2 für 16 und 32 Bit richtig, Prädiktor 3 geprüft. COG per Teilabruf: nur die nötigen Teile einer Übersicht lesen. Eine Datei aus einem ZIP per Teilabruf lesen (Deflate). XYZ-Text als Raster. Alles ohne DOM, mit Proben als Testdateien. Werkzeug `tools/quellen.mjs` für die Prüfung oben. | nein |
| **Q2 Weltweite Höhe** (erledigt 21.11.2026) | Neue Quellart „weltweit“: Höhen aus Terrain Tiles, umgerechnet auf das UTM-Gitter jeder Zone (wie beim WMS-Höhendienst). Gilt außerhalb Deutschlands und als Umgebung für Länder ohne WCS. Luftbild dort zuerst als schattiertes Relief. | ja: Orte überall auf der Welt laden |
| **Q3 Länder aus Kacheln** (erledigt 21.11.2026) | Neue Zugriffsarten für Höhen: Vorlage mit `{e}`/`{n}` (mit ZIP), STAC, S3-Liste, Dateiliste. Kacheln zum Gebiet zusammensetzen. Vorlagen: Brandenburg, Niedersachsen, Rheinland-Pfalz, Mecklenburg-Vorpommern, Berlin. | ja: Höhen dieser Länder |
| **Q4 Luftbild** (Sentinel-2 erledigt 21.11.2026; Rest siehe unten) | COG mit JPEG (Niedersachsen) und Deflate (Sentinel-2) aus der passenden Übersicht. Sentinel-2 weltweit für die Umgebung. WMS als Ersatz, wo die Liste nicht geht (Bayern DOP40 gemessen). | ja |
| **Q5 Gebäude** (erledigt 21.11.2026) | CityGML aus ZIP, S3 und 2-km-Kacheln: Brandenburg, Berlin, Niedersachsen, Rheinland-Pfalz. | ja |
| **Q6 Lücken mit WCS und WMS** (erledigt 21.11.2026; Aufgabe des Nutzers WCS Berlin gelöst über den WCS Brandenburg) | Für die Länder mit „Ersatz suchen“ die Dienste suchen, mit CORS prüfen und eintragen. Wo es keinen gibt: weltweite Höhe aus Q2. | ja |
| **Q7 Straßen und Landesdaten** (erledigt 21.11.2026, Overpass nicht prüfbar) | Overpass (weltweit) für Straßen, Basis-DLM anderer Länder (Schema je Land). Erst prüfen, ob Overpass aus dem Browser des Nutzers antwortet. | ja |

Größe der Datei: Vorlagen sind wenige KB. Neue Leser schätzungsweise 10 bis 20 KB. Es bleiben etwa 55 KB bis zur Testgrenze (gesichert, `docs/abschluss-2026-11-13.md`). Das reicht für Q1 bis Q5 (Schätzung). Danach wird es eng.

## Entscheidungen

Nutzer, Prompt 214: Reihenfolge Q1, Q2, Q3. Ohne Antwort und deshalb nach Vorschlag: Terrain Tiles statt Copernicus; Bayern und Sachsen über Q6 (keine Anfrage an die Ämter). Die Liste unten bleibt als Begründung.

## Offene Entscheidungen (mit Vorschlag, Stand Q0)

1. **Reihenfolge.** Vorschlag: Q1, dann Q2 vor Q3. Grund: Die Länder aus Kacheln brauchen für die Umgebung eine grobe Quelle, und das ist die weltweite Höhe.
2. **Ersatz für Copernicus DEM.** Vorschlag: AWS Terrain Tiles. Grund: Copernicus sperrt den Browser. Die Lizenz der Terrain Tiles ist eine Sammlung vieler Quellen; der Vermerk muss je Gebiet stimmen. Das prüfe ich in Q2.
3. **Gesperrte Länder (Bayern, Sachsen).** Vorschlag: WCS und WMS suchen (Q6). Eine Anfrage an die Ämter, CORS freizuschalten, wäre der andere Weg. Das liegt beim Nutzer.
4. **Form der Quellen.** Vorschlag: Bei unserem Format in `RW_SOURCES` bleiben und je Datenart eine Zugriffsart ergänzen (`wcs`, `template`, `stac`, `s3`, `index`). Das Format aus aoi2vbs4 als Import lesen, damit der Nutzer seine `laender.json` einspielen kann.

## Q2 erledigt (21.11.2026)

- Vorlage `welt` in `RW_SOURCES` (`src/rwload.js`): Art `wms` mit `tiles: 'terrain'`, gilt überall (`use: 'all'`), steht zuletzt. Wo eine Landesquelle greift (heute NRW), gilt sie. DIS-Übung nimmt weiter den lokalen Höhendienst.
- `terrainHeights` in `src/rwwms.js`: Zoom nach Zellgröße (höchstens 12), Kacheln zusammensetzen, Mercator-Zeilen exakt auf gleichmäßige Breite, dann `resampleToUtm` wie beim WMS. Zwischenspeicher für 16 Kacheln. Jede UTM-Zone.
- Ohne Luftbild: schattiertes Relief (wie WMS ohne Bildebene). Luftbild folgt in Q4.
- Gemessen (Node): Monschau Mittel 458 m (NRW-WCS 453 m), Innsbruck 575 m und Umgebung bis 2 578 m, Tokio (Zone 54), Kapstadt Tafelberg 1 085 m. Ein Gebiet 1 bis 2 Kacheln, unter 1 s. Im Browser (Headless-Chromium) Innsbruck über das Menü geladen und gestartet, ohne Fehler.
- Quellenvermerk: gekürzt an der Quelle und unter der Karte. Vollständig nach github.com/tilezen/joerd/blob/master/docs/attribution.md: ArcticDEM (DigitalGlobe, NSF 1043681, 1559691, 1542736); Australien © Commonwealth of Australia (Geoscience Australia) 2017; Österreich © offene Daten Österreichs, DGM Österreich; Kanada: Open Government Licence – Canada; Europa: produced using Copernicus data and information funded by the European Union, EU-DEM layers; global ETOPO1 (NOAA); Mexiko: INEGI, Continental relief, 2016; Neuseeland: Crown copyright, LINZ; Norwegen © Kartverket; Vereinigtes Königreich © Environment Agency 2015; USA 3DEP und global GMTED2010 und SRTM: courtesy of the U.S. Geological Survey.
- Offen: Die Karte zum Auswählen zeigt nur Deutschland. Orte im Ausland gehen über Suche oder Koordinaten.

## Q3 erledigt (21.11.2026)

- Fünf Vorlagen in `RW_SOURCES`: Brandenburg (ZIP mit TIFF, 1 km), Berlin (ZIP mit XYZ, 2 km), Niedersachsen (STAC mit COG), Rheinland-Pfalz (Dateiliste, Name mit Jahr), Mecklenburg-Vorpommern (TIFF 2 km ohne Teilabruf). `dgm` hat statt WCS `tpl`, `stac` oder `index`.
- `tileRaster` in `src/rwload.js` setzt die Kacheln zum Gebiet zusammen (fehlende Kachel bleibt leer), Zwischenspeicher für 8 Kacheln und 4 Dateilisten. Umgebung 10 km aus der Welt-Quelle (`rwFetchFar`). Kein Luftbild (Q4), keine Gebäude (Q5).
- ZIP wird ganz geladen: Der Browser gibt `Content-Range` dieser Server nicht frei (gemessen in Chromium: Brandenburg „kein ZIP“). Je ZIP ist es ohnehin eine Kachel.
- Fehler behoben: `rwSourceAt` nahm eine Quelle ohne Rechteck als überall gültig und übersprang das Land.
- Gemessen in Headless-Chromium über das Menü (hier im Container, Netz über Proxy): Potsdam 5 s, Hannover 11 s, Mainz 7 s, Rostock 3 s, Berlin Tiergarten 69 s. Berlin ist langsam, weil eine Kachel 17 MB hat und der Server hier etwa 1 MB/s liefert (Lesen des Texts gut 2 s). Vorschlag: für Berlin in Q6 einen WCS suchen.
- Höhen plausibel (Node): Potsdam 28 bis 35 m, Hannover 49 bis 60 m, Mainz 93 bis 129 m, Rostock 0 bis 25 m, Berlin 22 bis 38 m.

## Q4 erledigt, Teil Sentinel-2 (21.11.2026)

- Neues Modul `src/rws2.js` (ohne DOM): Suche im Katalog earth-search (höchstens 5 % Wolken, 1 % Schnee, neuestes Bild, das das Gebiet ganz abdeckt), Bild „visual“ als COG per Teilabruf, auf unser UTM-Gitter (andere Zone über Breite und Länge), Ausgabe als BMP. `cogLoad` in `src/geo.js` lädt Kacheln für Höhen und Bilder.
- Greift, wo die Quelle kein Luftbild hat: Welt, Länder aus Kacheln, Umgebung (vorher Relief oder Gras). Startgebiet und Kacheln 256 Bildpunkte, Umgebung 1 024 (etwa 10 m). Quellenvermerk am Gebiet und unter der Karte.
- Gemessen (Node): Innsbruck, Potsdam, Tokio je 1 bis 2 s. Im Browser Potsdam mit Luftbild für Gebiet und Umgebung geladen und geflogen, ohne Fehler. Am Startplatz Potsdam ist der Boden rotbraun: Dächer der Altstadt im Bild, Gebäude fehlen bis Q5 (gesichert am Bild).
- Offen aus Q4 (mit Q6): Niedersachsen-Luftbild als COG mit JPEG (0,4 m, braucht Bild-Dekodierung im Browser), WMS-Luftbild für die Länder aus Kacheln (Dienste mit CORS suchen; Bayern DOP40 gemessen).

## Q6 erledigt (21.11.2026)

Gemessen mit `Origin` unserer Seite: Fähigkeiten, `GetMap` 256² und 4096² (JPEG), `GetCoverage` 64² und 512² (TIFF).

| Land | Höhen | Luftbild (WMS, Ebene) | Quellenvermerk laut Dienst |
|---|---|---|---|
| Berlin | WCS Brandenburg `bb_dgm` (deckt Berlin ab; 2 s statt 69 s, gleiche Werte) | `gdi.berlin.de/services/wms/truedop_2024`, `truedop_2024` | dl-de/zero-2-0 |
| Brandenburg | WCS `isk.geobasis-bb.de/ows/dgm_wcs`, `bb_dgm` | `isk.geobasis-bb.de/mapproxy/dop20c/service/wms`, `bebb_dop20c` | dl-de/by-2-0 |
| Mecklenburg-Vorpommern | WCS `geodaten-mv.de/dienste/dgm_wcs`, `mv_dgm` | `geodaten-mv.de/dienste/adv_dop`, `mv_dop` | CC BY 4.0 |
| Niedersachsen | Kacheln (STAC), WCS antwortet 400 | `opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms`, `ni_dop20` | CC BY 4.0 |
| Rheinland-Pfalz | Kacheln (Liste), WCS 403 | `geo4.service24.rlp.de/wms/rp_dop20.fcgi`, `rp_dop20` | dl-de/by-2-0 |
| Bayern | Welt | `geoservices.bayern.de/od/wms/dop/v1/dop40`, `by_dop40c` | CC BY 4.0 |
| Baden-Württemberg | Welt | `owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C`, `IMAGES_DOP_20_RGB` | dl-de/by-2-0 |
| Bremen | Welt | `geodienste.bremen.de/wms_dop20_2023`, `DOP20_2023_HB` | CC BY |
| Hessen | Welt | `gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows`, `he_dop_rgb` (höchstens 3000²; `he_dop20_rgb` liefert hier leer) | frei nach HVGG § 24 |
| Schleswig-Holstein | Welt | `dienste.gdi-sh.de/WMS_SH_DOP20col_OpenGBD`, `sh_dop20_rgb` | © GeoBasis-DE/LVermGeo SH/CC BY 4.0 |
| Saarland | Welt | `geoportal.saarland.de/freewms/dop2023`, `sl_dop20_rgb` | keine Gebühren, keine Beschränkung; Vermerk „LVGL Saarland“ vermutet |
| Sachsen | Welt | `geodienste.sachsen.de/wms_geosn_dop-rgb/guest`, `sn_dop_020` | kostenfrei, Nutzungsbedingungen GeoSN |
| Sachsen-Anhalt | Welt | `geodatenportal.sachsen-anhalt.de/wss/service/ST_LVermGeo_DOP_WMS_OpenData/guest`, `lsa_lvermgeo_dop20_2` | dl-de/by-2-0 (aus der Liste) |

Nachtrag 25.11.2026: Der Dienst von Sachsen-Anhalt schickt `Access-Control-Allow-Origin` doppelt, Browser lehnen das Bild ab. Das Programm nimmt dort Sentinel-2, bis der Dienst das ändert (`docs/pruefung-2026-11-25.md`).


- Nicht gefunden oder nicht offen: Hamburg (alle geprüften Adressen 404), Thüringen (WMS verlangt Rechte: „Missing WMS:GetMap right“; WCS-Fähigkeiten da, Abdeckung nicht geprüft; beide Luftbilder später gefunden, siehe Abschnitt „Luftbild Thüringen und Hamburg“), WCS für Bayern, Baden-Württemberg, Bremen, Hessen, Schleswig-Holstein, Saarland, Sachsen, Sachsen-Anhalt (geprüfte Adressen 404).
- Code: Quellen ohne `dgm` (nur Luftbild) nehmen die Höhen der Welt-Quelle; `dop.max` begrenzt die Bildgröße; Umgebung mit Luftbild des Landes. Im Browser geladen und geflogen: Berlin 33 s, München 24 s, Frankfurt 39 s (die Zeit geht vor allem in das Luftbild 4096², 2,5 bis 12 MB je Dienst).
- Die XYZ-Kacheln von Berlin nutzt keine Vorlage mehr. Der Leser bleibt (Q1, getestet); bei Platznot zuerst entfernen (etwa 1 KB).

## Q5 erledigt (21.11.2026)

- Gebäude (LoD2) für Brandenburg (ZIP, 1 km), Berlin (ZIP, 1 km), Niedersachsen (GML, 1 km), Rheinland-Pfalz (GML, 2 km), Mecklenburg-Vorpommern (ZIP, 2 km). `lod2.zip` nennt die Datei im ZIP; das ZIP wird ganz geladen (`lod2Text` in `src/rwload.js`). CORS bei allen gemessen.
- Gelesen in Node mit dem vorhandenen CityGML-Leser: Potsdam 755 Gebäude (30 MB Text), Berlin Tiergarten 2 036 (27 MB, 2 032 mit Dach), Rostock 3 107 (75 MB), Mainz 5 723 (163 MB je 2-km-Kachel). Im Browser Potsdam mit 959 Gebäuden geladen und geflogen.
- Groß: Rheinland-Pfalz bis 163 MB je Kachel, Niedersachsen bis 49 MB. Der vorhandene Gebäude-Zwischenspeicher hält zerlegte Kacheln.
- Nicht möglich: Bayern und Sachsen (kein CORS), Hamburg (Deflate64), übrige Länder ohne Einzelkacheln.

## Q7 erledigt, soweit hier prüfbar (21.11.2026)

- Straßen aus OpenStreetMap über Overpass (`osmRoads` in `src/rwroads.js`) für die Welt-Quelle und alle Länder ohne ALKIS: fahrbare `highway`-Wege als Achsen in derselben Form wie ALKIS (Name, Breite nach Art, Schätzung), drei Spiegel der Reihe nach. NRW bleibt bei ALKIS.
- **Nicht geprüft:** Die Cloud-Umgebung erreicht keinen Overpass-Spiegel (Verbindung bricht am Proxy ab). Getestet nur mit erfundenen Antworten. Vermutet: Overpass erlaubt den Browser (CORS). Im Browser hier: Straßen scheitern sauber („Keine Verbindung zu …overpass…“), Gebiet und Flug laufen.
- Basis-DLM Niedersachsen (Gewässer, Orte): gleiche Ebenen wie NRW, aber Deflate; `rwLandData` entpackt jetzt Deflate. Nicht im Browser geprüft (22 MB).
- Offen: Basis-DLM der anderen Länder (Rheinland-Pfalz andere Namen, Bayern Deflate64 und kein CORS, Baden-Württemberg und Sachsen-Anhalt Schema prüfen).

## Nachtrag WCS für Länder ohne eigene Höhen (21.11.2026, Prompt 221)

- Gefunden und eingebaut: Baden-Württemberg `owsproxy.lgl-bw.de/owsproxy/wcs/WCS_INSP_BW_Hoehe_Coverage_DGM1`, Coverage `EL.ElevationGridCoverage` (Ausschnitt mit Achsen `E`, `N`, Skalierung trotzdem `x`, `y`; Höhen in ganzen Metern, Stuttgart 237 bis 327 m). Saarland `geoportal.saarland.de/gdi-sl/inspireraster/inspirewcsel`, Coverage `EL.GridCoverage` (Werte in cm, `scale: 0.01`; Saarbrücken 185 bis 231 m). Beide CORS `*`. Quelle der Adressen: Websuche und die Übersicht opendem.info (OpenDTM-DE).
- Code: `dgm.axes` und `dgm.scale` in `wcsUrl` und `wcsTiff` (`src/rwload.js`).
- Nicht offen oder nicht gefunden: Hessen `inspire-hessen.de/raster/dgm1/ows` (403, kein CORS), Sachsen-Anhalt `ST_LVermGeo_DGM1_WCS_OpenData` (403), Thüringen (Fähigkeiten ohne Coverage-Namen), Bayern, Sachsen, Bremen, Schleswig-Holstein, Hamburg (kein WCS gefunden; geprüfte Adressen 404). Dort bleiben die Höhen aus der Welt-Quelle. Der Katalog der GDI-DE war aus der Cloud-Umgebung nicht erreichbar.

## Oberflächenmodell Brandenburg und Berlin (Prompt 261, 28.11.2026)

- Gefunden und eingebaut: `https://isk.geobasis-bb.de/ows/bdom_wcs`, Coverage `bb_bdom` (bDOM, CORS `*`). Deckt Berlin ab wie der Höhendienst `bb_dgm`.
- Gemessen mit `Origin` unserer Seite, je 1 x 1 km: Berlin Alexanderplatz, Berlin-Schmargendorf, Potsdam, Cottbus ohne Lücken; 21 bis 41 % der Zellen liegen mehr als 3 m über dem Gelände.
- Folge: Bäume in Berlin und Brandenburg entstehen wie in NRW aus Oberfläche minus Gelände, ohne OpenStreetMap.
- Ist die Oberfläche nicht abrufbar, lädt der Ort trotzdem; Bäume kommen dann aus OpenStreetMap.
- Offen: Oberflächenmodelle der übrigen Länder (Niedersachsen ohne CORS, Rheinland-Pfalz nicht geprüft).

## OpenStreetMap als Vektorkacheln (Prompt 263, 30.11.2026)

- Anlass: Overpass antwortet beim Nutzer oft nicht. Ohne Antwort gab es außerhalb der Länder mit eigenen Daten weder Wald noch Gebäude.
- Quelle: OpenFreeMap, `https://tiles.openfreemap.org/planet` (Beschreibung mit der Adresse der Kacheln), Schema OpenMapTiles, Stufe 14. Gemessen mit `Origin` unserer Seite: CORS `*`, Kachel Füssen 40 KB in 0,07 s. Fertige Dateien statt Abfragedienst.
- Code: `src/rwvt.js` (Leser für Mapbox Vector Tile, ohne Bibliothek), `vtBuildBld` in `src/rwload.js`.
- Gebäude: Ebene `building`, Höhe `render_height`, sonst 8 m (Schätzung). Klötze mit flachem Dach. Nur wo die Quelle kein amtliches LoD2 hat.
- Wald und Parks: Ebene `landcover` (`class` wood, `subclass` park). Nur wo es kein Oberflächenmodell gibt.
- Einzelne Bäume und Baumreihen stehen nicht in den Kacheln; sie kommen weiter aus Overpass (kleine Abfrage, ein Spiegel, höchstens 6 s).
- Straßen kommen weiter aus Overpass. Die Kacheln enthalten auch Straßen (`transportation`); der Umstieg wäre eine eigene Etappe.
- Lizenz: © OpenStreetMap-Mitwirkende (ODbL); OpenFreeMap; Schema © OpenMapTiles (CC BY). Im Programm unter „Quellen und Lizenzen“.
- Grenzen: Innenhöfe bleiben geschlossen, Gebäude auf einer Kachelgrenze kommen als zwei Hälften. Lichtungen im Wald sind seit Prompt 266 frei (siehe unten).
- Die Farben der Karte bleiben: Grün heißt weiter amtliche Gebäude (LoD2), Gelb Bäume aus OpenStreetMap.

## Nachträge zu den Vektorkacheln (30.11. bis 01.12.2026, Prompt 265 bis 269)

- **Datenstand (Prompt 265):** Jede Beschreibung eines Orts oder einer Kachel trägt `dv` (`RW_DV` in `src/rwload.js`, derzeit 4). Ein alter Stand ohne Gebäude oder ohne Bäume (`rwStale`) lädt von selbst neu. Ohne Netz bleibt der alte Stand.
- **Löcher in Flächen (Prompt 266):** Wald und Parks sind in OpenStreetMap oft Flächen mit Löchern (Seen, Lichtungen). Die Löcher zählen jetzt, in den Vektorkacheln und bei Overpass. Gewässer aus den Kacheln sperren zusätzlich alle Bäume. Gemessen am Alpsee: vorher 191 Bäume im Wasser, nachher 0.
- **Wasser (Prompt 269):** Wo die Quelle kein Basis-DLM hat, kommt die Wasser-Ebene aus den Gewässern der Kacheln (Ebene `water`). Zeitweise trockene Gewässer zählen nicht. Damit gibt es dort Absturz ins Wasser, Boote und keinen Startplatz im See. Datenstand 4: Orte mit OpenFreeMap laden einmal neu.

## Luftbild Thüringen und Hamburg (Prompt 290, 11.12.2026, aus PR #26)

- Gefunden in einer anderen Sitzung (PR #26, Prompt 253, 25.11.2026). Übernommen wurde nur das Luftbild; die Gebäude aus PR #26 sind durch die Vektorkacheln (PR #33) abgedeckt. PR #26 ist geschlossen.
- Thüringen: `https://www.geoproxy.geoportal-th.de/geoproxy/services/DOP`, Ebene `th_dop`, © GDI-Th, CC BY 4.0.
- Hamburg: `https://geodienste.hamburg.de/wms_dop_zeitreihe_belaubt`, Ebene `dop_zeitreihe_belaubt`, Freie und Hansestadt Hamburg, LGV, dl-de/by-2-0. Größtes Bild 4 000 px (`max`).
- Gemessen am 11.12.2026 mit `Origin` unserer Seite, beide CORS `*`, JPEG: Hauptgebiet 1 km (Thüringen 4 096 px, 3,3 MB, 12 s; Hamburg 4 000 px, 2,8 MB, 9 s), Kachel 1 km mit 2 048 px (1 bis 1,1 MB, 4 bis 5 s), Umgebung 10 km mit 2 048 px (1,2 und 1,7 MB, 4 bis 5 s).
- Folge: Beide Länder sind auf der Karte gelb statt grau (Luftbild mit Bäumen aus OpenStreetMap). Höhen kommen weiter aus der Welt-Quelle. Damit hat jedes der 16 Länder mindestens einen eigenen Dienst in der Liste.
- Im Test-Browser von `bladeage.github.io` aus abgerufen: beide Bilder kommen an und lassen sich lesen (1 024 px). Quelle je Punkt in Node geprüft: Erfurt und Jena `th`, Hamburg `hh`. Nicht im Browser geflogen.
