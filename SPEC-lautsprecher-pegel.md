# Spec: lautsprecher-pegel

Stand: 2026-12-01 · freigegeben von Jean-Luc am 01.12.2026 · Plan: `tasks/lautsprecher-pegel.md` · eigenständiges Modul (nicht in
`CAPABILITY-MAP.md`, wie `mikrofon-abdeckung` und `projektion`) · Grundlage: Wunsch von
Jean-Luc am 01.12. („sowas wie EASE Focus bei uns einbauen“), Machbarkeit am selben Tag an
der Audac VIRO5 geprüft.

## Objective

Ein Lautsprecherplan zeigt, wie laut es wo wird: eine Pegelkarte des Direktschalls auf der
Hörebene, gerechnet aus den Richtdaten des Herstellers, der Montagehöhe und dem gewählten
Abgriff. Damit beantwortet der Planer am Grundriss, was er heute in EASE Focus oder aus dem
Bauch entscheidet: Raster, Anzahl, Abgriff, Ausrichtung.

Nutzer: Planer bei FACE; der Kunde bekommt die Karte als Blatt im PDF.

Die Richtdaten stammen aus den GLL-Dateien der Hersteller. Schematic liest keine GLL. Die
Daten kommen als Texttabellen aus dem kostenlosen EASE GLL Viewer (AFMG), der sie über
„File → Send Table To → File“ ausgibt, und liegen danach als Akustikdaten am Gerät.

### Was gebaut wird

1. **Akustikdaten am Lautsprecher** (`speakerAcoustics` an der Gerätevorlage, vererbt wie
   `speakerLoad`):
   - Empfindlichkeit je Oktavband 63 Hz – 16 kHz (dB bei 2,83 V, 1 m);
   - Richtwirkung je Oktavband: Horizontal- und Vertikalschnitt, 72 Werte in 5°-Schritten;
   - Maximalpegel je Oktavband (wenn vorhanden);
   - Herkunft: GLL-Dateiname, Viewer-Version, Datum, Rechenparameter.
   **Ohne GLL-Daten** reicht das Datenblatt: Empfindlichkeit (eine Zahl) und Nennabstrahlwinkel
   (Kegel, −6 dB am Rand). Daraus entsteht dieselbe Struktur, als „Datenblatt“ gekennzeichnet.
2. **Import der Viewer-Tabellen**: im Gerätedialog „Akustikdaten importieren…“ — die
   Textdateien eines Lautsprechers auswählen (Polar je Band, Empfindlichkeit, Maximalpegel).
   Der Import prüft jede Datei an ihrer Kopfzeile (Modell, Frequenz, Bandbreite), nicht am
   Dateinamen, und sagt, was fehlt. Jeder Schnitt wird auf 0 dB in der Achse gesetzt: der
   Viewer normiert jeden Schnitt auf sein eigenes Maximum (VIRO5 bei 63 Hz: horizontal
   −3,6 dB, vertikal −1,7 dB für denselben Punkt), die Empfindlichkeit gilt aber für die Achse.
3. **Stapel-Export** (`tools/gll-export/`, PowerShell, Windows): bedient den GLL Viewer für
   eine Liste von GLL-Dateien und legt je Lautsprecher die Tabellen ab. Arbeitet ohne
   Tastatur und Fokus, prüft jede Ausgabe an der Kopfzeile und räumt offene Dialoge ab.
   Daraus erzeugt ein Skript die Akustikdaten je Hersteller (`src/devices/acoustics/*.json`)
   für Audac, Bose Professional und Voice-Acoustic. Die App lädt sie erst, wenn eine
   Pegelkarte im Spiel ist.
4. **Aufstellung am Symbol**: Montagehöhe, Neigung und Abstrahlrichtung je Lautsprecher im
   Reiter „Planung“. Vorgabe aus der Bauform: Decken- und Pendellautsprecher strahlen nach
   unten, Boxen waagerecht in Richtung des Symbols. Der Abgriff kommt vom Gerät (`tapW`,
   bestehende Lastberechnung); ohne Übertrager zählt die eingetragene Leistung.
5. **Pegelkarte** auf Lautsprecherplänen (eigene Ebene, Auge blendet auch im PDF aus,
   `hidePlanning` nimmt sie vom Ausführungsplan):
   - Hörebene 1,2 m (sitzend) oder 1,7 m (stehend), je Plan einstellbar;
   - Anzeige: Breitband A-bewertet oder ein Oktavband (500 Hz, 1, 2, 4 kHz);
   - Farbstufen in 3 dB, Farbschlüssel in Legende und PDF;
   - Wände schatten ab: ein Punkt hinter einer Wand bekommt von diesem Lautsprecher nichts.
6. **Hörflächen und Kennzahlen**: eine oder mehrere Flächen auf dem Plan (Rechteck oder
   Vieleck). Je Fläche im Reiter „Planung“: Minimum, Maximum, Mittel, Spanne (Max − Min) und
   Anteil der Fläche innerhalb ±3 dB um das Mittel. Ohne Hörfläche gibt es die Karte, aber
   keine Kennzahlen.
7. **Hinweise**: Pegel über dem Maximalpegel des Lautsprechers; Lautsprecher ohne
   Akustikdaten (zählt nicht mit, wird genannt); Datenblatt- statt GLL-Daten.
8. **Neuigkeiten und Handbuch**: Eintrag in `src/releaseNotes.ts`, Abschnitt im Handbuch
   (`docs/src/pages-de/Floorplans.tsx`, `docs/src/pages/Floorplans.tsx`).

### Nicht Teil dieses Moduls

- GLL-Dateien lesen, entschlüsseln oder die AFMG-Programme zerlegen.
- Nachhall, Raumakustik, STI. Die Karte zeigt nur Direktschall, wie EASE Focus.
- Phasenrichtige Summation, Line-Array-Mechanik, Subwoofer-Arrays.
- Der volle 3D-Ballon: der Viewer gibt nur die beiden Schnitte her.
- Schnittansicht des Schallfelds.
- Pegelkarte über den Odoo-Connector für Claude (→ Open Questions).

## Rechenmodell

Pegel eines Lautsprechers an einem Punkt der Hörebene, je Oktavband `b`:

```
Lp_b = S_b + 20·log10(U / 2,83 V) − 20·log10(r / 1 m) + D_b(θ, φ)
```

- `S_b` Empfindlichkeit im Band; `U = √(P · Z)` aus Abgriffleistung `P` und Nennimpedanz `Z`
  (ohne `Z`: 8 Ω). Die Einfügedämpfung des Übertragers (typisch um 1 dB) ist nicht enthalten.
