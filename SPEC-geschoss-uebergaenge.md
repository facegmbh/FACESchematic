# Spec: geschoss-uebergaenge

Modul für `CAPABILITY-MAP.md` · hängt ab von `grundriss-kabel`, berührt `cat-verkabelung` ·
Stand 2026-12-13 · **Entwurf**

## Objective

Kabel wechseln das Geschoss an festen Stellen: Steigschacht, Deckendurchbruch, Leerrohr. Diese
Stellen werden **einmal eingezeichnet** und stehen danach in jedem anliegenden Geschoss an
derselben Stelle. Ein Kabel, das dort endet, läuft im anderen Geschoss vom selben Punkt weiter;
die Länge zählt durch, mit dem Höhensprung.

Jean-Luc, 13.12.: „Wir sollten Punkte einzeichnen, wo wir zwischen Geschossen springen, die
dann in jedem anliegenden Geschoss automatisch gesetzt werden.“

Heute endet ein Kabel am Geschosswechsel mit einem Textverweis; die Längen der Pläne werden
addiert, der Höhensprung fehlt, und nichts hält die beiden Enden zusammen.

Erfolg heißt:
1. Ein Steigepunkt im EG steht ohne weiteren Handgriff auch im OG.
2. Ein Kabel vom Rack im UG zur Dose im OG hat eine Länge, in der beide Decken stecken.
3. Die Kabelzugliste nennt, über welchen Steigepunkt ein Kabel läuft.

## Geschoss am Plan

- `FloorplanPage.geschoss?: number`: 0 = Erdgeschoss, 1 = 1. OG, −1 = UG. Leer = der Plan nimmt
  an Geschossübergängen nicht teil. Mehrere Pläne dürfen dasselbe Geschoss haben (Bauteil A, B).
- Höhe eines Geschosses = Raumhöhe des Plans (`deckenhoeheM`, gibt es schon) + Deckenstärke
  (`KabelEinstellungen.deckeM`, Standard 0,30 m, je Projekt änderbar).
- Die Ebene „Kabel“ zeigt das Geschoss des Plans; ein Vorschlag kommt aus dem Namen
  („EG“, „1. OG“, „UG“).

## Der Steigepunkt

```ts
interface Steigepunkt {
  id: string;
  /** „ST1“ – fortlaufend, änderbar. */
  name: string;
  /** Plan → Ort auf dem Blatt (Papier-mm). Ein Eintrag je Plan, in dem er steht. */
  orte: Record<string, { x: number; y: number; ausgerichtet?: boolean }>;
}
```

Gespeichert einmal am Projekt (`SchematicFile.steigepunkte`), nicht je Plan: ein Punkt, mehrere
Blätter.

- **Setzen:** Werkzeug „Kabel“ bekommt die Art „Steigepunkt“. Ein Klick setzt ihn; in den
  Eigenschaften steht „reicht von … bis …“ (Geschosse). Standard: das Geschoss darüber und
  darunter, soweit es Pläne dafür gibt.
- **Automatisch in den Nachbargeschossen:** Für jeden Plan im Bereich entsteht ein Ort.
  - Gibt es zwischen den beiden Plänen schon einen ausgerichteten Steigepunkt, wird der neue
    über dessen Versatz und das Maßstabsverhältnis gesetzt und gilt als ausgerichtet.
  - Sonst erscheint er an derselben Blattposition, gestrichelt, mit dem Vermerk „ausrichten“.
    Einmal an die richtige Stelle geschoben, gilt er als ausgerichtet, und jeder weitere
    Steigepunkt zwischen diesen Plänen sitzt von selbst richtig.
- **Verschieben** in einem Plan ändert nur den Ort in diesem Plan. **Löschen** fragt nach, wenn
  Kabel daran hängen, und löscht ihn in allen Plänen; „aus diesem Plan nehmen“ gibt es einzeln.
- **Darstellung:** Kreis mit Pfeil nach oben, unten oder beidem, Name daneben, in Ansicht, PDF
  und Legende. Ein Klick auf den Pfeil springt in den Plan darüber oder darunter.

## Kabel am Steigepunkt

- `KabelEnde` bekommt `{ art: "steigepunkt"; id: string }`. Das Werkzeug rastet am Steigepunkt
  ein wie an einem Symbol.
