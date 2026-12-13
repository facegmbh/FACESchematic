# Spec: grundriss-kabel

Modul für `CAPABILITY-MAP.md` · hängt ab von `verteiler-grundriss` · Stand 2026-12-13 · **Entwurf**

## Objective

Kabel werden **im Grundriss gezeichnet** und gehören zu etwas, das es im Projekt schon gibt:
zu einem **Abgang im Stromlaufplan** oder zu einer **Verbindung im Schema**. Der Weg im Plan
ergibt die Länge; sie steht danach im Stromlaufplan, in der Kabelliste und in der Stückliste.

Jean-Luc, 13.12.: „Kabel im Grundriss möchte ich aber auch. Entweder mit Bezug zum
Stromlaufplan oder dem Schema.“

Erfolg heißt:
1. Der Monteur sieht im Plan, wo welches Kabel läuft und wie es heißt.
2. Die Kabelmeter je Typ stimmen ohne Nachmessen von Hand.
3. Kein Kabel wird zweimal angelegt: Nummer, Typ und Farbe kommen aus Stromlaufplan oder Schema.

## Das Kabel

```ts
interface FloorplanCable {
  id: string;
  /** Weg auf dem Blatt, Papier-mm. */
  punkteMm: { x: number; y: number }[];
  verlegung: "decke" | "wand" | "boden" | "kanal" | "buehne";
  /** Kanal und Bühne: Höhe über dem Boden, Meter; leer = Standard des Plans. */
  hoeheM?: number;
  /** Woran die Enden hängen: Symbol, oder ein Verweis aus dem Plan hinaus. */
  von?: KabelEnde;
  nach?: KabelEnde;
  bezug?:
    | { art: "abgang"; pageId: string; abgangId: string }      // Stromlaufplan
    | { art: "verbindung"; edgeId: string };                    // Schema
  /** Nur ohne Bezug: eigener Typ und eigene Nummer. */
  typ?: string;
  nummer?: string;
  /** Zuschlag von Hand, Meter (Schleife, Reserve im Schrank). */
  zuschlagM?: number;
}
type KabelEnde =
  | { art: "symbol"; symbolId: string }
  | { art: "verweis"; text: string; hoeheM?: number };   // "UV1", "→ OG", Steigleitung
```

`FloorplanPage.cables?: FloorplanCable[]`, dazu `deckenhoeheM?` am Plan und `montagehoeheM?` am
Symbol (Lautsprecher behalten `speaker.mountHeightM`, das gilt dort als Montagehöhe).

## Bezug

| Bezug | Nummer, Typ, Farbe | Länge geht nach |
|---|---|---|
| **Abgang** (Stromlaufplan) | Kabelnummer und Leitung des Abgangs (`-W3`, NYM-J 3×1,5) | `abgang.leitung.laengeM` |
| **Verbindung** (Schema) | Kabel-ID, Kabeltyp und Signalfarbe der Verbindung | `ConnectionData.cableLength` |
| **ohne** | am Kabel selbst | nur Kabelliste des Plans |

- Mehrere Kabel dürfen denselben Bezug haben (Stichleitungen eines Stromkreises, Abschnitte auf
  zwei Geschossen). Zurückgeschrieben wird die **Summe**; für den Spannungsfall zählt der
  **längste Weg** vom Verteiler zum entferntesten Verbraucher.
- Eine von Hand eingetragene Länge wird nicht überschrieben: das Feld zeigt „aus Grundriss:
  23,4 m“ mit Schaltfläche „übernehmen“; ohne Handwert gilt der Grundriss-Wert direkt.
- Vorschlag beim Zeichnen: Endet das Kabel an einem Symbol mit Stromkreis, wird dessen Abgang
  vorgeschlagen. Verbindet es zwei Symbole, deren Geräte im Schema verbunden sind, wird diese
  Verbindung vorgeschlagen (bei mehreren: Auswahl).
- Bezug verschwindet (Abgang oder Verbindung gelöscht): Kabel bleibt, Prüfung meldet es.

## Länge

`Länge = Strecke im Plan × Maßstab + Höhenanteil je Ende + Zuschlag`

| Verlegung | Höhenanteil je Ende |
|---|---|
| Decke | Deckenhöhe − Montagehöhe |
| Boden | Montagehöhe |
| Kanal (Brüstungs-, Wand-, Unterflurkanal) | Unterschied zwischen Kanalhöhe und Montagehöhe; Standard Kanalhöhe 1,10 m, Unterflur 0 m |
| Bühne (Kabelbühne, Gitterrinne, Pritsche) | Bühnenhöhe − Montagehöhe; Standard Bühnenhöhe = Deckenhöhe − 0,30 m |
| Wand | Das Kabel läuft in der oberen Installationszone, 30 cm unter der Decke (DIN 18015-3: 15 bis 45 cm): Deckenhöhe − 0,30 m − Montagehöhe |

- Ende als Verweis: `hoeheM` als Höhenanteil (Steigleitung, Weg zum Verteiler).
- Fehlt Deckenhöhe oder Montagehöhe, zählt der Anteil 0 und das Kabel zeigt „ohne Höhe“.
- Projektweiter Zuschlag in Prozent (Standard 10 %) und fest je Ende an Verteiler, Rack oder
  Patchpanel (Standard 2 m), einstellbar in den Planoptionen (Jean-Luc, 13.12.). Dort auch der
  Abstand der Installationszone zur Decke.
- Plan ohne Maßstab: keine Länge, Hinweis „Maßstab setzen“.

## Bedienung

