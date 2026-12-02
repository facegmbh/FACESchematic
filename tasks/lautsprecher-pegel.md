# Plan: lautsprecher-pegel

Spec: `SPEC-lautsprecher-pegel.md` · freigegeben von Jean-Luc am 01.12.2026 · Plan freigegeben am 01.12.2026

## Architecture Decisions

- **Rechnung getrennt vom Plan:** `src/speakerSpl.ts` kennt weder Store noch React, nach dem
  Muster von `src/wifiCoverage.ts`. Bildschirm, PDF und Kennzahlen lesen dasselbe Raster.
- **Akustikdaten je Hersteller als JSON**, im Repo (`src/devices/acoustics/audac.json`,
  `bose.json`, `voice-acoustic.json`), nachgeladen per `import()` erst, wenn ein Plan eine
  Pegelkarte zeigt. Zuordnung über Hersteller + Modell (`speakerAcousticsFor`, wie
  `micCoverageSpecFor`), damit `audac-speakers.ts` und `face-library.json` unberührt bleiben.
  Eigene Daten an der Vorlage (`speakerAcoustics`, importiert oder aus dem Datenblatt) gehen vor.
- **Zwei Schnitte, elliptisch gemischt:** der Viewer gibt nur Horizontal- und
  Vertikalschnitt her. Die Mischung steht an einer Stelle (`directivityDb`), damit ein
  späterer voller Ballon nur diese Funktion ersetzt.
- **Kein neues Schema-Feld mit Pflicht:** alles optional, keine Migration.
- **Der Stapel-Export ist ein Werkzeug, kein Teil der App:** `tools/gll-export/` läuft auf
  FACE-CPC-240225, bedient den GLL Viewer per Fenster-Nachrichten in der angemeldeten
  Sitzung und schreibt Tabellen. Ein Node-Skript macht daraus die JSON-Dateien. Die App
  kennt weder GLL noch Viewer.
- **Jede Tabelle wird an ihrer Kopfzeile geprüft** (Modell, Frequenz, Bandbreite), im
  Export wie im Import. Beim Handversuch am 01.12. landete einmal die 1-kHz-Tabelle unter
  dem Namen der 63-Hz-Datei.
- **Karte nur auf der Hörebene, eine Größe zur Zeit** (Breitband A oder ein Oktavband), wie
  die WLAN-Karte ein Band zeigt.

## Task List

### Phase 1: Rechnen (ohne Oberfläche)

- [x] Task 1: `src/speakerSpl.ts` — Pegel eines Lautsprechers und Summe (Tests zuerst)
  - Richtwirkung aus zwei Schnitten (`directivityDb`), `splAtDb` je Band aus Empfindlichkeit,
    Spannung (Abgriff, Impedanz), Abstand im Raum, Neigung und Abstrahlrichtung;
    energetische Summe; Breitband mit A-Bewertung; Datenblatt-Modell (Kegel, −6 dB am Rand).
  - Akzeptanz: Kriterien 1, 2, 3, 4, 6 der Spec als Tests grün.
  - Prüfen: `npx vitest run src/__tests__/speakerSpl.test.ts`, `npx tsc -b`.
  - Dateien: `src/speakerSpl.ts`, `src/__tests__/speakerSpl.test.ts`, `src/types.ts` (nur `SpeakerAcousticSpec`, `SPEAKER_BANDS_HZ`).
- [x] Task 2: Raster, Wandschatten, Kennzahlen
  - `computeSplGrid` (Raster wie `computeHeatmap`), Wand zwischen Lautsprecher und Punkt
    nimmt den Beitrag weg (`segmentsCross` wiederverwenden), `areaStats` für ein Vieleck:
    Min, Max, Mittel, Spanne, Anteil innerhalb ±3 dB.
  - Akzeptanz: Kriterium 7; Kriterium 8 als Zeittest (A1, 2,5 mm, 20 Lautsprecher < 1 s).
  - Prüfen: vitest, `tsc -b`.
  - Dateien: `src/speakerSpl.ts`, Test.