- **Fortsetzen:** Endet ein Kabel mit Bezug an einem Steigepunkt, bietet der Plan darüber oder
  darunter „hier fortsetzen“ an; das neue Kabel beginnt am Punkt und erbt den Bezug.
- **Länge:** Abschnitte desselben Bezugs, die sich an einem Steigepunkt treffen, sind ein Weg.
  Am Punkt kommt der Höhensprung dazu: vom Laufweg im einen Geschoss (Decke, Wand, Boden, Kanal,
  Bühne) zum Laufweg im anderen, über die Geschosshöhen dazwischen. Der Zuschlag in Prozent gilt
  auch dafür; ein Steigepunkt ist kein Schrank-Ende.
- **Längster Weg** (Spannungsfall, CAT-Strecke): läuft über den Steigepunkt durch, statt wie
  heute die längsten Wege je Plan zu addieren.
- **Durchlaufen:** Ein Kabel vom UG ins OG braucht im EG kein gezeichnetes Stück. Reicht der
  Steigepunkt durch das EG, zählt dessen Geschosshöhe von selbst mit.

## CAT

- Die Schätzung ohne Kabel (heute: rechtwinklig zum Panel-Symbol im selben Plan) geht über den
  nächsten Steigepunkt, wenn das Panel in einem anderen Geschoss steht: Weg zum Punkt,
  Höhensprung, Weg vom Punkt zum Panel. Die 90-m-Warnung gilt unverändert.

## Listen

- Kabelzugliste: Spalte „Bemerkung“ nennt „über ST1“ (mehrere mit Komma). Die Länge ist eine
  Zeile je Kabel, nicht je Geschoss.
- Kabelliste des Plans: der Abschnitt im Plan mit seiner Länge und dem Verweis „→ ST1“.
- Legende: Zeile „Steigepunkt“.

## Prüfung

- Kabel endet an einem Steigepunkt, im Nachbargeschoss geht nichts weiter: Hinweis in der Ebene
  „Kabel“.
- Steigepunkt noch nicht ausgerichtet: gestrichelt, gezählt in der Ebene.
- Plan mit Steigepunkt ohne Raumhöhe: der Sprung fehlt in der Länge, markiert wie heute „Höhe
  fehlt“.

## Project Structure

- `src/steigepunkte.ts`: Orte ableiten, Versatz zwischen Plänen, Höhensprung, Wege über Pläne
  (store-frei).
- `src/floorplanCables.ts`: `KabelEnde`, Länge und längster Weg über Steigepunkte.
- `FloorplanCableLayer.tsx`, `FloorplanCableProperties.tsx`, `floorplanPdf.ts`: Zeichnen,
  Eigenschaften, PDF.
- `src/catPanels.ts`: Schätzung über den Steigepunkt.

## Testing Strategy

Unit-Tests: Ort im Nachbarplan mit und ohne Ausrichtung (auch bei anderem Maßstab), Höhensprung
über ein und zwei Geschosse, Länge und längster Weg eines Kabels UG → OG, Durchlaufen ohne
Stück im EG, CAT-Schätzung über den Steigepunkt. E2E: Punkt im EG setzen, im OG erscheint er;
Kabel in beiden Plänen, eine Zeile in der Kabelzugliste mit „über ST1“.

## Boundaries

- Immer: ein Steigepunkt ist ein Objekt des Projekts, nie zwei lose Punkte mit gleichem Namen.
- Nie: Pläne still gegeneinander verschieben; ausgerichtet wird nur über den Ort eines Punkts.
- Nicht Teil: 3D-Ansicht, Schachtbelegung (wie viele Kabel passen), Brandschottung, Trassen
  über Geschosse.

## Success Criteria

- Rechenbeispiel: UG (2,50 m) → EG (3,00 m) → OG, Decken 0,30 m, Kabel an der Decke: Sprung
  UG → OG = 0,30 + 3,00 + 0,30 = 3,60 m über dem Laufweg im UG.
- `tsc -b` und Tests grün; bestehende Längen ohne Steigepunkt bleiben, wie sie sind.

## Open Questions

1. Deckenstärke 0,30 m als Standard, je Projekt änderbar: passt das?
2. Sollen bestehende Textverweise („→ OG“) an Kabeln bleiben dürfen, oder nach und nach durch
   Steigepunkte ersetzt werden (dann mit Umwandeln per Klick)?
3. Brauchst du Steigepunkte auch für Trassen (Bühne, die durch die Decke geht), oder reichen sie
   für Kabel?
