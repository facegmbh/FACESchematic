# Spec: stromlaufplan-symbole

Modul für `CAPABILITY-MAP.md` · hängt ab von nichts (erweitert den Umwandler aus
`plansymbole-elektro`) · wird gebraucht von `verteilerplan`, `verteiler-aufbau` ·
Stand 2026-11-29 · **freigegeben 29.11.**

## Objective

Der Verteilerplan (`SPEC-verteilerplan.md`) braucht Schaltzeichen nach EN 60617, deren
**Anschlusspunkte** bekannt sind. Nur so kann er Leiter genau an die Klemmen eines LS, FI oder
Schützes führen. Die Plansymbole aus Phase 11 haben keine Anschlusspunkte, der Umwandler wirft
sie bisher weg (`IGNORED` in `tools/qetElement.mjs`).

Dieses Modul liefert eine kleine, ausgewählte Sammlung von rund 40 Schaltzeichen aus der
QElectroTech-Sammlung. Jedes Zeichen gibt es **allpolig** (jeder Leiter einzeln) und, wo der
Plan es braucht, **einpolig** (eine Linie, Polzahl als Schrägstriche). Jedes Zeichen kommt mit
Anschlusspunkten, Maßen und einer festen **Rolle** wie `ls-1pn`, über die der Verteilerplan
es anspricht.

Wie in Phase 11 wird QElectroTech nicht installiert und kein Programmcode übernommen. Die
Zeichnungen werden einmal umgewandelt und eingecheckt.

User Stories:
1. Als Entwickler des Verteilerplans frage ich `schaltzeichen("ls-1pn", "allpolig")` und
   bekomme Zeichnung, Breite, Höhe und die Anschlusspunkte `IN.1`, `IN.3`, `OUT.2`, `OUT.4`
   mit Lage und Richtung. Das geht synchron, ohne Netzwerk.
2. Als Elektriker sehe ich im Plan dieselben Zeichen, die ich aus der Norm und von
   stromlaufplan.de kenne.
3. Als Entwickler sehe ich alle Zeichen auf einem Kontaktbogen, mit eingezeichneten
   Anschlusspunkten, und kann prüfen, ob Zeichnung und Punkte zusammenpassen.

## Quelle und Lizenz

Dieselbe wie in `SPEC-plansymbole-elektro.md`: `qelectrotech-elements` auf dem festgehaltenen
Commit `661f5e9…`, Lizenz CC-BY 3.0 mit der Erlaubnis, die Zeichen in Plänen ohne Bedingung
zu verwenden. Die Zeichen reisen im JavaScript-Bundle mit. Das ist eine Weitergabe außerhalb
eines Plans, also kommen Quelle und Lizenz in `public/symbols/qet/LICENSE.md` (Abschnitt
„Schaltzeichen“). Der Verteiler-Editor verlinkt darauf wie der Auswahldialog „Plansymbol“.

## Umfang: Rollen

Die Rolle ist der stabile Name, unter dem der Plan ein Zeichen anfordert. Welche QET-Datei
dahinter steckt, legt eine Tabelle im Umwandler fest. Ein Tausch der Zeichnung ändert also
keinen gespeicherten Plan.

