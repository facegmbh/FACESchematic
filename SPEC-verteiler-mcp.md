# Spec: verteiler-mcp

Modul für `CAPABILITY-MAP.md` · hängt ab von `verteilerplan`, `verteiler-aufbau`, `cloud-bridge` · Stand 2026-12-18 · **freigegeben 18.12.**

## Objective

Claude kann einen Verteilerplan über die MCP-Verbindung lesen, anlegen, füllen, ändern und
leeren, lokal genauso wie über den Odoo-Connector. Heute kennt die Verbindung nur Schaltplan,
Racks, Grundrisse und Vorlagen. Claude in Odoo hat deshalb „keinen Zugriff auf die
Verteilerplan-Seite“ gemeldet und nach Vorlagen für LS und FI gesucht, die es nicht braucht.

Erfolg heißt:
1. Claude baut aus einer Liste oder aus Fotos einen Verteiler mit Einspeisung, FI-Gruppen,
   LS, Abgängen und REG-Geräten in wenigen Aufrufen. Das Ergebnis ist dasselbe, als hätte man
   es im Editor geklickt.
2. Claude liest einen bestehenden Verteiler mit Baum, Kennzeichen, Abgängen, Klemmen und
   Befunden und kann daraufhin gezielt ändern.
3. Claude leert einen Verteiler und baut ihn neu auf. Seite, Schriftfeld und Gehäuse bleiben.
4. Der Leitfaden sagt Claude, dass LS, FI & Co. eingebaute Elementarten sind und dass nur
   REG-Geräte mit eigenem Klemmenbild eine Vorlage aus der Bibliothek brauchen.

## Befehle

Namen und Beschreibungen auf Englisch wie alle anderen MCP-Befehle. Jeder ändernde Aufruf ist
**ein** Undo-Schritt und legt vorher eine Version an (`beforeClaudeChange`).

| Befehl | Zweck |
|---|---|
| `list_verteiler` | Alle Verteiler-Seiten: Kopf (Titel, Darstellung, Papier, Einspeisung), Elemente als Baum mit Id, abgeleitetem Kennzeichen, Art, Pole, Phase, Kennwerten, Vorlage, Kanälen und Abgängen (Ziel, Klemmleiste, Klemmen, Leitung), KNX-Linien, Aufbau (Gehäuse, Reihen, Reserve), Befunde aus `pruefen` und `hinweise`. Optional `pageId` für nur eine Seite. |
| `create_verteiler` | Neue Seite mit Name, optional Einspeisung, Titel und Darstellung. Gibt die Zusammenfassung zurück. |
| `update_verteiler` | Seitenkopf ändern: Name, Titel, Zeichnungsnummer, erstellt und genehmigt von, Darstellung allpolig oder einpolig, Papier, Ausrichtung, Einspeisung, KNX-Linien (ganz ersetzt), Aufbau (Gehäuse, Reihen, Reserve %), Listen ein oder aus. |
| `add_verteiler_elements` | Mehrere Elemente hinter **einem** Element (oder der Einspeisung) einfügen, je Element mit Art, Pole, Phase, Kennwerten, Bezeichnung, System, Kanälen, Abgängen, optional `templateId`. Einzeln geprüft, mit Ergebnis je Eintrag. Verschachtelt geht in einem Aufruf: ein Element darf `children` tragen (FI mit seinen LS). |
| `update_verteiler_element` | Ein Element ändern oder umhängen (`parent`, `index`). Abgänge und Kanäle werden ganz ersetzt, wenn sie mitgegeben werden. |
| `remove_verteiler_element` | Ein Element samt allem dahinter entfernen. |
| `clear_verteiler` | Alle Elemente, KNX-Linien, Notizen und Hand-Verschiebungen der Seite entfernen. Seite, Schriftfeld, Revisionen, Einspeisung und Gehäuse bleiben. |

Eine Seite wird nicht über MCP gelöscht, wie beim Grundriss.

### Regeln für die Eingaben