- [x] Task 3: `src/gllViewerImport.ts` — Tabellen des GLL Viewers lesen (Tests zuerst)
  - Polar-, Empfindlichkeits- und Maximalpegel-Tabellen; Dezimalkomma, CRLF, Kopfzeile;
    Zusammenbau zu `SpeakerAcousticSpec`; Meldungen für fehlendes Band, falsches Modell,
    falsche Bandbreite.
  - Prüfdaten: die elf Tabellen der VIRO5 vom 01.12. unter `src/__tests__/fixtures/gll-viewer/viro5/`.
  - Akzeptanz: Kriterium 5.
  - Ergebnis: Der Import liefert Problem-Codes (`wrong-model`, `wrong-bandwidth`, …); den
    deutschen Wortlaut bekommt der Gerätedialog in Task 9 und der Bericht in Task 11.
  - Prüfen: `npx vitest run src/__tests__/gllViewerImport.test.ts`.
  - Dateien: `src/gllViewerImport.ts`, Test, Fixtures.

### Phase 2: Auf dem Plan

- [x] Task 4: Datenmodell, Zuordnung, erste Daten
  - `speakerAcoustics` an Vorlage und Geräteknoten (vererbt wie `speakerLoad`),
    `FloorplanSymbol.speaker`, `FloorplanPage.splMap`, `listeningAreas`; Store-Aktionen;
    `src/speakerAcousticsData.ts` (Lader, `speakerAcousticsFor`); `audac.json` zunächst nur
    mit der VIRO5; `collectSpeakers` (Symbol → Aufstellung, Abgriff aus der Linie, Vorgabe
    der Abstrahlrichtung aus der Bauform); Vorlagenprüfung des Connectors lässt das Feld durch.
  - Akzeptanz: Kriterium 12 (alte Datei öffnet unverändert, Test mit bestehender Fixture);
    `collectSpeakers` liefert für eine VIRO5 an einer 100-V-Linie mit 15 W die richtige Spannung.
  - Prüfen: vitest, `tsc -b`, `npm test` gesamt.
  - Dateien: `src/types.ts`, `src/store.ts`, `src/speakerAcousticsData.ts`, `src/devices/acoustics/audac.json`, Vorlagenprüfung, Tests.
  - Ergebnis: Akustikdaten werden nicht auf das Gerät kopiert, sondern beim Rechnen
    nachgeschlagen (Gerät → Vorlage → Herstellerdatei). Die Aufstellung steht in
    `src/speakerPlacement.ts`. `build-acoustics.ts` ist aus Task 11 vorgezogen. Hörflächen
    haben den Typ, ihre Store-Aktionen kommen mit Task 8. Über den Connector lässt sich ein
    Richtdiagramm nicht eintippen, es bleibt aber bei Änderungen an der Vorlage erhalten.
- [x] Task 5: `FloorplanSplLayer.tsx` — Pegelkarte
  - Canvas nach dem Muster `FloorplanHeatmapLayer.tsx`, 3-dB-Stufen, eigene Ebene mit Auge
    in der rechten Leiste, `hidePlanning` blendet aus, gröberes Raster während des Ziehens.
  - Akzeptanz: VIRO5 auf einem Lautsprecherplan zeigt die Karte; Auge und Ausführungsplan
    nehmen sie weg.
  - Prüfen: Komponententest, Sichtprüfung im Dev-Server (Port 5180 nach HMR neu starten).
  - Dateien: `FloorplanSplLayer.tsx`, Einbindung in die Grundriss-Ansicht, Ebenenleiste, Test.
  - Ergebnis: Keine eigene Zeile in der Ebenenleiste. Ebenen sind die Symbolgruppen; das
    Auge einer Lautsprecher-Ebene nimmt deren Lautsprecher aus der Karte, der Schalter der
    Karte selbst kommt mit Task 6. Die Farbskala hängt am lautesten Pegel der Karte (auf
    3 dB gerundet) und endet 24 dB darunter, sonst füllt die letzte Farbe das ganze Blatt.
    Geprüft im Browser mit vier VIRO5 und einer Wand, ohne Komponententest (Canvas).
