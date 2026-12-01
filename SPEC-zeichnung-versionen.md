# Spec: zeichnung-versionen

Stand: 2026-11-30 · freigegeben 30.11., gebaut 01.12. (Tasks 73–80, lokal; Abnahme an Checkpoint O offen) · Modul aus `CAPABILITY-MAP.md` (hängt ab von `odoo-drawings`) ·
Grundlage: Wunsch von Jean-Luc am 30.11. („Versionshistorie, wenn man mal was verkackt —
Autosave-Punkte“), Annahmen am selben Tag freigegeben.

Löst zwei Festlegungen ab: „Speichern überschreibt den Anhang — keine Versionshistorie“
(`CAPABILITY-MAP.md`) und „Ask first: … Versionen“ (`SPEC-odoo-drawings.md`).

## Objective

Wer an einer Zeichnung in Odoo etwas kaputt gemacht hat — eine Seite gelöscht, „Anordnen“
hat das Blatt zerlegt, Claude hat die Leitungen umgebaut, ein Kollege hat gestern
drübergespeichert —, holt einen früheren Stand zurück. Ohne Datei-Kopien, ohne Admin.

Nutzer: alle mit Zugriff auf das Odoo-Projekt der Zeichnung (Planer, Techniker, Jean-Luc).

### Was gebaut wird

1. **Autosave-Punkte**, zentral in Odoo, an der Zeichnung:
   - bei **jedem Speichern** nach Odoo (Strg+S, „In Odoo speichern“) — der gespeicherte Stand;
   - **vor großen Aktionen** — der Stand unmittelbar davor, auch ungespeichert:
     - Schaltplan: Anordnen / Ausrichten von Orten und Racks, Leitungen neu führen
       (alle, die `runAsSingleUndoStep` über viele Elemente fahren — Liste im Plan);
     - eine Datei in die offene Zeichnung importieren / einfügen;
     - Planunterlage eines Grundrisses ersetzen oder entfernen;
     - eine Seite löschen, eine Symbolgruppe mit ihren Symbolen löschen;
     - **Änderungen durch Claude** über den Odoo-Connector: ein Punkt vor Claudes erster
       ändernder Aktion; danach ein neuer erst, wenn Claude 10 Minuten nichts geändert hat;
   - **von Hand**: „Version jetzt anlegen…“ mit einem Namen („vor Umbau Bühne“).
   Automatische Punkte vor großen Aktionen höchstens alle 2 Minuten (Speichern und von Hand
   immer). Ohne Änderung seit dem letzten Punkt entsteht keiner.
2. **Versionen-Dialog** (Datei → „Versionen…“, nur für Zeichnungen in Odoo): Liste neueste
   zuerst, nach Tagen gruppiert — Uhrzeit, wer, Anlass („Gespeichert“, „Vor: Anordnen“,
   „Vor Änderungen durch Claude“, „Vor Wiederherstellen“, eigener Name), Größe.
   Aktionen je Version:
   - **Wiederherstellen** (nur mit Sperre): lädt die Version in den Editor. Davor wird der
     aktuelle Stand als Punkt „Vor Wiederherstellen“ gesichert. Das Wiederherstellen ist
     ein Schritt für ⌘Z. In Odoo ändert sich erst etwas beim nächsten Speichern.
   - **Als neue Zeichnung speichern…** (für alle mit Projektzugriff): legt die Version als
     eigene Zeichnung im selben Projekt an — der Weg für Lesende und zum Vergleichen.
   - **Benennen** / Namen ändern: macht aus einem automatischen Punkt eine benannte Version.
3. **Ausdünnen** im Backend bei jedem neuen Punkt: letzte 24 h alle Punkte; 24 h bis 30 Tage
   der jeweils neueste je Kalendertag; älter der neueste je Kalenderwoche. **Benannte
   Versionen bleiben immer**, ebenso der neueste Punkt.
4. **Große Inhalte nur einmal**: Daten-URLs ab 64 KB (Planunterlage, Produktbilder der
   Legende, hochgeladene Symbole) werden aus der Version herausgelöst und je Inhalt
   (SHA-256) einmal als eigener Anhang abgelegt; die Version verweist darauf. Eine Version
   ohne geänderte Unterlage kostet so den Schaltplan-Text (typisch < 1 MB), nicht die
   zig MB der Unterlage. Nicht mehr referenzierte Inhalte löscht das Ausdünnen mit.
   *Diese Ablage nutzt später `zeichnung-mitlesen`.*

### Nicht Teil dieses Moduls

