# Spec: elektro-schema-verbindung

Modul für `CAPABILITY-MAP.md` · hängt ab von `cat-verkabelung`, `verteiler-grundriss` · Stand
2026-12-14 · **freigegeben 14.12.**

## Objective

Grundriss, Schema und Verteiler beschreiben dieselbe Anlage, wissen aber kaum voneinander. Dieses
Modul verbindet sie an zwei Stellen:

1. **Netzwerk:** Der ganze Weg Switch → Patchkabel → Patchpanel → Verlegekabel → Dose →
   Patchkabel → Endgerät ist sichtbar und ausgewertet, ohne das Schema zu überladen.
2. **Strom:** Jedes Gerät im Schema zeigt an seinem 230-V-Eingang den LS-Kreis, an dem es hängt.
   Der Verteiler kennt umgekehrt die Geräte auf seinen Kreisen.

Jean-Luc, 14.12.: „Ich will den vollständigen Weg von Switch über Patchpanel zu Gerät irgendwie
darstellen. Aber ohne Chaos. Zum Stromlaufplan hin will ich, dass ich an alle Geräte kleine Flags
an die 230V-Eingänge mache, die den LS-Kreis darstellen.“

Erfolg heißt:
1. Eine Kamera hängt im Schema mit **einer** gestrichelten Linie am Switch. Am Kamera-Ende steht
   „PP1.07 · 0.03-2“. Die Kabelliste zeigt drei Kabel: Patchkabel, Verlegekabel, Patchkabel. Der
   Switch-Port gilt als belegt, und PoE wird gezählt.
2. Ob man im Schema oder im Grundriss anfängt: Beide Wege führen zu denselben Daten.
3. Der Netzteil-Eingang der Kamera trägt ein Fähnchen „-F1.3“. Nummeriert der Verteiler neu,
   stimmt das Fähnchen trotzdem. Im Verteiler steht die Kamera unter „Verbraucher“ von -F1.3.

## Grundsätze

- **Die Linie im Schema ist die logische Verbindung.** Patchpanel und Dose sind Stationen auf
  der Linie, keine eigenen Kästen. Entscheidung 1 aus `cat-verkabelung` gilt weiter: Die Dose
  lebt nur im Plan.
- **Jeder Fakt steht an genau einer Stelle:**
  - Der Weg steht an der Linie (`patchHops`).
  - Die Zuordnung Dose ↔ Panel-Port steht an der Dose.
  - Der Stromkreis steht am Port des Geräts.
  - Alles, was angezeigt wird (Schilder, Fähnchen, Listen), wird berechnet und nie als Text
    abgelegt.
- **Ein gezeichnetes Panel bleibt erlaubt.** Wer das Panel als Gerät ins Schema zeichnet, bekommt
  dieselbe Auswertung wie mit Stationen.
- **Hinten am Panel-Port liegt die Dose.** Diese eine Regel gilt für beide Wege, gezeichnet und
  als Station.

## Schritt 1: Dose als Station, Fehler beheben

**1a Fester Port statt Platznummer.**
- `DatenPort` wird zu `{ panelNodeId; portId }`.
- Migration 54 → 55: `nr` wird zu `panelPlaetze(panel)[nr - 1].id`. Lässt sich ein Eintrag nicht
  auflösen, bleibt er als tote Belegung stehen, und die Prüfung meldet ihn.
- Die angezeigte Nummer („PP1.07“) wird weiter aus der Lage des Ports berechnet. Sie folgt also
  dem Port. Wird ein Port mit Dose ausgeblendet, meldet das die Prüfung.

**1b Dose und Verbindung auf demselben Port.**
- `addEdgePatchHop` nimmt einen Port mit Dose an. Die Sperre in `store.ts` (Dose am Port)
  entfällt.
- `belegen` überspringt nur Ports, deren **Rückseite** im Schema schon verbunden ist.
- Die Patchfeld-Seite bietet für einen Port mit Dose die Vorderseite zum Verbinden an.

**1c Seite am Panel: Switch vorne, Dose oder Gerät hinten.** Beim Aufteilen einer Linie mit
Station kommt die Seite des Panels heute aus der Richtung der Linie (`getPatchSegments`:
ankommend hinten, abgehend vorne). Neu gilt, mit und ohne Dose (Jean-Luc, 14.12.):
- Die Seite des Switches geht immer nach **vorne**.
- Die andere Seite geht immer nach **hinten**: zur Dose, sonst direkt zum Gerät.
- Als Switch zählt die Rolle wie in `netzTopologie` (Switch, Router, Firewall).
- Hat keines der beiden Enden diese Rolle (z. B. HDMI über ein Keystone-Feld), bleibt die
  heutige Regel nach der Richtung der Linie.
