# Spec: verteilerplan

Modul für `CAPABILITY-MAP.md` · hängt ab von `stromlaufplan-symbole` · wird gebraucht von
`verteiler-aufbau`, `verteiler-grundriss`, `stromlaufplan-import`, `verteiler-pruefung` ·
Stand 2026-11-29 · **freigegeben 29.11.**

## Objective

FACESchematic bekommt eine neue Seitenart **„Verteiler“**: die Verteilerdokumentation
(Klemmleistenplan / Stromlaufplan) einer Unter- oder Hauptverteilung. Sie soll
**stromlaufplan.de ersetzen** (Jean-Luc, 29.11.). Ein Verteiler liegt wie alle anderen
Zeichnungen am Odoo-Projekt, in derselben Projektdatei wie Schaltplan, Grundriss und Rack.

Der Plan entsteht **aus Daten**: Einspeisung, Schutzorgane, Stromkreise, Schalter, Aktoren und
Abgänge mit Klemmen und Leitungen werden als Baum gepflegt, die Zeichnung folgt. Man kann aber
auch **im Plan selbst ändern** (Jean-Luc, 29.11.): ein Element anklicken und bearbeiten,
Stromkreise per Ziehen umsortieren, Abstände und Blattumbrüche setzen, freie Texte platzieren.
Diese Änderungen bleiben erhalten, wenn danach ein Stromkreis dazukommt.

**Vorbild und Prüfstein** ist eine echte FACE-Verteilerdokumentation aus stromlaufplan.de
(Zeichnungsnummer 1002, Unterverteilung eines Eventcenters, 10 Blätter A4 quer). Sie zeigt,
was der Plan können muss:
- ein Deckblatt mit Logo, Projekt, Adresse, Zeichnungsnummer, letzter Änderung und Firma,
- je Blatt ein Spaltenraster 1–8 am oberen Rand und ein Schriftfeld (Firma mit Logo, Projekt mit
  Adresse, Titel, „Erstellt durch“, „Genehmigt von“, letzte Änderung, Zeichnungsnummer,
  Blatt x/n),
- die Einspeisung (NYM-J 5×16 mm², L1, L2, L3, N, PE) unten links, Sammelschienen L1, L2, L3, N
  oben und PE weiter unten, quer über das Blatt, mit Potentialnamen wie „L1 v. Q1“ und
  Querverweisen `/8.2` (Blatt 8, Spalte 2) an den Blatträndern,
- Vorsicherung → FI → LS-Gruppe, auch Ketten wie FI → Sicherung → direkter Abgang,
- hinter einem LS Schütze, Shelly-Relais und Handschalter (`-K1.1.1`, `-K3.1`, `-S4`), ein LS
  mit mehreren Abgängen (Steuersicherung für fünf Theken),
- je Abgang eine Klemmleiste (`-X3`) mit Klemmennummern, Adernfarben (br, sw, gr), N und PE, und
  die Leitung (NYM-J 3×1,5 mm²) mit Ziel, senkrecht beschriftet,
- Reserven („ZBV“) und freie Hinweise („Auf A1 von K1/K1.1.1“),
- Farben: Phasen schwarz, N blau gestrichelt, PE grün strichpunktiert, Verbindungspunkte als
  gefüllte Kreise.

Die Darstellung folgt EN 61082-1 (Spaltenraster, Querverweise), EN 60617 (Schaltzeichen) und
EN 81346-2 (Kennzeichen). Das sind dieselben Regeln, nach denen auch das Vorbild zeichnet. Ein
Elektriker liest den neuen Plan deshalb wie den alten. Wir bauen ihn nach der Norm, nicht nach
dem Code oder dem Pixelbild von stromlaufplan.de.

User Stories:
1. Ich lege für ein Projekt die Seite „UV Faxbüro“ an, wähle die Einspeisung (TN-S,
   NYM-J 5×16 mm²) und lege darunter Vorsicherung `-F1` 40 A, FI `-Q1` 63 A/30 mA „RCD
   Beleuchtung“ und 20 LS B16 an. Kennzeichen `-F1.1` bis `-F1.20` entstehen von selbst.
2. Hinter `-F1.6` setze ich ein Schütz `-K1.1.1` und drei Abgänge auf `-X3` Klemmen 24, 25, 26,
   jeweils NYM-J 3×1,5 mm² zu „Putzlicht Halogen 1–3“.
3. Hinter `-F1.5` setze ich einen Shelly `-K3.1` mit drei Kanälen, jeder Kanal mit eigenem
   Abgang. Einen KNX-Schaltaktor 8-fach wähle ich aus der Gerätebibliothek. Er erscheint als
   CAD-Zeichnung mit seinen echten Klemmen, und das Produktbild ist in den Eigenschaften zu sehen.
   Dazu kommen Netzteil und IP-Router auf der KNX-Linie.
4. Ich schalte zwischen **allpolig** (wie das Vorbild) und **einpolig** um.
5. Ich ziehe `-F2.4` vor `-F2.3`, erzwinge einen Blattumbruch vor `-Q3` und setze einen
   Hinweistext. Danach füge ich `-F1.21` hinzu, und alle drei Änderungen sind noch da.
6. Ich exportiere das PDF: Deckblatt und Stromlaufplan als Vektor, Querverweise stimmen. Ich
   speichere in Odoo, ein Kollege öffnet die Zeichnung.

## Datenmodell

Neue Seite in `src/types.ts`, Teil der Union `SchematicPage`:

```ts
export interface VerteilerPage {
  id: string;
  label: string;                      // Tab-Name, z. B. "UV Faxbüro"
  type: "verteiler";
  titel: string;                      // Schriftfeld-Titel, Standard "Verteilerdokumentation - Klemmleistenplan 230V/400V Netz"
  zeichnungsnummer?: string;
  erstelltVon?: string;
  genehmigtVon?: string;
  letzteAenderung?: string;           // ISO-Datum; leer = Datum der neuesten Revision, sonst Tag des Exports
  revisionen?: FloorplanRevision[];   // Ausgaben, älteste zuerst: Index, Datum, Änderung, Name, Geprüft
  deckblatt: boolean;                 // Standard true
  darstellung: "allpolig" | "einpolig";
  paperId: string;                    // aus PAPER_SIZES, Standard "A4"
  orientation: "landscape" | "portrait";
  einspeisung: VerteilerEinspeisung;
  elemente: VerteilerElement[];       // flach, Baum über parentId, Reihenfolge = Plan-Reihenfolge
  knxLinien: KnxLinie[];
  notizen: VerteilerNotiz[];          // freie Texte, Rahmen, Linien
  layout: VerteilerLayoutOverrides;   // Hand-Änderungen am Bild
}

export interface VerteilerEinspeisung {
  netzform: "TN-S" | "TN-C-S" | "TN-C" | "TT";
  leiter: "L1L2L3NPE" | "L1L2L3PEN" | "L1NPE";
  zuleitung?: Leitung;                // NYM-J 5×16 mm²
  vorsicherung?: string;              // "3×35 A gL in HV", nur Text
}

export interface VerteilerElement {
  id: string;
  parentId: string;                   // "einspeisung" oder das vorgeschaltete Element
  art: "sicherung" | "ls" | "fi" | "fils" | "sls" | "hauptschalter" | "spd" | "zaehler"
     | "schuetz" | "aktor" | "schalter" | "stromstoss" | "zeitschalter" | "netzteil" | "sonstiges";
  system?: "knx" | "shelly" | "sonstiges";   // bei aktor
  kennzeichen?: string;               // "-F1.3"; leer = automatisch
  bezeichnung?: string;               // "Beleuchtung Toiletten", "ZBV"
  pole: "1P" | "1P+N" | "2P" | "3P" | "3P+N" | "4P";
  phase?: "L1" | "L2" | "L3";         // bei einphasig; leer = automatisch
  kennwerte: {
    charakteristik?: "B" | "C" | "D" | "K" | "Z" | "E" | "gL" | "gG";
    nennstromA?: number;
    differenzstromMa?: number;        // FI, FI/LS
    fiTyp?: "A" | "F" | "B" | "B+" | "AC";
    text?: string;                    // alles andere
  };
  kanaele?: AktorKanal[];             // bei aktor: je Kanal ein Kontakt, Abgänge am Kanal
  abgaenge: Abgang[];                 // 0 … n Abgänge direkt an diesem Element
  templateId?: string;                // Gerät aus der Bibliothek (REG-Gerät mit Klemmenbild)
  hersteller?: string;
  artikel?: string;
  teBreite?: number;                  // für verteiler-aufbau; aus der Vorlage, wenn gesetzt
  stufe?: "A" | "P" | "?";            // abgelesen / plausibel / offen (Import, Fotos)
  externalId?: string;                // Herkunft (stromlaufplan.de-Knoten, Fotoerfassung)
}

export interface Abgang {
  id: string;
  ziel: string;                       // "Herren WC", senkrecht am Kabel
  klemmleiste?: string;               // "-X3"
  klemmen: { nr: string; leiter: "L1" | "L2" | "L3" | "N" | "PE"; farbe?: string }[];
  leitung?: Leitung;
}
export interface AktorKanal { nr: string; bezeichnung?: string; abgaenge: Abgang[]; ga?: string }
export interface KnxLinie { id: string; adresse: string; geraete: { id: string; art: "netzteil" | "ip-router" | "linienkoppler" | "sonstiges"; kennzeichen?: string; bezeichnung?: string; pa?: string }[] }
export interface Leitung { typ?: string; adern?: number; querschnittMm2?: number; laengeM?: number; nummer?: string }
```

Regeln:
- **Baum = Verdrahtung:** Einspeisung → Vorsicherung, SLS, Zähler, Hauptschalter, SPD → FI →
  LS → Schütz, Aktor, Schalter → Abgang. Jede Ebene ist frei kombinierbar, etwa FI →
  Sicherung → Abgang wie beim Kühlhaus im Vorbild. Abgelehnt wird nur, was elektrisch keinen Sinn
  ergibt: etwas unter einem Abgang, oder ein Element mit mehr Polen als sein Vorgänger liefert.
- **Kennzeichen** nach EN 81346-2, Kennbuchstaben `-F` (Sicherung, LS, SPD), `-Q` (FI,
  Hauptschalter), `-K` (Schütz, Aktor, Relais, Stromstoßschalter), `-S` (Schalter), `-P`
  (Zähler), `-T` (Netzteil), `-X` (Klemmleiste). Gezählt wird **hierarchisch wie im Vorbild**:
  - Die Gruppen sind die FI und die Vorsicherungen davor. Sie zählen je Buchstabe durch: `-Q1`,
    `-Q2`, `-F1`, `-F2`.
  - Die LS unter Gruppe n heißen `-Fn.1`, `-Fn.2` …
  - Schütze und Aktoren dahinter heißen `-Kn.m` beziehungsweise `-Kn.m.k`.

  Ein von Hand gesetztes Kennzeichen gewinnt und wird nie umnummeriert. Neue Elemente zählen um
  von Hand gesetzte herum weiter.

  Abgeleitete Kennzeichen werden nicht gespeichert. Der Plan zählt deshalb immer in der
  Reihenfolge der Verteilung. Ist die Verteilung beschriftet, schreibt **„Kennzeichen
  festschreiben“** alle abgeleiteten Kennzeichen als von Hand gesetzte ein (Task 57). Danach
  verschiebt ein neuer Stromkreis keine Nummer mehr.