- Versionen für Dateien auf der Platte oder ungespeicherte, nicht verknüpfte Zeichnungen.
- Zwei Versionen nebeneinander vergleichen (Diff-Ansicht).
- Werkzeuge für Claude zum Auflisten / Wiederherstellen (→ Open Questions).
- Live-Mitlesen (`zeichnung-mitlesen`).

## Ablage in Odoo

- **Version** = `ir.attachment` mit `res_model = "ir.attachment"`, `res_id = <Zeichnungs-ID>`,
  `name = "<Zeichnungsname>.faceschematic-version.json"`, `mimetype = application/json`.
  Inhalt: die Zeichnung als JSON, große Daten-URLs ersetzt durch `face-blob:<sha256>`.
  Metadaten in `description` als JSON:
  `{ "v": 1, "reason": "save" | "before-action" | "claude" | "restore" | "manual",
     "action"?: string, "label"?: string, "named": boolean, "blobs": string[], "fp": string }`.
  Wer und wann: `create_uid`, `create_date` von Odoo.
- **Inhalt (Blob)** = `ir.attachment` an derselben Zeichnung,
  `name = "<sha256>.faceschematic-blob"`, `mimetype` aus der Daten-URL, `datas` = die
  Bytes. Höchstens einer je Hash und Zeichnung.
- Die Zeichnung selbst (`.faceschematic.json` am Projekt) bleibt wie bisher **vollständig**
  — sie ist ohne Versionen und Blobs lesbar; ältere Tabs und Odoo-Werkzeuge ändern nichts.
- **Rechte (Spike Task 73, 01.12.2026, nur lesend geprüft):**
  - Anhänge an Anhängen gibt es in der Instanz schon: 282 Stück, die Odoo selbst
    anlegt (Bildvarianten aus dem Editor). Sie sind über die normalen Rechte lesbar.
  - Odoo prüft einen Anhang über den Datensatz, an dem er hängt. Bei einer Version ist
    das die Zeichnung, und für die zählt das Projekt. Anlegen und Löschen verlangen
    Schreibrecht auf das Projekt, also genau das, was schon das Speichern der
    Zeichnung verlangt.
  - Schreibrecht auf `project.project` hat nur **Projekt / Administrator**.
    **Projekt / Benutzer** darf Projekte nur lesen. Alle bisher gespeicherten
    Zeichnungen stammen von Administratoren.
  - Folge: Wer eine Zeichnung speichern kann, kann auch Versionen anlegen. Wer nur
    Projekt-Benutzer ist, kann vermutlich schon heute keine Zeichnung speichern; das
    betrifft odoo-drawings, nicht erst die Versionen. Der Ausweg „am Projekt statt am
    Anhang“ hilft dabei nicht, er braucht dasselbe Recht.
  - Nicht geprüft: Anlegen und Löschen tatsächlich ausgeführt, und ein Speicherversuch
    mit einem Projekt-Benutzer.

## Schnittstelle (Backend, unter `/face/api`, Sitzung nötig)

| Methode und Pfad | Wer | Zweck |
|---|---|---|
| `GET /drawings/:id/versions` | Lesezugriff | Liste: `{ id, createdAt, by, reason, action?, label?, named, sizeBytes }[]`, neueste zuerst |
| `POST /drawings/:id/versions` | Sperre | Punkt anlegen. Body `{ tabId, data, blobHashes, reason, action?, label? }` mit herausgelösten Blobs; Antwort `201 { version }` oder `409 { missing: string[] }` |
| `PUT /drawings/:id/blobs/:hash` | Sperre | fehlenden Blob nachreichen (Daten-URL), Hash wird geprüft |
| `GET /drawings/:id/versions/:vid` | Lesezugriff | Version mit wieder eingesetzten Blobs (volles JSON) |
| `PATCH /drawings/:id/versions/:vid` | Sperre | `{ label }` setzen/ändern → `named: true`; leer → wieder automatisch |
| `POST /drawings/:id/versions/:vid/copy` | Projektzugriff | Version als neue Zeichnung `{ name }` im selben Projekt (409 `exists` wie beim Anlegen) |

- `PUT /drawings/:id` (Speichern) legt nach erfolgreichem Schreiben selbst einen Punkt
  `reason: "save"` aus den empfangenen Daten an — der Client schickt nichts doppelt.
  Scheitert der Punkt, ist das Speichern trotzdem gelungen; die Antwort trägt
  `versionError`, der Client zeigt einen Hinweis.
- Ausdünnen und Blob-Aufräumen nach jedem neuen Punkt, im selben Request; Fehler dabei
  werden geloggt, nicht gemeldet.