- Bestehende Linien drehen sich damit in der Kabelliste um, wenn sie bisher falsch herum lagen.
  Die Kabel-Beschriftungen (`patchSegments`) wandern mit.
- Eine Dose darf nur an der letzten Station vor dem Endgerät liegen. Sonst meldet es die Prüfung.

**1d Netzwerk-Auswertung.**
- Endet ein Lauf an der Vorderseite eines Panel-Ports und liegt hinten nur eine Dose,
  verzeichnet `netzIndex` den Lauf bis zur Dose. Das Endgerät heißt dann „offen“.
- Der Switch-Port gilt damit als belegt. Er fällt nicht mehr auf „Reserve“ oder „aus“, und PoE
  wird gezählt, sobald das Endgerät bekannt ist.
- Bei einem gezeichneten Panel mit einer Linie hinten zum Endgerät läuft die Verbindung über die
  Dose an diesem Port.

**1e Eine Panel-Liste.**
- Dosen lassen sich nur auf Geräte vom Typ `patch-panel` legen.
- `panelsVon` und `dosenAnPorts` nutzen dieselbe Quelle.
- Wanddosen-Geräte stehen nicht mehr zur Wahl.
- Alte Panels mit Ein- und Ausgang zählen ihre Plätze richtig, nicht doppelt.

**1f Prüfung sichtbar.** `datenPruefung` erscheint in der Prüfung des Grundrisses und auf der
Patchfeld-Seite. Gemeldet wird: fehlendes Panel, toter Port, doppelte Belegung, ausgeblendeter
Port, Dose nicht an der letzten Station, über 90 m.

## Schritt 2: Verknüpfen und Anzeigen

**2a Aus dem Schema.**
- Im Kontextmenü der Linie gibt es „Über Dose …“. Es öffnet eine Liste der Dosen ohne
  Verbindung, mit Nummer, Raum und Dose, sortiert nach Raum.
- Die Wahl setzt die Station auf den Panel-Port der Dose.
- Der Zuweisen-Modus der Patchfeld-Seite nimmt Ports mit Dose an.

**2b Aus dem Grundriss.**
- Die Eigenschaften der Dose bekommen je Anschluss ein Feld „Endgerät“.
- Zur Auswahl stehen die Ethernet-Verbindungen im Schema, die noch über keine Dose laufen, z. B.
  „Switch-OG P3 → Kamera 2“.
- Hat die Dose noch kein Panel, wird sie zuerst auf den nächsten freien Port eines gewählten
  Panels gelegt (`belegen`).
- Gespeichert wird dasselbe wie in 2a: die Station an der Linie.

**2c Schild an der Linie.**
- Am Ende auf der Dosen-Seite zeichnet `OffsetEdge` ein berechnetes Schild, z. B.
  „PP1.07 · 0.03-2“.
- Bei mehreren Stationen ohne Dose zeigt es die letzte Station („PP1.07“).
- Bei einem getrennten Linienpaar (Stub) steht das Schild am Stub des Endgeräts.
- Eine Einstellung je Projekt regelt die Anzeige: aus / Nummer / Nummer und Raum.

**2d Linienart.** Gestrichelt für Ethernet geht heute schon über `signalLineStyles`. Neue
Projekte bekommen es voreingestellt (Entscheidung 1).

**2e Kabel.**
- Eine Station mit Dose ergibt drei Kabel:
  - A: Patchkabel Switch → PP vorne.
  - B: Verlegekabel PP hinten → Dose. Typ und Länge kommen aus `cat-verkabelung`.
  - C: Patchkabel Dose → Endgerät.
- `patchSegments` sind nach Position gespeichert. Kommt das Kabel zur Dose dazu, rücken die
  Einträge auf der Dosen-Seite nach, damit keine Beschriftung auf das falsche Kabel rutscht.
- Die Kabelzugliste führt das Verlegekabel nur einmal, wie heute als Zeile der Dose, jetzt mit
  dem Endgerät in der Bemerkung.

**2f Listen und Export.**
- Die Patchfeld-Seite und der Belegungsplan zeigen „Switch-OG P3 → PP1.07 ← 0.03-2 → Kamera 2“.
- In der Switch-Tabelle steht unter Gegenstelle „Kamera 2 · PP1.07 · 0.03-2“.
- `netzwerk.export` (`ueberPatchfeld`) liefert Port, Nummer und Dose, nicht nur das Panel.