- **Klemmen:** Die Klemmleiste wird je Abgang eingetragen. Ein Vorschlag nimmt die nächste
  freie Nummer der Leiste. Doppelte Klemmennummern auf derselben Leiste sind ein Fehler und
  werden markiert.
- **Phase** bei einphasigen Kreisen: leer heißt zyklisch L1, L2, L3 in Plan-Reihenfolge, je
  Gruppe neu begonnen. Die Seitenleiste zeigt die Summe der Nennströme je Phase.
- **Potentialnamen** entstehen aus dem vorgeschalteten Element: „L1 v. Q1“, „N v. Q2“. Hinter der
  Einspeisung heißen sie schlicht „L1“ … „N“.

## REG-Geräte aus der Gerätebibliothek

Anregung von Jean-Luc (29.11.): In DDS-CAD sind KNX-Komponenten als Zeichnung **und** Bild mit
ihren echten Klemmen hinterlegt. Das übernehmen wir als Prinzip, nicht als Daten oder
Zeichnungen. Die gehören zu DDS-CAD.

- Eine Gerätevorlage (`DeviceTemplate`) bekommt ein optionales Feld `verteiler`:
  ```ts
  verteiler?: {
    teBreite: number;                          // 4 TE beim Schaltaktor 4-fach
    klemmen: {
      name: string;                            // "1", "2", "L", "N", "Bus+", "A1"
      seite: "oben" | "unten";
      pos: number;                             // Reihenfolge von links, wie auf dem Gerät gedruckt
      funktion: "L" | "N" | "PE" | "kanal-ein" | "kanal-aus" | "bus+" | "bus-" | "eingang" | "sonstiges";
      kanal?: string;                          // "A", "B" …
    }[];
    kanaele?: { nr: string; art: "schliesser" | "wechsler" | "dimmer" | "jalousie" | "eingang" }[];
  };
  ```
- Ein Element mit `templateId` wird als **Gerät in seiner CAD-Frontansicht** gezeichnet (siehe
  „Geräte als CAD-Zeichnung“ unten), ohne Schaltzeichen. Die Leiter laufen an die echten Klemmen
  an ihrem Platz. Busklemmen gehen auf die KNX-Linie.
- Ohne Vorlage bleibt es beim allgemeinen Aktor (Rahmen mit je einem Schließer pro Kanal).
- Das **Bild** der Vorlage (`imageUrl`, gibt es schon) zeigt die Eigenschaftenleiste. Im
  Hutschienen-Aufbauplan (`verteiler-aufbau`) zeigt es die Ansicht von vorn.
- Die Vorlagen liegen zentral in Odoo (`odoo-device-library`) und speichern die ganze Vorlage als
  JSON. Das neue Feld reist also ohne Änderung am Odoo-Modul mit. Die strenge Prüfung der
  Vorlagen für Claude (`device-template`, Task 46) lernt das Feld kennen. Dann kann Claude
  einen MDT- oder ABB-Aktor samt Klemmenbild aus dem Datenblatt anlegen.
- Der Geräte-Editor bekommt einen Abschnitt „Verteiler“: TE-Breite, Klemmen als Tabelle
  (Name, Seite, Funktion, Kanal) und eine Vorschau des REG-Kastens.
- Gilt genauso für Netzteile, IP-Router, Binäreingänge, Dimm- und Jalousieaktoren, Shellys
  und Zeitschaltuhren.

**Gebaut (Task 60b, 29.11.):**
- **Klemmenbild aus der CAD-Datei des Herstellers.** Jean-Luc: „MDT bietet doch die CADs an.“
  MDT veröffentlicht je Gerät eine DXF-Frontansicht (Pakete wie `MDT_CAD_AKS.zip`). Auf der
  Ebene „Klemmen“ stehen die Klemmennamen mit ihrer Lage, die Breite als „4 SU“, im
  Gerätetext Typ und Name. `src/verteiler/klemmenDxf.ts` liest daraus Breite, Klemmen, Seite,
  Platz und Kanäle: „A“/„A′“ ergeben Kanal A mit Eingang und Ausgang, ▲/▼ einen
  Jalousie-Kanal. Geprüft an AKS-0416, AKS-2416, AKU-0416 und AKU-1616. Die Busklemme steht
  bei MDT nicht als Text in der Datei. Der Import sagt das und nennt alles, was er nur rät.
  MDT-Dateien kommen nicht ins Repo, der Test baut eine eigene DXF im selben Aufbau.
- ~~Darstellung im Plan: logisch, nicht physisch~~ (je Kanal ein Kontakt im Kasten) — am 29.11.
  ersetzt, siehe unten.
- Der Geräte-Editor hat den Abschnitt „Verteiler (Hutschiene)“: „Aus CAD-Datei (DXF)…“,
  „Standard-Aktor“ mit n Kanälen, Klemmentabelle und eine Vorschau, die mit derselben
  Layout-Funktion gezeichnet ist wie der Plan.