| Rolle | Bedeutung | allpolig | einpolig | QET-Quelle (Kandidat) |
|---|---|---|---|---|
| `ls-1p`, `ls-1pn`, `ls-2p`, `ls-3p`, `ls-3pn` | Leitungsschutzschalter | ja | ja | `200_fuses_protective_gears/11_circuit_breakers` (`disjonct-m_1f` …) |
| `fi-2p`, `fi-4p` | Fehlerstromschutzschalter 1P+N / 3P+N | ja | ja | `…/50_residual_current_circuit_breaker` |
| `fils-1pn`, `fils-3pn` | FI/LS-Kombination | ja | ja | ebenda („mit Leitungsschutzschalter“) |
| `sls-3p` | selektiver Hauptleitungsschutzschalter | ja | ja | LS 3P, Kennbuchstabe „S“ als Text |
| `hs-3p`, `hs-4p` | Hauptschalter, Lasttrenner | ja | ja | `…/20_disconnecting_switches` |
| `sich-1p`, `sich-3p`, `sich-3pn` | Schmelzsicherung, Sicherungstrenner (NH, Neozed) | ja | ja | `…/10_fuses` |
| `spd-3pn`, `spd-1pn` | Überspannungsschutz | ja | ja | `…/90_overvoltage_protections` |
| `zaehler` | Wattstundenzähler | ja | ja | `500_home_installation/40_meters` (EN 60617) |
| `schuetz-1p` … `schuetz-4p`, `schuetz-2pp`, `schuetz-spule` | Schütz, Hauptkontakte und Spule (`-2p` schaltet L und N, `-2pp` zwei Außenleiter) | ja | ja | `310_relays_contactors_contacts` |
| `kontakt-no`, `kontakt-nc`, `kontakt-wechsler` | Schließer, Öffner, Wechsler (Kanal eines Aktors, Shelly, Relais) | ja | — | ebenda |
| `schalter-hand-1p`, `schalter-hand-2p`, `schalter-hand-2pp`, `schalter-hand-3p` | Schalter mit Handbetätigung (`-S1`, `-S4` im Vorbild; `-2p` L und N, `-2pp` zwei Außenleiter) | ja | ja | `380_signaling_operating/25_lever_switches` |
| `einspeisung-pfeil` | Anschlusspfeil der Zuleitung (L1 … PE im Vorbild) | ja | ja | eigene Zeichnung |
| `stromstoss` | Stromstoßschalter | ja | — | ebenda |
| `zeitschalter` | Zeitschaltuhr | ja | — | `390_sensors_instruments/60_timers` |
| `netzteil` | Netzteil, z. B. KNX-Spannungsversorgung | ja | — | `330_transformers_power_supplies/30_power_supplies` |
| `klemme`, `klemme-pe`, `klemme-n` | Reihenklemme | ja | ja | `130_terminals_terminal_strips` |
| `erde` | Schutzleiter- und Erdanschluss | ja | ja | `114_connections` oder eigene Zeichnung |

Gebaut (Task 55): 32 Rollen, 57 Zeichen (32 allpolig, 25 einpolig), ausgewählt am
Kontaktbogen. Die genaue Zuordnung Rolle → Datei steht in `tools/schaltzeichen.mjs`. Fehlt ein Zeichen in der Sammlung oder ist es falsch gezeichnet, gibt es zwei
Wege: eine andere QET-Datei, oder eine **eigene Zeichnung** im selben Format unter
`tools/schaltzeichen-eigen/`. Eigene Zeichnungen bekommen eine eigene Quellenangabe.

Ein **KNX-Aktor** ist kein einzelnes Normzeichen. Ihn zeichnet `verteilerplan` als Rahmen mit
je einem `kontakt-no` pro Kanal. Dieses Modul liefert dafür nur die Bausteine.

## Ausgabe: ein erzeugtes Modul statt einzelner SVG-Dateien

Anders als die Plansymbole werden die Schaltzeichen **nicht** einzeln über das Netz geladen.
Sie landen in einer erzeugten, eingecheckten Datei `src/verteiler/schaltzeichen.generated.ts`.
Begründung:
- Das Layout des Verteilerplans muss Maße und Anschlusspunkte **synchron** kennen, auch in
  den Tests und im PDF-Export.
- Die Zeichnung geht als Vektor ins PDF, nicht als Rasterbild. Ein Stromlaufplan wird
  vergrößert gelesen. Der PDF-Export der App arbeitet mit jsPDF, und jsPDF zeichnet kein SVG.
  Deshalb speichert das Modul die Zeichnung als **Grundformen** (Linie, Polylinie, Polygon,
  Ellipse, Pfad mit Bézierkurven, Text). Bildschirm (SVG) und PDF (jsPDF) zeichnen beide aus
  diesen Grundformen. Bögen rechnet der Umwandler schon heute in Kurven um (`arcPath`). Eine
  neue Abhängigkeit wie `svg2pdf.js` braucht es nicht.
