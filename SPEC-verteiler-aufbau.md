# Spec: verteiler-aufbau

Modul für `CAPABILITY-MAP.md` · hängt ab von `verteilerplan` · Stand 2026-11-29 · **Entwurf, offene Punkte beantwortet**

## Objective

Zu jedem Verteiler gehört ein **Aufbauplan**: die Hutschienen von vorn, Reihe für Reihe, mit
jedem REG-Gerät an seinem Platz und den Klemmleisten in **echter Breite**. Gebaut wird aus
denselben Daten wie der Verteilerplan. Was im Stromlaufplan steht, steht auch auf der Schiene,
ohne zweite Eingabe.

Jean-Luc, 29.11.: „Ich will echten Klemmplatz und alles. Weidmüller Klemmen.“ Seine Vorgaben:
- Klemmen: Weidmüller **Klippon Connect AITB**, die Serie, die in Odoo als Artikel steht.
- Die Klemmenanzahl kommt **aus den Abgängen**, dazu Reserve.
- Gehäuse, Reihen und TE werden **pro Verteiler** festgelegt.

Erfolg heißt:
1. Der Monteur sieht vor dem Bestellen, ob alles in den Verteiler passt und wie viel Platz frei
   bleibt.
2. Aus dem Aufbauplan entsteht die Stückliste der Klemmen samt Zubehör.

## Was gezeichnet wird

- **Reihen:** je Reihe eine Hutschiene TS 35 in der Länge des Gehäuses (TE × 18 mm). Daneben
  stehen belegte TE, freie TE und freie Millimeter.
- **REG-Geräte:** je Gerät die CAD-Frontansicht aus der Vorlage (Task 65), sonst ein schlichtes
  Gehäuse in TE-Breite. Darunter stehen Kennzeichen und Bezeichnung. Die Breite kommt aus
  `teBreite` der Vorlage, sonst aus der Elementart. Die Tabelle steht unten, Gerätewissen liegt in
  der Vorlage.
- **Klemmleisten in eigenen Reihen** (Jean-Luc, 29.11.): je Leiste (`-X1`, `-X3` …) die Klemmen
  nebeneinander in echter Breite, dazu Einspeiseklemmen, Abschlussplatte, Halteplatten,
  Endwinkel an beiden Enden, N-Sammelschiene, Querbrücken und Markierer. Klemmennummer und
  Ziel stehen wie im Plan. Ist eine Leiste länger als ihre Reihe, geht sie in der nächsten
  Klemmenreihe weiter.
- **Prüfung:** Ist eine Reihe zu voll, eine Leiste länger als ihr Platz oder die freie Fläche
  kleiner als die Reserve des Verteilers, zeigt die Prüfung das wie im Verteilerplan an.
- **PDF:** wie der Verteilerplan, mit eigenen Blättern im selben Dokument hinter den
  Stromlaufplan-Blättern und demselben Schriftfeld.
- **Stückliste:** Weidmüller-Artikelnummer, Typ und Menge je Teil. Ist der Artikel in Odoo
  verknüpft, steht er mit seinem Odoo-Namen da.

## Klemmen aus den Abgängen

Ein Abgang hat schon Klemmleiste, Klemmennummern und Leiter (`VerteilerAbgang.klemmen`). Die
AITB ist eine **Etagenklemme**: Eine Klemme trägt N, L und PE übereinander (3 Etagen,
5 Anschlüsse, 5,1 mm breit).

**Das System (Weidmüller, Musterleiste 8000122099 „TR BD AITB BB 2RCD“):**
- **BB:** Die Klemmen haben einen Schacht für eine **N-Sammelschiene** 10 × 3 mm (SSCH 10X3,
  140 A), die durch die ganze Leiste läuft.
- **NDT:** Die N-Etage ist über einen **Trennschlitten** mit der Sammelschiene verbunden. So lässt
  sich jedes N für die Isolationsmessung auftrennen. Das ist Jean-Lucs „N als N-Trennklemme“.
- **Je FI-Gruppe eine eigene Sammelschiene.** Sie wird über eine Einspeiseklemme Sammelschiene
  (16 mm²) gespeist. Die Hauptleitung kommt auf Einspeiseklemmen 16 mm² (beige, blau, grün-gelb).

**Die Regel, die der Plan vorschlägt:**

