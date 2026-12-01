# Spec: odoo-drawings

Modul aus `CAPABILITY-MAP.md` · hängt ab von face-identity · Stand 2026-10-22

## Objective

Zeichnungen liegen an Odoo-Projekten, und jeder mit Zugriff auf das Projekt kann sie öffnen.
Es bearbeitet immer nur einer; die anderen sehen, wer, und können lesen oder eine Kopie
unter neuem Namen speichern.

User Stories:
1. **In Odoo speichern…** (Menü Datei): Projekt suchen (Projekt- oder Kundenname, z. B.
   „Soccerbeat“ oder „FACE/26/10/560“), Namen der Zeichnung eingeben (vorbelegt mit dem
   Schaltplan-Namen), speichern. Danach steht oben „Projekt › Zeichnung“.
2. **Aus Odoo öffnen…** (Menü Datei): Projekt suchen → Liste seiner Zeichnungen mit
   Name, „zuletzt gespeichert von … am …“ und „in Bearbeitung von … seit …“ → öffnen.
3. **Speichern / Strg+S** speichert eine aus Odoo geöffnete Zeichnung zurück an ihr
   Projekt (Meldung „In Odoo gespeichert“). Für alles andere bleibt Speichern wie bisher
   (Datei auf dem Rechner).
4. **Sperre:** Wer eine Zeichnung öffnet oder anlegt, bearbeitet sie. Öffnet ein anderer sie
   gleichzeitig, sieht er eine Leiste „In Bearbeitung von X seit 14:05 — nur lesen“. Strg+S
   bietet ihm dann „In Odoo speichern unter…“ (neue Zeichnung) an. Niemand übernimmt die
   Sperre eines anderen; sie fällt 90 s nach Schließen des Tabs weg.
5. **Wer noch zuschaut:** Wer bearbeitet, sieht neben „Projekt › Zeichnung“, wer dieselbe
   Zeichnung gerade zusätzlich offen hat („Auch geöffnet von: Max (liest mit)“).
6. **Nicht still überschreiben:** Hat seit dem Öffnen jemand anderes gespeichert (z. B. nach
   einem Verbindungsabbruch, der die Sperre verfallen ließ), fragt Strg+S: „Max hat um 15:10
   gespeichert — trotzdem überschreiben, oder unter neuem Namen speichern?“
7. **Eigener zweiter Tab:** Habe ich dieselbe Zeichnung in einem anderen Tab offen, zeigt die
   Leiste „In einem anderen Tab von dir in Bearbeitung“ mit dem Knopf „Hier bearbeiten“.
8. **Ungespeichertes:** Vor „Aus Odoo öffnen“ fragt die App, wenn die offene Odoo-Zeichnung
   seit dem letzten Speichern geändert wurde.
9. **Neu laden:** Nach einem Neuladen des Tabs weiß die App weiter, zu welchem Projekt und
   welcher Zeichnung der Inhalt gehört, und holt sich die Sperre neu.
10. **Nicht angemeldet:** Die Menüpunkte öffnen zuerst „Mit Odoo anmelden“.

In Odoo erscheint eine Zeichnung als Anhang des Projekts (`<Name>.faceschematic.json`) — dort
lässt sie sich auch herunterladen oder löschen.

**Nicht Teil dieses Moduls:** Versionen (seit 01.12. eigenes Modul, `SPEC-zeichnung-versionen.md`), Löschen und Umbenennen in
der App, Zuordnung zu einer Anlage (`face.installation`), Claude-Werkzeuge (claude-connector).