**2g MCP.** Eine Verbindung lässt sich über die Dosennummer legen und lesen, z. B. „PP1.07“.

## Schritt 3: Stromkreis-Fähnchen

**3a Daten.** Ein neues Feld `Port.stromkreis?: StromkreisRef` (`{ pageId; abgangId }`, Typ aus
`verteiler/verbraucher.ts`). Gespeichert wird nur der Verweis, wie am Grundriss-Symbol.

**3b Welcher Port ist ein 230-V-Eingang?**
- `istNetzEingang(port, device)` prüft:
  - Signal `power` oder `power-l1..l3`.
  - Richtung Eingang.
  - Stecker IEC, Schuko, powerCON oder CEE 230 V.
  - Bezeichnung ohne „DC“.
- Die Regel entscheidet nur, wo „Stromkreis setzen“ angeboten wird. Ein Port mit gesetztem
  Stromkreis zeigt sein Fähnchen immer.

**3c Fähnchen.**
- Ein kleines Fähnchen mit Spitze zum Port steht neben der Port-Bezeichnung im Gerät, nicht
  außerhalb. So kreuzt es keine Linien. Das Muster ist `ampLoadBadges`, gezeichnet in
  `DeviceNode`.
- Text: „-F1.3“, bei mehreren Verteilern mit Kürzel (Schritt 4).
- Tooltip: Verteiler, LS mit Charakteristik und Nennstrom, Phase, Ziel.
- Ein toter Verweis zeigt ein rotes „?“.
- Ein Schalter in der Ansicht blendet die Fähnchen aus.
- Im PDF erscheinen die Fähnchen automatisch (DOM-Aufnahme). Im DXF kommt ein Text am Port dazu.

**3d Setzen.**
- Port-Kontextmenü „Stromkreis …“. Die Auswahl ist dieselbe wie in `FloorplanStromkreisField`,
  inklusive „+ neuer LS“.
- In den Geräte-Eigenschaften lässt sich der Kreis auch bei Mehrfachauswahl setzen; er gilt dann
  für alle Netz-Eingänge.

**3e Ableiten, wenn kein eigener Eintrag da ist.**
- Ableitungen werden blasser gezeichnet. Der Tooltip nennt die Herkunft.
- Herkünfte, in dieser Reihenfolge:
  1. Grundriss-Symbol des Geräts (`deviceNodeId`) mit `stromkreis`.
  2. Strom-Kette im Schema: Steckt der Netz-Eingang an einer Steckdosenleiste oder Distro, erbt
     das Gerät deren Kreis. Die Kette wird wie in `powerReport` verfolgt.
- Weichen eigener Eintrag und Ableitung voneinander ab, gibt es einen Hinweis.

**3f MCP.** Stromkreis am Port setzen und lesen. `powerReport` bekommt eine Spalte „Stromkreis“.

## Schritt 4: Verteiler-Kürzel und Verbraucher

**4a Kürzel.**
- Neues Feld `VerteilerPage.kuerzel?: string`, z. B. „UV1“.
- Gezeigt wird das Kürzel, sobald das Projekt mehr als einen Verteiler hat. Format siehe Frage 4.
- Dasselbe Format gilt für das Fähnchen, das Schild im Grundriss und `stromkreisName`.

**4b Verbraucher aus dem Schema.**
- `verbraucherJeAbgang` zählt Geräte mit eigenem oder abgeleitetem Kreis mit. Ein Gerät, das schon
  über sein Grundriss-Symbol drin ist, wird nicht doppelt gezählt.
- Das wirkt sich aus auf:
  - `verbraucherText` („4 × Steckdose · Kamera 2, Switch-OG“),
  - die Spalte „Verbraucher“ der Stromkreisliste,
  - `verknuepfungsBefunde`,
  - die Leistung für den Spannungsfall (`hinweisKontext`, `powerDrawW`).
- `toteVerweise` zählt tote Verweise an Ports mit.
- Ein Klick auf ein Gerät unter „Verbraucher“ springt ins Schema und markiert das Gerät.

## Daten (neu)

| Feld | Wo | Schritt |
|---|---|---|
| `DatenPort.portId` (statt `nr`) | `types.ts`, Migration 54 → 55 | 1 |
| Einstellung Schild an der Linie | Projekt | 2 |
| `Port.stromkreis?: StromkreisRef` | `types.ts` | 3 |
| `VerteilerPage.kuerzel?` | `types.ts` | 4 |

