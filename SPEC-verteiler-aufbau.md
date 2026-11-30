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
  Stromlaufplan-Blättern und demselben Schriftfeld (Task 71). Maßstab: der kleinste aus 1:1, 1:1,5,
  1:2, 1:2,5, 1:3, 1:4, 1:5, 1:7,5, 1:10, bei dem die breiteste Reihe aufs Blatt passt; eine Reihe
  wird nie geteilt. Die Blätter kommen nur, wenn das Gehäuse eingerichtet ist; ein nie gewählter
  Vorschlag gehört nicht in einen übergebenen Plan. „Blatt x / n“ zählt sie überall mit.
- **Stückliste:** Weidmüller-Artikelnummer, Typ und Menge je Teil. Ist der Artikel in Odoo
  verknüpft, steht er mit seinem Odoo-Namen da. Spalten: Pos., Menge, Packungen × VPE, Typ,
  Bezeichnung, Hersteller, Best.-Nr., Odoo-Artikel; darunter Zuschnitt der Sammelschiene, offene
  Breiten und die enthaltene Reserve.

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

**So rechnet die Regel im Einzelnen** (Task 68, `src/verteiler/klemmenAusAbgaengen.ts`, am
Checkpoint N1 zur Prüfung):
- Eine Sammelschiene trägt genau **ein N-Potential**. Jeder Lauf von Klemmen auf demselben N ist
  ein Abschnitt mit Einspeiseklemme Sammelschiene (NLO), eigenem Stück Schiene und
  Abschlussplatte. Wechseln sich die Gruppen in den Klemmennummern ab, entstehen mehrere
  Abschnitte desselben N, und die Prüfung meldet es.
- Schaltet ein Stromkreis-Gerät das N (Schalter oder LS 1P+N), kommen seine Abgänge auf die
  **AITB 2.5 N-L-PE ohne Sammelschiene** (2669020000), weitere Phasen auf AITB 2.5 L-L, als eigener
  Block mit Abschlussplatte AEP ITB 2.5 (2669060000). Die Sammelschiene läuft dort nicht durch
  (Jean-Luc, 30.11.). Ab 4 mm² gibt es diese Klemme nicht in der Bibliothek; die Prüfung nennt das.
- Ein Abgang ohne N bleibt im Abschnitt, in dem er steht.
- Die Klemmen eines Abgangs stehen an der Stelle seiner kleinsten Klemmennummer.
- Wechselt die Serie innerhalb eines Abschnitts (2,5 → 4), kommt dazwischen die Abschlussplatte der
  vorigen Serie.
- Halteplatte: sobald die Schiene seit Beginn oder seit der letzten Halteplatte länger als 200 mm würde.
- Reserve: Prozent der belegten Klemmen der Leiste, aufgerundet, als NDT-L-PE am Ende des letzten
  Abschnitts.
- Querbrücke nur zwischen benachbarten Klemmen derselben Art, aus verschiedenen Abgängen desselben
  Geräteausgangs mit demselben Leiter. Die Adern eines Kabels werden nie gebrückt.
- Die Einspeisung bekommt eine eigene Leiste „Einspeisung“: Endwinkel AEB ITB 16, je Phase AITB 16
  BB 2C, N 2C BL, PE 2C PE, Abschlussplatte AEP ITB 16 BB 2C. PEN liegt auf der grün-gelben
  Klemme, an den Enden blau markiert. Über 16 mm² meldet die Prüfung, dass die Klemmen von Hand
  zu wählen sind.
- Markierer: einer je Klemme und Einspeiseklemme, in der Serie der Klemme.
- Sammelschiene: die Abschnittslängen werden auf Stäbe zu 1 m verteilt (First Fit Decreasing).
- Endwinkel an Leisten mit 2,5- und 4-mm²-Klemmen: **AEB 35 SCL/1 V0** (2661280000, 6 mm),
  Jean-Luc, 30.11. Die Einspeiseleiste behält den AEB ITB 16 BB BL.
- Sonst nimmt die Regel von den Teilen gleicher Art das spezifischste, also das mit den wenigsten
  Serien, und bei Gleichstand das erste der Bibliothek.

## Weidmüller-Daten

