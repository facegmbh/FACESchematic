# Spec: plansymbole-je-symbol

Modul für `CAPABILITY-MAP.md` · hängt ab von `plansymbole-elektro` · Stand 2026-12-15 ·
**freigegeben 15.12.** · im Plan vor Task 121 eingeschoben (Tasks 136–141)

## Objective

Heute trägt die Ebene das Zeichen: Alle Symbole einer Ebene sehen gleich aus. Eine Ebene
„Elektro“ mit Steckdosen, Schaltern und Leuchten geht deshalb nicht. Außerdem lassen sich die
Normzeichen einfärben, füllen und umranden, und gedreht wird nur per Rechtsklick.

Jean-Luc, 15.12.: „In der Ebene Elektro soll es ja verschieden echte Symbole geben. Die Elektro
Symbole darf man dann auch keine Option zum Ändern haben, höchstens Hintergrundfarbe auf weiß
setzen. Außerdem braucht man direkte Dreh-Buttons für 90-Grad-Schritte.“ Und: „Das sollte als
Flag an allen Plansymbolen hängen, also Sicherheitstechnik und Elektro.“

Erfolg heißt:
1. In einer Ebene „Elektro“ stehen Schutzkontaktsteckdose, Schalter und Leuchte nebeneinander.
   Die Legende hat für jedes Zeichen eine Zeile.
2. Ein Normzeichen (Elektro oder Sicherheitstechnik) ist immer schwarz. Einstellbar ist nur
   „Weißer Hintergrund“.
3. Mit ⟲ / ⟳ in den Eigenschaften drehen sich alle ausgewählten Symbole um je 90°, jedes von
   seinem eigenen Winkel aus.

## Grundsätze

- **Das Flag hängt an der Bibliothek.**
  - `SymbolLibraryDef.normzeichen: true` für BHE (Sicherheitstechnik) und EN 60617 (Elektro,
    mit den eigenen Ergänzungen dort).
  - `istNormzeichen(id)` liest das Flag. Jedes Zeichen aus diesen Bibliotheken ist gesperrt.
  - Hochgeladene Bilder und einfache Formen bleiben gestaltbar.
- **Das Symbol trägt sein Zeichen, die Ebene ist der Behälter.**
  - `FloorplanSymbol.symbolLibraryId` gewinnt über das Zeichen der Ebene.
  - Alte Pläne bleiben unverändert: Ein Symbol ohne eigenes Zeichen zeigt das der Ebene.
- **Eine Stelle löst auf.** `zeichenVon(symbol, group)` liefert das wirksame Zeichen.
  Bildschirm, PDF, Legende, Inventar, Einordnung und MCP fragen nur diese Funktion.

## 1. Daten

- `FloorplanSymbol.symbolLibraryId?: string`: das eigene Zeichen des Symbols.
- `FloorplanSymbolGroup.zeichenTexte?: Record<string, string>`: der Legendentext je Zeichen in
  dieser Ebene. Ohne Eintrag steht dort der Name aus der Bibliothek.
- `symbolFill` erlaubt nur noch Weiß (`"#ffffff"`). In der Oberfläche heißt das „Weißer
  Hintergrund“ und nutzt die bestehende Füllung (`symbolFill.ts`).
- `tintSymbol` entfällt.
- **Migration 55 → 56:**
  - `tintSymbol` wird entfernt.
  - Eine Füllung, die nicht weiß ist, wird entfernt.
  - Weiter ändert sich nichts.

## 2. Normzeichen gesperrt

Hat eine Ebene oder ein Symbol ein Normzeichen, gilt:
- **Der Ebenen-Editor zeigt dafür nur „Weißer Hintergrund“.**
  - Form, Farbe, Glyphe, Umrissfarbe, Umrissstärke, Einfärben und Füllfarbe fallen weg.
  - Die Ebenenfarbe bleibt für Bildschirm-Dinge, die kein Zeichen sind: Anzeigebalken,
    Abdeckungsflächen, wahre Größe.
- **Bildschirm, PDF und Legende zeichnen das Normzeichen immer schwarz**, wie definiert. Mit
  „Weißer Hintergrund“ ist es innen weiß gefüllt.
- **MCP:** `update_floorplan_group` nimmt bei Normzeichen weder Farbe noch Füllung an. Die Antwort
  nennt den Grund.

## 3. Ebene als Behälter

- **Ziehen aus der Palette:**
  - Ist eine Ebene ohne Gerätevorlage aktiv, landet das Symbol dort mit eigenem Zeichen.
  - Sonst landet es in der Ebene nach seiner Paletten-Gruppe, „Elektro“ oder
    „Sicherheitstechnik“. Die Ebene wird angelegt, wenn sie fehlt.
  - Eine Ebene je Zeichen entsteht nicht mehr.
- **Zeichen ändern:** Für die Auswahl gibt es „Zeichen…“ in den Eigenschaften und im
  Kontextmenü. Es öffnet dieselbe Auswahl wie die Palette. Gerätesymbole sind ausgenommen, ihr
  Zeichen kommt vom Modell.
- **Legende:**
  - Eine Zeile je Ebene **und** Zeichen, gezählt je Zeichen.
  - Der Text ist `zeichenTexte` oder der Bibliotheksname.
  - Eine Ebene mit nur einem Zeichen sieht aus wie heute (Ebenen-Name, Beschreibung).