- [x] Task 6: Reiter „Planung“ — Aufstellung und Karteneinstellungen
  - Je Lautsprecher: Montagehöhe, Neigung, Abstrahlrichtung; je Plan: Karte an/aus, Größe
    (Breitband A, 500 Hz, 1, 2, 4 kHz), Hörebene, Deckkraft, Raster. Deutsche Texte über `t()`.
  - Akzeptanz: Höhe von 3 m auf 6 m ändert den Pegel unter dem Lautsprecher um −8,5 dB
    (Hörebene 1,2 m: 1,8 m → 4,8 m), sichtbar in der Karte.
  - Prüfen: Komponententest, `npm run i18n:check`, Sichtprüfung.
  - Dateien: Inspektor-Dateien des Grundrisses, `i18n/de/*`, Test.
  - Ergebnis: eigener Abschnitt `FloorplanSplRows.tsx` im Reiter „Planung“. Die Montage-
    Felder gelten für die ausgewählten Lautsprecher, ohne Auswahl für alle des Plans (ein
    Undo-Schritt). Die Farbskala kommt jetzt aus einer Funktion (`splScaleTopDb`), damit
    Karte, Reiter und später Legende dieselben Stufen zeigen. Das Repo hat keine
    React-Komponententests; geprüft sind die reinen Funktionen und der Ablauf im Browser.
- [x] Task 7: Farbschlüssel in Legende und PDF
  - Pegel-Farbschlüssel wie der RSSI-Schlüssel (`showRssiScale`), Karte als Bild im PDF.
  - Akzeptanz: Kriterium 10.
  - Prüfen: PDF-Test nach dem Muster der WLAN-Karte, Sichtprüfung eines Exports.
  - Dateien: Legenden-Komponente, PDF-Export, Test.
  - Ergebnis: `planSplKey` beschreibt die Karte eines Plans einmal (Lautsprecher, Spitze
    der Skala, Zeilen des Schlüssels); Blatt, Reiter, Legende und PDF lesen dort. Der
    Schlüssel heißt „DIREKTSCHALLPEGEL · 2 kHz“ bzw. „· Breitband“ und erscheint, sobald die
    Karte an ist; einen eigenen Schalter in den Legenden-Optionen gibt es nicht. Der Export
    lädt die Herstellerdaten selbst nach. Geprüft an einem PDF mit drei Plänen (Karte,
    Ausführungsplan ohne Karte, nie angezeigter Plan mit Karte); einen PDF-Test hat das
    Repo auch für die WLAN-Karte nicht.

### Checkpoint A (Zwischenstand zeigen, kein Push) — abgelöst durch Checkpoint A2
- [ ] `npm test`, `npx tsc -b`, Build in den Scratchpad grün
- [ ] Jean-Luc sieht die Karte mit vier VIRO5 im Browser und im PDF

### Phase 3: Auswerten und Daten pflegen

- [x] Task 8: Hörflächen, Kennzahlen, Hinweise
  - Hörfläche zeichnen (Rechteck, Vieleck), verschieben, löschen; Kennzahlen je Fläche im
    Reiter „Planung“; Hinweise: über Maximalpegel, Lautsprecher ohne Akustikdaten,
    Datenblatt- statt GLL-Daten.
  - Akzeptanz: Kennzahlen stimmen mit `areaStats` überein; ein Lautsprecher ohne Daten
    wird genannt und fehlt in der Karte.
  - Prüfen: vitest, Sichtprüfung.
  - Dateien: Zeichenwerkzeug, Inspektor, `i18n/de/*`, Tests.
  - Ergebnis: kein eigenes Zeichenwerkzeug. „+ Hinzufügen“ im Reiter legt ein Rechteck um
    die Lautsprecher des Plans; auf dem Blatt wird am Umriss verschoben, an den Ecken
    geformt, Doppelklick auf den Umriss setzt eine Ecke, auf eine Ecke entfernt sie (so wird
    aus dem Rechteck ein Vieleck). Nur Umriss und Ecken nehmen die Maus, nie die Fläche.
    Kennzahlen kommen aus einem eigenen Raster je Fläche (rund 2500 Punkte), unabhängig vom
    Regler „Detail“. Hinweis „über Maximalpegel“ ist als „über der Dauerbelastbarkeit
    betrieben“ umgesetzt: mit Abgriff oder Nennleistung als Antrieb ist das der einzige
    Fall, in dem die Karte mehr zeigt, als der Lautsprecher hält. Umriss und Name stehen
    auch im PDF.