- Werkzeug **Kabel** (Taste `W`) in der Grundriss-Leiste: Klick für Klick, rastet an Symbolen
  und Wänden ein, `Shift` hält rechtwinklig, Doppelklick oder `Enter` beendet das Kabel, `Esc`
  das Werkzeug. Ein Klick auf das Ende eines Kabels setzt es fort; ein Klick auf ein Symbol
  mitten im Kabel beginnt eine Stichleitung mit demselben Bezug.
- Verlegung vor dem Zeichnen in der Leiste wählen, danach in den Eigenschaften änderbar.
- Eigenschaften: Bezug (Auswahl mit Suche), Verlegung, Typ/Nummer (nur ohne Bezug), Zuschlag,
  Länge mit Aufschlüsselung (Strecke, Höhe, Zuschlag).
- Punkte ziehen, einfügen (Klick auf Strecke), löschen. Rechtsklick: Bezug wählen, Verlegung,
  „Im Stromlaufplan zeigen“ / „Im Schema zeigen“, Löschen.
- Vom Verteiler und vom Schema aus: „Im Grundriss zeigen“ am Abgang bzw. an der Verbindung.

## Darstellung

- Farbe: Signalfarbe der Verbindung bzw. Gewerk-Farbe (Stark­strom), ohne Bezug grau.
- Linienart je Verlegung: Decke durchgezogen, Wand gestrichelt, Boden gepunktet, Kanal und
  Bühne als Doppellinie (Kanal schmal, Bühne breit).
- **Kanäle und Bühnen als eigene Strecke** (Jean-Luc, 13.12.: im Gewerbe oft nur in Kanälen und
  auf Bühnen): Eine Kanal- oder Bühnenstrecke wird einmal gezeichnet (Art, Höhe, Breite). Kabel
  rasten darauf ein und laufen mit; an der Strecke steht, wie viele Kabel darin liegen. Die
  Strecke selbst zählt mit Metern und Art in die Stückliste.
- Beschriftung an der Strecke: Kabelnummer, wahlweise mit Typ und Länge.
- Eigene Ebene „Kabel“ (Auge, gilt auch im PDF), je Gewerk schaltbar wie die Symbole.
- Legende: Block „Kabel“ mit Linienarten und Metern je Kabeltyp.

## Listen

- **Kabelzugliste** für den Elektriker (PDF und CSV, Menü Export und Bericht): eine Zeile je
  Kabel über alle Pläne des Projekts. Spalten: Nr., Typ, von (Ort · Gerät · Klemme/Port), nach
  (Ort · Gerät/Dose · Port), Verlegung, Länge mit Zuschlag, Bemerkung, dazu leere Kästchen
  „gezogen“, „aufgelegt“, „geprüft“ zum Abhaken auf der Baustelle.
  - Gruppiert nach Startpunkt (Verteiler, Rack, Patchpanel) oder nach Raum, wählbar; je Gruppe
    die Summe in Metern je Kabeltyp, am Ende die Gesamtsumme je Typ (Bestellmenge).
  - Enthält auch Abgänge und Feldkabel des Schemas, die **nicht** im Grundriss gezeichnet sind:
    mit der Länge, die dort steht, sonst leer, und dem Vermerk „nicht im Plan“.
  - Filter: Gewerk, Kabeltyp, Plan.
- Kabelliste des Plans (Seitenleiste und CSV): Nummer, Typ, von, nach, Verlegung, Länge, Bezug.
- Summe je Kabeltyp über alle Pläne im Bericht „Kabelliste“ (`cableSchedule.ts`): gemessene
  Länge ersetzt dort die Schätzung über Raumabstände.

## Project Structure

- `src/floorplanCables.ts`: Länge, Höhenanteil, längster Weg, Bezug auflösen, Vorschlag.
- `src/components/FloorplanCableLayer.tsx`: Zeichnen und Bearbeiten.
- `FloorplanToolbar.tsx`, `FloorplanSidebar.tsx`, `floorplanPdf.ts`, `floorplan.ts` (Legende),
  `cableSchedule.ts`, `VerteilerProperties.tsx`.

## Testing Strategy

Unit-Tests: Länge je Verlegung, fehlende Höhen, Summe und längster Weg bei Stichleitungen,
Rückschreiben mit und ohne Handwert, toter Bezug, Vorschlag. E2E: Kabel vom Verteiler-Symbol zu
zwei Steckdosen zeichnen, Abgang wählen, Länge erscheint am Abgang; PDF zeigt Kabel und Legende.

## Boundaries

- Immer: Bezug ist ein Verweis; Nummer und Typ werden nie kopiert.
- Erst fragen: Änderungen am Datenformat von `ConnectionData.cableLength` (heute Text).
- Nie: automatisch verlegen. Das Kabel läuft, wo es gezeichnet wurde.
- Nicht Teil: Füllgrad und Belastung von Kanal und Bühne, Leerrohre, automatische Wegsuche,
  Brandschottung.

## Success Criteria

- Ein Kabel mit drei Stichleitungen an einem Abgang ergibt Summe und längsten Weg richtig
  (Rechenbeispiel im Test).
- Ausgeblendete Ebene „Kabel“ fehlt auch im PDF.
- Pläne ohne Kabel sehen aus wie bisher; `tsc -b` und Tests grün.

## Open Questions

Entschieden (Jean-Luc, 13.12.): Zuschlag 10 % und 2 m je Ende; Wand-Verlegung über die obere
Installationszone.

1. Schema-Kabel mit mehreren Verbindungen im selben Mantel (Bündel, Multicore): Bezug auf das
   Bündel statt auf eine Verbindung? Entwurf: zuerst nur einzelne Verbindungen.