- **Elemente ansprechen:** Wo eine Element-Id verlangt ist, geht auch das Kennzeichen, wie
  `list_verteiler` es nennt (`"-F3"`). Die Id hat Vorrang. `"einspeisung"` ist die Wurzel.
- **Abgänge:** Claude gibt `ziel`, optional `klemmleiste`, `leitung` (Typ, Adern, mm²,
  Länge, Verlegeart) und `klemmen`. Ohne `klemmen` nimmt der Abgang die nächsten freien
  Klemmen der Leiste mit den Leitern, die das Element schaltet (wie „+ Abgang“ im Editor,
  `neuerAbgang`). `klemmen` als Text (`"1, N, PE"`) wie im Formular (`klemmenAusText`).
- **Vorlagen:** `templateId` nur für REG-Arten (`aktor`, `netzteil`, `zeitschalter`,
  `stromstoss`, `schuetz`, `sonstiges`) und nur für eine Vorlage mit `verteiler`-Block.
  Breite, Hersteller, Artikel und Kanäle kommen dann aus der Vorlage, wie bei der
  Geräteauswahl im Editor. Für LS, FI, FI/LS, Sicherung, SLS, Hauptschalter, ÜSS und Zähler
  wird eine `templateId` mit einer klaren Meldung abgewiesen.
- **Prüfung:** Dieselben Fehler wie im Editor (`parentFehler`: Pole hinter Pole, Zyklen)
  weisen den einzelnen Eintrag ab. Der Rest des Aufrufs läuft weiter.
- **Stufe:** `stufe` A/P/? je Element und Abgang kann mitgegeben werden, für Aufnahmen
  von Fotos.
- Kennzeichen werden nicht gesetzt, außer Claude gibt ausdrücklich `kennzeichen` mit (ein
  von Hand gesetztes Kennzeichen wird nie umnummeriert).

## Leitfaden

- Neuer Playbook-Eintrag `verteiler` in `mcp-server/src/prompts.ts`. Er erscheint im
  Odoo-Leitfaden über `GET /face/service/catalog`, ohne Änderung in Odoo.
- Inhalt: Reihenfolge (Seite → Einspeisung → Hauptschalter/ÜSS → FI → LS mit Abgängen →
  REG-Geräte → KNX-Linien → Aufbau), Elementarten und Pole, LS und FI brauchen keine Vorlage,
  Breiten und Klemmen nie schätzen, Unsicheres mit Stufe „?“ kennzeichnen, am Ende
  `list_verteiler` und die Befunde nennen.
- `SERVER_INSTRUCTIONS` nennt die Verteiler-Befehle in einem Satz.

## Tech Stack

Wie gehabt: React 19 + TS + Zustand im Editor, Node-MCP-Server in `mcp-server/`, gemeinsames
Protokoll `src/mcp/protocol.ts` (per `npm run sync` nach `mcp-server`). Keine neuen
Abhängigkeiten.

## Commands

```
Typen:     npx tsc -b
Unit:      npx vitest run src/__tests__/mcpVerteiler.test.ts
Alle:      npx vitest run
MCP:       cd mcp-server && npm run sync && npx tsc --noEmit && npx vitest run
E2E:       im Worktree mit eigenem npm ci (memory e2e-in-worktree)
```

ESLint nicht als Prüfschritt (läuft über 7 Minuten), stattdessen tsc und vitest.

## Project Structure

```
src/mcp/protocol.ts                 → CommandType + Parameter-Typen der 7 Befehle
src/mcpVerteiler.ts                 → Handler (neu, damit mcpBridge.ts nicht weiter wächst)
src/mcpBridge.ts                    → Handler eintragen
src/verteiler/model.ts, formular.ts → vorhandene Bausteine, nur wiederverwendet
mcp-server/src/tools.ts             → Tool-Definitionen
mcp-server/src/prompts.ts           → Playbook „verteiler“, SERVER_INSTRUCTIONS
src/__tests__/mcpVerteiler.test.ts  → Unit-Tests der Handler gegen den Store
src/releaseNotes.ts                 → Eintrag
```

## Code Style