Aus Weidmüllers Datenblättern (Musterleiste 8000122099, Datenblätter der einzelnen Teile, eShop),
erzeugt von `tools/weidmuellerBibliothek.ts` (Task 67, Stand 30.11.):

| Teil | Typ | Best.-Nr. | Breite |
|---|---|---|---|
| Klemme 2,5 mm², N-Trenn | AITB 2.5 BB NDT-L-PE | 2668950000 | 5,1 mm |
| Klemme 2,5 mm², ohne Trennung | AITB 2.5 BB N-L-PE | 2668940000 | 5,1 mm |
| Klemme 2,5 mm², zwei Phasen | AITB 2.5 BB L-L | 2668900000 | 5,1 mm |
| Klemme 4 mm², zwei Phasen und PE | AITB 4 BB L-L-PE | 2669080000 | 6,1 mm |
| Klemme 4 mm² NDT-L-PE / N-L-PE / L-L | AITB 4 BB … | 2669100000 / 2669090000 / 2669070000 | **Klärpunkt** |
| Einspeiseklemme 16 mm² beige / blau / grün-gelb | AITB 16 BB 2C / 2C BL / 2C PE | 2668740000 / 2668750000 / 2668760000 | 10 mm |
| Einspeiseklemme Sammelschiene 16 mm² | AITB 16 BB NLO | 2669140000 | 12 mm |
| Abschlussplatte 2,5 / 4 | AEP ITB 2.5 BB / AEP ITB 4 BB | 2668960000 / 2669110000 | 2 mm / 3 mm (nur eShop) |
| Abschlussplatte 16 mm² beige / blau | AEP ITB 16 BB 2C / 2C BL | 2668840000 / 2668850000 | 2,1 mm / **Klärpunkt** |
| Halteplatte Sammelschiene, alle 20 cm | APP ITB 2.5 BB BL / APP ITB 4 BB BL | 2668970000 / 2669120000 | 3 mm / **Klärpunkt** |
| Endwinkel | AEB ITB 2.5/4 BB BL | 2690440000 | **Klärpunkt** (5,1 oder 6,1 mm) |
| Endwinkel | AEB ITB 16 BB BL / AEB 35 SCL/1 V0 | 2669130000 / 2661280000 | 12 mm / 6 mm |
| N-Sammelschiene 10 × 3, 1 m | SSCH 10X3X1000 CU/SN | 0348900000 | Länge 1000 mm |
| Querbrücke 2/3/4/10-polig, Raster 5,1 | ZQV 2.5N/n | 1527540000 / 1527570000 / 1527590000 / 1527690000 | |
| Querbrücke 2/3/4-polig, Raster 6,1 | ZQV 4N/n | 1527930000 / 1527940000 / 1527970000 | |
| Querbrücke Einspeisung | ZQV 10N/2 | 2497250000 | |
| Markierer 2,5 / 4 / 16 | DEK 5/5 MM WS / DEK 5/6 MM WS / WS-A 8/10 MM WS | 2007110000 / 2007120000 / 2619890000 | |

Ein Klärpunkt trägt keine Breite. Der Aufbauplan meldet ihn, statt mit einer geschätzten Breite zu
rechnen. Klären lässt er sich mit dem Datenblatt aus dem Weidmüller-eShop, von Hand geladen.

