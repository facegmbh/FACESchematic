# Spec: plansymbole-elektro

Modul für `CAPABILITY-MAP.md` · hängt ab von nichts (nutzt die BHE-Bibliothek `src/symbolLibrary.ts`) ·
Stand 2026-11-29 · **gebaut (Tasks 49–53), Freigabe offen**

## Objective

Der Grundriss bekommt die Symbole der Elektro- und Fernmeldeinstallation nach EN 60617-11:
Steckdosen, Schalter, Taster, Leuchten, Fernmelde- und Antennendosen, Zähler. Bisher gibt es
dort nur die BHE-Symbole der Sicherheitstechnik und unsere eigenen Grundformen.

Quelle ist die Symbolbibliothek von QElectroTech (`qelectrotech/qelectrotech-elements`).
Ihre Symbole sind einfache XML-Zeichnungen, die wir einmal in SVG umwandeln. QElectroTech
selbst wird **nicht** installiert, nicht eingebunden und nicht auf dem Server ausgeführt.
Jean-Luc am 29.11.: „Ich hätte es gerne bei uns voll integriert, weil ich nichts
installieren will.“ Alles läuft im Editor wie die BHE-Symbole: Auswahl, Bildschirm, PDF und
Connector.

User Stories:
1. Im Grundriss wähle ich für eine Symbolgruppe oder ein Modell ein Symbol aus BHE **oder**
   EN 60617-11 im selben Dialog und finde es über die Suche („Schutzkontakt“, „Serienschalter“).
2. Steckdosen, Schalter, Leuchten und Fernmeldedosen bekommen ihr Normsymbol von selbst,
   wie heute Kameras und Melder ihr BHE-Symbol.
3. Claude kann über den Connector ein Plansymbol suchen und einer Gruppe zuweisen.
4. Die Symbole funktionieren ohne Anmeldung, also auch in der Ansicht, die Odoo einbettet,
   und offline.

## Quelle und Lizenz

- Repo `github.com/qelectrotech/qelectrotech-elements`, festgehalten auf einem Commit
  (Stand heute `661f5e9ce5caa76277cafd3ebf0e0320fc4af229`, 20.11.2026). Der Umwandler liest
  einen lokalen Klon. Ein neuer Stand wird bewusst geholt, nicht bei jedem Build.
- Lizenz `ELEMENTS.LICENSE`: Die Symbole dürfen ohne Bedingung in Plänen verwendet werden,
  gleich unter welcher Lizenz der Plan steht. Wer sie **außerhalb** eines Plans weitergibt,
  muss CC-BY 3.0 einhalten. Das tun wir mit dem Repo und dem ausgelieferten Verzeichnis,
  also gehört eine Quellenangabe dazu.
- Anders als bei BHE dürfen die Zeichnungen deshalb **ins öffentliche Repo**. Sie liegen
  unter `public/symbols/qet/` mit `LICENSE.md` (Quelle, Commit, CC-BY-3.0-Hinweis, Liste der
  Änderungen: „in SVG umgewandelt, beschnitten, Texte für Bezeichnungen entfernt“).
- Dieselbe Lizenz untersagt, die Symbole als Trainingsdaten für ML-Modelle zu nutzen. Den
  Satz übernehmen wir in `LICENSE.md`. Wenn Claude Symbole in Pläne setzt, ist das kein
  Training.
- Der Programmcode von QElectroTech (GPL-2.0 or later) wird nicht übernommen.

## Umfang

| Quelle | Symbole | Aufnahme |
|---|---|---|
| `10_electric/91_en_60617/en_60617_11` (Installationspläne), Gruppen 03–17 | 126 | ja |
| davon 01, 02 (Kraftwerke), 18 (Flugplatzbefeuerung) | 44 | nein |
| `10_electric/11_singlepole/500_home_installation/30_architectural` | 77 | ja |
| `…/500_home_installation/40_meters` | 10 | ja |
| `…/500_home_installation/20_home_appliances` (Haushaltsgeräte) | 115 | nein (29.11.) |
| `…/500_home_installation/25_V.D.I` | 67 | nein (29.11.) |
| Stromlaufplan-Symbole (`10_allpole`, übrige EN 60617), Herstellerartikel | ~6.100 | nein (siehe Ausblick) |

Zusammen **211 Symbole**. Zwei „Schutzkontaktsteckdose mit Abdeckung“ unter Architektur
(`pc10`, `pc11`) zeichnen das Innenleben statt des Plansymbols und sind ausgenommen (Task 50). Alle haben deutsche Namen.