## Project Structure

- `src/patchDosen.ts`, `src/catVerkabelung.ts`, `src/catPanels.ts`: Port statt Nummer, eine
  Panel-Liste, Prüfung.
- `src/patchCircuits.ts`: Seite der Dose, Kabel B.
- `src/netzTopologie.ts`, `src/switchPorts.ts`, `src/netzExport.ts`: Lauf bis zur Dose.
- `src/store.ts`: Station mit Dose, Stromkreis am Port.
- `src/components/OffsetEdge.tsx`: Schild an der Linie.
- `src/components/EdgeContextMenu.tsx`, `src/components/FloorplanDatenField.tsx`: Verknüpfen.
- Neu `src/stromkreisFahnen.ts`: Netz-Eingang erkennen, Fähnchen berechnen, Ableitung.
- `src/components/DeviceNode.tsx`, `src/components/PortContextMenu.tsx`: Fähnchen, Setzen.
- `src/verteiler/verbraucher.ts`, `src/verteiler/hinweise.ts`, `src/verteiler/listen.ts`:
  Verbraucher aus dem Schema, Kürzel.
- `src/dxfExport/`: Fähnchen als Text.
- MCP-Werkzeuge im Odoo-Connector: Dose und Stromkreis.
- Jede Stufe bekommt einen Eintrag in `src/releaseNotes.ts`.

## Testing Strategy

**Unit-Tests:**
- Migration `nr` → `portId`, inklusive totem Eintrag.
- Seite am Panel bei Switch → Kamera und bei Kamera → Switch, mit und ohne Dose. Ohne Switch
  an beiden Enden gilt die Richtung der Linie.
- Drei Kabel mit nachrückenden `patchSegments`.
- `netzIndex` mit Lauf bis zur Dose, ohne Endgerät.
- `istNetzEingang` gegen typische Vorlagen: IEC AC, „12V DC In“, powerCON, zwei Eingänge.
- Ableitung über Grundriss und Steckdosenleiste.
- Fähnchen nach Neunummerierung im Verteiler.
- `verbraucherJeAbgang` ohne Doppelzählung.

**E2E:**
- Sechs Doppeldosen auf ein Panel legen.
- Eine Kamera im Schema über „Über Dose …“ verbinden. Schild, Kabelliste und Switch-Tabelle
  prüfen.
- Am Netz-Eingang einen Stromkreis setzen. Fähnchen und Verbraucher im Verteiler prüfen.

## Boundaries

- **Immer:**
  - Bestehende Wege nutzen: `patchHops`, Patchfeld-Seite, `StromkreisRef`, das Badge-Muster.
  - Alte Projekte öffnen ohne Verlust.
- **Nie:**
  - Die Dose als Gerät ins Schema setzen.
  - Text eines Fähnchens oder Schilds speichern.
  - Bestehende Belegungen ohne Nachfrage umhängen.
- **Nicht Teil:**
  - LWL-Strecken.
  - VLAN und Switch-Konfiguration.
  - Strom-Kreise über DC-Netzteile.
  - Messprotokolle.

## Abhängigkeit

An der Patchfeld-Seite arbeitet gerade eine andere Sitzung (`PatchPanelRenderer.tsx`,
`patchCircuits.ts`, `keystoneModule.ts`). Schritt 1 beginnt nach deren Commit.

## Entschieden (Jean-Luc, 14.12.: „Nimm die Vorbelegungen“)

1. **Linienart:** Ethernet ist in neuen Projekten gestrichelt voreingestellt. Bestehende Projekte
   bleiben unverändert.
2. **Schild an der Linie:** Kurzform „PP1.07 · 0.03-2“. Den Raum zeigt der Tooltip.
3. **Endgerät aus dem Grundriss:** nur bestehende Netzwerk-Linien, keine neue Linie zum Switch.
4. **Format mit Kürzel:** „UV1 -F1.3“. Das Kürzel steht nur, wenn das Projekt mehr als einen
   Verteiler hat.
5. **Fehlender Stromkreis:** keine Markierung am Gerät, nur in der Prüfung.
6. **Kaskade:** Die Dose liegt immer an der letzten Station vor dem Endgerät; Dose → Dose gibt es
   nicht.
7. **Seite am Panel:** Der Switch ist immer vorne, Dose oder Gerät immer hinten (1c).

## Open Questions

Keine.
