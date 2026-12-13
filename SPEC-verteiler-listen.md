# Spec: verteiler-listen

Modul für `CAPABILITY-MAP.md` · hängt ab von `verteilerplan` · Stand 2026-12-13 · **freigegeben 13.12., gebaut (Tasks 81–84)**; Abweichungen stehen in `tasks/plan.md`

## Objective

Zur Verteilerdokumentation gehören Tabellen, die heute fehlen: wer am Verteiler steht, sucht
einen Stromkreis in einer Liste, nicht im Plan. Alle Tabellen entstehen **aus den vorhandenen
Daten** des Verteilers (`VerteilerPage`), ohne zweite Eingabe.

Anlass: Vergleich mit myElectricPlan am 13.12. (Beispiel-PDF „Verteilerdokumentation“, Blätter
13–22). Übernommen wird das Prinzip, nicht deren Gestaltung.

Erfolg heißt:
1. Das PDF des Verteilers enthält hinter den Planblättern die gewählten Listen im selben Rahmen
   und Schriftfeld.
2. Die Stromkreisliste lässt sich einzeln drucken und in die Verteilertür legen.
3. Jede Zeile verweist auf Blatt und Spalte des Plans.

## Die vier Listen

| Liste | Eine Zeile je | Spalten |
|---|---|---|
| **Stromkreisliste** | Abgang | Nr. (Kennzeichen des Schutzorgans), Bezeichnung/Ziel, Schutzorgan (Charakteristik, Nennstrom, Pole), FI-Gruppe (Kennzeichen, Typ, mA), Phase, Leitung (Typ, Adern × Querschnitt, Länge), Klemmen, Verweis |
| **Klemmenplan** | Klemme | Extern: Kabel, Kabeltyp, Ader, Querschnitt, Ziel · Klemme: Leiter, Brücke, Nr. · Intern: Verweis, Gerät, Kennzeichen |
| **Kabelplan** | Ader, gruppiert je Kabel | Klemme, Gerät, Verweis, Ader, Leiter, Ziel, Kabeltyp, Länge |
| **KNX-Belegungsplan** | Aktorkanal, gruppiert je Linie und Gerät | Kanal, Klemmen, Quelle (Schutzorgan), Ziel (Klemme), Verbraucher, Gruppenadresse |

- Stromkreisliste: Abgänge hinter demselben FI stehen zusammen, die FI-Gruppe als Zwischenzeile.
  Ein Aktorkanal erscheint beim Stromkreis, der ihn speist.
- Kabelnummer: `leitung.nummer`, sonst fortlaufend `-W1 …` in Plan-Reihenfolge. Die abgeleitete
  Nummer steht auch im Plan am Abgang.
- Verweis: `/Blatt.Spalte` aus `blaetter.ts` (`spalteBei`), derselbe Wert wie an den
  Abbruchstellen im Plan.
- Leere Listen entfallen (kein KNX → kein Belegungsplan).

## Bedienung

- Der Umschalter des Verteilers bekommt neben „Plan“ und „Aufbau“ die Ansicht **„Listen“**: die
  Tabellen am Bildschirm, mit Reitern je Liste. Klick auf eine Zeile wählt das Element und springt
  bei Doppelklick in den Plan.
- In der Seitenleiste, Abschnitt „PDF“: je Liste ein Haken, ob sie ins PDF kommt. Standard: alle.
- Menü Export: „Stromkreisliste (PDF)“ für die Tür (A4 hoch, ohne Rahmen, Firmenkopf) und
  „Stromkreisliste (CSV)“.

## Daten

Neu an `VerteilerPage`: `listen?: { stromkreise?: boolean; klemmen?: boolean; kabel?: boolean; knx?: boolean }`
(fehlt = alle an). Sonst nichts; die Listen sind abgeleitet.

## Project Structure

- `src/verteiler/listen.ts`: `stromkreisliste(page)`, `klemmenplan(page)`, `kabelplan(page)`,
  `knxBelegung(page)`, jeweils Zeilen ohne Zeichnung.
- `src/verteiler/listenBlaetter.ts`: Zeilen auf Blätter verteilen (Kopfzeile wiederholen, Gruppe
  nicht vom ersten Eintrag trennen).
- `src/verteilerPdf.ts`: Listenblätter hinter Plan und Aufbau, Blattzählung durchgehend.
- `src/components/VerteilerListen.tsx`: Ansicht am Bildschirm.

## Testing Strategy

Unit-Tests je Liste am Prüfstein 1002 (Zeilenzahl, Gruppen, Verweise, Kabelnummern) und für den
Umbruch. E2E: Listen-Ansicht öffnen, PDF mit Listen exportieren, Blattzahl prüfen.

## Boundaries

- Immer: Listen nur lesen, nie Daten in ihnen pflegen (Änderung im Plan oder Formular).
- Nie: eigene Nummernkreise neben dem Plan; Bildschirm und PDF aus derselben Funktion.

## Success Criteria

- Prüfstein 1002: Stromkreisliste zeigt jeden Abgang genau einmal, Klemmenplan jede Klemme genau
  einmal, Summe der Kabeladern = Summe der Klemmen mit Kabel.
- PDF: Blatt „n / gesamt“ zählt die Listenblätter mit.
- `tsc -b` und Tests grün.

## Open Questions

1. Stromkreisliste für die Tür: reicht A4 hoch, oder zusätzlich ein Format zum Einkleben
   (A5/A6)?
2. Excel zusätzlich zu CSV nötig?