- 40 Zeichen sind rund 60 KB. Das Modul wird nur mit der Verteiler-Seite geladen
  (`import()`), der Rest der App wird nicht größer.

```ts
// src/verteiler/schaltzeichen.generated.ts — erzeugt von tools/schaltzeichen.mjs, nicht von Hand ändern
export const SCHALTZEICHEN: Record<SchaltzeichenKey, Schaltzeichen> = {
  "ls-1pn/allpolig": {
    name: "Leitungsschutzschalter LS 1P+N",
    source: "qet:10_allpole/200_fuses_protective_gears/11_circuit_breakers/disjonct-m_1fn",
    width: 40, height: 60,          // QET-Einheiten, 10 = ein Rasterschritt
    shapes: [                       // Grundformen, Ursprung oben links, schwarz
      { kind: "line", x1: 10, y1: 0, x2: 10, y2: 15, width: 1 },
      { kind: "path", d: [["M", 10, 15], ["C", 12, 18, 14, 22, 16, 25]], width: 1 },
      // …
    ],
    terminals: [
      { name: "IN.1", x: 10, y: 0, dir: "n", pole: "L1" },
      { name: "IN.3", x: 30, y: 0, dir: "n", pole: "N" },
      { name: "OUT.2", x: 10, y: 60, dir: "s", pole: "L1" },
      { name: "OUT.4", x: 30, y: 60, dir: "s", pole: "N" },
    ],
  },
  // …
};
```

Dazu die Zugriffsfunktion in `src/verteiler/schaltzeichen.ts`:
`schaltzeichen(rolle, darstellung): Schaltzeichen`. Eine unbekannte Rolle ist ein
Programmierfehler und wirft.

## Umwandler

`tools/qetElement.mjs` lernt die Anschlusspunkte:
- `elmtToSvg(xml, { terminals: true })` liefert zusätzlich
  `terminals: { name, x, y, dir }[]` in **denselben Koordinaten wie die Zeichnung**. Der
  Ausschnitt (`viewBox`) schließt die Anschlusspunkte ein, damit kein Punkt außerhalb der
  Zeichnung liegt.
- Ohne die Option bleibt alles wie heute. Die 211 Plansymbole ändern sich byte-genau nicht.

Ein neues Skript `tools/schaltzeichen.mjs` (neben `qetSymbols.mjs`) liest dieselbe
Sammlung, nimmt die Rollentabelle und die eigenen Zeichnungen und schreibt:
- `src/verteiler/schaltzeichen.generated.ts`, deterministisch (gleiche Eingabe, gleiche Bytes),
- mit `--sheet <datei.html>` einen Kontaktbogen: jedes Zeichen groß, Anschlusspunkte als rote
  Punkte mit Namen, darunter Rolle, Quelle und Pol-Zuordnung.

Die **Pol-Zuordnung** (`pole: "L1" | "L2" | "L3" | "N" | "PE"`) steht nicht in der
QET-Datei. Sie kommt aus der Rollentabelle, und zwar auf zwei Arten:
- **nach Lage:** Die Rolle nennt die Pole von links nach rechts, so wie die Zeichnung sie
  zeigt. Anschlüsse nach oben sind Eingänge, nach unten Ausgänge. Jede Seite braucht genau
  einen Anschluss je Pol.
- **nach Name:** für Spulen (A1/A2), den Wechsler (11/12/14), das Netzteil und den PE des
  Überspannungsschutzes.

Am Kontaktbogen fiel auf: In LS 1P+N, LS 3P+N, FI und Sicherungstrenner 3P+N der Sammlung ist
der N-Pol der **linke**. Diese Zeilen beginnen deshalb mit „N“. Der Umwandler bricht ab, wenn
ein Anschluss ohne Pol bleibt oder Anschlüsse und Pole nicht zusammenpassen.