Die Teile kommen als **Vorlagen in die zentrale Bibliothek**, wie die MDT-Geräte: eine Vorlage
je Klemme und je Zubehörteil, mit dem neuen Feld `klemme`:
```ts
klemme?: {
  art: "klemme" | "einspeisung" | "abschlussplatte" | "halteplatte" | "endwinkel" | "querbruecke" | "sammelschiene" | "markierer";
  serien: string[];            // ["AITB 2.5 BB"]: zu welchem System das Teil gehört oder passt
  breiteMm?: number;           // 5.1; fehlt sie, sagt klaerung warum
  etagen?: ("L" | "N" | "NT" | "PE")[];  // in der Reihenfolge der Typbezeichnung, NT = N über Trennschlitten
  querschnittMm2?: number;     // 2.5
  sammelschiene?: boolean;     // BB
  pole?: number; rasterMm?: number;  // Querbrücke
  laengeMm?: number;           // Sammelschiene
  bestellNr?: string;          // 2668950000, für die Stückliste
  vpe?: number;                // Packungseinheit
  klaerung?: string;           // was an den Daten offen ist
}
```
Zubehör findet die Regel über `serien` und `art`, nicht über einen Verweis auf eine Vorlagen-id.
Die Vorlagen haben den Gerätetyp `terminal-block` und keine Ports.
Die Ansicht von vorn kommt aus Weidmüllers CAD-Paket (`<nr>_DXF.zip`, sechs Ansichten, davon
`front`) als `klemme.ansicht`. Ihre Breite muss zur Breite aus dem Datenblatt passen (±0,05 mm),
sonst bricht der Generator ab. Fehlt die Breite, kommt sie aus der Zeichnung und der Klärpunkt
entfällt. Zapfen, die in die Nachbarklemme greifen (Abschlussplatte AEP ITB 2.5 BB: 2 mm Platte,
3 mm Zapfen), stehen als `zapfenLinksMm` am Teil und werden aus der Ansicht geschnitten. Die
Zeichnungen bleiben außerhalb des Repos; in die Bibliothek kommt nur die gelesene Geometrie, wie bei
MDT. Ohne Zeichnung zeichnet der Plan ein schlichtes Gehäuse aus den Maßen.

**Wo die Schiene sitzt** (Task 70): Weidmüller legt jede Zeichnung an ihre eigene Ecke, ohne
gemeinsamen Bezug. Die Seitenansicht (`left`) zeigt den Rastfuß. Das Dach des oberen Hakens und
die Spitze der unteren Rastnase liegen 35,2–35,8 mm auseinander, also TS 35 plus Spiel. Die Mitte
dazwischen ist die Schienenmitte. Sie steht als `klemme.schieneMm` an der Vorlage (mm ab Oberkante
der Ansicht), je Bauform gleich: AITB 2.5 57,85; AITB 4 59,6; AITB 16 46,2 (2C PE 47,3); NLO und
AEB ITB 16 46,25; AEB ITB 2.5/4 56,6; AEB 35 SCL/1 24,7. Genauigkeit etwa ±1 mm. REG-Geräte sind
nach DIN 43880 symmetrisch zur Schiene und werden mittig gesetzt.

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
- **So füllt der Plan die Reihen** (Task 69, `src/verteiler/aufbau.ts`):
  - Passt ein Gerät nicht mehr in die Reihe, beginnt es die nächste. Nichts springt zurück in eine
    Lücke, so wie ein Monteur setzt.
  - Ein Gerät von Hand (`platz`) steht vor dem genannten Gerät, ohne `vor` am Ende der Reihe; seine
    TE gehen der Reihe zuerst ab, die übrigen füllen drumherum.
  - Ein Gerät ohne Breite (keine `teBreite`, keine Vorlage, nicht in der Tabelle) zählt 0 TE und
    wird in der Prüfung genannt, nie geschätzt. `teBreite: 0` heißt: nicht auf der Schiene.
  - Eine Klemmleiste, die nicht mehr in den Rest der Reihe passt, beginnt die nächste Klemmenreihe.
    Ist sie länger als eine ganze Reihe, läuft sie in der nächsten weiter, mit einem Endwinkel auf
    jeder Seite des Bruchs (in der Stückliste). Bricht sie in einem Sammelschienen-Abschnitt, sagt
    die Prüfung, dass dort eine zweite Einspeiseklemme hingehört.
  - Die Reserve in Prozent gilt doppelt: als Reserveklemmen je Leiste und als freier Platz in den
    Gerätereihen. Fehlt freier Platz, nennt die Prüfung TE und mm.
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

- Die Klärpunkte aus Task 67 sind mit Weidmüllers CAD-Zeichnungen erledigt (30.11.): AITB 4 je
  6,1 mm, AEP ITB 16 BB 2C BL 2,1 mm, APP ITB 4 BB BL 3 mm, AEB ITB 2.5/4 BB BL 6,1 mm, AEP ITB 4 BB
  3 mm bestätigt. Offen ist nur die Breite der AEP ITB 2.5 (2669060000), für die keine Zeichnung vorlag.