- `r` Abstand im Raum: Grundrissabstand über den Maßstab und Höhenunterschied
  Montagehöhe − Hörebene.
- `D_b(θ, φ)` Richtwirkung: `θ` Winkel zur Achse, `φ` Drehung um die Achse. Zwischen den
  Schnitten wird elliptisch gemischt: `D = H(θ)·cos²φ + V(θ)·sin²φ` (in dB), mit der Seite des
  Schnitts, auf der der Punkt liegt; zwischen den 5°-Stützstellen linear.
- Mehrere Lautsprecher: energetische Summe je Band (`10·log10 Σ 10^(Lp/10)`).
- Breitband: gleiche Leistung je Oktavband über die vorhandenen Bänder (Rosa Rauschen),
  A-Bewertung je Band, energetische Summe.
- Wand zwischen Lautsprecher und Punkt (Strahlprüfung wie `wallLossAlongDb`): Beitrag entfällt.

Grenzen, die im Handbuch stehen: kein Nachhall (im echten Raum ist es abseits der Achse
lauter und gleichmäßiger), Mischung aus zwei Schnitten statt Ballon, Übertragerverlust.

## Datenmodell

```ts
/** Octave bands the acoustic data is kept in, Hz. */
export const SPEAKER_BANDS_HZ = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export interface SpeakerAcousticSpec {
  /** dB SPL at 2.83 V, 1 m, per band of SPEAKER_BANDS_HZ. */
  sensitivityDb: number[];
  /** Attenuation in dB against the axis, per band: 72 values, 0°…355° in 5° steps. */
  polarH: number[][];
  polarV: number[][];
  /** dB SPL at 1 m per band at rated input. Undefined = not stated. */
  maxSplDb?: number[];
  /** "gll" = exported from the manufacturer's GLL; "datasheet" = built from a sensitivity
   *  figure and a nominal coverage angle. */
  source: "gll" | "datasheet";
  /** Where the figures come from, shown in the device dialog. */
  origin?: { file?: string; viewer?: string; date?: string; note?: string };
}
```

- `DeviceTemplate.speakerAcoustics?` und, vererbt, am Geräteknoten (wie `speakerLoad`).
- `FloorplanSymbol.speaker?: { mountHeightM?: number; tiltDeg?: number; aim?: "down" | "horizontal" }`.
- `FloorplanPage.splMap?: { visible, quantity: "A" | 500 | 1000 | 2000 | 4000, earHeightM,
  opacity, gridMm }` und `FloorplanPage.listeningAreas?: { id, points: Vec2[] }[]`.
- Alles optional: bestehende Dateien brauchen keine Migration.
- Die Vorlagenprüfung des Connectors (`templateValidation`) lässt `speakerAcoustics` durch.

## Tech Stack

React + TypeScript + Vite (bestehend), Rechnung als reine Funktionen ohne neue Abhängigkeit.
Stapel-Export: Windows PowerShell 5.1 und der EASE GLL Viewer 1.1.61.260 (.NET 3.5), nur auf
dem Windows-Rechner, nicht Teil der App.

## Commands

```
Tests:        npx vitest run src/__tests__/speakerSpl.test.ts src/__tests__/gllViewerImport.test.ts
Alle Tests:   npm test
Typprüfung:   npx tsc -b            (statt eslint, das läuft > 7 min)
Dev:          npm run dev
Build:        npm run build -- --outDir <Scratchpad>   (OneDrive zerlegt lokale dist)
E2E:          im Worktree, Playwright aus dem Scratchpad (siehe e2e/floorplan-wifi.spec.ts)
Stapel-Export (Windows): powershell -File tools\gll-export\export.ps1 -List speakers.csv -Out out
```

## Project Structure

```
src/speakerSpl.ts                      → Rechenmodell (Pegel, Richtwirkung, Summe, Raster, Kennzahlen)
src/gllViewerImport.ts                 → Tabellen des GLL Viewers lesen und prüfen
src/devices/acoustics/<hersteller>.json → erzeugte Akustikdaten (Audac, Bose Professional, Voice-Acoustic)
src/speakerAcousticsData.ts            → Lader und Zuordnung Modell → Akustikdaten
src/components/FloorplanSplLayer.tsx   → Pegelkarte (nach dem Muster FloorplanHeatmapLayer.tsx)
src/components/…                       → Reiter „Planung“, Gerätedialog, Legende (bestehende Dateien)
src/__tests__/speakerSpl.test.ts, gllViewerImport.test.ts
src/__tests__/fixtures/gll-viewer/     → Tabellen der VIRO5 als Prüfdaten
e2e/floorplan-spl.spec.ts
tools/gll-export/                      → PowerShell-Skripte und Anleitung
```

## Code Style

Wie `src/wifiCoverage.ts`: reine Funktionen, Einheiten im Namen, Kommentar sagt das Warum.

```ts
/** Level in dB SPL of one loudspeaker at a point of the listening plane, for one band.
 *  Direct sound only: no room, no reflections. */
export function splAtDb(
  speaker: SpeakerPlacement,
  pointMm: Vec2,
  band: number,
  opts: { mmPerMetre: number; earHeightM: number; walls: readonly WallSegment[] },
): number {
  // …
}
```

## Testing Strategy

- **Vitest, Test zuerst** für `speakerSpl.ts` und `gllViewerImport.ts`.
- **Playwright** für Karte, Kennzahlen und PDF-Ausblendung.
- **Vergleich mit EASE Focus** einmalig von Hand (siehe Success Criteria 9).

## Boundaries

- **Always:** Test vor Code; `tsc -b` und `npm test` vor jedem Commit; nur eigene Hunks
  stagen; Eintrag in den Neuigkeiten; Zahlen nur aus Viewer-Export oder Datenblatt, nichts
  schätzen.
- **Ask first:** Push auf `master` (geht ungeprüft live); neue Abhängigkeiten; Änderungen am
  Odoo-Modul; Herstellerdaten für weitere Marken als Audac, Bose Professional und
  Voice-Acoustic; Viewer auf einem anderen Rechner einrichten.
- **Never:** GLL-Dateien oder den GLL Viewer ins Repo oder in den Build; GLL-Binärdaten
  lesen oder AFMG-Programme dekompilieren; AFMG-DLLs direkt aufrufen; Pegel ohne Datenquelle
  anzeigen.

## Success Criteria

1. Auf der Achse in 1 m Abstand bei 2,83 V ergibt die Rechnung die Empfindlichkeit des
   Bands (±0,05 dB); doppelter Abstand −6,0 dB.
