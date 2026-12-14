# Spec: raeume

Modul für `CAPABILITY-MAP.md` · hängt ab von `pdf-walls`, `dxf-import` · berührt `grundriss-kabel`,
`cat-verkabelung`, `geschoss-uebergaenge` · Stand 2026-12-13 · **freigegeben** (Jean-Luc, 13.12.)

## Objective

Der Grundriss kennt Räume: Fläche, Nummer, Name, Raumhöhe. Sie werden aus dem Plan des
Architekten **erkannt** und nur dort von Hand gezeichnet, wo das Erkennen nicht reicht.

Jean-Luc, 13.12.: „Erkennen wir oder per MCP schon Räume und können die eintragen?“ –
„Erkennen ist wichtig.“

Heute gibt es Räume nur im Schema (Kästen ohne Bezug zum Plan). Die Kabelzugliste gruppiert
unter „Raum“ nach Plan, die Dosen-Nummerierung kann nicht nach Raum laufen, die Raumhöhe gilt
für den ganzen Plan.

Erfolg heißt:
1. Kundenplan CBC-Osnabrück (EG, 1:50) importieren → „Räume erkennen“ → Küche (0.03), Gastraum
   (0.01) und die übrigen gestempelten Räume stehen mit Nummer, Name und Raumhöhe im Plan,
   ohne dass jemand etwas zeichnet.
2. Die erkannte Fläche jedes Raums stimmt auf ±5 % mit der Angabe im Stempel (Küche 30,49 m²,
   Gastraum 205,60 m²); was nicht stimmt, ist markiert.
3. Eine Steckdose in der Küche weiß, dass sie in der Küche sitzt: Zugliste, Etiketten und
   Stückliste nennen den Raum.

## Was der Plan hergibt (am Kundenplan nachgesehen)

Der Architekt stempelt jeden Raum mit einem Textblock:

```
0.03
Küche
F:   30,49 m2
RH:   2,79 m
```

Das ist als Text in der PDF, mit Position. Daraus kommen Nummer, Name, Fläche (zur Kontrolle)
und Raumhöhe. Die Wände liegen auf einer eigenen Ebene (`pdfWalls.ts` liest sie schon).

## Erkennen

Drei Schritte, alle rein rechnend und einzeln testbar (`src/raumErkennung.ts`):

1. **Stempel lesen.** Textstücke, die nah beieinander stehen, zu Blöcken fassen. Ein Block ist
   ein Raumstempel, wenn er einen Namen hat und mindestens eines von: Raumnummer
   (`0.03`, `1.04`, `E.12`, `R 104`), Fläche (`F:`, `A:`, `m²`, `m2`, `qm`), Raumhöhe (`RH:`,
   `LH:`, `H =`). Ergebnis je Stempel: Ort, Nummer, Name, Fläche, Raumhöhe.
2. **Umriss finden.** Die Wand-Ebene als Maske rastern (5 cm je Pixel), Öffnungen bis 2 m
   schließen (Türen, auch Doppeltüren), vom Ort des Stempels aus füllen, den Rand der gefüllten Fläche als
   Polygon nachziehen und auf rechtwinklige Kanten vereinfachen. Läuft die Füllung aus (mehr
   als das Dreifache der gestempelten Fläche oder bis an den Blattrand), gilt der Umriss als
   nicht gefunden.
3. **Prüfen.** Fläche des Umrisses gegen die gestempelte Fläche: bis 5 % „stimmt“, darüber
   „prüfen“. Zwei Stempel in einem Umriss → beide „prüfen“ (fehlende Wand, offener Durchgang).

Ohne Stempel (Plan ohne Text): geschlossene Flächen der Wand-Ebene ab 2 m² werden als Räume
ohne Namen vorgeschlagen. Ohne Wand-Ebene werden nur die Stempel gesetzt (Raum als Punkt mit
Namen, Umriss fehlt).

