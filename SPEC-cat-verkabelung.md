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

## Entschieden (Jean-Luc, 13.12.)

1. **Dosen nur im Plan.** Im Schema entsteht nichts: kein Platzhalter-Gerät, kein Feldkabel.
   Die Belegung steht am Symbol (`FloorplanSymbol.daten.ports`: Panel und laufende Nummer);
   das Panel bleibt ein Gerät im Schema. Der Abschnitt „Daten“ oben gilt insoweit nicht mehr.
2. **Nummer: durchlaufend je Patchpanel.** `<Panel>.<Nr>` zweistellig (`PP1.07`); die Nummer
   ist der Port am Panel. Im Schema von Hand verbundene Ports werden übersprungen.

## Open Questions

3. Reihenfolge der Belegung: gesetzt ist „wie man den Plan liest“ (zeilenweise von oben, links
   nach rechts) oder die Reihenfolge der Auswahl. Gibt es eine Hausregel?
4. Gemeinsamer Strang: gesetzt ist, dass mehrere Dosen an einem gezeichneten Strang hängen
   dürfen (Stichleitung zur Dose); die Länge je Dose ist der Weg vom Strang-Anfang bis zur Dose.