- [x] Task 9: Gerätedialog — Akustikdaten
  - „Akustikdaten importieren…“ (mehrere Textdateien, Ergebnis mit Liste des Fehlenden),
    Eingabe nach Datenblatt (Empfindlichkeit, Winkel), Anzeige der Herkunft, Entfernen.
    Speichert an der Vorlage, also auch zentral in Odoo.
  - Akzeptanz: Import der VIRO5-Tabellen im Dialog ergibt dieselben Zahlen wie `audac.json`.
  - Prüfen: Komponententest, Sichtprüfung.
  - Dateien: Gerätedialog, `i18n/de/*`, Test.
  - Ergebnis: Abschnitt `DeviceAcousticsFields.tsx` im Gerätedialog, für Lautsprecher und
    Subwoofer. Zeigt die Herkunft (eigene Daten, Vorlage oder Herstellerdatei), importiert
    die Tabellen gegen das Modell des Geräts und nennt je Datei den Grund einer Ablehnung
    in Worten (die Meldungen zu den Codes aus Task 3). Datenblatt: Empfindlichkeit und
    Winkel. Auf dem Gerät landen nur eigene Daten; was der Dialog nur aus der Vorlage zeigt,
    bleibt bei der Vorlage. „Als Vorlage speichern“ nimmt die Daten mit, also auch nach Odoo.

### Phase 3b: Simulationsplan (Nachtrag 01.12., freigegeben; vor Phase 4 und vor dem ersten Push)

- [x] Task S1: Datenmodell und Auflösung
  - `FloorplanPage.simulationOf`, eigene Felder (Ansicht, Schnittlinie, Raumhöhe);
    `resolveSimulationPage(page, pages)`; Store: `addSimulationPage`, Mitlöschen mit dem
    Grundriss, Umleiten von Drehung und Montage auf das Symbol des Grundrisses.
  - Akzeptanz: Kriterien 13, 14 (Store-Teil), 18 als Tests.
  - Prüfen: vitest, `tsc -b`.
  - Dateien: `src/types.ts`, `src/simulationPlan.ts`, `src/store.ts`, Tests.
- [x] Task S2: Reiter, Anlegen, Darstellung
  - Knopf im Grundriss, eigener Reiter mit Kennzeichen; der Simulationsplan zeichnet
    Unterlage, Wände und Lautsprecher des Grundrisses, Positionen fest, Werkzeuge auf das
    Nötige beschränkt. Karte, Hörflächen und Farbschlüssel ziehen aus dem Grundriss um.
  - Akzeptanz: Kriterium 15 am Bildschirm; im Grundriss nur noch der Knopf.
  - Prüfen: Browser-Probe (anlegen, im Grundriss verschieben, Simulationsplan folgt).
  - Dateien: `PageTabs.tsx`, `FloorplanPage.tsx`, `FloorplanRenderer.tsx`, `FloorplanSplRows.tsx`, `i18n/de/*`.
- [x] Task S3: Ausrichtung im Simulationsplan
  - Achspfeil je Lautsprecher; Drehen per Griff, R und Feld; Höhe, Neigung, Richtung im
    Reiter — alles schreibt auf den Grundriss, je Eingabe ein Undo-Schritt.
  - Akzeptanz: Kriterium 14 am Bildschirm.
  - Prüfen: Browser-Probe.
  - Dateien: Renderer, `FloorplanSplRows.tsx`, Test.
- [x] Task S4: Schnitt rechnen (Tests zuerst)
  - `computeSplSection(speakers, line, heights, …)`; Wandkreuzungen entlang der Schnittlinie.
  - Akzeptanz: Kriterium 16; Zeittest wie Kriterium 8.
  - Prüfen: vitest.
  - Dateien: `src/speakerSpl.ts`, Test.
- [x] Task S5: Seitenschnitt-Ansicht
  - Umschalter Draufsicht / Seitenschnitt; Schnittlinie in der Draufsicht setzen und
    ziehen; Schnitt mit Boden, Decke, Hörebene, Lautsprechern, Wänden, Farbfläche;
    Neigung und Höhe im Schnitt ziehen.
  - Akzeptanz: Kriterium 17.
  - Prüfen: Browser-Probe.
  - Dateien: `FloorplanSectionView.tsx`, Renderer, Reiter, `i18n/de/*`.