- In den Eigenschaften eines Aktors, Netzteils oder ähnlichen Geräts lässt sich ein „Gerät
  aus der Bibliothek“ wählen, mit Produktbild. Die Kanäle kommen aus dem Klemmenbild,
  vorhandene Abgänge bleiben am gleichnamigen Kanal.
- Claude prüft das Feld streng (`templateValidation.ts`) und kennt es aus der
  Werkzeugbeschreibung und dem Leitfaden.

**Task 65 (MDT-Bibliothek, 29.11.):** Alle 19 CAD-Pakete von MDT gelesen, 74 Geräte. Dafür kennt
der Leser MDTs weitere Schreibweisen: „←“ ist die gemeinsame Einspeisung der Kanäle daneben
(beim Binäreingang ihr Bezug), dann sind einzelne Buchstaben Kanalausgänge bzw. Eingänge, auch L
und N; „A ▲“/„A ▼“ sind die zwei Ausgänge eines Jalousiekanals, „L (A)“/„N (A)“ die Einspeisung
eines Dimmkanals mit dem unbeschrifteten Platz dahinter als Ausgang; N1/N2 sind N, „---“ ist keine
Klemme. Der Typ kommt notfalls aus dem Dateinamen, die Breite auch aus Dateien ohne Klemmenebene.
Im Plan hat ein Eingangskanal keinen Kontakt und keine Einspeisung. Der JSON-Import im Geräte-
Editor behält das Klemmenbild, wenn es die Prüfung besteht. `tools/mdtBibliothek.ts` erzeugt
Importdatei und Freigabeliste; die Busklemme ergänzt er (MDT zeichnet sie nicht). AMI/AMS gibt
MDT nur als DWG heraus.

**Geräte als CAD-Zeichnung (29.11., Jean-Luc: „In den Geräten will ich keine Schaltzeichen. Ich
will einfach nur die CAD-Zeichnungen mit den Ports dran und entsprechend angeschlossen.“):**
- Die Vorlage trägt die **Frontansicht** aus der DXF (`verteiler.ansicht`: Linien, Flächen, Texte
  in mm, y nach unten) und je Klemme ihren **Platz** darauf (`klemmen[].x`).
  `src/verteiler/dxfAnsicht.ts` liest LINE, LWPOLYLINE/POLYLINE mit Bögen, CIRCLE, ARC, ELLIPSE,
  SPLINE, HATCH, SOLID, TEXT, MTEXT und ATTRIB, löst Blöcke auf und vereinfacht auf 0,05 mm;
  eine MDT-Ansicht braucht 9–62 KB. Der Klemmenplatz ist die Mitte der Klemmenzelle, in der der
  Name steht. Die Busklemme zeichnet MDT als Block ohne Text: zwei Schrauben, „+“ an seinem
  senkrechten Strich. Daraus entstehen „KNX −“ und „KNX +“ mit Platz.
- Im Plan steht das Gerät als diese Zeichnung, 0,4-fach (6 TE = 43 × 36 mm), ohne Schaltzeichen;
  Klemmennamen mindestens 1,3 mm hoch. Die Leiter enden an den Klemmen, wo sie am Gerät sind:
  die Phase an L, „←“ und jeden Kanaleingang, N an N, der Bus an − und +. Ein Abgang beginnt an
  seiner Ausgangsklemme, biegt auf einer eigenen Zeile über dem Gerät nach rechts ab und läuft
  zur Klemmleiste; ▲ und ▼ eines Jalousiekanals gehen auf die zwei Phasenklemmen des Abgangs
  (br, sw). Klemmen unten (L/N der Elektronik beim JAL-0410) werden links am Gerät vorbei von
  unten gespeist; nichts läuft durch das Gerät. Das Gerät beginnt rechts neben der Phasenleitung
  seiner Spalte, die N-Leitungen von der Schiene gehen daneben vorbei.
- Ohne Frontansicht (eigene Vorlage, Standard-Aktor) zeichnet der Plan ein schlichtes Gehäuse in
  TE-Breite mit den Klemmen in Platzfolge, beschriftet — auch ohne Schaltzeichen.
- Die strenge Prüfung kennt `ansicht` (nur Zahlen und kurze Texte, höchstens 200 000 Zahlen) und
  `x`. AMI/AMS und SCN-MBGRTU01 gibt MDT nur als DWG heraus; sie werden vorher mit LibreDWG
  (`dwg2dxf`) umgewandelt. Damit sind es 87 Vorlagen.

## Plan: Layout

`src/verteiler/layout.ts` ist eine reine Funktion `layoutVerteiler(page): VerteilerLayout`. Sie
liefert Blätter mit Schaltzeichen, Leitern, Sammelschienen, Verbindungspunkten, Klemmleisten,
Texten und Querverweisen, alles in mm auf dem Papier. Bildschirm und PDF zeichnen beide aus
diesem Ergebnis, sie rechnen nichts selbst.

- **Blatt:** A4 quer als Standard (Vorbild), A3 wählbar. Spaltenraster 1–8 am oberen Rand,
  Schriftfeld unten.
- **Sammelschienen** L1, L2, L3, N laufen oben quer, PE weiter unten. Jede Gruppe (Vorsicherung,
  FI) bildet neue Schienen mit ihrem Potentialnamen. Am Blattende endet eine Schiene mit
  Querverweis auf Blatt und Spalte ihrer Fortsetzung („/4.1“). Am Anfang des nächsten Blatts
  steht der Gegenverweis („/3.8“).