## Schnittstelle (Backend, alle unter `/face/api`, Sitzung nötig, sonst 401)

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/projects?q=` | bis 50 Projekte, Name oder Kunde passt, zuletzt geänderte zuerst |
| GET | `/projects/:id/drawings` | Zeichnungen des Projekts inkl. `editedBy` |
| GET | `/drawings/:id` | Inhalt + Projektname + Metadaten |
| POST | `/projects/:id/drawings` | `{ name, data, tabId }` → neue Zeichnung, Sperre für `tabId` |
| PUT | `/drawings/:id` | `{ data, tabId, baseWriteDate, force? }` → überschreiben; nur mit eigener Sperre (sonst 409 `locked`); hat jemand anderes seit `baseWriteDate` gespeichert, 409 `stale` mit `{ writtenBy, writeDate }`, außer `force` |
| POST | `/drawings/:id/lock` | `{ tabId, takeOver? }` → `{ ok: true, viewers }` oder 409 `{ holder: { name, since, sameUser }, viewers }`; zugleich Herzschlag |
| POST | `/drawings/:id/view` | `{ tabId }` → Herzschlag eines nur lesenden Tabs; `{ holder, viewers }` |
| POST | `/drawings/:id/unlock` | `{ tabId }` → Sperre frei (beim Schließen per `fetch(keepalive)`) |

- Odoo-Zugriff mit dem Schlüssel des angemeldeten Nutzers — Odoo entscheidet, wer welches
  Projekt sieht. Gelesen und geschrieben werden nur `ir.attachment` mit `res_model =
  project.project` und Namensendung `.faceschematic.json`.
- Sperren im Speicher des Backends: Herzschlag alle 30 s, verfällt nach 90 s; ein Neustart
  löscht sie, die Tabs holen sie sich mit dem nächsten Herzschlag zurück.
- `takeOver` wirkt nur gegenüber einem Tab desselben Nutzers.
- `viewers`: Namen der Nutzer, die die Zeichnung gerade nur lesend offen haben (Herzschlag
  ≤ 90 s alt), ohne den Fragenden selbst.
- Größe: bis 64 MB je Zeichnung (nginx-Grenze aus backend-deploy).

## Frontend

- Zustand der offenen Odoo-Zeichnung (`projectId`, `projectName`, `drawingId`, `name`,
  Sperrstatus, Stand beim letzten Speichern) im Store; reist in der Browser-Sicherung mit,
  nicht in der Projektdatei.
- `tabId` je Tab (sessionStorage), Herzschlag solange eine Odoo-Zeichnung offen ist.
- Zwei Dialoge (Öffnen, Speichern unter) mit Projektsuche, eine Hinweisleiste für die Sperre,
  Menüpunkte in Datei, Strg+S-Weiche; alles nur im FACE-Build (`VITE_FACE_BACKEND=1`).
- Gestaltung und Bedienbarkeit wie FaceLoginDialog (Rolle dialog, Labels, Tastatur).

## Commands / Structure / Style

Wie `SPEC-backend-deploy.md`. Neu: `mcp-server/src/cloud/drawings.ts` (+ Tests),
`src/faceDrawings.ts` (Client, Sperre, Herzschlag), `src/components/OdooOpenDialog.tsx`,
`src/components/OdooSaveDialog.tsx`, `src/components/OdooLockBanner.tsx`; geändert:
`server.ts`, `auth.ts` (Sitzungs-Middleware), `MenuBar.tsx`, `store.ts`, `src/i18n/de/*`.

## Testing Strategy

- Backend (`node:test`, Mock-Odoo um `project.project` / `ir.attachment` erweitert): Liste,
  Anlegen, Laden, Speichern; fremde Anhänge werden nicht gelesen; Sperre: zweiter Nutzer →
  409 mit Name, eigener zweiter Tab mit `takeOver`, Verfall nach 90 s, Speichern ohne
  Sperre → 409; Zuschauer erscheinen in `viewers` und verschwinden nach 90 s; veralteter
  `baseWriteDate` → 409 `stale`, mit `force` gespeichert.
- Frontend (`vitest`): Client, Herzschlag/Freigabe, Strg+S-Weiche, „geändert seit Speichern“.
- Ende-zu-Ende (Playwright, Backend + Mock-Odoo): Speichern unter → Öffnen in zweitem
  Browser-Kontext als anderer Nutzer zeigt die Leiste; Schließen des ersten → Sperre frei.
- Abnahme durch Jean-Luc: an einem echten Projekt speichern, in Odoo als Anhang sehen,
  von einem zweiten Gerät öffnen.

## Boundaries

- Always: nur eigene `.faceschematic.json`-Anhänge an Projekten anfassen; Odoo-Rechte gelten.
- Ask first: Speichern an anderen Modellen (Anlage, Aufgabe), Löschen aus der App. (Versionen: `SPEC-zeichnung-versionen.md`.)
- Never: fremde Sperren brechen; Zeichnungen im Backend zwischenspeichern.

## Success Criteria

1. Eine Zeichnung, in der App „In Odoo gespeichert“, liegt als Anhang am gewählten Projekt.
2. Ein Kollege mit Projektzugriff öffnet sie, sieht „In Bearbeitung von …“ und kann nicht
   zurückspeichern, aber unter neuem Namen speichern.
3. Nach Schließen des bearbeitenden Tabs kann er sie spätestens nach 90 s bearbeiten.
4. Der Bearbeiter sieht, wer die Zeichnung zusätzlich offen hat; hat zwischendurch jemand
   anderes gespeichert, wird vor dem Überschreiben gefragt.
5. Strg+S einer Odoo-Zeichnung schreibt nach Odoo; bei einer lokalen Datei wie bisher.
6. Neu laden behält die Zuordnung; Speichern geht danach weiter nach Odoo.
7. Alle bestehenden Tests grün; ohne `VITE_FACE_BACKEND` keine sichtbare Änderung.

## Open Questions

Keine.

## Nachtrag 01.12.2026: Speichern mit Leserecht auf das Projekt

Freigegeben von Jean-Luc am 01.12.: Projekt-Benutzer sollen Zeichnungen speichern können, und zwar
auf dem schmalen Weg über ein Odoo-Modul, nicht über mehr Projektrechte.

**Warum:** Odoo prüft einen Anhang über den Datensatz, an dem er hängt. Anlegen und Ändern
verlangen deshalb Schreibrecht auf das Projekt. Dieses Recht hat nur *Projekt / Administrator*.
*Projekt / Benutzer* darf Projekte nur lesen und kann deshalb keine Zeichnung speichern. Mehr
Projektrechte würden auch das Anlegen, Umbenennen und Archivieren von Projekten erlauben.

**Odoo** (Modul `face_schematic_library`, neue Version, Repo `facegmbh/Odoo`): ein abstraktes
Modell `face.schematic.drawing.store` mit drei Methoden, die das Backend per RPC als
angemeldeter Nutzer aufruft.

| Methode | Erlaubt |
|---|---|
| `create_file(vals)` | `.faceschematic.json` an `project.project`; `.faceschematic-version.json` und `.faceschematic-blob` an einem `.faceschematic.json`-Anhang. Felder: `name`, `res_model`, `res_id`, `datas`, `mimetype`, `description` |
| `write_file(ids, vals)` | nur `datas`, `description`, `name`; die Endung bleibt gleich |
| `unlink_file(ids)` | nur Versionen und Inhalte. Benannte Versionen werden abgelehnt, ebenso Inhalte, auf die eine Version noch verweist. Zeichnungen lassen sich so nicht löschen |

Jede Methode prüft vor dem Schreiben, in dieser Reihenfolge:
1. Der Nutzer ist interner Nutzer. Portal-Nutzer dürfen manche Projekte lesen und werden hier abgelehnt.
2. Name und Ziel passen zu den Regeln der Tabelle.
3. Der Nutzer darf das Projekt lesen (`check_access("read")` als er selbst).

Erst dann schreibt die Methode mit `sudo()`. `create_uid` und `write_uid` bleiben der Nutzer.
Wer heute schon Schreibrecht hat, merkt keinen Unterschied.

**Backend:** `drawings.ts` legt Zeichnungen über `create_file` an und schreibt sie über
`write_file`. Die Versionen (Tasks 75 und 76) nutzen dieselben Methoden. Meldet Odoo, dass es
das Modell nicht gibt, weil das Modul noch nicht aktualisiert ist, nimmt das Backend den
direkten Weg wie bisher. So können Backend und Odoo-Modul unabhängig voneinander live gehen.
Lesen bleibt unverändert.

**Tests:**
- Odoo: `TransactionCase` mit einem Nutzer nur in *Projekt / Benutzer*.
  - Er kann eine Zeichnung, eine Version und einen Inhalt anlegen und überschreiben.
  - Abgelehnt werden: ein Portal-Nutzer, eine fremde Endung, ein Projekt nur für Follower,
    das er nicht sieht, das Ändern von `res_model`, das Löschen einer Zeichnung, das Löschen
    einer benannten Version und das Löschen eines Inhalts, auf den noch verwiesen wird.
- Backend: Mock-Odoo mit einem Nutzer, der nur lesen darf. Speichern geht. Ohne Modell greift
  der direkte Weg.

**Grenzen:** Der Branch im Repo `facegmbh/Odoo` entsteht in einem eigenen Worktree von
`origin/main`, weil im Checkout eine andere Sitzung arbeitet. Gemergt wird nach `main` erst
nach Rückfrage (Odoo.sh baut nur `main`). Die Odoo-Tests laufen nur auf Odoo.sh.