Kapitel und Namen kommen aus den `qet_directory`- und `<names>`-Einträgen mit `lang="de"`,
ersatzweise `en`. Die Kapitelnummer bleibt erhalten, zum Beispiel „11-13 Steckdosen“, damit
die Ordnung der Norm sichtbar ist.

## Umwandler `tools/qetSymbols.mjs`

```
node tools/qetSymbols.mjs "<Pfad zum Klon von qelectrotech-elements>"
```

Er schreibt `public/symbols/qet/<kapitel>/<name>.svg`, `catalog.json` im Format der
BHE-Bibliothek (`categories[] → { id, no, label, section, symbols[] }`) und `LICENSE.md`. Die
Ausgabe ist deterministisch: gleiche Eingabe, gleiche Bytes. Neu erzeugen ergibt also nur
echte Änderungen im Diff.

Abbildung der `.elmt`-Grundformen (gezählt im gewählten Umfang):

| `.elmt` | Anzahl | SVG |
|---|---|---|
| `line` (x1,y1,x2,y2; `end1/end2` = none/simple/triangle/circle/diamond) | 4.975 | `<line>`, Linienenden als kleine Pfade |
| `rect` (x,y,width,height, optional `rx/ry`) | 851 | `<rect>` |
| `arc` (x,y,width,height,start,angle) | 546 | `<path>` mit Bogen. Qt-Winkel: 0° = 3 Uhr, positiv **gegen** den Uhrzeigersinn, y nach unten |
| `ellipse`, `circle` | 446 | `<ellipse>` |
| `polygon` (x1…xn, `closed`) | 406 | `<polygon>` oder `<polyline>` |
| `text` (x,y Grundlinie, `font`, `text`, `rotation`) | 422 | `<text>` in Liberation Sans / Arial, Inhalt XML-escaped |
| `dynamic_text`, `terminal`, `uuid`, `kindInformations`, `informations` | — | entfallen: Bezeichnungen setzt unser Plan selbst, Anschlusspunkte braucht ein Plansymbol nicht |

Stil (`style="line-style:…;line-weight:…;filling:…;color:…"`):
- `line-weight`: thin 0,5 · normal 1 · hight 2 · eleve 2 (Einheit wie die Koordinaten, also
  QET-Pixel).
- `line-style`: dashed `4 2`, dotted `1 2`, dashdotted `4 2 1 2`.
- `filling` und `color`: Die QET-Namen (black, white, red, green, blue, gray, brun, orange,
  yellow, lightgray …) werden in Hexwerte übersetzt. `bdiag` und ähnliche Schraffuren werden
  als Muster gezeichnet oder, falls zu selten, als `none`, mit Meldung.
- Farben bleiben, wie gezeichnet. Im gewählten Umfang ist fast alles schwarz. Die vorhandene
  Einfärbung (`tintSymbol`) wirkt auf alle gleich.

Zuschnitt: `viewBox` auf die Hülle aller gezeichneten Formen plus halbe Strichbreite plus 1
Einheit Rand. Bezugspunkt (`hotspot`) und Raster von QET spielen keine Rolle, denn der Plan
zentriert das Bild ohnehin (`preserveAspectRatio="xMidYMid meet"`).

Strenge:
- Nur die Elemente der Tabelle werden übersetzt, keine Attribute werden durchgereicht.
- Ein unbekanntes Element oder ein ungültiger Wert lässt das Symbol aus und meldet es. Am
  Ende steht eine Zusammenfassung: „211 umgewandelt, n übersprungen (Grund)“.
- Ein Symbol ohne sichtbare Form wird ebenfalls ausgelassen.
- Der Umwandler liest fremdes XML. Er parst ohne externe Entitäten und schreibt ausschließlich
  selbst erzeugtes SVG. So kommt nichts Ausführbares (Skripte, Links, `foreignObject`) in die
  App.
- XML-Parser: ein kleiner eigener Leser in `tools/qetElement.mjs`, keine neue Abhängigkeit
  (Task 49). Die `.elmt`-Dateien sind flach und regelmäßig.

Ids: `qet:<kapitel>/<datei>`, etwa `qet:11-13-steckdosen/en-60617-11-13-04`. Gebildet aus
dem **Dateinamen**, nicht aus dem deutschen Namen (geändert in Task 49): Übersetzungen werden
upstream viel öfter überarbeitet als Dateien umbenannt, und mehrere Symbole tragen denselben
deutschen Namen. Der Name steht im Katalog.