- **Strompfade:** Jedes Element unter einer Schiene bekommt eine Spalte. Schalter, Schütz und
  Aktor stehen senkrecht unter ihrem LS. Mehrere Abgänge eines Elements verzweigen
  waagerecht mit Verbindungspunkten.
- **Klemmleisten und Leitungen** sitzen auf einer gemeinsamen Höhe unten: Klemmen-Kästchen mit
  Nummer, N und PE, Adernfarbe darunter, das Kabel mit Typ und Querschnitt links daneben, das
  Ziel senkrecht im Kabelkasten.
- **Einspeisung** unten links mit Zuleitung und Pfeilen L1 … PE.
- **Allpolig:** jeder Leiter einzeln. Die Leiter folgen den Anschlusspunkten aus
  `stromlaufplan-symbole`. Ein ungeschalteter N läuft gestrichelt am Schaltzeichen vorbei, wie
  im Vorbild. **Einpolig:** eine Linie je Strompfad, Polzahl als Schrägstriche, Klemmleiste als
  ein Kasten mit allen Nummern.
- **Umbruch:** Passt ein Element nicht mehr aufs Blatt, wandert es auf das nächste. Eine Gruppe
  wird über Blätter fortgesetzt, ihre Schienen tragen die Querverweise. Eine Gruppe beginnt auf
  einem neuen Blatt, wenn auf dem alten weniger als zwei Spalten frei sind.
- **Maße:** Ein Rasterschritt der Schaltzeichen (10 QET-Einheiten) ist 2,5 mm. Eine Spalte des
  Rasters ist ein Achtel der Zeichenfläche. Die Strompfadbreite passt sich an, auf A4 quer etwa
  acht Strompfade, wie im Vorbild. Das wird an der Prüfstein-Datei gemessen.
- **KNX-Linien** stehen als eigener Abschnitt nach den Gruppen. Ein Aktor wird gezeichnet als
  Rahmen mit je einem Schließer pro Kanal, gespeist vom LS darüber.

**Einpolig, gebaut (Task 61, 29.11.)** nach DIN 18015-1 Bild C.2:
- Je Sammelschiene und Stromkreis eine Linie. Die Leiterzahl steht als Schrägstriche: an der
  Einspeisung mit PE, an jedem Schienenanfang und am Ausgang mehrpoliger Elemente.
- Schienennamen sagen, was die Schiene trägt: „L1–L3/N v. Q1“.
- Die Schaltzeichen sind die einpoligen der Rollentabelle. Kontakte, Spulen und Netzteil sind
  ohnehin einpolig.
- Es gibt keinen N- und PE-Leiter, und die Leitung führt nur zur ersten Phasenklemme des
  Abgangs. Die Klemmleiste zeigt trotzdem alle Klemmen. Ein Überspannungsschutz bekommt sein
  Erdzeichen direkt am Gerät.
- Die Phase eines einphasigen Kreises steht in den Kennwerten („B16 · L2“), weil das Bild
  sie nicht mehr zeigt.
- Blätter, Querverweise, Hand-Änderungen und REG-Kästen gelten unverändert.

## Hand-Änderungen

Jede Hand-Änderung ist **Daten**, keine Pixel. Sie überlebt deshalb jedes Neu-Zeichnen:

| Änderung im Plan | wird gespeichert als |
|---|---|
| Element anklicken, Werte ändern | das Element selbst (wie in der Liste) |
| Stromkreis per Ziehen umsortieren, auch in eine andere Gruppe | Reihenfolge in `elemente` bzw. neue `parentId` |
| Abstand vor einem Strompfad vergrößern | `layout.abstandVorMm[elementId]` |
| Blattumbruch erzwingen | `layout.umbruchVor: elementId[]` |
| Beschriftung eines Elements verschieben | `layout.textVersatzMm[elementId]` |
| freier Text, Rahmen, Linie | `notizen[]` mit Blattnummer und Lage in mm |

**Bedienung, gebaut (Task 62, 29.11.):**
- **Stromkreis umsortieren:** ein Zeichen im Plan auf eine andere Spalte ziehen, auch in
  eine andere Gruppe. Davor oder dahinter entscheidet das Zeichen der Zielspalte. Eine
  orange Linie zeigt beim Ziehen, wo der Kreis landet.
- **Beschriftung verschieben:** den Text eines Elements ziehen.
- **Notiz setzen:** Werkzeug „+ Notiz“, dann auf ein Blatt klicken. Eine Notiz ist gerahmt
  oder frei, verschiebbar und in der rechten Leiste bearbeitbar.
- **Abstand und Blattumbruch:** in der rechten Leiste unter „Im Plan“, dazu „Beschriftung
  zurücksetzen“.
- Jede Änderung wirkt erst beim Loslassen und ist ein Undo-Schritt.
- Jedes Zeichen hat eine unsichtbare Trefferfläche, damit es sich trotz dünner Linien gut
  greifen lässt.

**Klärpunkte:** Elemente und Abgänge mit `stufe` „P“ oder „?“ tragen im Plan ein oranges
„[P]“ oder „[?]“. Die Seitenleiste filtert auf Wunsch nur diese („Nur Klärpunkte“). Im PDF
erscheinen sie nur, wenn man es einschaltet (Task 63).