Quellen: Vektor-PDF (Quelle liegt in IndexedDB, wie bei den Wänden) und DXF (TEXT/MTEXT und
Linien der gewählten Ebene). Ein Rasterbild oder eine gescannte PDF hat weder Text noch Ebenen:
dort gibt es kein Erkennen, nur Zeichnen oder MCP.

## Der Raum

```ts
interface FloorplanRoom {
  id: string;
  nummer?: string;            // „0.03“
  name: string;               // „Küche“
  umrissMm?: Vec2[];          // Papier-mm; fehlt, wenn nur der Stempel gefunden wurde
  ortMm: Vec2;                // Stempelort bzw. Schwerpunkt
  hoeheM?: number;            // Raumhöhe; leer = Raumhöhe des Plans
  flaecheStempelM2?: number;  // Angabe des Architekten, zur Kontrolle
  quelle: "erkannt" | "hand" | "mcp";
  pruefen?: "flaeche" | "doppelt" | "ohne-umriss";
}
```

`FloorplanPage.rooms?: FloorplanRoom[]`. Der Raum eines Symbols, Steigepunkts oder Kabelendes
wird **nicht gespeichert**, sondern aus der Lage berechnet (`raumAn(page, punkt)`), damit
Verschieben nichts veralten lässt.

## Bedienung

- Ebene **Räume** in der rechten Leiste, mit Auge und Zähler („7 · 2 prüfen“). Standard:
  im Editor sichtbar als dünner Umriss, im PDF aus (der Architekt hat sie schon beschriftet).
- Knopf **Erkennen** an der Ebene. Ergebnis sofort im Plan; Räume mit „prüfen“ gelb. Erneutes
  Erkennen ersetzt nur erkannte Räume, nie von Hand gezeichnete oder geänderte.
- Werkzeug **Raum**: Umriss Punkt für Punkt, oder ein Klick in eine Fläche („füllen“) nimmt den
  Umriss aus den Wänden.
- Eigenschaften: Nummer, Name, Raumhöhe, Fläche (berechnet · Stempel), Umriss-Punkte ziehbar.
- Kein Dialog, kein Assistent, keine festen Erklärsätze; Hinweise im Tooltip.

## Wo der Raum gebraucht wird

- **Kabellänge:** Raumhöhe des Raums statt der des Plans für den Höhenanteil am Kabelende.
- **Kabelzugliste:** Spalte und Gruppierung „Raum“ meint den Raum, nicht mehr den Plan.
- **Datendosen:** Reihenfolge „nach Raum“ (Raumnummer, dann Lage); Etiketten-CSV mit Raum.
- **Symbole:** Raum in den Eigenschaften und in der Stückliste des Plans.
- **Schema:** nichts. Die Raum-Kästen im Schema bleiben, wie sie sind (kein Abgleich in dieser Phase).

## MCP

- `list_floorplans` nennt `rooms` (Nummer, Name, Umriss, Fläche, Raumhöhe, `check`) und je
  Symbol `roomId`.
- `detect_floorplan_rooms({ pageId })`: wie der Knopf; gibt die Räume und was zu prüfen ist zurück.
- `set_floorplan_room({ pageId, roomId?, number?, name?, heightM?, outline? | atXM/atYM })`:
  anlegen oder ändern; `atXM/atYM` füllt von einem Punkt aus.
- `remove_floorplan_room`.

## Grenzen

- Offene Grundrisse (Theke im Gastraum, Durchgang ohne Tür über 2 m) geben einen gemeinsamen
  Umriss: wird gemeldet, nicht geraten.
- Schräge und runde Wände: Umriss wird als Vieleck übernommen, nicht begradigt.
- Stempel in anderer Form (nur Nummer im Kreis, Raumbuch als Tabelle) werden nicht gelesen.
- Keine Raumerkennung aus Bildern; kein Abgleich mit Odoo.

## Prüfen