Lage auf dem Raster: Alle Anschlusspunkte müssen auf dem 10er-Raster liegen, nach dem
Verschieben des Ursprungs nach oben links. Sonst bricht der Umwandler mit Datei und Punkt ab.
So treffen die Leiter im Plan immer gerade auf die Klemme.

## Commands

```
node tools/schaltzeichen.mjs "<Klon von qelectrotech-elements>"                 # erzeugt das Modul
node tools/schaltzeichen.mjs "<Klon>" --sheet /tmp/schaltzeichen.html           # Kontaktbogen
npx vitest run src/__tests__/schaltzeichen.test.ts src/__tests__/qetSymbols.test.ts
npx tsc -b
```

Der Klon ist ein sparse checkout auf dem festgehaltenen Commit, mit `10_electric/10_allpole`,
`10_electric/11_singlepole` und `10_electric/91_en_60617`.

## Projektstruktur

```
tools/qetElement.mjs                       Umwandler .elmt → SVG, jetzt mit Anschlusspunkten
tools/schaltzeichen.mjs                    Rollentabelle, Auswahl, Ausgabe, Kontaktbogen
tools/schaltzeichen-eigen/*.elmt           eigene Zeichnungen, wo QET nichts Passendes hat
src/verteiler/schaltzeichen.generated.ts   erzeugt, eingecheckt
src/verteiler/schaltzeichen.ts             Typen und Zugriff
src/__tests__/schaltzeichen.test.ts        Tests
public/symbols/qet/LICENSE.md              Quellenangabe, um „Schaltzeichen“ ergänzt
```

## Code Style

Wie der vorhandene Umwandler: ES-Module ohne Abhängigkeiten, eigener kleiner XML-Leser,
englische Bezeichner, Kommentare erklären das Warum. Fachbegriffe bleiben deutsch, wo sie im
Plan stehen (`Schaltzeichen`, Rollen wie `ls-1pn`). Fehler im Umwandler nennen Datei, Element
und Grund in einem Satz.

## Testing Strategy

Vitest, `src/__tests__/schaltzeichen.test.ts`:
- Jede Rolle aus der Tabelle existiert allpolig, jede mit Spalte „einpolig = ja“ auch einpolig.
- Jeder Anschlusspunkt liegt auf dem 10er-Raster und innerhalb von `width` × `height`.
- Jeder Anschluss hat einen Pol. Eingänge zeigen nach oben (`n`), Ausgänge nach unten (`s`).
  Ausnahmen wie die Spule stehen in der Tabelle.
- Pole je Rolle: `ls-1pn` hat L1 und N oben und unten, `fi-4p` hat L1, L2, L3 und N.
- Die erzeugte Datei ist aktuell: Der Test erzeugt sie aus einer kleinen Fixture neu und
  vergleicht. Die volle Sammlung liegt nicht im Repo.
- Die 211 Plansymbole bleiben byte-gleich (`qetSymbols.test.ts` vergleicht Prüfsummen).

Sichtprüfung: Kontaktbogen einmal von Jean-Luc ansehen lassen (Checkpoint).

## Boundaries

- **Immer:** Die Ausgabe ist deterministisch. Quelle und Lizenz werden ergänzt. Jeder Pol
  ist zugeordnet. Die Plansymbole bleiben unverändert.
- **Erst fragen:** Eine Rolle hinzunehmen, die nicht in der Tabelle steht. Einen anderen
  Commit der Sammlung holen. Eine eigene Zeichnung statt einer QET-Zeichnung nehmen.
- **Nie:** QElectroTech-Programmcode (GPL) übernehmen. Die ganze Sammlung einchecken.
  Schaltzeichen im Auswahldialog „Plansymbol“ des Grundrisses zeigen, sie gehören nicht in
  den Grundriss.

## Success Criteria

- `schaltzeichen("fi-4p", "allpolig")` liefert eine Zeichnung mit acht Anschlüssen. Oben
  liegen L1, L2, L3 und N, unten dieselben, alle auf dem Raster.