- [x] Task S6: PDF und Legende des Simulationsplans
  - Export beider Ansichten als zwei Blätter (Draufsicht, Seitenschnitt); Grundriss druckt ohne Karte.
  - Akzeptanz: Kriterium 15 am PDF.
  - Prüfen: exportiertes PDF mit Grundriss und Simulationsplan.
  - Dateien: `floorplanPdf.ts`, `floorplanExport.ts`.

### Checkpoint A2 (Freigabe durch Jean-Luc, dann erster Push auf master)
- [ ] `npm test`, `npx tsc -b`, Build, `npm run i18n:check` grün
- [ ] Jean-Luc sieht Simulationsplan mit Draufsicht und Seitenschnitt im Browser
- [x] Neuigkeiten-Eintrag auf den Simulationsplan umgeschrieben

### Phase 4: Herstellerdaten

- [x] Task 10: `tools/gll-export/` — Stapel-Export auf FACE-CPC-240225
  - Ausgangspunkt: die Handskripte vom 01.12. in `C:\Users\jean-luc.doijen\gll`
    (Menü über MSAA, Dialoge über Fenster-Nachrichten, Start über geplante Aufgabe).
  - Ein Lauf je GLL: öffnen, Ballon 5° / 10 m / ohne Luftdämpfung / AES2 Breitband, neun
    Polartabellen, Empfindlichkeit, Maximalpegel; jede Datei an der Kopfzeile prüfen, bei
    Abweichung wiederholen; offene Dialoge abräumen; Viewer am Ende schließen; Protokoll je GLL.
  - Akzeptanz: Kriterium 11, erster Teil (fünf Audac-GLLs hintereinander, keine offenen Dialoge).
  - Prüfen: Lauf auf dem Rechner, Protokoll, Stichprobe von Hand im Viewer.
  - Dateien: `tools/gll-export/*.ps1`, `tools/gll-export/README.md`.
- [x] Task 11: Audac — GLLs holen, exportieren, `audac.json` erzeugen
  - GLL-Dateien von audac.eu je Modell der Bibliothek; `tools/gll-export/build-acoustics.mjs`
    liest die Tabellen mit `gllViewerImport` und schreibt die JSON-Datei; Bericht je Modell.
  - Akzeptanz: Bericht nennt für jedes Audac-Modell in `audac-speakers.ts` den Stand; ein
    Test prüft, dass jeder Eintrag der JSON-Datei zu einem Modell der Bibliothek passt.
  - Prüfen: vitest, Bericht durchsehen.
  - Dateien: `build-acoustics.mjs`, `src/devices/acoustics/audac.json`, Test.
- [x] Task 12: Bose Professional und Voice-Acoustic
  - GLLs von den Herstellerseiten, Zuordnung zu den 46 und 35 Einträgen in
    `face-library.json`; bei GLLs mit mehreren Konfigurationen (Arrays) die einzelne Box in
    der Grundkonfiguration; Subwoofer und reine Array-Elemente ohne sinnvolle Einzeldaten
    kommen in den Bericht statt in die Daten.
  - Akzeptanz: Kriterium 11, zweiter Teil (Bericht für alle drei Hersteller).
  - Prüfen: Bericht, Stichprobe je Hersteller gegen den Viewer.
  - Dateien: `src/devices/acoustics/bose.json`, `voice-acoustic.json`, Zuordnung, Test.

### Checkpoint B (Vergleich mit EASE Focus, kein Push)
- [x] Vergleich mit der AFMG-Rechnung im GLL Viewer, sieben Lautsprecher, 32 Richtungen: `tools/gll-export/VERGLEICH.md`
- [x] Szene in EASE Focus 3 (01.12.): Geometrie und Summe stimmen (0,1–0,2 dB bei 250 Hz und 1 kHz). Offen als
  Entscheidung: Focus verteilt die Spannung auf zehn Oktaven, unser Breitbandwert liegt 1,6–2,6 dB höher; Luftdämpfung
  fehlt. Zahlen in `tools/gll-export/VERGLEICH.md`.