Gibt es das Element einer Hand-Änderung nicht mehr, wird sie beim Speichern still entfernt.
Leiter werden nie von Hand verlegt. Ihre Lage folgt immer aus Schaltzeichen und Layout. Das ist
der Unterschied zum frei gezeichneten Stromlaufplan und hält den Plan richtig, wenn sich die
Daten ändern.

## Oberfläche

- In den Seiten-Tabs (`PageTabs.tsx`) neben dem Grundriss eine neue Schaltfläche
  **„Verteiler +“**. Umbenennen, Duplizieren und Löschen wie bei den anderen Seiten.
- `src/components/VerteilerPage.tsx`, aufgeteilt wie beim Grundriss:
  - `VerteilerToolbar`: allpolig/einpolig, Papier, Deckblatt ein/aus, PDF, Zoom
  - `VerteilerSidebar`: Einspeisung, Schriftfeldangaben und der Baum der Elemente als
    bearbeitbare Liste. „+ Gruppe (FI)“, „+ LS“, „+ Schütz“, „+ Aktor“, „+ Schalter“,
    „+ Abgang“ legen unter dem gewählten Element an. Mehrere auf einmal: „8 × LS B16 1P“.
  - `VerteilerRenderer`: der Plan als SVG, Blatt für Blatt, mit Auswahl, Ziehen und
    Kontextmenü
  - Eigenschaften des gewählten Elements rechts, dieselben Felder wie in der Liste
- Klärpunkte: Elemente mit `stufe` „P“ oder „?“ sind im Plan markiert (Rahmen, Fragezeichen)
  und in der Seitenleiste gefiltert abrufbar. Im PDF erscheinen sie nur, wenn man es einschaltet.
- Undo und Redo wie überall: Jede Aktion ruft `pushUndo` auf. Mehrfach-Anlegen ist ein Schritt
  (`runAsSingleUndoStep`).

**Nachgezogen nach dem ersten Live-Gang (Jean-Luc, 29.11.):**
- Die Leiste über dem Baum bietet jede Art an, in drei Gruppen: *Einspeisung und Gruppen*
  (Hauptschalter, SLS, Zähler, ÜSS, Vorsicherung, FI), *Stromkreise* (LS, LS 3P, FI/LS, n × LS
  B16) und *Hinter der Auswahl* (Schütz, Stromstoß, Zeitschaltuhr, Schalter, Shelly, KNX-Aktor,
  Netzteil, Sonstiges). Der Baum zeigt die Pole, wenn es mehr als 1P ist.
- Das Schriftfeld füllt sich selbst (`blattInfoAus`): Projekt-Schriftfeld zuerst, dann Firmenprofil
  (Name, Adresse, Logo), das Odoo-Projekt der Zeichnung, der Zeichnungsname, der angemeldete
  Nutzer für „Erstellt durch“. Ein Wert an der Seite hat Vorrang.
- Revisionen wie üblich: „+ Revision“ mit nächstem Index, heutigem Datum und Kürzel des
  Angemeldeten. Das Deckblatt listet die fünf neuesten als Tabelle (Index, Datum, Änderung, Name,
  Geprüft), jedes Schriftfeld zeigt den neuesten Index neben der Zeichnungsnummer.

## PDF

`src/verteilerPdf.ts` mit jsPDF, wie `floorplanPdf.ts` und `rackPdf.ts`:
- Vektor: Schaltzeichen aus ihren Grundformen, Leiter als Linien in ihren Farben und
  Strichtypen, Text als Text (Inter wie im Rack-Export), also markierbar und durchsuchbar.
- Deckblatt (abschaltbar), danach ein PDF-Blatt je Layout-Blatt, Blattzählung über alles
  („2 / 10“).
- Schriftfeld wie im Vorbild. Firma, Adresse und Logo kommen aus dem Projekt-Schriftfeld
  (`SchematicFile.titleBlock`, `drawTitleBlockMm`), Titel, Zeichnungsnummer, Namen und Datum
  aus der Verteiler-Seite. Reicht das vorhandene Schriftfeld-Raster (`titleBlockLayout.ts`)
  dafür nicht, bekommt der Verteiler ein eigenes festes Schriftfeld. Das klärt Task 62.

**Gebaut (Task 63, 29.11.):**
- `src/verteilerPdf.ts` zeichnet dieselben Blätter wie der Bildschirm mit jsPDF, alles als
  Vektor: Linien in Farbe und Strichmuster, Schaltzeichen aus ihren Grundformen samt
  Bézierkurven, Text als Text, gedrehte Texte richtig verankert. Nur ein Logo wird als Bild
  eingebettet. Ein SVG-Logo kann jsPDF nicht einbetten, es bleibt dann weg, statt den Export
  abzubrechen.
- Schrift ist Inter wie beim Rack-Export. Ohne Schriftdateien, also offline oder im Test,
  nimmt der Export Helvetica.
- Die Klärpunkte kommen nur mit dem Haken „mit Klärpunkten“ ins PDF.
- Der Dateiname lautet „1002 - UV EG - Verteilerdokumentation.pdf“.
- Das Schriftfeld entsteht in `blaetter.ts` (Task 60), also mit Firma, Projekt und Logo aus
  dem Projekt-Schriftfeld. Ein eigenes Raster nach `titleBlockLayout.ts` war nicht nötig.

## Odoo