- „Gleich wie der letzte Punkt“ wird im Backend am Fingerprint des abgelegten JSON erkannt
  (SHA-256, als `fp` im `description` mitgeführt) → `200 { unchanged: true, version }`.
  Kommt dabei ein Name mit, bekommt der neueste Punkt diesen Namen.
- Inhalte (Blobs) liegen als Bytes mit dem Kopf der Daten-URL (`data:…;base64,`) in
  `description`. Ergibt das Base64 nach Dekodieren und Kodieren nicht genau dieselbe
  Zeichenfolge, wird die ganze Daten-URL als Text abgelegt. So kommt immer genau der String
  zurück, über den der Hash gebildet wurde.
- Größe: wie Speichern (64 MB). Blobs werden einzeln hochgeladen.

## Frontend

- `src/drawingVersions.ts`: Blobs herauslösen (Daten-URLs ≥ 64 KB, SHA-256 per
  `crypto.subtle`), Punkt anlegen mit Nachreichen fehlender Blobs, Drossel (2 min für
  große Aktionen, Claude-Fenster 10 min), Liste/Laden/Benennen/Kopie.
- Ein zentraler Haken `beforeBigAction(action: string)` im Store, aufgerufen von den großen
  Aktionen *bevor* sie ändern; tut nichts ohne Odoo-Zeichnung oder ohne Sperre, wartet
  nicht auf das Netz (der Stand wird synchron geklont, das Hochladen läuft im Hintergrund).
- Claude: der Befehlsweg aus der Brücke (`mcpBridge.ts`) ruft den Haken vor dem ersten
  ändernden Befehl mit `reason: "claude"`.
- Wiederherstellen: neue Store-Aktion `replaceContent(file)` — ein Undo-Schritt, behält
  Odoo-Verknüpfung und Sperre, setzt „geändert seit Speichern“.
  ⌘Z nimmt wie jeder Undo-Schritt Geräte, Leitungen, Seiten und Bündel zurück; Einstellungen
  der Zeichnung (Schriftfeld, Druck, Farben) bleiben auf dem wiederhergestellten Stand. Den
  vollständigen Stand davor hält der Punkt „Vor Wiederherstellen“.
- `src/components/VersionsDialog.tsx` im Stil der Odoo-Dialoge (Rolle dialog, Tastatur),
  Menüpunkt Datei → „Versionen…“ und „Version jetzt anlegen…“, nur im FACE-Build und nur
  mit verknüpfter Odoo-Zeichnung (sonst ausgegraut mit Hinweis).
- Kleiner Hinweis (Toast) bei automatischen Punkten nur, wenn sie scheitern.

## Commands

```
Typprüfung:       npx tsc -b
Frontend-Tests:   npx vitest run
Backend bauen:    cd mcp-server && npx tsc -p . --outDir <scratchpad>/mcpdist
                  (OneDrive zerlegt lokale dist-Ordner) und package.json daneben kopieren
Backend-Tests:    node --test $(find <scratchpad>/mcpdist -name "*.test.js")
E2E:              Playwright aus dem Scratchpad gegen eigenen Dev-Server (siehe e2e-in-worktree)
```
ESLint läuft > 7 min — Prüfung über `tsc -b` + Tests.

## Project Structure

Neu: `mcp-server/src/cloud/versions.ts` (+ `versions.test.ts`), `src/drawingVersions.ts`,
`src/components/VersionsDialog.tsx`, `src/__tests__/drawingVersions.test.ts`.
Geändert: `mcp-server/src/cloud/drawings.ts` (Punkt beim Speichern, Router),
`mcp-server/src/cloud/mockOdoo.ts` (Anhänge an Anhängen, `description`, `unlink`),
`src/store.ts` (`beforeBigAction`, `replaceContent`), die großen Aktionen, `mcpBridge.ts`,
`MenuBar.tsx`, `src/i18n/de/*`, `CAPABILITY-MAP.md`, `SPEC-odoo-drawings.md` (Verweis).

## Code Style

Wie im Projekt: TypeScript, Kommentare erklären das Warum, Texte über `t("…")` mit
deutscher Übersetzung, reine Logik getrennt vom Netz und testbar. Beispiel für die Form:

```ts
/** Which points survive: everything from the last day, the newest per day for a month,
 *  the newest per week before that. Named versions and the newest point always stay. */
export function versionsToKeep(versions: VersionMeta[], now: Date): Set<number> { … }
```

## Testing Strategy