## Mehrere Bibliotheken in `src/symbolLibrary.ts`

- Eine Liste von Bibliotheken statt der einen festen Basis:
  `{ key: "bhe", base: "/symbols/bhe/", label: "BHE Sicherheitstechnik" }` und
  `{ key: "qet", base: "/symbols/qet/", label: "EN 60617-11 Installation" }`.
- **Alte Pläne bleiben gültig:** Eine Id ohne Präfix ist BHE. Nur neue Bibliotheken bekommen
  ein Präfix. Gespeicherte Daten werden nicht umgeschrieben, eine Migration ist nicht nötig.
- `symbolLibraryUrl(id)` wählt die Basis am Präfix. `findSymbolLibraryEntry`,
  `symbolLibraryName` und `searchSymbolLibrary` suchen über alle geladenen Bibliotheken.
  Jeder Treffer weiß, aus welcher Bibliothek er kommt.
- `loadSymbolLibrary()` lädt beide Kataloge parallel. Fehlt der BHE-Katalog (öffentlicher
  Build, nicht angemeldet), ist QET trotzdem da und umgekehrt. Die bestehende Regel
  „Ablehnung wird nicht gemerkt“ gilt je Bibliothek.
- `symbolLibraryInstalled()` heißt künftig „ist irgendeine Bibliothek da“. Für den Hinweis im
  Dialog gibt es eine Abfrage je Bibliothek.

## Auslieferung

- `public/symbols/qet/` liegt im Repo und damit in jedem Build, auch im öffentlichen und in der
  PWA. 211 SVGs, geschätzt unter 0,5 MB.
- `.gitignore` bleibt bei `public/symbols/bhe/`. `docker/nginx.conf` bekommt **vor** dem
  geschützten `^~ /symbols/` einen eigenen Block `location ^~ /symbols/qet/` ohne
  `auth_request`, mit `expires 1h` und `Cache-Control: public, must-revalidate`. Die Ansicht,
  die Odoo einbettet, und nicht angemeldete Nutzer bekommen die Symbole damit auch.
- Der PWA-Service-Worker legt `/symbols/qet/` (211 SVGs und Katalog, rund 120 KB) **vorab** in
  den Cache (`vite.config.ts`, `globIgnores` nur noch für `/symbols/bhe/`). So zeigt auch der
  Auswahldialog offline alle Symbole, nicht nur schon benutzte. BHE bleibt beim Cachen nach
  Gebrauch, weil es eine Anmeldung braucht (Task 51).
- Am Deploy-Workflow ändert sich nichts.

## Oberfläche

- `SymbolLibraryPicker`: oben ein Schalter „Alle · BHE · EN 60617-11“. Die Kapitelliste wird
  nach Bibliothek gruppiert, die Suche läuft über alle. Unten im Dialog steht die Quelle:
  „EN 60617-11: Symbole aus QElectroTech, CC-BY 3.0“ mit Verweis auf `LICENSE.md`.
- Fehlt nur BHE, zeigt der Dialog weiter den bekannten Hinweis, aber nur über dem BHE-Teil.
- Die Beschriftungen „BHE-Symbol…“ in Geräte-Editor und Symbolgruppen werden zu
  „Plansymbol…“. Der Tooltip nennt beide Bibliotheken. Betroffen sind die Texte in
  `src/i18n/de/floorplan.ts`, außerdem `DeviceEditor.tsx` und `FloorplanOptionsPanel.tsx`.
- Die Einfärbung „in der Farbe der Gruppe“ gilt für beide Bibliotheken gleich.
- Auf Plänen braucht es keine Quellenangabe. Die Lizenz erlaubt die Nutzung in Plänen ohne
  Bedingung.

## Automatische Zuordnung

`defaultSymbolLibraryIdFor` bekommt Regeln für die neue Bibliothek. Die BHE-Regeln gelten
zuerst: Bei Sicherheitstechnik bleibt BHE der Standard, für den Versicherer und den
Sachverständigen. Erst danach greift EN 60617-11, mit eigenen Kapitel- und Namensmustern wie
heute:

