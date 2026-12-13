# Spec: verteiler-hinweise

Modul für `CAPABILITY-MAP.md` · hängt ab von `verteilerplan`, für den Spannungsfall von
`grundriss-kabel` · Stand 2026-12-13 · **Entwurf**

## Objective

Die Prüfung des Verteilers (`pruefen()` in `src/verteiler/model.ts`) meldet heute nur, was den
Plan unzeichenbar macht. Sie soll zusätzlich **Hinweise** geben, die ein Planer sonst im Kopf
prüft. Hinweise sind Hilfen beim Planen und **kein Nachweis** nach DIN VDE 0100; das steht so
im Kopf der Liste.

## Hinweise

| Hinweis | Braucht | Regel (Standard, je Projekt änderbar) |
|---|---|---|
| Spannungsfall zu hoch | Länge, Querschnitt, Strom | ΔU = 2 · L · I / (κ · A) einphasig, √3 statt 2 dreiphasig, κ = 56 (Cu); Grenze 3 % von 230 V / 400 V (DIN 18015-1:2020-05, hinter der Messeinrichtung); L = längster Weg; Strom siehe unten |
| Querschnitt zu klein für das Schutzorgan | Querschnitt, Nennstrom, Verlegeart | Nennstrom ≤ Strombelastbarkeit Iz nach DIN VDE 0298-4, je Verlegeart und Zahl der belasteten Adern, siehe unten |
| FI überlastet | Nennströme dahinter | Summe der LS-Nennströme je Phase > Nennstrom des FI, als Hinweis mit beiden Zahlen |
| Zu viele Stromkreise hinter einem FI | Anzahl | mehr als 6 LS je FI |
| Steckdosen ohne FI ≤ 30 mA | Verknüpfung `verteiler-grundriss` | Abgang mit Steckdosen, kein FI/FI-LS ≤ 30 mA davor |
| Phasen ungleich belastet | `phasenSummen()` | größte Phase > 1,5 × kleinste |
| Angaben fehlen | Abgang | Leitung ohne Typ, Querschnitt oder Länge; Abgang ohne Ziel |
| Reserve zu klein | `verteiler-aufbau` | freie TE unter der Reserve des Verteilers (besteht, wird hier mit gelistet) |

## Strom für den Spannungsfall (Jean-Luc, 13.12.)

- **Steckdosenstromkreise** und alles ohne bekannte Last: Nennstrom des Schutzorgans. So verlangt
  es auch DIN 18015-1 („Bemessungsstrom der jeweils vorgeschalteten Überstrom-Schutzeinrichtung“).
- **Geräte aus dem Schema:** Hängen an einem Abgang nur Symbole, die mit einem Gerät im Schema
  verknüpft sind (`deviceNodeId`) und eine Leistung tragen (`powerDrawW`), gilt der
  Betriebsstrom: Summe der Leistungen / 230 V (dreiphasig / (√3 · 400 V)). Der Hinweis nennt,
  womit gerechnet wurde. Ein Betriebsstrom lässt sich am Abgang auch von Hand eintragen
  (`VerteilerAbgang.betriebsstromA`).
- Gemischte Abgänge (Steckdosen und Geräte) rechnen mit dem Nennstrom.

## Strombelastbarkeit (nachgeschlagen 13.12.)

Eine feste Zuordnung Querschnitt → Sicherung gibt die Norm nicht her; sie hängt an der
Verlegeart. Werte für Kupfer, PVC, 70 °C, Umgebung 30 °C, in A, bei 2 / 3 belasteten Adern:

| mm² | A1 | A2 | B1 | B2 | C |
|---|---|---|---|---|---|
| 1,5 | 15,5 / 13,5 | 15,5 / 13,0 | 17,5 / 15,5 | 16,5 / 15,0 | 19,5 / 17,5 |
| 2,5 | 19,5 / 18,0 | 18,5 / 17,5 | 24 / 21 | 23 / 20 | 27 / 24 |
| 4 | 26 / 24 | 25 / 23 | 32 / 28 | 30 / 27 | 36 / 32 |
| 6 | 34 / 31 | 32 / 29 | 41 / 36 | 38 / 34 | 46 / 41 |
| 10 | 46 / 42 | 43 / 39 | 57 / 50 | 52 / 46 | 63 / 57 |
| 16 | 61 / 56 | 57 / 52 | 76 / 68 | 69 / 62 | 85 / 76 |

