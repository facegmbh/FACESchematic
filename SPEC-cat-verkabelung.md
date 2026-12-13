# Spec: cat-verkabelung

Modul für `CAPABILITY-MAP.md` · hängt ab von `grundriss-kabel` · Stand 2026-12-13 · **Entwurf,
offene Fragen zuerst klären**

## Objective

Die Datenverkabelung eines Gebäudes wird **vom Grundriss aus** geplant: Datendosen setzen, auf
Patchpanel-Ports legen, nummerieren, Kabel ziehen. Daraus entstehen der Belegungsplan je Panel,
die Beschriftung für Dosen und Panel und die Zeilen der Kabelzugliste.

Jean-Luc, 13.12.: „Nimm auch Planung für CAT Patchpanel mit auf.“

Heute gibt es Patchpanels als Geräte im Schema mit Belegungsliste (`patchPanelSchedule.ts`,
`patchCircuits.ts`). Jede Dose muss dort einzeln als Gerät angelegt und von Hand verbunden
werden. Dieses Modul nimmt die Handarbeit ab und bringt den Ort dazu.

Erfolg heißt:
1. 48 Dosen liegen nach einem Schritt auf zwei Panels, in sinnvoller Reihenfolge nummeriert.
2. Der Belegungsplan nennt je Port Raum und Dose; an der Dose steht der Port.
3. Jede Strecke hat eine Länge und steht in der Kabelzugliste.

## Ablauf

1. **Dosen setzen:** Datendosen sind Grundriss-Symbole (einfach, doppelt, dreifach; je Port ein
   Anschluss). Beim Setzen entsteht kein Gerät im Schema.
2. **Auf Patchpanel legen:** Dosen auswählen → „Auf Patchpanel legen“ → Panel (Gerät im Schema,
   in einem Rack) und erster Port. Die Ports werden der Reihe nach belegt; Reihenfolge wählbar:
   nach Raum, im Uhrzeigersinn im Raum, oder in der Reihenfolge der Auswahl. Ist das Panel voll,
   geht es im nächsten gewählten Panel weiter.
3. **Nummer:** Schema je Projekt, Standard `<Panel>.<Port>` zweistellig (`A.01`), wahlweise mit
   Raum oder Geschoss (`EG-A.01`). Die Nummer steht als Schild an der Dose und am Panel-Port.
4. **Kabel:** Im Grundriss gezeichnete Kabel von der Dose zum Rack-Symbol bekommen den Bezug zur
   Strecke von selbst (`grundriss-kabel`). Mehrere Dosen dürfen einen gemeinsamen Weg haben
   (ein gezeichneter Strang, n Kabel): die Länge je Kabel ist der Weg vom Strang-Anfang bis zur
   Dose.

## Daten

- `FloorplanSymbol.daten?: { ports: { panelNodeId: string; panelPortId: string; nummer?: string }[] }`,
  je Anschluss der Dose ein Eintrag. Der Panel-Port bleibt die eine Wahrheit für die Belegung.
- Im Schema entsteht je belegtem Port ein **Feldkabel** (`cableUse: "field"`) vom Panel-Port zu
  einem Platzhalter „Dose“; damit sehen die bestehende Belegungsliste, die Kabelliste und die
  Netzwerkprüfung die Strecke. (Offen, siehe Frage 1.)
- Kabeltyp je Projekt (Standard „Cat.7 S/FTP“), je Strecke änderbar.

## Prüfung

- Strecke länger als 90 m (Installationsstrecke nach EN 50173; mit Patchkabeln 100 m) als
  Hinweis, sobald eine Länge vorliegt.
- Dose ohne Port, Port doppelt belegt, Panel überbelegt, Dose auf einem Panel in einem anderen
  Gebäudeteil als gewählt (nur Hinweis).

## Listen

- **Belegungsplan je Panel:** Port, Nummer, Raum, Dose, Kabeltyp, Länge; freie Ports sichtbar.
  Erweitert die bestehende Patchpanel-Liste um Raum und Dosennummer.
- **Beschriftungsliste** (CSV) für den Etikettendrucker: je Dose und je Panel-Port eine Zeile.
- **Kabelzugliste:** die Strecken erscheinen dort wie jedes andere Kabel (`grundriss-kabel`).

## Project Structure

- `src/catVerkabelung.ts`: Belegen, Reihenfolge, Nummernschema, Prüfung.
- `FloorplanSidebar.tsx`, `FloorplanSymbolContextMenu.tsx`: „Auf Patchpanel legen“, Schild.
- `patchPanelSchedule.ts`, `PatchPanelPage.tsx`: Spalten Raum und Dose.

## Testing Strategy

Unit-Tests: Belegung über zwei Panels, Reihenfolgen, Nummernschema, Doppelbelegung, Länge bei
gemeinsamem Strang, 90-m-Hinweis. E2E: sechs Doppeldosen auf ein 24er-Panel legen, Belegungsplan
zeigt zwölf Ports mit Raum.

## Boundaries

- Immer: bestehende Patchpanel-Seite und ihre Listen weiter nutzen, nichts Zweites daneben.
- Nie: Ports umbelegen, die im Schema schon von Hand verbunden sind, ohne Nachfrage.
- Nicht Teil: LWL-Strecken, aktive Komponenten (Switch-Ports, VLAN), Messprotokolle.

## Open Questions

1. Sollen die Dosen im Schema sichtbar werden (als Platzhalter-Geräte am Panel, wie im Entwurf),
   oder reicht die Belegung in Grundriss und Panel-Liste, damit das Schema nicht mit 48 Dosen
   vollläuft?
2. Nummernschema: Was steht bei euch auf Dose und Panel (z. B. `A.01`, `1.2.07`, Raumnummer)?
3. Reihenfolge der Belegung: nach Raum der Reihe nach, oder gibt es eine feste Hausregel?
4. Gemeinsamer Strang für mehrere Dosen: so zeichnen wollen, oder je Dose ein eigenes Kabel?
