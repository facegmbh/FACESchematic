# Spec: verteiler-aufbau

Modul für `CAPABILITY-MAP.md` · hängt ab von `verteilerplan` · Stand 2026-11-29 · **Entwurf**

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
- **Klemmleisten:** je Leiste (`-X1`, `-X3` …) die Klemmen nebeneinander in echter Breite, dazu
  Abschlussplatte, Endwinkel an beiden Enden, Querbrücken und Markierer. Klemmennummer und Ziel
  stehen wie im Plan.
- **Prüfung:** Ist eine Reihe zu voll, eine Leiste länger als ihr Platz oder die freie Fläche
  kleiner als die Reserve des Verteilers, zeigt die Prüfung das wie im Verteilerplan an.
- **PDF:** wie der Verteilerplan, mit eigenen Blättern im selben Dokument hinter den
  Stromlaufplan-Blättern und demselben Schriftfeld.
- **Stückliste:** Weidmüller-Artikelnummer, Typ und Menge je Teil. Ist der Artikel in Odoo
  verknüpft, steht er mit seinem Odoo-Namen da.

## Klemmen aus den Abgängen

Ein Abgang hat schon Klemmleiste, Klemmennummern und Leiter (`VerteilerAbgang.klemmen`). Die
AITB ist eine **Etagenklemme**: Eine Klemme trägt N, L und PE übereinander (3 Etagen,
5 Anschlüsse, 5,1 mm breit). Daraus ergeben sich diese Regeln, mit offenen Punkten unten:

| Abgang | Klemme | Begründung |
|---|---|---|
| 1 Phase + N + PE (NYM-J 3×) | 1 × AITB N-L-PE, N als Trenn-Etage (NDT) | „N als N-Trennklemme“ |
| 2 oder 3 Phasen + N + PE (Jalousie br/sw, Shelly br/sw/gr) | 1 × N-L-PE + 1 × L-L-PE je zwei weitere Phasen | je Ader ein Klemmpunkt |
| Drehstrom 5× (L1, L2, L3, N, PE) | 1 × N-L-PE + 1 × L-L-PE | wie oben |
| nur Phasen ohne N/PE (Steuerleitung) | L-L-PE bzw. L | |

- Die Reserve wird pro Verteiler in Prozent angegeben (Vorschlag: 20 %) und je Leiste
  aufgerundet. Reserveklemmen bekommen die nächsten freien Nummern.
- Die Etagenfolge (welche Etage L, N, PE trägt) kommt aus dem Artikel, nicht aus einer Annahme.
- Leisten, die eine Brücke brauchen (gemeinsames N einer FI-Gruppe), bekommen eine ZQV 2.5N.
  Querbrücken gibt es 2- bis 50-polig, im Raster 5,1 mm.

## Weidmüller-Daten

Gelesen aus dem Datenblatt der AITB 2.5 BB N-L-PE (2668940000):
- Breite 5,1 mm, Höhe 103 mm, Tiefe 50,1 mm, TS 35;
- 3 Etagen, 5 Anschlüsse, PUSH IN, 2,5 mm², 24 A, 250 V;
- Abschlussplatte erforderlich;
- Endwinkel AEB 35 SCL/1 V0 (2661280000);
- Querbrücken ZQV 2.5N/2 … /50, etwa ZQV 2.5N/3 (1527570000), im Raster 5,1 mm;
- Markierer AAM 2.5.

Die Daten kommen als **Vorlagen in die zentrale Bibliothek**, wie die MDT-Geräte: eine Vorlage
je Klemme und je Zubehörteil, mit dem neuen Feld `klemme`:
```ts
klemme?: {
  breiteMm: number;            // 5.1
  etagen: ("L" | "N" | "PE" | "NT")[];  // von unten nach oben, NT = N-Trenn
  anschluesse: number;         // 5
  querschnittMm2: number;      // 2.5
  abschlussplatte?: string;    // Vorlagen-id der Abschlussplatte
  zubehoer?: "abschlussplatte" | "endwinkel" | "querbruecke" | "markierer";
  pole?: number;               // Querbrücke
}
```
Die Frontansicht zeichnet der Plan aus den Maßen. Liefert Weidmüller eine 2D-Ansicht (DXF),
nimmt er wie bei MDT die Zeichnung. Bisher ist nur STEP (3D) sicher.

## Daten am Verteiler

```ts
VerteilerPage.aufbau?: {
  gehaeuse?: string;                       // "Hager Volta VA48N, 4 Reihen"
  reihen: { teLaenge: number; name?: string }[];   // [12, 12, 12, 12]
  reserveProzent: number;                  // 20
  klemmenVorlage: string;                  // Standard-Klemme, Vorlagen-id
  platz: Record<string, { reihe: number; vor?: string }>;  // Hand-Platzierung
}
```
- Ohne Hand-Platzierung füllt der Plan die Reihen in Plan-Reihenfolge: zuerst Einspeisung und
  Gruppen, dann Stromkreise, REG-Geräte, zuletzt die Klemmleisten.
- Ein Gerät lässt sich wie im Verteilerplan in eine andere Reihe oder an einen anderen Platz
  ziehen. Gespeichert wird dann nur die Abweichung in `platz`.
- `VerteilerElement.teBreite` gibt es schon. Ohne Wert gilt die Vorlage, sonst die Tabelle:
  LS 1P 1 TE, 3P 3 TE, FI 2P/4P 2/4 TE, FI/LS 2 TE, Hauptschalter 3–4 TE, SPD 4 TE, Zähler 4 TE.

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

## Open Questions

1. **Welche AITB-Varianten genau?**
   - Varianten: BB N-L-PE, NDT-L-PE, N-L-PE, L-L-PE, BB N-L …
   - Was heißt „BB“, und wie ist die Etagenfolge? Ich lese das aus den Odoo-Artikeln, sobald Odoo
     hier verbunden ist, oder aus deiner Liste.
2. **AITB 4 für 4 mm²** (Herd, Durchlauferhitzer): automatisch nach Querschnitt der Leitung?
3. **Typ der Abschlussplatte:** steht nicht im Datenblatt-Auszug, kommt aus Odoo oder Weidmüller.
4. **Wo stehen die Klemmleisten?** In einer eigenen Reihe unten (üblich) oder zwischen den Geräten?
5. **Die Standard-TE-Tabelle oben passt?**