| Abgang | Klemme |
|---|---|
| 1 Phase + N + PE (NYM-J 3×) | 1 × AITB BB NDT-L-PE |
| weitere Phasen (Jalousie br/sw, Shelly br/sw/gr, Drehstrom) | dazu je zwei Phasen 1 × AITB BB L-L |
| Querschnitt ≥ 4 mm² (Herd, Durchlauferhitzer) | dieselbe Variante als **AITB 4** |
| Einspeisung, Gruppen-N | Einspeiseklemmen 16 mm², Einspeiseklemme Sammelschiene |

**Flexibel (Jean-Luc: „man muss ja flexibel sein mit den Klemmen“):** Die Regel ist nur der
Vorschlag. Je Abgang und je Klemmleiste lässt sich jede Klemme aus der Bibliothek wählen, etwa
N-L-PE ohne Trennung, L-L-PE, L oder eine ganz andere Reihe. Eine Wahl von Hand bleibt, auch
wenn sich der Abgang ändert. Die Stückliste folgt der Wahl.

- Die Reserve wird pro Verteiler in Prozent angegeben (Vorschlag: 20 %) und je Leiste
  aufgerundet. Reserveklemmen bekommen die nächsten freien Nummern.
- Die Etagenfolge (welche Etage L, N, PE trägt) kommt aus der Klemmen-Vorlage.
- Brücken mehrerer Klemmen (Phase auf mehrere Abgänge) macht eine ZQV 2.5N/n im Raster 5,1 mm.

## Weidmüller-Daten

Aus dem Datenblatt der AITB 2.5 BB N-L-PE (2668940000) und der Musterleiste 8000122099:

| Teil | Typ | Best.-Nr. | Breite |
|---|---|---|---|
| Klemme 2,5 mm², N-Trenn | AITB 2.5 BB NDT-L-PE | 2668950000 | 5,1 mm |
| Klemme 2,5 mm², ohne Trennung | AITB 2.5 BB N-L-PE | 2668940000 | 5,1 mm |
| Klemme 2,5 mm², zwei Phasen | AITB 2.5 BB L-L | 2668900000 | 5,1 mm |
| Klemme 4 mm² | AITB 4 BB NDT-L-PE / N-L-PE / L-L-PE / L-L | 2669100000 / 2669090000 / 2669080000 / 2669070000 | aus Datenblatt |
| Einspeiseklemme Sammelschiene 16 mm² | | 2669140000 | aus Datenblatt |
| Einspeiseklemme 16 mm² beige / blau / grün-gelb | | 2668740000 / 2668750000 / 2668760000 | aus Datenblatt |
| Abschlussplatte | AEP ITB 2.5 BB | 2668960000 | aus Datenblatt |
| Halteplatte für die Sammelschiene, alle 20 cm | APP ITB 2.5 BB BL | 2668970000 | aus Datenblatt |
| Endwinkel | AEB ITB 2.5/4 BB BL bzw. AEB 35 SCL/1 V0 | 2690440000 / 2661280000 | aus Datenblatt |
| N-Sammelschiene 10 × 3, 1 m | SSCH 10X3X1000 CU/SN | 0348900000 | Länge der Leiste |
| Querbrücke 2/3/4/10-polig | ZQV 2.5N/n | 1527540000 / 1527570000 / 1527590000 / 1527690000 | Raster 5,1 mm |
| Markierer | DEK 5/5 MM WS | 2007110000 | |

Breiten, die hier „aus Datenblatt“ heißen, liest der Generator aus Weidmüllers Daten. Was er
nicht findet, ist ein Klärpunkt und wird nicht geschätzt.

Die Teile kommen als **Vorlagen in die zentrale Bibliothek**, wie die MDT-Geräte: eine Vorlage
je Klemme und je Zubehörteil, mit dem neuen Feld `klemme`:
```ts
klemme?: {
  breiteMm: number;            // 5.1
  etagen: ("L" | "N" | "NT" | "PE")[];  // von unten nach oben, NT = N über Trennschlitten
  querschnittMm2: number;      // 2.5
  sammelschiene?: boolean;     // BB
  art?: "klemme" | "einspeisung" | "abschlussplatte" | "halteplatte" | "endwinkel" | "querbruecke" | "sammelschiene" | "markierer";
  pole?: number;               // Querbrücke
  abschlussplatte?: string;    // Vorlagen-id der passenden Abschlussplatte
}
```
Die Frontansicht zeichnet der Plan aus den Maßen. Liefert Weidmüller eine 2D-Ansicht (DXF),
nimmt er wie bei MDT die Zeichnung. Bisher ist nur STEP (3D) sicher.

## Daten am Verteiler