2. Zwei gleiche Lautsprecher im gleichen Abstand: +3,0 dB gegenüber einem.
3. VIRO5, 1 kHz, 80° neben der Achse: −6,0 dB gegenüber der Achse (Wert aus dem Export).
4. Abgriff 15 W statt 60 W: −6,0 dB.
5. Der Import liest die neun Polartabellen, Empfindlichkeit und Maximalpegel der VIRO5
   vollständig (Dezimalkomma, CRLF, 72 Zeilen je Band) und lehnt eine Datei mit falscher
   Frequenz oder falschem Modell mit einer verständlichen Meldung ab.
6. Datenblatt-Modell: Empfindlichkeit 90 dB, 90° Kegel → auf der Achse 90 dB in 1 m, bei
   45° neben der Achse −6 dB.
7. Ein Punkt hinter einer Wand bekommt vom Lautsprecher davor keinen Beitrag.
8. A1-Blatt, Raster 2,5 mm, 20 Lautsprecher: Karte in unter 1 s neu gerechnet; Ziehen eines
   Lautsprechers bleibt flüssig (gröberes Raster während des Ziehens).
9. Vergleichsraum (10 × 8 m, Decke 3 m, vier VIRO5 im Raster, 1 kHz, Hörebene 1,2 m): an
   fünf Punkten höchstens 1,5 dB Abweichung zu EASE Focus.
10. Auge und `hidePlanning` nehmen Karte und Farbschlüssel aus Bildschirm, Blatt und PDF.
11. Der Stapel-Export liefert für fünf Audac-GLLs hintereinander vollständige, an der
    Kopfzeile geprüfte Tabellen und hinterlässt keine offenen Dialoge. Für Audac, Bose
    Professional und Voice-Acoustic nennt ein Bericht je Bibliotheksmodell: Daten vorhanden,
    keine GLL gefunden oder Export gescheitert.
12. Bestehende Projektdateien öffnen unverändert; ohne Akustikdaten sieht ein Plan aus wie heute.

## Reihenfolge (Vorschlag für den Plan)

1. Rechenmodell + Tests (Kriterien 1–4, 6, 7).
2. Import + Prüfdaten VIRO5 (Kriterium 5).
3. Datenmodell, Aufstellung am Symbol, Pegelkarte, Farbschlüssel (Kriterien 8, 10, 12).
   **Checkpoint: Karte mit VIRO5 im Browser ansehen.**
4. Hörflächen, Kennzahlen, Hinweise.
5. Stapel-Export, Audac-Daten erzeugen (Kriterium 11). **Checkpoint: Vergleich mit EASE Focus (9).**
6. Handbuch, Neuigkeiten.

## Nachtrag 01.12.2026: Simulationsplan — freigegeben von Jean-Luc am 01.12.2026

Vorgabe von Jean-Luc nach Task 9: „Die ganze Darstellung sollte in einem eigenen Plan sein,
der aus dem Grundriss kommt mit den Positionen und sich synced“ — Name **Simulationsplan**,
mit **Draufsicht und Seitenschnitt zum Umschalten**, und die **Ausrichtung** der Lautsprecher
muss dort einstellbar sein. Das kommt vor dem Stapel-Export (Tasks 10–12) und vor dem ersten Push.

Dieser Nachtrag ersetzt in „Was gebaut wird“ die Punkte 4–6, soweit sie die Karte auf den
Lautsprecherplan selbst legen. Rechnung, Akustikdaten, Import und Gerätedialog bleiben.

### Was der Simulationsplan ist

Ein eigener Plan (eigener Reiter), der zu genau einem Grundriss gehört. Er hat nichts
Eigenes vom Gebäude: Blattformat, Maßstab, Unterlage, Wände und die Lautsprecher mit ihren
Positionen liest er bei jedem Zeichnen aus dem Grundriss. Was sich dort ändert, ist hier
sofort geändert; es gibt keine Kopie, die auseinanderlaufen kann.

- **Anlegen:** im Grundriss, Reiter „Planung“ → „Simulationsplan anlegen“ (öffnet ihn);
  besteht einer, heißt der Knopf „Simulationsplan öffnen“. Ein Grundriss darf mehrere haben
  (sitzend und stehend, 1 kHz und 4 kHz).
- **Zeigt:** Unterlage und Wände des Grundrisses, alle seine Lautsprecher — unabhängig
  davon, welche Ebenen im Grundriss gerade ausgeblendet sind — sonst keine Symbole.
- **Eigenes:** Name, Karteneinstellungen (Größe, Hörebene, Deckkraft, Raster), Hörflächen,
  Schnittlinie und Raumhöhe, gewählte Ansicht, Lage von Legende und Plankopf.
- **Der Grundriss wird frei:** Karte, Hörflächen und Farbschlüssel gibt es nur noch im
  Simulationsplan. Der Abschnitt „Pegelkarte Lautsprecher“ im Grundriss schrumpft auf den
  Knopf. (Nichts davon war live; es braucht keine Migration.)
- **Grundriss gelöscht:** seine Simulationspläne gehen nach Rückfrage mit. Grundriss
  dupliziert: die Kopie hat zunächst keinen.

### Was man im Simulationsplan ändert

- **Positionen nicht.** Ein Lautsprecher wird im Grundriss verschoben; im Simulationsplan
  ist er fest (sonst verschiebt eine Simulation unbemerkt die Montagepunkte des Elektrikers).
- **Ausrichtung ja:** Drehung (Griff am Symbol, Taste R, Feld), Neigung, Montagehöhe,
  Abstrahlrichtung. Das sind Eigenschaften des Lautsprechers; sie werden am Symbol des
  Grundrisses gespeichert, die Drehung dreht also auch dort das Symbol.
- Jeder Lautsprecher zeigt seine Achse als Pfeil, damit die Ausrichtung ablesbar ist.

### Zwei Ansichten, umschaltbar

- **Draufsicht:** die Pegelkarte auf der Hörebene, wie in Tasks 5–8 gebaut, mit Hörflächen
  und Kennzahlen.
- **Seitenschnitt:** der Pegel in einer senkrechten Ebene. Die Schnittlinie setzt man in der
  Draufsicht (zwei Punkte; Vorgabe: durch den ausgewählten Lautsprecher in seine
  Abstrahlrichtung, sonst längs durch die Mitte der Lautsprecher). Der Schnitt zeigt Boden,
  Decke (Raumhöhe als Eingabe), die Hörebene als Linie, die Lautsprecher in ihrer Höhe mit
  Achse und den Pegel als Farbfläche auf derselben Skala wie die Draufsicht. Wände, die die
  Schnittlinie kreuzt, stehen als senkrechte Linien und schatten ab. Alle Lautsprecher
  tragen bei, auch die neben der Schnittebene; diese sind blass gezeichnet.
