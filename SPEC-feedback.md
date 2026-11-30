# Spec: feedback

Modul aus `CAPABILITY-MAP.md` · hängt ab von face-identity · Stand 2026-11-30 · freigegeben 30.11.2026

Umsetzung nur in FACESchematic: Backend in `mcp-server/src/cloud/`, Dialog in der App. In Odoo
ändert sich nichts.

## Objective

Aus dem Praxistest am 30.11. kam der Wunsch nach einem „Bug-Tracker und Feature Request“. Jean-Luc
hat entschieden: Wer FACESchematic nutzt, meldet Fehler und Wünsche **direkt aus der App**. Jede
Meldung wird ein Ticket im Odoo-Kundendienst, Team **„Intern“**. Dort wird sie bearbeitet wie jedes
andere Ticket.

User Stories:
1. Mir fällt beim Zeichnen ein Fehler auf. Ich öffne „Fehler melden“, schreibe zwei Sätze und
   schicke ab. Ein Bildschirmfoto der aktuellen Ansicht und die technischen Angaben hängen
   automatisch dran, ohne dass ich etwas kopieren muss.
2. Ich habe eine Idee für die Planansicht und schicke sie als „Wunsch“, ohne Bildschirmfoto.
3. Nach dem Absenden sehe ich die Ticketnummer und kann das Ticket in Odoo öffnen.
4. Unter „Meine Meldungen“ sehe ich, was ich gemeldet habe und in welcher Phase es ist.
5. Wer das Ticket bearbeitet, sieht den Meldenden und kann ihm im Chatter antworten. Ein Kunde
   bekommt nie eine Mail.

## Odoo, wie es heute ist (geprüft 30.11.)

- `helpdesk.team` id 4 „Intern“, Sichtbarkeit `internal`, Firma FACE Communication Equipment GmbH.
  Bisher gibt es dort keine Tickets.
- Tickets anlegen darf die Gruppe „Kundendienst / Benutzer“ (id 107). Alle 8 internen Benutzer sind
  drin. Deshalb legt jeder sein Ticket **mit dem eigenen Schlüssel** an, wie bei den Zeichnungen.
  Ein Dienstkonto ist nicht nötig, und `create_uid` ist der Meldende.
- `contact_person_id` ist bei FACE Pflicht. Ansprechpartner und Kunde ist der Partner des
  Meldenden (`res.users.partner_id`). `send_customer_mail` bleibt aus, so wie es Standard ist.
- Es gibt kein Feld für die Ticketart. Die Art steht deshalb im Betreff: „Fehler: …“ oder
  „Wunsch: …“.

## Schnittstelle (Backend)

| Methode | Pfad | Body / Antwort |
|---|---|---|
| POST | `/face/api/feedback` | `{ kind: "bug" \| "wish", subject, description, context, screenshot? }` → `201 { id, ref, url }` · `400 { error }` · `401` · `403 { error }` (keine Kundendienst-Rechte) |
| GET | `/face/api/feedback` | `200 [{ id, ref, subject, stage, createDate, url }]`: eigene Tickets im Team, neueste zuerst, höchstens 50 |

- Wie alle ändernden Anfragen nur mit `X-FACE-Request: 1` und angemeldetem Benutzer.
- `subject` 3–120 Zeichen, `description` 1–10 000 Zeichen, `context` flaches Objekt aus
  Text-Werten, höchstens 4 KB. `screenshot` ist eine PNG- oder JPEG-Data-URL und höchstens 4 MB
  groß.
- Ticket: `name` = „Fehler: “/„Wunsch: “ + Betreff, `team_id` = Team, `partner_id` und
  `contact_person_id` = Partner des Meldenden. `description` ist HTML (escaped), mit dem Text der
  Meldung und einer Tabelle „Technische Angaben“ aus `context`.
- Das Bildschirmfoto wird `ir.attachment` am Ticket (`res_model = helpdesk.ticket`).
- Team: `FACE_FEEDBACK_TEAM` (id) aus der Backend-Umgebung. Ohne den Wert sucht das Backend beim
  ersten Aufruf das Team mit dem Namen „Intern“ und merkt es sich.
- `url` = `<odooUrl>/odoo/helpdesk.ticket/<id>`.
- Fehlende Kundendienst-Rechte (Odoo `AccessError`) → `403` mit dem Hinweis, wer das freischalten
  kann. Weitere Odoo-Fehler laufen wie bei `drawings.ts`.