```ts
VerteilerPage.aufbau?: {
  gehaeuse?: string;                       // "Hager Volta VA48N, 4 Reihen"
  reihen: { teLaenge: number; art: "geraete" | "klemmen"; name?: string }[];  // 3 × 12 TE Geräte, 1 × Klemmen
  reserveProzent: number;                  // 20
  platz: Record<string, { reihe: number; vor?: string }>;  // Hand-Platzierung
}
VerteilerAbgang.klemmenWahl?: string[];    // Klemmen-Vorlagen von Hand, statt der Regel
}
```
- Ohne Hand-Platzierung füllt der Plan die Reihen in Plan-Reihenfolge: zuerst Einspeisung und
  Gruppen, dann Stromkreise, REG-Geräte; die Klemmleisten in die Klemmenreihen.
- Ein Gerät lässt sich wie im Verteilerplan in eine andere Reihe oder an einen anderen Platz
  ziehen. Gespeichert wird dann nur die Abweichung in `platz`.
- `VerteilerElement.teBreite` gibt es schon. Ohne Wert gilt die Vorlage, sonst die Tabelle
  (Jean-Luc: passt): LS 1P 1 TE, 3P 3 TE, FI 2P/4P 2/4 TE, FI/LS 2 TE, Hauptschalter 3–4 TE,
  SPD 4 TE, Zähler 4 TE.

## Commands

- Build: `npx tsc -b`
- Test: `npx vitest run src/__tests__/verteiler*`, `npx playwright test e2e/verteiler.spec.ts`
- Generator: `tools/weidmuellerBibliothek.ts`, ausgeführt wie `tools/mdtBibliothek.ts`

## Project Structure

- `src/verteiler/aufbau.ts`: reine Funktion, Page + Vorlagen → Reihen, Plätze, Klemmen,
  Stückliste, Befunde
- `src/verteiler/klemmenAusAbgaengen.ts`: Abgänge → Klemmen nach der Tabelle oben
- `src/verteiler/aufbauSvg.ts`, Erweiterung von `verteilerPdf.ts`: Zeichnung und PDF
- `src/components/VerteilerAufbau*.tsx`: Umschalter Stromlaufplan | Aufbauplan,
  Eigenschaften „Gehäuse und Reihen“

## Testing Strategy

- Unit-Tests für die Klemmenregeln (je Zeile der Tabelle), für Platz und Überlauf, für die
  Reserve und die Stückliste.
- Das Prüfstein-Beispiel 1002 ergibt eine Klemmenzahl, die man von Hand nachzählen kann.
- E2E: Reihen festlegen, Gerät in eine andere Reihe ziehen, PDF mit Aufbaublatt.

## Boundaries

- **Immer:**
  - Maße aus Hersteller-Daten, nie geschätzt; was fehlt, ist ein Klärpunkt.
  - Weidmüller-Dateien bleiben wie MDTs außerhalb des Repos.
- **Vorher fragen:**
  - Schreiben in die Produktions-Bibliothek (Liste zeigen wie bei Task 65).
  - Verknüpfen mit Odoo-Artikeln.
- **Nie:**
  - Weidmüller-Datenblätter oder CAD-Dateien ins öffentliche Repo.
  - Den Stromlaufplan aus dem Aufbauplan verändern. Daten fließen nur in eine Richtung, nur der
    Platz ist eigen.

## Success Criteria

1. Für einen Verteiler mit 4 × 12 TE zeigt der Aufbauplan jedes Gerät und jede Leiste, ohne
   Überlappung und mit freiem Platz je Reihe.
2. Ändert sich ein Abgang im Stromlaufplan, ändern sich Klemmen und Stückliste von selbst.
3. Passt etwas nicht, nennt die Prüfung Reihe und Millimeter.
4. Die Stückliste nennt Artikelnummer und Menge, Odoo-Artikel wo verknüpft.
5. Die PDF enthält Aufbaublätter mit Schriftfeld.

## Entschieden (Jean-Luc, 29.11.)

1. Klemmen: AITB; die Regel schlägt vor, jede Klemme lässt sich von Hand wählen.
2. Ab 4 mm² die AITB 4.
3. Abschlussplatte: AEP ITB 2.5 BB (2668960000), aus Weidmüllers Musterleiste.
4. Klemmleisten stehen in eigenen Reihen.
5. Die Standard-TE-Tabelle passt.

## Open Questions

- Die Breiten von Einspeiseklemmen, Abschlussplatte, Halteplatte, Endwinkel und AITB 4 liest der
  Generator (Task 67) aus Weidmüllers Datenblättern. Weidmüllers Datenblatt-Server sperrt
  automatische Abrufe; notfalls lädst du die PDFs einmal von Hand herunter.