- **Ausrichten im Schnitt:** an der Achse eines Lautsprechers ziehen stellt die Neigung, am
  Lautsprecher senkrecht ziehen die Montagehöhe.
- **PDF:** druckt beide Ansichten, Draufsicht und Seitenschnitt, als zwei Blätter.

### Technik

- Ein Simulationsplan ist eine Grundriss-Seite mit `simulationOf: <Grundriss-ID>`. Vor dem
  Zeichnen und Exportieren wird er aufgelöst (`resolveSimulationPage`): Gebäude und
  Lautsprecher vom Grundriss, der Rest von ihm selbst. Damit arbeiten Blatt, Reiter,
  Legende und PDF unverändert auf einer gewöhnlichen Grundriss-Seite.
- Änderungen an Lautsprechern (Drehung, Montage) leitet der Store auf den Grundriss um.
- Stücklisten, Linien-Tabellen und Berichte zählen die Symbole eines Simulationsplans nicht
  noch einmal: gespeichert trägt er keine.
- Schnitt: `computeSplSection` neben `computeSplGrid`, dieselbe Rechnung in einer
  senkrechten statt der waagerechten Ebene.

### Success Criteria (zusätzlich)

13. Einen Lautsprecher im Grundriss verschieben, drehen oder löschen: der Simulationsplan
    zeigt es ohne weiteres Zutun, auch nach Speichern und Laden.
14. Im Simulationsplan lässt sich kein Lautsprecher verschieben; Drehung, Neigung und Höhe
    dort geändert stehen danach am Symbol des Grundrisses (ein Undo-Schritt).
15. Der Grundriss druckt ohne Karte, Hörflächen und Farbschlüssel; der Simulationsplan mit.
16. Seitenschnitt: Punkt senkrecht unter einem Deckenlautsprecher auf der Hörebene hat im
    Schnitt denselben Pegel wie in der Draufsicht (±0,1 dB).
17. Umschalten zwischen Draufsicht und Seitenschnitt ändert weder Skala noch Lautsprecher.
18. Geräteliste und Linientabelle des Projekts ändern sich durch einen Simulationsplan nicht.

### Nachtrag zum Nachtrag (Jean-Luc, 01.12.2026 abends)

- **Verschieben im Simulationsplan ist erlaubt** („In der Simulation will ich Lautsprecher
  trotzdem schieben und drehen können“). Das löst „Positionen nicht“ und Kriterium 14 ab:
  Position, Drehung und Montage werden vom Simulationsplan aus am Symbol des Grundrisses
  geändert. Nummer, Linie und Ebene bleiben Sache des Grundrisses.
- **Snapshots:** Der Simulationsplan speichert Aufstellungen (Ort, Richtung, Montage aller
  Lautsprecher) mit Namen. Ein Klick stellt die Lautsprecher wieder so, auch im Grundriss,
  als ein Undo-Schritt. Lautsprecher, die ein Snapshot nicht kennt, lässt er stehen.
- **Lautsprecher werden großzügig erkannt:** Gerätetyp oder Lastdaten, Ebene mit
  Lautsprecher-Vorlage, Nummerierung je Linie, vorhandene Akustikdaten, zuletzt der Name.
- **Eigene rechte Leiste** für den Simulationsplan und ein „+ Hinzufügen“ mit Namensliste
  in der Reiterleiste.

## Entscheidungen (Jean-Luc, 01.12.2026)

1. **Nutzung nur intern bei FACE.** Die exportierten Tabellen gehen ins Repo, eine Anfrage
   bei AFMG oder den Herstellern entfällt. Sollte Schematic je an Dritte gehen, ist das neu
   zu klären.
2. **Breitband:** Rosa Rauschen mit A-Bewertung ist die Vorgabe; Oktavbänder wählbar.
3. **Wände** schatten ganz ab.
4. **Hörflächen** werden von Hand gezeichnet.
5. **Export-Rechner** bleibt FACE-CPC-240225.
6. **Hersteller:** Audac, Bose Professional und Voice-Acoustic.
7. Claude über den Connector: nicht Teil dieses Moduls.
8. **Subwoofer gehören dazu** (Jean-Luc, 01.12.: „Warum Subwoofer nicht“). Ihre Daten gehen in
   die Herstellerdateien, und die Karte lässt sich je Oktavband ab 63 Hz anzeigen. Mehrere
   Subs summieren energetisch; ein Bass-Array mit Phasenlage rechnet die Karte nicht.

## Open Questions

Keine. (01.12.: Positionen im Simulationsplan fest; PDF mit beiden Ansichten.)

## Nachtrag 01.12.2026: Angleichung an EASE Focus, Luftdämpfung, Summe mit Phase

Nach dem Vergleich mit einer Szene in EASE Focus 3 (`tools/gll-export/VERGLEICH.md`) von
Jean-Luc freigegeben („Ja alles machen"):

- **Signal wie in Focus.** Rosa Rauschen mit der Lautsprecherspannung über zehn Oktaven
  (31,5 Hz bis 16 kHz); ein Oktavband trägt ein Zehntel der Leistung. Das ersetzt „volle
  Spannung je Band" und „Leistung auf die getragenen Bänder verteilt": Bandwerte liegen
  10 dB tiefer als ein Datenblattwert bei voller Spannung, und ein Subwoofer wird nicht
  lauter, weil seine Daten weniger Bänder tragen.
- **Luftdämpfung** nach ISO 9613-1, fest bei 20 °C und 60 % Feuchte. Im Breitbandbild wird
  sie für das Spektrum auf der Achse angesetzt (wenige Zehntel dB Fehler abseits davon).
- **Summe mit Phase** als Schalter „Auslöschungen zeigen" (`splMap.coherent`, aus =
  Energiesumme wie Focus). Phase nur aus dem Laufweg, über das Oktavband gemittelt; je Paar
  bleibt vom Interferenzterm, was die Wegdifferenz in Wellenlängen übrig lässt. Annahmen:
  dasselbe Signal auf allen Lautsprechern, keine Delays, kein Phasengang der Box, kein Raum.
  Gilt für Draufsicht, Seitenschnitt, Hörflächen-Kennzahlen, Farbskala und PDF.

## Nachtrag 01.12.2026 (spät): Raum, Subwoofer-Aufstellung, Maximalpegel

Von Jean-Luc: „Können wir die Wirkung durch den Raum einbauen? … Subwoofer im Raum sind
interessant und ihre Auslöschungen und Wirkung der Aufstellung." Tennax entfällt („gibt es
nicht"). Der genauere Export mit Diagonalschnitten entfällt („Der Gewinn ist egal").