## Frontend

Nur im FACE-Build (`VITE_FACE_BACKEND=1`). Der öffentliche Build zeigt nichts davon.

- **Einstieg:**
  - Menü „Hilfe“ → „Fehler melden…“, „Wunsch äußern…“ und „Meine Meldungen…“.
  - Dazu ein kleiner Knopf „Feedback“ oben rechts neben dem Namen. Den muss man nicht suchen.
- **Dialog:**
  - Art (Fehler / Wunsch), vorbelegt nach dem Einstieg.
  - Betreff und Beschreibung, beide Pflicht.
  - Haken „Bildschirmfoto der aktuellen Ansicht anhängen“. Bei Fehlern ist er an, bei Wünschen
    aus. Eine Vorschau als Miniatur zeigt, was mitgeht.
  - Aufklappbar „Technische Angaben, die mitgeschickt werden“ als Klartext:
    - App-Version (`__APP_VERSION__`)
    - aktive Seite (Art und Name)
    - Browser und Fenstergröße
    - Sprache
    - die letzten bis zu 5 Fehlermeldungen aus dieser Sitzung (`error`/`unhandledrejection`,
      je höchstens 300 Zeichen)
  - Die Zeichnung selbst geht nicht mit.
- **Bildschirmfoto:**
  - Wird mit `html-to-image` (schon im Projekt) beim Öffnen des Dialogs aufgenommen, also von
    dem, was davor zu sehen war.
  - Als JPEG, auf 1600 px lange Kante verkleinert.
  - Schlägt die Aufnahme fehl, steht das im Dialog, und die Meldung geht ohne Bild.
- **Nach dem Absenden:**
  - Toast „Ticket {ref} angelegt“ mit Link „In Odoo öffnen“.
  - Der Text bleibt bis zum Erfolg im Dialog. Bei einem Fehler geht nichts verloren.
- **Meine Meldungen:**
  - Liste mit Nummer, Betreff, Phase und Datum.
  - Jede Zeile verlinkt nach Odoo.
- Alle Texte laufen über `useT()`, die deutschen Einträge stehen in `src/i18n/de/`.

## Bewusst nicht

- **Kein Abstimmen, Kommentieren oder Bearbeiten in der App.** Dafür ist das Odoo-Ticket da.
- **Keine Meldung ohne Anmeldung.** Im FACE-Build ist die Anmeldung ohnehin Pflicht.
- **Keine Zeichnung als Anhang.** Kundendaten bleiben am Projekt. Wer die Zeichnung braucht,
  findet sie über den Projektbezug in Odoo.

## Testing Strategy

- **Backend:** `node:test` gegen `mockOdoo.ts`. Abgedeckt werden:
  - Ticket mit Team, Partner und Ansprechpartner
  - Bild als Anhang
  - Grenzen (Betreff, Beschreibung, Bildgröße, Kontext)
  - Escaping der Beschreibung
  - Team-Suche nach Namen und Cache
  - 403 bei `AccessError`
  - Liste nur eigener Tickets
- **App:** vitest für die Fehlersammlung (Ringpuffer, Kürzen) und den Kontext-Baustein.
- **e2e:** Dialog mit gemocktem Backend (Routing in Playwright): absenden, Toast, Liste.
- **Abnahme durch Jean-Luc:** eine echte Meldung von schematic.face-gmbh.com, die im Team
  „Intern“ ankommt.

## Boundaries

- Immer: eigener Schlüssel des Meldenden, keine Kundenmails, die Grenzen oben.
- Fragen: alles, was in Odoo etwas anlegt außer Ticket und Anhang (Stichwörter, Ticketarten,
  Automatisierung).
- Nie: Dienstkonto für Meldungen, Zeichnungsinhalt mitschicken.

## Success Criteria

- Eine Meldung aus der App erscheint mit Betreff, Text, technischen Angaben und Bildschirmfoto im
  Team „Intern“, angelegt vom Meldenden.
- „Meine Meldungen“ zeigt sie mit der aktuellen Phase.
- Ohne Anmeldung, ohne Netz oder ohne Rechte gibt es eine verständliche Meldung, und der Text geht
  nicht verloren.