| Gerätetyp (Muster) | Kapitel | Namen (bester zuerst) |
|---|---|---|
| `schuko\|socket\|steckdose\|outlet` | 11-13 | Schutzkontaktsteckdose, Steckdose |
| `data.?(socket\|outlet)\|datendose\|rj45.?dose\|netzwerkdose` | 11-13 / Architektur | Fernmeldesteckdose |
| `antenna\|antenne\|sat.?dose\|tv.?dose` | 11-17, 11-08 | Antennensteckdose, Dose |
| `light\|leuchte\|lamp\|downlight\|spot` | 11-15 | Punktleuchte, Leuchte |
| `switch\b` (nur Lichtschalter, nicht Netzwerk-Switch!) und `lichtschalter\|serienschalter\|wechselschalter\|kreuzschalter` | 11-14 | passender Schalter |
| `taster\|push.?button\|klingeltaster` | 11-14 | Taster |
| `meter\|zähler\|zaehler` | Zähler | Elektrizitätszähler |
| `door.?opener\|türöffner\|tueroeffner` | Architektur | Türöffner |

Das Netzwerk-Switch-Problem ist dasselbe wie heute bei „aspirating/pir“: Die Muster werden
verankert und mit einem Test gegen die Gerätetypen der Bibliothek geprüft. Wenn eine Regel
nichts findet, bleibt die gezeichnete Form. Lautsprecher und Mikrofone behalten ihre
heutigen Formen, denn die Beschallungspläne sollen nicht umspringen.

## Connector

- `add_floorplan_group` und `update_floorplan_group` (Katalog `mcp-server/src/tools.ts`,
  Bridge `src/mcpBridge.ts`) nehmen `symbolLibraryId` an und prüfen, dass es die Id gibt.
  Eine unbekannte Id ergibt einen Fehler mit den drei ähnlichsten Treffern.
- Neuer Befehl `search_plan_symbols { query, library?: "bhe" | "qet", limit? }` →
  `[{ id, name, chapter, library }]`. Er läuft über `searchSymbolLibrary` im offenen Tab, so
  wie die anderen Grundriss-Befehle.
- `list_floorplans` liefert zur Gruppe neben `symbolLibraryId` auch den Namen.
- Der Leitfaden (`schaltplan_leitfaden`) bekommt einen Absatz: Sicherheitstechnik → BHE,
  Elektro und Fernmeldetechnik → EN 60617-11, sonst Grundform.
- Odoo-Seite: Die Befehle laufen über das vorhandene `schaltplan_befehl`, und
  `schaltplan_leitfaden` holt Befehlsliste und Playbooks vom Backend (`/face/service/catalog`).
  Das Backend führt keine eigene Freigabeliste. Im Repo `facegmbh/Odoo` ändert sich also nichts
  (geprüft in Task 52).
- Zusätzlich zur ursprünglichen Planung: `tintSymbol` an den Gruppenbefehlen (farbig zeichnen),
  und die Suche stellt bei gleichem Namen das Symbol mit Normnummer (11-13) vor die
  Architektur-Kopie.

## Was gleich bleibt

- PDF: `floorplanPdf.ts` rastert Bibliothekssymbole schon heute über `symbolLibraryUrl`.
  Mit der Präfix-Auflösung funktioniert das für beide Bibliotheken. Ein Test sichert es ab.
- Drehung: Die Symbole kommen in einer festen Ausrichtung (die Steckdose etwa mit dem Strich
  nach oben). Welche Seite an die Wand gehört, wird am ersten echten Plan mit Jean-Luc geprüft
  (Checkpoint L). Die Drehung der Gruppe (`rotationDeg`) und des Symbols gilt wie bisher; das
  Playbook sagt Claude, die Ausrichtung einmal zu erfragen.
- Projektdateien tragen nur die Id, nie die Zeichnung, wie bei BHE.

## Tests

- `src/__tests__/qetSymbols.test.ts` (Umwandler mit kleinen Beispiel-`.elmt` im Testordner):
  - Bögen in allen vier Quadranten und mit negativem Winkel
  - Linienenden und Strichstile
  - Zuschnitt und `viewBox`
  - Text wird escaped
  - Unbekanntes Element oder Skript-Versuch → Symbol übersprungen
  - gleiche Eingabe → gleiche Bytes
- `src/__tests__/symbolLibrary.test.ts` erweitern:
  - Präfix-Auflösung, alte BHE-Ids ohne Präfix
  - Suche über beide Bibliotheken
  - eine Bibliothek fehlt, die andere bleibt
  - Zuordnungsregeln inklusive „Netzwerk-Switch bekommt keinen Lichtschalter“
- `e2e/plan-symbols-qet.spec.ts`:
  - Dialog mit Schalter und Suche „Schutzkontakt“, Symbol an Gruppe, Bildschirm und PDF
  - Symbol nach Neuladen ohne Anmeldung sichtbar
  - bestehender `e2e/bhe-symbols.spec.ts` bleibt grün