- **Nachhall des Raums** (`splMap.room`: an/aus, Nachhallzeit, Volumen): Diffusfeld nach
  Sabine, überall gleich, aus der Schallleistung je Band (Achspegel + 11 dB − Bündelungsmaß
  aus den beiden Schnitten). Nur dort addiert, wo Direktschall ankommt. Keine Echos, keine
  Raummoden, eine Nachhallzeit für alle Bänder.
- **Gain, Delay, Polarität je Lautsprecher** (`FloorplanSpeakerMount`): Gain wirkt immer,
  Delay (als zusätzlicher Laufweg) und Polarität (Vorzeichen) in der Summe mit Phase.
- **Terzband** (`splMap.narrow`): Die Phase wird über ein Terzband statt über die Oktave
  gemittelt; Pegel und Richtwirkung bleiben die des Oktavbands.
- **Wände reflektieren** (`splMap.reflectWalls`, nur mit Phase, Bänder bis 250 Hz):
  Spiegelquellen erster Ordnung an den sechs nächsten Wandstücken je Lautsprecher (ab 0,5 m
  Länge, bis 15 m), Reflexionsfaktor 0,9. Boden und Decke nicht — Subwoofer-Daten sind oft
  schon im Halbraum gemessen. Eine Reflexion zählt nur dort, wo der Lautsprecher selbst zu
  hören ist. Über 48 Quellen interferieren Spiegelquellen nur mit dem eigenen Lautsprecher.
- **Maximalpegel** (`splMap.atMax`): Spannung aus dem Maximalpegel der Daten (Median über
  die Bänder von Maximum − Empfindlichkeit + 10 dB) statt aus dem Abgriff.

- **Verteilung je Hörfläche** (3-dB-Stufen, Anteil der Fläche) und **Pegelkurve auf
  Hörhöhe** im Seitenschnitt, auf dem Bereich des Farbschlüssels (oben = Skalenspitze,
  Boden = 24 dB darunter).

### Nachtrag 02.12.2026: Messpunkte, ansteigende Hörflächen, Luft

Der Rest der Focus-Liste, von Jean-Luc am 02.12. freigegeben („Ja mach das").

- **Messpunkte** (`page.splProbes`, Ids `mp-n`): ein Punkt auf dem Simulationsplan, ziehbar.
  `splSpectrumDb` liefert dort den Pegel in jedem der neun Oktavbänder und die A-Summe, mit
  demselben Modell wie die Karte. Leiste: Balken je Band; Blatt und PDF: Name und Pegel der
  gewählten Größe. Die Auflösung ist die Oktave — feiner sind die Daten nicht.
- **Ansteigende Hörflächen** (`listeningArea.slope {fromM, toM, directionDeg}`): Der Boden
  steigt innerhalb der Fläche gleichmäßig in eine Blattrichtung; die Ohren liegen um die
  Hörebene darüber. `SplOptions.slopes` hebt die Hörebene in Karte, Kennzahlen und
  Einzelpunkt; im Seitenschnitt folgen Hörebenen-Linie und Pegelkurve der Steigung. Bei
  Wandreflexionen bleibt die Höhe die des echten Hörplatzes.
- **Luft** (`splMap.air {celsius, humidityPercent}`): Luftdämpfung nach ISO 9613-1 für die
  eingestellte Luft, Schallgeschwindigkeit `331,3·√(1 + T/273,15)`. Ohne Angabe 20 °C und
  60 % wie bisher (und wie EASE Focus).

Nicht gebaut: die Stufen einer Tribüne (der Boden ist eine Ebene).

### Nachtrag 02.12.2026 (2): Boden, Ecke, Trennung, Schieben

- **Boden als Spiegel** (`splMap.reflectFloor`, nur mit Phase, bis 250 Hz, Faktor 0,9):
  Spiegelquelle unter dem Boden, auch für jede Wand-Spiegelquelle. Sub auf Höhe 0 gewinnt
  5,6 dB; geflogen entsteht die Auslöschung bei halber Wellenlänge Wegunterschied. Die Decke
  bleibt außen vor; auf einer Tribüne spiegelt weiter der Hallenboden.
- **Ecke:** Zwei Spiegelwände, die sich rechtwinklig (±10°) treffen, bekommen die Spiegelquelle
  zweiter Ordnung (Punktspiegelung an der Ecke, Faktor 0,81). Andere Winkel bleiben bei den
  ersten Reflexionen. Raummoden entstehen daraus weiterhin nicht.
- **Trennung** (`speaker.lowPassHz` / `highPassHz`): 24 dB je Oktave, nur Betrag
  (`crossoverDb`), auf Empfindlichkeit und Maximalpegel je Band. Ohne Angabe gilt die Box wie
  in den Herstellerdaten — ein Subwoofer zeigt dann auch in hohen Bändern Pegel.
- **Schieben:** Während ein Lautsprecher gezogen wird, hält `useSplHold` Karte, Skala und
  Kennzahlen an (Karte blasser); gerechnet wird einmal beim Loslassen. Das grobe Raster beim
  Ziehen entfällt.

- **Ausblenden** (`speaker.muted`): je Lautsprecher unter Montage, je Gruppe über das Auge in
  der Liste „Lautsprecher". Ausgeblendete fehlen in Karte, Kennzahlen und PDF und werden im
  Simulationsplan blass gezeichnet; der Grundriss bleibt unberührt. Snapshots merken es sich.
- **Schieben, zweiter Anlauf:** Das Anhalten griff erst nicht, weil die Gerätezuordnung bei
  jeder Mausbewegung neu entstand und die Karte mitzog (4,3 s je Schritt mit acht
  Lautsprechern, Phase, Wänden und Boden; jetzt 0,1 s). Blatt und Leiste teilen sich die
  Skalenberechnung, und die Summe mit Phase rechnet nur noch, wo überhaupt Schall ankommt.

Nachgezogen am selben Tag: ansteigende Hörebene im Seitenschnitt des PDF; E2E-Spec
`e2e/floorplan-spl.spec.ts`; die Summe mit Phase rechnet die Geometrie je Lautsprecher
einmal statt je Band (20 Lautsprecher auf A1, breitbandig: 4,2 s → 1,9 s).

### Nachtrag 02.12.2026 (3): Decke und Raummoden, STI, Verteilen, Bericht

Jean-Luc hat aus der Liste „was noch geht" vier Punkte gewählt (Auto-Delay und Line-Arrays
nicht) und gesagt, es stünden zu viele Erklärungen in der Oberfläche.