Nachtrag 13.12.: Zeilen 4 bis 120 mm² und Verlegeart E (frei in Luft, Kabelbühne: 1,5 → 22 / 18,5; 2,5 → 30 / 25; 4 → 40 / 34; 6 → 51 / 43; 10 → 70 / 60; 16 → 94 / 80) aus dem ABB-Blatt 2CDC401002D0106 „Verlegearten und Strombelastbarkeit von Kabeln/Leitungen“ (nach DIN VDE 0298-4:2013-06, Tabelle für 30 °C). Die vollständige Tabelle steht in `src/verteiler/hinweise.ts`.

A1/A2 in wärmegedämmten Wänden, B1/B2 in Elektroinstallationsrohren und -kanälen, C in/an Wänden.
Für Kabelbühnen (frei in Luft, Verlegeart E) nennt der Auszug bei 1,5 / 2,5 mm² keine
verwertbare Zeile; bis Werte aus der Norm da sind, rechnet die Bühne wie C. Häufung vieler Kabel
in Kanal und auf der Bühne senkt die Belastbarkeit und ist nicht Teil der Regel.

Quelle: ABB ElektroSpicker „Kabel- und Leitungsdimensionierung“ (03/2021), dort als Auszug aus
DIN VDE 0298-4. Die Norm selbst liegt nicht vor: das ZVEH-E-Book enthält die DIN-Normen und
verweist für die Strombelastbarkeit nur auf VDE 0298-4. Die Zeilen 4 bis 16 mm² druckt der Auszug
nicht; sie bleiben leer, bis sie aus der Norm eingetragen sind. Ohne Wert gibt es keinen Hinweis.

- Verlegeart je Verteiler als Standard, je Abgang änderbar (`VerteilerLeitung.verlegeart`).
- Belastete Adern: 2 bei einphasig, 3 bei dreiphasig.

## Daten und Anzeige

- `Befund` bekommt `art: "fehler" | "hinweis"` und `regel: string`. Fehler bleiben, was sie sind.
- Seitenleiste des Verteilers: Fehler oben, darunter einklappbar „Hinweise (n)“. Klick wählt das
  Element. Ein Hinweis lässt sich je Element **abhaken** („geprüft, so gewollt“), gespeichert in
  `VerteilerPage.hinweiseAus?: Record<string, string[]>` (Element → Regeln).
- Grenzwerte in `VerteilerPage.hinweisWerte?` (Spannungsfall %, LS je FI, Tabelle Querschnitt);
  fehlt = Standard.
- Stromkreisliste (`verteiler-listen`): Spalte „ΔU %“, sobald eine Länge da ist.
- PDF: Hinweise werden nicht gedruckt.

## Project Structure

- `src/verteiler/hinweise.ts`: je Regel eine reine Funktion, `hinweise(page, file)`.
- `model.ts`: `Befund` erweitert; `VerteilerSidebar.tsx`: Anzeige und Abhaken.

## Testing Strategy

Unit-Tests je Regel mit Rechenbeispiel (z. B. 1,5 mm², 16 A, 30 m → 4,97 % → Hinweis; 2,5 mm² →
2,98 % → keiner) und für das Abhaken.

## Boundaries

- Immer: Wortlaut „Hinweis“, nie „Fehler“ oder „bestanden“.
- Nie: Export blockieren wegen eines Hinweises.
- Nicht Teil: Selektivität, Kurzschluss- und Schleifenimpedanz, Verlegeart und Häufung bei der
  Strombelastbarkeit, Prüfprotokoll (`verteiler-pruefung`).

## Success Criteria

- Prüfstein 1002 ohne Längen: nur „Angaben fehlen“, keine falschen Spannungsfall-Hinweise.
- Jede Regel einzeln abschaltbar; `tsc -b` und Tests grün.

## Open Questions

1. Welche Verlegeart ist der Standard: C (Mantelleitung in/auf der Wand, unter Putz) oder B2?
2. Werte für 4 bis 16 mm²: aus deiner Ausgabe der VDE 0298-4 eintragen, oder die Regel vorerst
   nur für 1,5 und 2,5 mm²?
3. Höchstens 6 LS je FI als Hinweis: behalten oder streichen? Eine Normstelle dafür habe ich
   nicht gefunden.