- Der Kontaktbogen zeigt alle Rollen, die roten Punkte sitzen sichtbar an den Leitungsenden.
- Neu erzeugen ohne Änderung ergibt keinen Diff.
- `npx tsc -b` und alle Tests sind grün, die Plansymbole sind unverändert.

## Tasks (Fortsetzung `tasks/plan.md`, Phase 12a)

- Task 54: `qetElement.mjs` mit Anschlusspunkten (Option, Ausschnitt schließt sie ein), Test, Plansymbole byte-gleich
- Task 55: `tools/schaltzeichen.mjs` mit Rollentabelle, Pol-Zuordnung, Rasterprüfung, Kontaktbogen; Auswahl am Kontaktbogen festlegen
- Task 56: `src/verteiler/schaltzeichen.generated.ts` erzeugen, `schaltzeichen.ts`, Tests, LICENSE-Abschnitt
- Checkpoint M1: Jean-Luc sieht den Kontaktbogen durch

## Eigene Zeichnungen statt QElectroTech (geändert 29.11.)

Jean-Luc am 29.11.: „Die Symbole sind aber nicht 1:1 richtig.“ Das Vorbild (Verteilerdoku
1002) und die Beispiele in DIN 18015-1, Anhang C (Bild C.2, C.3) zeichnen jedes Schaltgerät
gleich: als Schließer (Leiter, schräger Kontakt, Leiter, 10 mm hoch) mit dem
Betätigungszeichen links daneben. QElectroTech zeichnet anders (LS mit Kreuz und großer
Thermo-Schleife, Klemmennummern in der Sicherung, N links).

Deshalb erzeugt `tools/schaltzeichen-eigen/erzeugen.mjs` die Schaltgeräte selbst nach
DIN EN 60617-7:

| Gerät | Zeichen |
|---|---|
| LS | Schließer mit Thermo-Stufe und Auslösepfeil |
| FI | Schließer mit Auslösepfeil und Querstrich |
| FI/LS | beides |
| Schalter (Hand), Shelly/Aktor | Schließer mit „⊢“ und Knick, beim Schalter gestrichelt angebunden |
| Schütz, Aktor-Kanal | Schließer ohne Zeichen, mehrere Pole mit gestrichelter Wirkverbindung |
| Sicherung | Rechteck auf dem Leiter, N bei 3P+N durchgehend |
| Überspannungsschutz, Zähler, SLS | Kasten mit „Ü“, „kWh“, „S“ wie DIN 18015-1 Bild C.2 |

Polabstand 20 Einheiten (5 mm), **N ist der rechte Pol** wie im Vorbild. Aus der Sammlung
bleiben Spulen, Öffner, Wechsler, Zeitschaltuhr und Netzteil. Neue Rollen: `zaehler-3pn`,
`kontakt-relais` (der erste Kanal eines Aktors mit Betätigungszeichen). Zusammen 34 Rollen,
60 Zeichen.

## Vorbild

Die Verteilerdokumentation 1002 aus stromlaufplan.de (siehe `SPEC-verteilerplan.md`) zeigt,
welche Zeichen ein FACE-Verteiler wirklich braucht: Schmelzsicherung 3P als Vorsicherung,
FI 4P, LS 1P und 3P mit Charakteristik, Schütz 3P, Relaiskontakt (Shelly), Handschalter 1P
und 2P, Anschlusspfeile der Einspeisung. Klemmleisten zeichnet der Verteilerplan selbst als
Kästchen mit Nummern, nicht als Schaltzeichen. Die Rollentabelle oben deckt das alles ab.
KNX- und andere REG-Geräte mit echtem Klemmenbild kommen aus der Gerätebibliothek
(`SPEC-verteilerplan.md`, „REG-Geräte“). Dieses Modul liefert dafür nur die Kontakte.

## Offene Fragen

Keine. Diese Vorschläge gelten, solange Jean-Luc nicht widerspricht:
1. Einpolig wird die Polzahl als Schrägstriche auf der Linie gezeichnet (EN 60617-3).
2. Der SLS ist ein LS 3P mit dem Text „SLS“. QElectroTech hat kein eigenes Zeichen dafür.