- **Decke** (`splMap.reflectCeiling`): Spiegel wie der Boden, bis 250 Hz, Faktor 0,9; mit
  Boden zusammen zusätzlich die beiden Doppelbilder. Raumhöhe ist die des Schnitts.
- **Raummoden** (`splMap.modes`, `src/roomModes.ts`): Der Raum eines Lautsprechers sind die
  nächsten Wände links, rechts, über und unter ihm auf dem Blatt plus Raumhöhe. Bänder bis
  250 Hz, deren untere Grenze unter der Schroeder-Frequenz des gefundenen Raums liegt,
  werden über die Moden des Quaders summiert (Dämpfung aus der Nachhallzeit, 1 s ohne
  Angabe, 24 Frequenzen je Oktave, Moden bis zum 1,5-Fachen der Bandgrenze, höchstens 1500).
  In diesen Bändern entfallen Spiegelquellen und Hallpegel für diese Lautsprecher; der
  Direktschall bleibt Untergrenze. Geprüft gegen Sabine (Mittel über den Raum auf 1 dB).
  Grenzen: nur Quader parallel zum Blatt, eine Dämpfung für alle Moden, Lautsprecher als
  Kugelquelle.
- **STI** (`src/speechIntelligibility.ts`, `splMap.noiseDbA`): Modulationsübertragung aus
  Direktschall je Lautsprecher mit Laufzeit, Hallenergie und Störgeräusch; Gewichtung nach
  IEC 60268-16 (männliche Sprache). Ohne Verdeckung, ohne Hörschwelle, Signal ist das Rosa
  Rauschen der Karte, Störgeräusch mit −5 dB je Oktave angenommen. Als Schätzung
  ausgewiesen.
- **Verteilen** (`src/speakerLayout.ts`): Raster über eine Hörfläche aus Höhe über den
  Ohren und dem Winkel, bei dem der Pegel auf der Hörebene 6 dB unter dem Lot liegt
  (Richtwirkung bei 2 kHz plus Wegverlängerung, höchstens 120°). Vorlage ist ein
  ausgewählter Deckenlautsprecher; Kopien entstehen im Grundriss. `listeningArea.targetDb`
  zeigt den Abstand des Mittels zum Ziel — der Abgriff wird nicht automatisch gesetzt.
- **Bericht** (`src/simulationReport.ts`, Blatt in `floorplanPdf.ts`): drittes Blatt je
  Simulationsplan; „Bericht (PDF)" exportiert nur diesen Plan.
- **Weniger Text:** Die fest sichtbaren Erklärsätze (Grundriss-Leiste, Werkzeugleiste,
  Hallradius, leere Hörflächen, Snapshots) sind gekürzt oder in die Tooltips gewandert.

### Nachtrag 02.12.2026 (4): Simulationsplan für Claude lesbar

`get_floorplan_simulation` (Bridge `src/mcpBridge.ts`, Zahlen aus `src/simulationSummary.ts`,
Katalog `mcp-server/src/tools.ts`): nur lesend. Liefert Annahmen, Lautsprecher (Ort in
Metern, Montage, Leistung und ihre Herkunft, Zustand, Empfindlichkeit je Band), Hörflächen,
Messpunkte und auf Wunsch den Pegel an bis zu 50 weiteren Punkten. `list_floorplans` nennt
bei einem Simulationsplan `simulationOf`. Anlass: Jean-Luc wollte die Werte im Projekt
Arnolds Hof geprüft haben, und die Bridge gab nichts davon heraus.

### Nachtrag 02.12.2026 (5): 100-V-bezogene Daten, Brückenbetrieb

- **100-V-bezogene GLL-Daten:** Bei neun Audac-Modellen (CENA306/506/510D/706/710D/812/820D,
  NELO706, ASP20) nennt die GLL die Empfindlichkeit am 100-V-Eingang; der Nenneingang liegt
  bei 100 V statt bei der Spannung, die der Treiber verträgt. Erkannt wird das an eben
  diesem Nenneingang (`lineInputOf` in `src/speakerPlacement.ts`: 60–120 V und mehr als das
  2,2-Fache der Niederohm-Nennspannung). Solche Lautsprecher werden mit
  `Linienspannung · √(Leistung / höchster Abgriff)` getrieben. Gegenprobe CENA506: 65,9 dB +
  31 dB = 96,9 dB bei 6 W; Datenblatt 87 dB (1 W) + 7,8 dB = 94,8 dB. Die niederohmigen
  Geschwister ohne Abgriff (…D) teilen die GLL; Bezugsleistung ist dort ihre Dauerleistung —
  eine Näherung von etwa 2 dB. `src/__tests__/speakerLineInputData.test.ts` hält die Liste fest.
- **Geklärt in Nachtrag (10):** ATEO4M liegt 6 dB unter dem Datenblatt (80 statt 86 dB), BASSO118
  5 dB — beim Subwoofer ist es Freifeld gegen Halbraum, bei der Box die Mittelung des Datenblatts.
- **Brückenbetrieb** (`FloorplanLine.bridged`, nur Lo-Z): Der Kanal zählt mit dem anderen
  seines Paars (1+2, 3+4) als ein Ausgang: Spannungsgrenze und Kanalleistung doppelt,
  Stromgrenze gleich, Mindestlast doppelt. Hat der andere Kanal eigene Lautsprecher, gelten
  beide als nicht unterstützt. Ob ein Verstärker brücken kann, steht nicht in den Daten — das
  entscheidet, wer das Häkchen setzt. Die Pegelkarte ändert sich dadurch nicht.

### Nachtrag 02.12.2026 (6): dB(C), Abstrahlkegel, feste Winkel, Lautsprecher auf der Wand