Die Seite reist in der Projektdatei, also speichern „In Odoo speichern“ und „Aus Odoo öffnen“
sie ohne Änderung mit (`odoo-drawings`). Die Verknüpfung mit der Anlage und dem
Prüfprotokoll (Benning-Prüfgeräte in „FACE Wartung“) kommt später als eigenes Modul
`verteiler-pruefung` (Jean-Luc, 29.11.).

## Projektdatei und Migration

- **Kein Schema-Sprung** (geändert in Task 57): Die neue Seitenart ist additiv. Alte Dateien
  laden unverändert, und eine leere Migration 49 → 50 würde nur mit der nächsten
  Schemanummer von Upstream kollidieren. `package.json` folgt bei FACE der Upstream-Version.
  Ein Sprung kommt erst mit der ersten echten Migration einer Verteiler-Seite.
- Alle Stellen, die nach `page.type` unterscheiden, kennen `"verteiler"`: `App.tsx`,
  `PageTabs.tsx`, `store.ts` (`syncRackCounters`), `DeviceLibrary.tsx`.
- Ids von Elementen, Abgängen und Notizen gelten je Seite (`el-1`, `ab-1`, `no-1`). Ein
  Duplikat braucht deshalb keine neuen Ids. Nur die Seiten-Id hat einen Zähler
  (`verteiler-N`).

## Commands

```
npx vitest run src/__tests__/verteiler*.test.ts
npx vitest run                      # alles
npx tsc -b
npx playwright test e2e/verteiler.spec.ts
npm run build -- --outDir "<scratchpad>/dist"    # OneDrive zerlegt lokale dist-Builds
```

ESLint läuft hier über 7 Minuten. Geprüft wird mit `tsc -b` und den Tests.

## Projektstruktur

```
src/types.ts                         VerteilerPage und Untertypen
src/verteiler/model.ts               Baum-Hilfen, Kennzeichen, Phasen, Klemmen, Potentialnamen, Prüfung
src/verteiler/layout.ts              reine Layout-Funktion → Blätter in mm
src/verteiler/schaltzeichen*.ts      aus stromlaufplan-symbole
src/verteilerPdf.ts                  PDF-Export
src/store.ts                         addVerteilerPage, updateVerteilerPage, addVerteilerElement,
                                     updateVerteilerElement, moveVerteilerElement, removeVerteilerElement,
                                     setVerteilerLayout, add/update/removeVerteilerNotiz
src/components/VerteilerPage.tsx     Seite, Toolbar, Sidebar, Renderer, Eigenschaften
src/migrations.ts                    Schema 50
src/__tests__/verteilerModel.test.ts, verteilerLayout.test.ts, verteilerStore.test.ts, verteilerPdf.test.ts
src/__tests__/fixtures/verteilerBeispiel.ts      Prüfstein, anonymisiert (mit den Modell-Funktionen gebaut, Task 58)
src/verteiler/svg.ts                 Band als SVG (Bildschirm, Sichtprüfung)
e2e/verteiler.spec.ts
docs/src/pages(-de)/Verteiler.tsx    Handbuch
```

## Code Style

Wie im übrigen Store: Aktionen mit `pushUndo`, einer Map-Hilfe je Seitenart und
`saveToLocalStorage`.

```ts
function mapVerteilerPage(pages: SchematicPage[], pageId: string, fn: (p: VerteilerPage) => VerteilerPage): SchematicPage[] {
  return pages.map((p) => (p.id === pageId && p.type === "verteiler") ? fn(p) : p);
}

  updateVerteilerElement: (pageId, elementId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapVerteilerPage(state.pages, pageId, (p) => ({
        ...p,
        elemente: p.elemente.map((e) => (e.id === elementId ? { ...e, ...patch } : e)),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },
```

Fachbegriffe bleiben deutsch, wo sie im Plan stehen (`einspeisung`, `kennzeichen`, `abgang`).
Der übrige Code ist englisch wie bisher. Layout und Modell sind reine Funktionen ohne
Store-Zugriff, damit sie ohne Oberfläche getestet werden können.

## Testing Strategy

- **Modell** (`verteilerModel.test.ts`):
  - Kennzeichen hierarchisch (`-Q1`, `-F1.1` … `-F1.20`, `-K1.1.1`), von Hand gesetzte bleiben.
  - Phasen zyklisch je Gruppe, Potentialnamen „L1 v. Q1“.
  - Klemmenvorschlag nimmt die nächste freie Nummer, doppelte Klemmen werden gemeldet.
  - Unsinnige Bäume werden abgelehnt (etwas unter einem Abgang, mehr Pole als der Vorgänger).
- **Layout** (`verteilerLayout.test.ts`):
  - Jeder Leiter endet genau auf einem Anschlusspunkt.
  - Allpolig hat ein 3P+N-Kreis vier Leiter, einpolig einen mit drei Schrägstrichen.
  - Querverweise zeigen paarweise aufeinander (`/3.8` ↔ `/4.1`).
  - Hand-Änderungen (Abstand, Umbruch, Reihenfolge) wirken und überleben ein neues Element.
  - Der Prüfstein ergibt dieselbe Gruppenfolge und ungefähr dieselbe Blattzahl wie das Vorbild
    (9 Planblätter, ±1).
- **Store** (`verteilerStore.test.ts`):
  - Anlegen, Ändern, Verschieben und Löschen mit Undo/Redo.
  - Mehrfach-Anlegen ist ein Undo-Schritt.
  - Speichern und Laden ergibt dieselbe Seite, Migration 49 → 50 eingeschlossen.