- `mcp-server`: `search_plan_symbols` und Prüfung der Id in `add_floorplan_group`.

## Tasks (Fortsetzung `tasks/plan.md`, Phase 11)

- [x] Task 49: `tools/qetSymbols.mjs` mit Tests. Den Commit festhalten und
  `public/symbols/qet/` samt `catalog.json` und `LICENSE.md` erzeugen. Übersprungene
  Symbole prüfen.
- [x] Task 50: `symbolLibrary.ts` für mehrere Bibliotheken (Präfix, Laden, Suche, Name),
  Regeln für EN 60617-11, Tests.
- [x] Task 51: Auswahldialog, Beschriftungen „Plansymbol…“, Quellenangabe. nginx-Block ohne
  Anmeldung, PWA-Cache, E2E.
- [x] Task 52: Connector: `symbolLibraryId` in den Gruppenbefehlen, `search_plan_symbols`,
  Leitfaden, Weg über `schaltplan_befehl` prüfen.
- [x] Task 53: Handbuch (deutsche Ausgabe, Kapitel Grundriss), `CAPABILITY-MAP.md`.

### Checkpoint L (Freigabe, Push)
- [ ] Alle Tests grün; Symbole sichtbar ohne Anmeldung und offline
- [ ] Jean-Luc: einen echten Grundriss mit Steckdosen, Schaltern und Datendosen belegen und
  als PDF ausgeben; Claude belegt eine Gruppe über den Connector
- [ ] Freigabe, Push

## Risiken

| Risiko | Auswirkung | Abhilfe |
|---|---|---|
| Bögen falsch herum (Qt-Winkel, y nach unten) | Mittel | Tests je Quadrant; Sichtprüfung einer Kontaktseite mit allen 211 Symbolen, die der Umwandler auf Wunsch als HTML ausgibt |
| `nginx`-Reihenfolge: `/symbols/qet/` landet doch hinter der Anmeldung | Mittel | eigener `^~`-Block vor dem allgemeinen; E2E ohne Anmeldung |
| Regel „switch“ macht aus dem Netzwerk-Switch einen Lichtschalter | Hoch | verankerte Muster, Test gegen alle Gerätetypen der Bibliothek |
| Upstream benennt Dateien um | Niedrig | Neuer Stand nur bewusst (`--update`, festgehaltener Commit), der Diff zeigt verschwundene Ids; dann Umleitung im Katalog |
| Uneinheitliche Strichstärken zwischen BHE und QET auf einem Plan | Niedrig | Sichtprüfung im Checkpoint; notfalls Faktor im Umwandler |

## Ausblick: Stromlaufplan im Editor (eigene Spec)

Jean-Luc will auch die Verteiler- und Stromlaufpläne „bei uns voll integriert“ haben, ohne
QElectroTech zu installieren. Das ist dann ein Nachbau im Editor und **nicht** Teil dieser
Spec. Diese Spec legt aber den Grundstein: Derselbe Umwandler kann später `10_allpole` und die
übrigen EN-60617-Kapitel mit Anschlusspunkten (`terminal`, mit Lage und Richtung) liefern.
Daraus würden Geräte mit Ports in unserem Schaltplan.

Für die Folge-Spec offen:
- eigene Zeichnungsart „Stromlaufplan“ (Strompfade, Querverweise Spule ↔ Kontakt,
  Klemmleisten, Betriebsmittelkennzeichen nach EN 81346)
- Schriftfeld DIN A4/A3
- Weg vom Verteilerfoto (Skill `verteilerfoto-zu-stromlaufplan`) direkt in diese Zeichnung

Code von QElectroTech übernehmen wir dabei nicht. Wir bauen das Verhalten in unserem Stack
nach.

## Offene Fragen

Keine.

Geklärt am 29.11.:
- Haushaltsgeräte (115) und VDI-Symbole (67) bleiben draußen. Der Dialog soll übersichtlich
  bleiben. Der Umwandler kann sie später mit einer Zeile mehr aufnehmen.
- Die automatische Zuordnung greift nur, wenn eine Gruppe angelegt wird (`planSymbolFor`
  beim Ablegen in `FloorplanRenderer.tsx` und in `add_floorplan_group`). Die Id wird dann in
  der Gruppe gespeichert. Bestehende Pläne sehen nach dem Update also aus wie vorher.