- **Backend** (`node:test`, Mock-Odoo erweitert): Punkt anlegen mit/ohne fehlende Blobs
  (`409 missing` → nachreichen → 201); Hash-Prüfung beim Nachreichen; Speichern legt Punkt
  an; unverändert → kein neuer Punkt; ohne Sperre → 409; Liste neueste zuerst; Laden setzt
  Blobs wieder ein (Byte-gleich); Benennen; Kopie als neue Zeichnung; Ausdünnen über
  simulierte Zeit; Blob-Aufräumen; fremde Zeichnung / fehlende Rechte → 403/404.
- **Reine Logik** (`vitest`): `versionsToKeep` (Grenzen 24 h / 30 Tage / Woche, benannte
  bleiben, neuester bleibt), Blobs herauslösen/einsetzen (Rundreise byte-gleich, kleine
  Daten-URLs bleiben drin), Drossel (2 min, Claude-Fenster 10 min).
- **Frontend** (`vitest` mit Fake-Backend): `beforeBigAction` vor Anordnen, Seite löschen,
  Unterlage ersetzen, Claude-Befehl; nichts ohne Sperre; `replaceContent` ist ein
  Undo-Schritt und behält die Verknüpfung.
- **E2E** (Playwright, Dev-Server + Backend mit Mock-Odoo): speichern → ändern → „Anordnen“
  → Versionen-Dialog zeigt beide Punkte → Wiederherstellen → Inhalt wie vorher → ⌘Z.
- **Abnahme durch Jean-Luc**: an einer echten Zeichnung mit PDF-Unterlage in Odoo — Punkte
  entstehen, Größe der Versionen klein, Wiederherstellen und „Als neue Zeichnung“.

## Boundaries

- **Always:** nur eigene Anhänge anfassen (Endungen `.faceschematic-version.json`,
  `.faceschematic-blob` an Zeichnungen, die das Backend selbst als `.faceschematic.json`
  erkennt); Odoo-Rechte des Nutzers gelten; die Zeichnung bleibt vollständig lesbar;
  Speichern darf an einem gescheiterten Punkt nie scheitern.
- **Ask first:** andere Aufbewahrungsregeln; Versionen auch für Dateien auf der Platte;
  Werkzeuge für Claude; Löschen einzelner Versionen durch Nutzer; Odoo-Modul statt
  Anhängen.
- **Never:** die Zeichnung selbst beim Wiederherstellen ohne Speichern überschreiben;
  benannte Versionen automatisch löschen; Versionen im Backend-Container ablegen (sie
  gehören nach Odoo).

## Success Criteria

1. Nach Strg+S einer Odoo-Zeichnung steht ein Punkt „Gespeichert · <Name> · <Uhrzeit>“ im
   Dialog.
2. Vor „Anordnen“, „Leitungen neu führen“, Seite löschen, Unterlage ersetzen und vor
   Claudes erster Änderung entsteht ein Punkt — auch ungespeichert —, höchstens alle 2 min
   (Claude: einer je Arbeitsgang mit 10 min Pause).
3. Wiederherstellen bringt den Inhalt exakt zurück (Schaltplan, Grundrisse samt Unterlage,
   Verteiler), ist mit ⌘Z rückgängig zu machen und ändert Odoo erst beim Speichern.
4. Eine Version einer Zeichnung mit 20-MB-Unterlage belegt in Odoo < 2 MB, solange die
   Unterlage gleich bleibt.
5. Punkte älter als 24 h sind auf einen je Tag, älter als 30 Tage auf einen je Woche
   ausgedünnt; benannte Versionen sind nach jeder Ausdünnung noch da.
6. Ein Kollege ohne Sperre sieht die Liste und kann eine Version als neue Zeichnung
   speichern, aber nicht wiederherstellen.
7. Fällt das Anlegen eines Punktes aus, ist das Speichern trotzdem erfolgt und ein Hinweis
   erscheint.

## Open Questions

1. Anhänge an Anhängen: geht, mit denselben Rechten wie das Speichern (siehe „Rechte“).
   Offen: Sollen Projekt-Benutzer (nur Leserecht auf Projekte) Zeichnungen speichern
   und damit auch Versionen anlegen können?
2. Soll Claude über den Odoo-Connector Versionen auflisten und wiederherstellen können
   („mach den Stand von heute früh wieder her“)? — eigenes kleines Folgemodul im Repo
   `facegmbh/Odoo`.
3. Reicht „wer“ als Odoo-Nutzer, oder soll bei Claude-Punkten zusätzlich „über Claude“
   stehen? (Vorschlag: Anlass „Vor Änderungen durch Claude“ zeigt das schon.)