- **dB(C).** `splMap.quantity` kennt neben `"A"` jetzt `"C"` (IEC 61672-1, Oktavmitten). A bildet das Gehör bei leisen Pegeln nach und zieht bei 63 Hz 26 dB ab; bei Saalpegel zählt der Bass, dafür ist C die Größe. `isBroadband`, `weightingDb`, `splUnit` in `speakerSpl.ts` sind die einzigen Stellen, die die Bewertung kennen.
- **Abstrahlkegel.** `speakerCoverage.ts`: −6 dB bei 2 kHz aus den Daten des Lautsprechers. Box: Keil mit dem horizontalen Winkel (links und rechts getrennt), so weit die Achse bei Neigung bis zur Hörebene reicht (2…30 m, sonst 8 m). Nach unten strahlend: der Kreis auf der Hörebene (`coverageAngleDeg`). Gezeichnet auf dem Simulationsplan und im PDF, abschaltbar (`splMap.coverage === false`). Kein Feld für den Winkel: ein Lautsprecher hat keinen Zoom.
- **Feste Winkel.** Dieselbe Regel für Erfassungsbereiche (`coverageLock.ts`): Hängt ein Bereich an einem Gerät, dessen Vorlage `detection` angibt, sind Form, Öffnungswinkel und Korridorbreite die des Herstellers — in der Seitenleiste gesperrt, im Kontextmenü nicht angeboten, über den Connector abgelehnt. Die Reichweite bleibt frei (eine Wand kürzt sie). Kameras behalten den Objektivwinkel als Einstellung, freie Bereiche alles.
- **Lautsprecher auf der Wand.** Eine Wand ist eine Linie ohne Dicke; auf welcher Seite ein daraufgesetztes Symbol liegt, entschied ein Hundertstel Millimeter — und damit, ob der Raum den Lautsprecher hört. `offTheWallMm` setzt eine Box, deren Achse innerhalb von 0,4 m eine Wandlinie schneidet, 5 cm vor die letzte dieser Linien in Blickrichtung (auch durch eine doppelt gezeichnete Wand). `collectSpeakers` wendet das an und merkt sich den gezeichneten Ort (`symbolMm`) für den Pfeil.
- Nicht nachgestellt am Projekt selbst: Der Connector liefert keine Wände; der Test `speakerOnWall.test.ts` stellt den Sprung an einer Wandfuge nach.

### Nachtrag 02.12.2026 (7): Abstrahlfläche, Keile an Lautsprechern, Last am Verstärker

- **Abstrahlfläche.** Für nach unten strahlende Lautsprecher zeichnet `speakerCoverage.ts` statt des Kreises die Fläche auf der Hörebene, in der der Pegel höchstens 6 dB unter dem lautesten Punkt liegt (Richtwirkung + Weg, je Richtung um die Achse). Symmetrische Deckenlautsprecher bleiben ein Kreis, EdgeMax liegt vor der Wand. Grenze: Die Daten sind zwei Schnitte; der EM90 strahlt diagonal und fällt dazwischen einige dB zu leise aus (tools/gll-export/STAND.md).
- **Keile an Lautsprechern.** Ein Abdeckbereich an einer Box mit Akustikdaten ist an deren Winkel gebunden (`fixedDetectionOf` mit `SpeakerResolver`, links + rechts bei 2 kHz). `useSpeakerLookup` lädt dafür die Herstellerdaten. Die Beschriftung solcher Bereiche entfällt auf Bildschirm und PDF, solange sie keine eigene hat — die Nummer steht am Symbol.
- **Last am Verstärker.** `ampLoadBadges.ts`: je belegtem Lautsprecherausgang eine Marke im Schaltplan (Impedanz bzw. Leistung, Farbe nach Status, Rest im Tooltip). Betriebsart, Abgriff und Brücke kommen weiter aus den Linien der Grundrisse (`linesOfAllPlans`); ohne Linie gilt Lo-Z.
- Der Umzug von Betriebsart, Abgriff und Brücke an den Verstärkerkanal: siehe Nachtrag (8).

### Nachtrag 02.12.2026 (8): Kanal-Einstellungen am Verstärker (Schema v53)

- **Warum.** Betriebsart, Abgriff und Brücke waren Felder der Planlinie (`FloorplanLine.mode/tapW/bridged`). Ein Kanal hat davon genau eine Einstellung; EG und OG zeigten denselben Kanal und konnten sich widersprechen, und im Schaltplan ließ sich nichts davon einstellen.
- **Modell.** `DeviceData.ampChannels: Record<portId, AmpChannelSetting>`. Eine Linie, die an einem Kanal hängt, speichert nur noch Nummer, Kanal und Namen; gelesen wird sie über `resolveLine(line, nodes)` (Lastprüfung, Linientabelle, Pegelkarte über `SpeakerResolver.resolveLine`, Connector). Eine Linie ohne Kanal behält ihre eigenen Felder — ein Plan vor dem Schaltplan.
- **Schreiben.** `setAmpChannel(nodeId, portId, patch)` im Schaltplan (Rechtsklick auf den Lautsprecherausgang: Betriebsart, Gebrückt, Abgriff). `updateFloorplanLine` leitet dieselben Felder einer verdrahteten Linie an den Kanal weiter; wird eine vorbereitete Linie verdrahtet, zieht ihre Einstellung mit.
- **Migration 52 → 53.** `liftLineSettings`: Die erste Planseite, die etwas über einen Kanal sagt, gilt; was der Verstärker schon weiß, bleibt.
- **Nicht umgezogen:** der Abgriff je Lautsprecher und der Linienname — der Name ist Sache des Plans.

### Nachtrag 02.12.2026 (9): EdgeMax mit vollem Ballon, Abstrahlfläche als Kegel

- **Ballon.** Zwei Schnitte beschreiben einen Lautsprecher, der schräg aus der Decke in den Raum strahlt, nicht. `SpeakerAcousticSpec.balloon` trägt je Band die Richtwirkung auf einem Raster θ 0…180° (10°) × φ 0…345° (15°), dB gegen die Achse; `directivityDb` liest dann ihn statt der Schnitte (bilinear). Quelle ist wieder der EASE GLL Viewer: `tools/gll-export/balloon.ps1` exportiert das „Frequency Spectrum" je Richtung (410 Tabellen, rund 10 min je Modell), `build-balloon.ts` schreibt es in die Herstellerdatei (Meridian m → φ = 180° − m; hinter der Decke auf −40 dB begrenzt). Bisher für EdgeMax EM180 und EM90.
- **Wand in den Daten?** Nein. Zur Wandseite strahlt der EM180 in 90° bei 250 Hz nur 0,6 dB, bei 2 kHz gut 8 dB leiser als auf der Achse; eine mitgemessene Wand gäbe dort −40 dB wie hinter der Decke. Die Wand im Plan ist also nicht doppelt gezählt; ihre Reflexion rechnet das Modell wie bei jeder Wand (bis 250 Hz mit „Auslöschungen zeigen“).
- **Abstrahlfläche = Kegel.** Die Fläche eines nach unten strahlenden Lautsprechers ist jetzt die Richtwirkung allein (−6 dB gegen die Achse bei 2 kHz, je φ bis zum ersten Abfall, höchstens 80°), wie der Keil einer Box — nicht mehr „6 dB unter dem lautesten Punkt der Hörebene“, denn dabei schluckte der Weg in die Tiefe den Fächer. Gewöhnliche Deckenlautsprecher: Kreis h·tan(α/2). Die Fläche endet an Wänden (`clipToWalls`): an der Wand, an der der Lautsprecher hängt (näher als 0,3 m), gilt die Seite als Raum, auf der der Kegel überwiegend liegt.
- **Von der Wand absetzen.** `offTheWallMm` gilt jetzt auch für Deckenlautsprecher, die in eine Richtung werfen (`throwDirectionDeg`: Schwerpunkt der Energie um die Achse, 60° daneben bei 2 kHz; zählt, wenn diese Seite mehr als 3 dB lauter ist als die gegenüber). Sie stehen 5 cm vor der Wand in Wurfrichtung — der EM180 senkrecht zur Wand (φ 90°), der EM90 diagonal aus der Ecke (φ 45°), also von beiden Wänden weg. Symmetrische Deckenlautsprecher bleiben, wo sie gezeichnet sind. Ohne das stand ein EM90 im Eck auf der Wandlinie, und die Karte rechnete ihn auch hinter der Wand.
- **Andere Lautsprecher.** Kein Ballon nötig: Boxen hängen horizontal, ihre Hauptwirkung liegt in den Schnitten; symmetrische Deckenlautsprecher sind rund. Einseitig werfen in den Daten noch AMU108, ATEO6M/6DM, VEXO106/206, VENIA-6/8 und NOBA8 — alles Boxen; ein Ballon lohnt erst, wenn eine davon nach unten gerichtet montiert wird.