- **Inventar:** Die Kategorie kommt aus dem Kapitel des Zeichens des Symbols, nicht der Ebene.
- **Umbenennen** einer Ebene setzt kein Zeichen mehr. `elektroSymbolFuerName` bleibt nur beim
  Anlegen einer Ebene ohne Zeichen, damit MCP-Ebenen wie „Steckdosen“ nie bloße Formen werden.

## 4. Einordnung nach Zeichen statt Ebenenname

`symbolArt(symbol, group)` gibt zurück: `datendose` (mit Ports), `steckdose`, `leuchte`, `herd`,
`schalter`, `schrank` oder `undefined`. Grundlage ist das Kapitel und die ID des wirksamen
Zeichens. Fehlt das Zeichen, gilt wie bisher der Ebenenname (alte Pläne).

Es ersetzt die Namensregeln in:
- `istDatendose`, `portsAusName` und `FloorplanDatenField` (Keystone-Duplex → 2 Ports),
- `verbraucherText` (zählt nach Zeichenname: „6 × Schutzkontaktsteckdose, 2 × Leuchte“),
- `vorlageFuer`, `verbraucherVorschlag`, `FloorplanStromkreisField`,
- `hinweise.ts` (Steckdosen-Regel),
- `SCHRANK_NAME` in `floorplanCables.ts` (zusätzlich zum Namen).

Das ist auch die Voraussetzung für die Schritte 2 und 4 von `elektro-schema-verbindung`.

## 5. Drehen

- **Neben dem Winkelfeld in den Symbol-Eigenschaften:**
  - ⟲ und ⟳ drehen um 90°.
  - Der feine Schritt (Standard 15°) bleibt auf R / Shift+R und im Winkelfeld.
- **Jedes ausgewählte Symbol dreht von seinem eigenen Winkel aus.** Das Ergebnis liegt in
  0–359°.
  - Das behebt einen Fehler im Kontextmenü (`FloorplanSymbolContextMenu.tsx:68`): Alle
    ausgewählten Symbole bekamen den Winkel des ersten plus 90.
  - Denselben Fehler haben die Knöpfe im Panel.
- **Ein gemeinsamer Helfer `drehe(symbole, grad)`** für Panel, Kontextmenü und Tastatur.

## Project Structure

- `src/symbolLibrary.ts`: Flag `normzeichen`, `istNormzeichen`.
- Neu `src/planZeichen.ts`: `zeichenVon`, `symbolArt`, `drehe`.
- `src/types.ts`, `src/migrations.ts`: v56.
- `src/components/FloorplanSymbolSvg.tsx`, `FloorplanRenderer.tsx`, `src/floorplanPdf.ts`
  (Raster-Zwischenspeicher je Zeichen, Füllung und Winkel statt je Ebene), `src/floorplan.ts`
  (`buildLegendRows`), `src/inventar.ts`.
- `src/components/FloorplanOptionsPanel.tsx` (Editor, Drehknöpfe, „Zeichen…“),
  `FloorplanSymbolContextMenu.tsx`.
- `src/catVerkabelung.ts`, `src/components/FloorplanDatenField.tsx`, `src/verteiler/verbraucher.ts`,
  `src/verteiler/hinweise.ts`, `src/components/FloorplanStromkreisField.tsx`,
  `src/floorplanCables.ts`.
- `src/mcpBridge.ts`, `src/mcp/protocol.ts`, `mcp-server/src/tools.ts`.

## Testing Strategy

**Unit-Tests:**
- `zeichenVon` (eigenes vor Ebene, alter Plan).
- `istNormzeichen` für BHE- und qet-IDs.
- Migration v56.
- Legende mit drei Zeichen in einer Ebene.
- `symbolArt` für Steckdose, Keystone-Duplex, Leuchte und alten Ebenennamen.
- `verbraucherText` nach Zeichen.
- `drehe` mit zwei Symbolen in verschiedenen Winkeln.

**E2E:**
- Drei Zeichen in die Ebene „Elektro“ ziehen. Die Legende hat drei Zeilen.
- Der Editor zeigt nur „Weißer Hintergrund“.
- ⟳ dreht zwei Symbole je um 90°.
- Im PDF ist das Zeichen schwarz mit weißem Grund.

## Boundaries

- **Immer:** Alte Pläne sehen nach dem Öffnen gleich aus, bis auf Einfärben und Füllfarben bei
  Normzeichen.
- **Nie:** Ein Normzeichen bekommt Farbe. Gerätesymbole (mit Vorlage) wechseln ihr Zeichen von
  Hand.
- **Nicht Teil:**
  - eigene Zeichen hochladen als Bibliothek,
  - Ebenen-Sätze,
  - Drehen um beliebige Punkte.

## Entschieden (15.12.)

1. **Flag je Bibliothek.** Alle BHE- und EN-60617-Zeichen sind Normzeichen. Auch Architektur
   und Zähler gehören dazu, weil sie aus derselben Bibliothek kommen.
2. **„Weißer Hintergrund“ gilt je Ebene,** nicht je Symbol.
3. **Ebenenfarbe bleibt** für Anzeigebalken und Abdeckung, nie für das Zeichen.

## Open Questions

Keine.