Wie die Grundriss-Handler: Eingaben prüfen, `CommandError` mit einem Satz, der sagt, was
fehlt und welcher Befehl die Id liefert; Ergebnis je Eintrag bei Stapelbefehlen.

```ts
add_verteiler_elements: (params) => {
  const page = requireVerteiler(params.pageId);
  const parentId = resolveElement(page, params.parent ?? EINSPEISUNG);
  const results = (params.elements as unknown[]).map((raw, i) => {
    try { return { index: i, ok: true, ids: einfuegen(page.id, parentId, neuesElement(raw)) }; }
    catch (e) { return { index: i, ok: false, error: message(e) }; }
  });
  return { results, verteiler: verteilerSummary(currentPage(page.id)) };
},
```

## Testing Strategy

- Vitest-Unit-Tests je Befehl gegen den echten Store (Muster `mcpFloorplan.test.ts`):
  anlegen, Baum mit FI und LS in einem Aufruf, Abgänge mit Auto-Klemmen, Kennzeichen als
  Adresse, Vorlage nur für REG, abgewiesener Eintrag ohne Abbruch, leeren lässt Kopf und
  Gehäuse stehen, ein Aufruf ist ein Undo-Schritt.
- MCP-Server-Tests: Tool-Liste und Schemas (vorhandene Prüfung, dass jedes Tool einen
  CommandType hat), Playbook vorhanden.
- Ein Durchlauf von Hand über den lokalen MCP-Server: Verteiler aus einer kurzen Liste
  aufbauen, im Editor ansehen, PDF exportieren.

## Boundaries

- **Always:** nur eigene Dateien und Hunks stagen; `CAPABILITY-MAP.md` und `tasks/plan.md`
  tragen fremde Änderungen. Release-Note schreiben. Vorhandene Modell-Funktionen nutzen statt
  die Logik zu doppeln.
- **Ask first:** Push nach master (geht live auf face-docker1). Änderungen im Odoo-Repo
  (laut Bestand nicht nötig).
- **Never:** Seiten über MCP löschen; Breiten oder Klemmen raten; Vorlagen in die
  Bibliothek schreiben, ohne die Liste vorzulegen.

## Success Criteria

1. Alle sieben Befehle stehen im lokalen MCP-Server und im Odoo-Katalog.
2. Ein Aufruf `add_verteiler_elements` mit einem FI und vier LS mit je einem Abgang ergibt
   denselben Plan wie die Eingabe von Hand (Kennzeichen -Q1, -F1…-F4, Klemmen 1…).
3. `templateId` an einem LS wird abgewiesen, mit dem Hinweis auf die eingebaute Art.
4. `clear_verteiler` leert die Elemente; Titel, Einspeisung und Gehäuse bleiben.
5. tsc sauber, alle Unit- und MCP-Tests grün.

## Entscheidungen

1. Beim Leeren gehen die Notizen mit (18.12.): sie hängen an Stellen auf Blättern, die es
   danach nicht mehr gibt.
2. Einzelne Geräte im Aufbauplan setzen (`platz`) bleibt Handarbeit (18.12.).

## Tasks (Phase 16, nach Freigabe in `tasks/plan.md`)

Jeder Befehl bekommt seine Tool-Definition in `mcp-server/src/tools.ts` im selben Task.

- **142** Protokoll und Lesen: `CommandType`, `list_verteiler`, Zusammenfassung mit Baum,
  Kennzeichen und Befunden. Tests.
- **143** `create_verteiler`, `update_verteiler` (Kopf, Einspeisung, KNX-Linien, Aufbau). Tests.
- **144** `add_verteiler_elements` mit `children`, Abgängen, Auto-Klemmen, Kennzeichen als
  Adresse und Vorlagen-Regel. Tests.
- **145** `update_verteiler_element`, `remove_verteiler_element`, `clear_verteiler`. Tests.
- **146** Playbook `verteiler`, `SERVER_INSTRUCTIONS`, Release-Note. MCP-Tests.
- **Checkpoint V:** Durchlauf von Hand über den lokalen MCP-Server, dann Freigabe für den
  Push nach master.