- **PDF** (`verteilerPdf.test.ts`): Der Export des Prüfsteins läuft durch, hat Deckblatt plus
  Planblätter und enthält die Kennzeichen und Querverweise als Text.
- **E2E** (`e2e/verteiler.spec.ts`): Seite anlegen, Einspeisung, FI mit drei LS, ein Schütz mit
  zwei Abgängen, umschalten auf einpolig, `-F1.3` vor `-F1.1` ziehen, PDF herunterladen.
- **Prüfstein:** Die Verteilerdokumentation 1002 wird als Datei nachgebaut,
  **anonymisiert**: kein Kunde, keine Adresse, keine Personennamen. Das Repo ist öffentlich.
  Die Struktur bleibt gleich: 4 FI-Gruppen, 2 Vorsicherungen, rund 35 Abgänge, Schütz,
  Shellys, Handschalter. Das Original-PDF bleibt außerhalb des Repos.

## Boundaries

- **Immer:**
  - Hand-Änderungen als Daten speichern, Leiter aus den Anschlusspunkten ableiten.
  - Kennzeichen von Hand nie überschreiben.
  - Jede Store-Aktion mit Undo, Schema-Version erhöhen.
  - Andere Seitenarten bleiben unverändert.
  - Kundendaten nie ins Repo, Fixtures anonymisieren.
- **Erst fragen:**
  - neue Abhängigkeiten, auch `svg2pdf.js`
  - Änderungen am Odoo-Modul (Repo `facegmbh/Odoo`, Odoo.sh baut nur `main`)
  - Push auf `master`, das geht direkt live
- **Nie:**
  - Leiter frei von Hand verlegen lassen.
  - Eine vermutete Verdrahtung als sicher darstellen. `stufe` „P“ oder „?“ bleibt sichtbar.
  - Code oder Pixelbild von stromlaufplan.de nachbauen. Daten kommen nur über deren offizielle
    API (Modul `stromlaufplan-import`).

## Success Criteria

- Der Prüfstein (anonymisierte 1002) lässt sich in der Oberfläche in unter 30 Minuten anlegen.
  Das PDF zeigt dieselben Gruppen, Kennzeichen, Klemmen, Leitungen und Ziele wie das Vorbild, auf
  A4 quer mit Deckblatt und etwa gleicher Blattzahl.
- Jean-Luc legt Vorbild und neues PDF nebeneinander und findet keine fehlende Information.
- Allpolig und einpolig zeigen dieselben Kreise, Kennzeichen und Texte.
- Drei Hand-Änderungen überleben das Hinzufügen eines Stromkreises, Undo nimmt jede einzeln
  zurück.
- Das PDF ist Vektor (Text markierbar, bei 400 % scharf), die Querverweise stimmen.
- Speichern in Odoo und Öffnen auf einem zweiten Gerät zeigt denselben Plan.
- Alle Tests und `tsc -b` sind grün. Grundriss, Schaltplan und Rack sind unverändert (bestehende
  Tests).

## Tasks (Fortsetzung `tasks/plan.md`, Phase 12b, nach Freigabe genauer)

- Task 57: Typen, Modell (Kennzeichen, Phasen, Klemmen, Potentiale, Prüfung), Schema 50, Store-Aktionen mit Undo
- Task 58: Prüfstein-Fixture (anonymisiert) und Layout allpolig: Schienen, Strompfade, Klemmleisten, ein Blatt
- Task 59: Seite, Tab, Seitenleiste mit Baum, Renderer (anzeigen und auswählen)
- Checkpoint M2: Zwischenstand am Prüfstein neben dem Vorbild (kein Push)
- Task 60: Blattumbruch, Querverweise, Deckblatt, Aktoren mit Kanälen, KNX-Abschnitt
- Task 60b: REG-Geräte aus der Vorlage (`DeviceTemplate.verteiler`, Klemmenbild, Geräte-Editor-Abschnitt, Prüfung für Claude)
- Task 61: einpolig
- Task 62: Hand-Änderungen (Ziehen, Abstände, Umbruch, Notizen), Klärpunkte
- Task 63: PDF mit Schriftfeld und Deckblatt
- Task 64: Handbuch, E2E
- Checkpoint M: Vergleich mit dem Vorbild, Freigabe, Push

## Ausblick (eigene Module der Capability-Map)

- `verteiler-aufbau`: Hutschienen-Aufbauplan aus denselben Elementen (`teBreite`, Reihe, Platz)
- `verteiler-grundriss`: Grundriss-Symbol ↔ Abgang über die `id`
- `stromlaufplan-import`: Projekte von stromlaufplan.de über `GET /webapi/projects/{id}/export/json`.
  Deren Baum (Einspeisung → `rcd` → `ocd` → `out`, `rcd_ls`, `knx_*`) passt auf `elemente`.
  `externalId` hält den Ursprung fest.
- `verteiler-pruefung`: Verknüpfung mit Anlage und Prüfprotokoll (Benning) in „FACE Wartung“
- Vorgemerkt: Claude füllt den Verteiler über den Connector, auch aus Verteilerfotos.

## Offene Fragen

Keine, die den Start aufhalten.

Geklärt am 29.11.:
- Kennzeichen nach EN 81346-2, hierarchisch gezählt wie im Vorbild.
- Format A4 quer (Vorbild: 841,9 × 595,3 pt), A3 wählbar.
- Prüfstein: Verteilerdokumentation 1002, im Repo nur anonymisiert.
- Prüfprotokoll und Benning-Werkzeuge in Odoo kommen später (`verteiler-pruefung`).