### Nachtrag 05.12.2026 (10): Empfindlichkeit gegen Datenblatt, Subwoofer auf dem Boden

- **Vergleich.** Alle 85 Audac-Modelle mit Messdaten gegen „Sensitivity (1W/1m)" auf audac.eu, gemittelt über die Bänder im ±3-dB-Bereich des Datenblatts. Vollbereich: im Mittel 2,8 dB unter dem Datenblatt, Spanne −6 bis +3 dB (ATEO4M/6M, VEXO108/112, WX802 bei −6). Kein Importfehler: die GLL ist die Messung des Herstellers, EASE Focus rechnet mit denselben Zahlen (Nachtrag Focus-Vergleich); das Datenblatt mittelt anders. Nicht korrigiert.
- **Subwoofer.** BASSO112/115/118 und ARCHI10X einheitlich 5,5–6 dB darunter: das Datenblatt ist im Halbraum gemessen, die GLL im Freifeld.
- **Folge im Modell.** Den Bodenspiegel gab es nur mit Phase (`reflectFloor`), ein Subwoofer auf dem Boden war im Standardmodus deshalb um den Halbraum zu leise. Jetzt (`standsOnFloor`, `ON_FLOOR_M` = 0,5 m): ein Lautsprecher bis 0,5 m über dem Boden wird in den Bändern bis 250 Hz immer am Boden gespiegelt — mit Phase als Quelle wie bei `reflectFloor`, als Energie über seine eigene Interferenz mit dem Spiegel (`addFloorImage`, `floorImageAt`). Dicht am Boden ergibt das die +5,6 dB (1 + 0,9 des Drucks). Lautsprecher darüber bleiben im Standardmodus Direktschall wie in Focus. Die Messdaten bleiben unverändert.

### Nachtrag 07.12.2026 (11): Melder-Reichweite fest, Kameras mit Festobjektiv

Zu Jean-Lucs Regel vom 02.12. („Was ein Gerät ohne Zoom oder Einstellung vorgibt, darf im Plan nicht verstellbar sein“), freigegeben mit „3 bauen“:

- **Melder:** Eine Vorlage mit `detection` hält jetzt auch `rangeM` fest (Seitenleiste, Kontextmenü, Connector). Früher verstellte Reichweiten bleiben stehen, „Herstellerwert“ setzt sie zurück.
- **Wände:** Fläche eines Melders endet an jeder sichtbaren Wand (auch Glas: PIR sieht nicht durch Glas), Fläche einer Kamera an jeder Wand außer Glas. Gezeichnet wird geschnitten (`coverageOnSheet`, gleiche Strahl-Schnittregel wie die Lautsprecher-Abstrahlfläche), die Zahl bleibt die des Herstellers. Steht die Fläche an einer Wand, sitzt die Beschriftung knapp davor statt im Nachbarraum. Access Points und Mikrofonflächen werden nicht geschnitten.
- **Kameras:** neues Vorlagenfeld `cameraLens { hfovDeg, megapixels, aspectRatio? }` = Festobjektiv. Hält Form, Winkel, Megapixel und Seitenverhältnis fest; der DORI-Zweck bleibt frei. Vorlagen ohne `cameraLens` (Zoom, Varifokal, unbekanntes Objektiv, generische Kameras) bleiben frei. Auch über `create_device_template` / Odoo-Bibliothek angebbar.
- **Daten:** Ajax TurretCam/BulletCam/DomeCam Mini 5 MP je 2,8 mm (100–110°, eingetragen 105°) und 4 mm (75–85°, eingetragen 80°), 2880 × 1620 px = 4,67 MP, laut Ajax-Spec-Seiten. Die bisherigen Ajax-Vorlagen ohne Objektivangabe bleiben unverändert. Wärmebildkameras (Hikvision/HIKMICRO) bekommen kein `cameraLens`: DORI nach Pixeldichte gilt für Wärmebild nicht.
- **Offen:** Die Beschriftungen an Kamera- und Melderflächen bleiben (sie ordnen überlappende Flächen zu); Rückfrage an Jean-Luc.

### Nachtrag 08.12.2026 (12): Voller Ballon für alle Modelle

- **Warum.** Ab 4 kHz lag die Karte abseits der Achse 1–2,4 dB über EASE Focus. Ursache sind die „Polars 1/1 Oktave“ des GLL Viewers (dort zu breit), nicht die Mischung allein; Focus rechnet aus dem Ballon. Jean-Luc wählte am 07.12. den vollen Ballon für alle Modelle statt Schnitte aus dem Spectrum.
- **Daten.** `balloon-all.ps1` über 92 GLLs (Liste `tools/gll-export/balloon-list.txt`, Raster 10° × 15°, 398 Richtungen, rund 15 h in einer Nacht), `build-balloons.ts` schreibt sie in alle 122 Modelle. Die Schnitte bleiben in den Daten: Abstrahlkegel und Rückfall.
- **Ergebnis.** Focus-Szenen A–C: Versatz in allen Bändern höchstens 0,7 dB, Streuung bei 4/8 kHz 0,1–0,4 dB statt 0,3–1,6 dB (VERGLEICH.md). Kriterium 9 jetzt in allen Bändern erfüllt. Rechenzeit unverändert; Herstellerdateien gzip 375 KB statt 130 KB, je Hersteller erst beim Bedarf geladen.