- [ ] Jean-Luc sieht den Bericht der drei Hersteller durch

### Phase 5: Abschluss

- [ ] Task 13: Ende-zu-Ende, Handbuch, Neuigkeiten
  - `e2e/floorplan-spl.spec.ts` (im Worktree, Playwright aus dem Scratchpad): Lautsprecher
    setzen → Karte → Hörfläche → Kennzahlen → Ausführungsplan ohne Karte.
  - [x] Handbuch de/en mit den Grenzen (nur Direktschall, zwei Schnitte, Übertragerverlust),
    Eintrag in `src/releaseNotes.ts`. (E2E: `e2e/floorplan-spl.spec.ts`, 02.12.2026.)
  - Dateien: `e2e/floorplan-spl.spec.ts`, `docs/src/pages-de/Floorplans.tsx`, `docs/src/pages/Floorplans.tsx`, `src/releaseNotes.ts`.

- [x] **Task 14: Rest der Focus-Liste** (02.12.2026) — Messpunkte mit Bandpegeln, ansteigende
  Hörflächen, Temperatur und Feuchte. Spec-Nachtrag „Messpunkte, ansteigende Hörflächen, Luft".
  - Verify: `npx vitest run src/__tests__/speakerSpl.test.ts src/__tests__/speakerSplStore.test.ts src/__tests__/speakerPlacement.test.ts`, Browser-Probe.

- [x] **Task 15: Decke und Raummoden, STI, Verteilen, Bericht** (02.12.2026) — Spec-Nachtrag (3).
  - Verify: `npx vitest run src/__tests__/roomModes.test.ts src/__tests__/speechIntelligibility.test.ts src/__tests__/speakerLayout.test.ts src/__tests__/simulationReport.test.ts src/__tests__/speakerSpl.test.ts`, Browser-Probe `scratchpad/sim-new.mjs`.

### Checkpoint C (Freigabe durch Jean-Luc, dann Push auf master)
- [ ] `npm test`, `npx tsc -b`, `npm run build`, `npm run i18n:check` grün
- [ ] Abnahme an einem echten Projekt mit Deckenlautsprechern

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Viewer-Fernbedienung läuft aus dem Takt, falsche Tabelle unter richtigem Namen | Hoch | Prüfung jeder Datei an der Kopfzeile, Wiederholung, Abräumen offener Dialoge (Task 10) |
| Export braucht die angemeldete Sitzung an FACE-CPC-240225 | Mittel | Lauf ohne Tastatur und Fokus; Protokoll je GLL, Wiederaufnahme dort, wo es abbrach |
| GLLs mit Arrays oder mehreren Eingängen passen nicht zu „ein Lautsprecher“ | Mittel | Einzelbox in Grundkonfiguration, sonst Bericht statt Daten (Task 12) |
| Modellnamen in GLL und Bibliothek weichen ab | Mittel | Zuordnungstabelle je Hersteller, Test auf verwaiste Einträge |
| Mischung aus zwei Schnitten weicht bei Hörnern und Säulen vom Ballon ab | Mittel | Vergleich mit EASE Focus (Checkpoint B) auch mit einer Box, nicht nur der VIRO5; Grenze im Handbuch |
| Empfindlichkeit der GLL gilt für den Niederohm-Eingang, 100-V-Betrieb hat Übertragerverlust | Niedrig | Im Handbuch genannt; wenn der Vergleich es zeigt, fester Abzug je Modell |
| Karte ohne Nachhall wird als Raumpegel gelesen | Mittel | Farbschlüssel und Handbuch sagen „Direktschall“ |
| JSON der drei Hersteller bläht das Bundle auf | Niedrig | Nachladen per `import()` je Hersteller, erst mit sichtbarer Karte |
| Parallele Sitzungen im selben Checkout | Mittel | Eigener Plan in dieser Datei statt in `tasks/plan.md`; nur eigene Dateien stagen |
| Rechenzeit bei vielen Lautsprechern und feinem Raster | Mittel | Zeittest in Task 2; grobes Raster beim Ziehen |

## Open Questions

Keine.