- Unit: Stempel lesen, Füllen, Vereinfachen, Flächenvergleich an gebauten Fällen.
- Kalibrierung am Kundenplan (Fixture ist freigegeben): Zahl der Räume, Namen, Fläche ±5 %.
- E2E: Plan importieren → Erkennen → Raum anklicken → Dose im Raum → Zugliste nennt den Raum.

## Tasks

- **104** Stempel lesen aus PDF-Text und DXF-Text (`raumErkennung.ts`), Test am Kundenplan.
- **105** Umriss aus der Wand-Ebene, Flächenprüfung, Test am Kundenplan. **Checkpoint: Trefferquote
  zeigen, bevor Oberfläche gebaut wird.**
- **106** Modell, Ebene „Räume“, Knopf Erkennen, Werkzeug Raum, Eigenschaften, PDF.
- **107** Nutzen: Raumhöhe in der Kabellänge, Zugliste, Dosen nach Raum, Etiketten, Stückliste.
- **108** MCP, Handbuch, Neuigkeiten.

## Entschieden (Jean-Luc, 13.12.)

1. Räume sind im PDF standardmäßig aus.
2. Türöffnungen bis 2 m werden geschlossen.
3. Raum-Kästen im Schema sollen später aus den Plan-Räumen entstehen können (eigene Task nach 108).
4. „Auch sollen die Wände dann für Heatmap, Beschallung und Abdeckung genutzt werden.“ Die
   Wände des Plans wirken dort schon (WLAN-Dämpfung, Schallschatten und Spiegelung,
   Erfassungsbereiche enden an Wänden). Neu: **Erkennen übernimmt die Wände gleich mit**, wenn
   der Plan noch keine hat – ein Knopf für Räume und Wände. Und der Raum liefert der
   Beschallung Raumhöhe und Volumen (Fläche × Höhe) für den Nachhall.

## Stand nach Task 105 (Kundenplan CBC-Osnabrück EG)

| Raum | Stempel | erkannt | |
|---|---|---|---|
| 0.01 Gastraum | 205,60 m² | 207,89 m² | stimmt (+1,1 %) |
| 0.03 Raum | 2,68 m² | 2,65 m² | stimmt (−1,1 %) |
| 0.03 Küche | 30,49 m² | 29,63 m² | stimmt (−2,8 %), aus drei Teilflächen zusammengelegt |
| 0.02 Vorraum | 2,25 m² | 2,21 m² | stimmt (−1,8 %), aus zwei Teilflächen zusammengelegt |

Dazu vier Flächen ohne Stempel als Vorschlag (Treppe in zwei Teilen, zwei Hohlräume in der
Außenwand).

Verfahren, wie gebaut (`src/raumErkennung.ts`):
1. Plan an der Hauptrichtung der Wände ausrichten, Wand-Ebene auf 2,5 cm rastern.
2. Freie Fläche zerlegen, breit zuerst: quadratischer Pinsel 2,05 m (keine Tür lässt ihn
   durch), dann 1,3 / 1,05 / 0,8 / 0,55 m für das, was schmaler ist.
3. Jeder Stempel nimmt die Fläche, in der er steht. Fehlt Fläche zur Angabe im Stempel, kommt
   die größte Nachbarfläche ohne Stempel dazu, die durch einen Durchgang ab 0,5 m erreichbar
   ist und die Angabe nicht überschreitet. Kleine Räume wählen zuerst.
4. Prüfung ±5 % gegen den Stempel; zwei Stempel in einer Fläche → „doppelt“.
5. Was übrig bleibt, ab 2 m², geschlossen und nicht nach außen offen, wird ohne Namen vorgeschlagen.

Die Ebene „Fenster – Türen – Tore“ als zusätzliche Grenze wurde probiert und verworfen
(Türblätter zerschneiden die Räume). DXF ist angebunden (14.12.): Texte und Wand-Ebene aus der Zeichnung; an drei Bestandsplänen lokal geprüft (Stempel 16/16, 6/6, 3/3; Umrisse nur, wo eine Wand-Ebene benannt ist).
