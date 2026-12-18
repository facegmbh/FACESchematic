# Implementation Plan: backend-deploy + face-identity + odoo-drawings + cloud-bridge + odoo-mcp-schaltplan + schaltplan-layout + odoo-device-library + device-template

Specs: `SPEC-backend-deploy.md`, `SPEC-face-identity.md`, `SPEC-odoo-drawings.md`, `SPEC-cloud-bridge.md`, `SPEC-odoo-mcp-schaltplan.md`, `SPEC-schaltplan-layout.md`, `SPEC-odoo-device-library.md`, `SPEC-device-template.md` · Karte: `CAPABILITY-MAP.md`

## Overview

Ein Backend-Container neben der App, erreichbar über den App-nginx unter `/face/`, und
darauf die Anmeldung mit Odoo-E-Mail + API-Schlüssel samt Knopf „Anmelden“ im Editor.
Zwei Freigaben: nach Phase 1 geht nur `/face/health` live, nach Phase 2 die Anmeldung.

## Architecture Decisions

- **Backend im Paket `mcp-server/`** (Einstieg `dist/cloud/server.js`): die späteren
  Module brauchen dessen Werkzeugliste und Playbooks; ein eigenes Paket hieße doppelt pflegen.
- **nginx löst `backend` erst zur Laufzeit auf** (`resolver 127.0.0.11` + Variable in
  `proxy_pass`). So läuft `nginx -t` schon beim Image-Bau ohne laufendes Backend — und ein
  kaputtes nginx.conf lässt den Build scheitern, statt die laufende App zu ersetzen.
- **Kein Port am Host** für das Backend; einziger Eingang bleibt der App-nginx.
- **Geheimnis aus dem Workflow:** `~/faceschematic/backend.env` wird einmalig erzeugt und
  vor jedem `docker compose up` als `.env` eingesetzt (Checkout wird bei jedem Lauf geleert).
- **Frontend-Schalter `VITE_FACE_BACKEND=1`** im Dockerfile; ohne ihn bleibt der
  Upstream-Knopf, damit Dev ohne Backend und der öffentliche Build unverändert bleiben.
- **Entwürfe für spätere Module** (Zeichnungen/Sperre, Relay, MCP) liegen außerhalb des
  Repos und kommen erst mit ihren eigenen Specs zurück.

## Task List

### Phase 1: backend-deploy
- [x] Task 1: Backend-Grundgerüst mit `/face/health`
- [x] Task 2: Container, Compose und nginx-Weiterleitung
- [x] Task 3: Deploy-Workflow mit Geheimnis und Healthcheck

### Checkpoint A (Freigabe durch Jean-Luc, dann Push auf master)
- [x] `npm test` (mcp-server), `npx vitest run`, `npx tsc -b`, `npm run build` grün
- [x] Nach Deploy: `https://schematic.face-gmbh.com/face/health` antwortet, App läuft wie vorher (20.10.)

### Phase 2: face-identity
- [x] Task 4: Anmelde-API gegen Odoo (Login, Me, Logout) mit Mock-Odoo-Tests
- [x] Task 5: Anmeldung im Editor (Client, Store, Dialog, Knopf, Texte)

### Checkpoint B (Freigabe, dann Push auf master)
- [x] Alle Tests und Build grün
- [x] Lokal Ende-zu-Ende: Backend gegen Mock-Odoo, Vite-Dev mit Proxy, Anmelden/Abmelden im Browser (Playwright)
- [x] Nach Deploy: Jean-Luc meldet sich mit echtem Odoo-Konto an (22.10.)

### Phase 3: odoo-drawings

Entscheidungen für diese Phase:
- **Zuordnung im Inhalt, nicht im Tab** (geändert 23.10. beim Bau von Task 8): Die
  Browser-Sicherung teilen sich alle Tabs — ein neu geladener Tab kann den Inhalt eines
  anderen Tabs wiederherstellen. Hinge die Zuordnung am Tab (`sessionStorage`), schriebe
  Strg+S dann fremden Inhalt in die Odoo-Zeichnung. Deshalb liegt `odooDrawing` im Store
  und reist mit der Sicherung, genau wie das vorhandene `cloudSchematicId`; Neu, Öffnen,
  Import und Datei-Übernahme setzen es zurück (dieselben Stellen). Nur die `tabId` (wem die
  Sperre gehört) liegt in `sessionStorage`.
- **„Geändert seit Speichern“** über einen Fingerabdruck von `exportToJSON()` beim Öffnen und
  Speichern, nur bei Bedarf berechnet (vor „Öffnen“) — die App kennt sonst keinen Dirty-Zustand.
- **Eigener kleiner Store** für den Odoo-Zustand (wie `useFaceSession`), damit `store.ts`
  (≈ 9000 Zeilen) nur die Strg+S-Weiche berührt.

- [x] Task 6: Backend — Projekte, Zeichnungsliste, Laden
- [x] Task 7: Backend — Anlegen, Speichern, Sperre, Zuschauer, Veraltet-Prüfung
- [x] Task 8: Frontend-Client — Odoo-Zustand, Herzschlag, Freigabe, Fingerabdruck
- [x] Task 9: „In Odoo speichern…“ und Strg+S-Weiche
- [x] Task 10: „Aus Odoo öffnen…“ mit Rückfrage bei Ungespeichertem
- [x] Task 11: Sperr-Leiste, Zuschauer-Anzeige, Rückfrage vor Überschreiben

- [x] Task 12: Review-Funde (Code-Review 23.10.) — späte Antwort verknüpft fremden Inhalt; Sperre nach Neuladen im Produktions-Build; Undo über das Öffnen hinweg; Tab-ID je Seitenaufruf und uid in der Sperre; Leser ohne Bearbeiter kann übernehmen; Backend prüft die Daten; CSRF-Test; Fehlercodes

### Checkpoint C (Freigabe, dann Push auf master)
- [x] Alle Tests und Build grün
- [x] Ende-zu-Ende mit zwei Nutzern (zwei Browser-Kontexte, Mock-Odoo): Speichern, Öffnen beim zweiten → Leiste, Zuschauer beim ersten, Freigabe nach Schließen
- [ ] Nach Deploy: Jean-Luc speichert an einem echten Projekt, sieht den Anhang in Odoo, öffnet von einem zweiten Gerät

### Phase 4: cloud-bridge

Entscheidungen für diese Phase (10.11.):
- **Werkzeugname = Befehlsname.** `schaltplan_befehl { befehl, parameter }` reicht `befehl`
  unverändert als `command` durch — wie der lokale Server heute (`index.ts` → `bridge.call(name, args)`).
  Der Katalog (`/face/service/catalog`) liefert `TOOLS`, `SERVER_INSTRUCTIONS` und `PROMPTS` aus
  `mcp-server/src/` — dieselbe Quelle wie der lokale Weg, nichts doppelt.
- **Ein Befehlsausführer, zwei Transporte.** Aus `BridgeController.onMessage` wird
  `runCommand(command, params)` herausgelöst; WebSocket (lokal) und Long-Polling (Odoo) rufen
  beide nur diese Funktion. Die 47 Handler bleiben unberührt.
- **Relay nur im Speicher** (ein Container, wie `Presence`). Startet das Backend neu, antwortet
  der Poll mit 409 `unbound` und der Tab meldet sich von selbst wieder an.
- **Der nächste Poll startet sofort nach der Antwort**, nicht per Timer — Chrome drosselt Timer
  in Hintergrund-Tabs, laufende Anfragen nicht. Nur nach Fehlern wird mit Pause neu versucht.
- **Odoo-Befehle sind vorsichtig:** `open_odoo_drawing`/`new_odoo_drawing` verweigern, wenn die
  offene Zeichnung ungespeicherte Änderungen hat (`discardChanges: true` nur, wenn der Nutzer es
  gesagt hat); `save_odoo_drawing` überschreibt einen inzwischen fremden Stand nur mit
  `force: true` und meldet sonst, wer gespeichert hat; fremde Sperre → klare Meldung, kein Speichern.
- **Modus als eigene Einstellung** `mcpBridgeMode: "odoo" | "local"` neben `mcpBridgeEnabled`
  (wie die vorhandenen `loadMcp…`-Werte in localStorage). Im FACE-Build Standard `"odoo"`,
  im Upstream-Build gibt es nur `"local"`.
- **Token zuerst live:** Checkpoint D bringt Relay, Dienst-Zugang und Token auf face-docker1,
  bevor der Tab etwas davon weiß. Ohne eingeschalteten Tab antwortet der Dienst nur „kein Tab“ —
  so kann Jean-Luc den Token schon in Odoo eintragen und Phase 5 parallel beginnen.

- [x] Task 13: Relay im Backend — Tab anmelden, Poll, Antwort, Ablösung, Verfall
- [x] Task 14: Dienst-Zugang — `/face/service/call` und `/face/service/catalog` mit Token
- [x] Task 15: Deploy — `FACE_SERVICE_TOKEN` einmalig erzeugen und durchreichen

### Checkpoint D (Freigabe, dann Push auf master)
- [ ] `npm test` (mcp-server), `npx vitest run`, `npx tsc -b`, `npm run build` grün
- [ ] Nach Deploy: `/face/service/catalog` ohne Token 401, mit Token 200; Jean-Luc trägt den Token in Odoo ein

- [x] Task 16: Long-Polling-Transport im Tab (`runCommand` gemeinsam für beide Wege)
- [x] Task 17: Einstellungen → KI mit zwei Wegen
- [x] Task 18: Vier Odoo-Befehle (`get_editor_status`, `open_odoo_drawing`, `save_odoo_drawing`, `new_odoo_drawing`)
- [x] Task 19: Ende-zu-Ende und Hilfeseite
- [x] Review-Funde (Code-Review 21.11.): Bremse zählt nur falsche Tokens; Grundriss/Rack zählt als ungespeichert; Prüfung direkt vor dem Ersetzen; Laden/Neuladen übernimmt nicht (eigener Odoo-Schalter, „Diesen Tab verbinden“, leises Nachfragen); Tab während Befehl verloren → „tab-lost“; 50 s statt 60 s; Header auch beim Poll; nach 401 Sitzung neu laden; `.env` 600
- [x] Anmeldesperre je E-Mail statt für alle (21.11., Wunsch Jean-Luc)

### Checkpoint E (Freigabe, dann Push auf master)
- [x] Alle Tests und Build grün; lokaler Weg (Claude Desktop) unverändert
- [x] Ende-zu-Ende (Playwright, Mock-Odoo, zwei Nutzer): `add_device` über `/face/service/call` erscheint im Tab des richtigen Nutzers, nie beim anderen (21.11., 19 Prüfungen; Hintergrund-Drosselung headless nicht prüfbar → bei der Abnahme)
- [ ] Nach Deploy: Jean-Luc schaltet den Tab ein; ein `get_editor_status` mit dem Token (curl von face-docker1) antwortet

### Phase 5: odoo-mcp-schaltplan (Repo `facegmbh/Odoo`, eigener Branch + Pull-Request)
- [x] Task 20: `tools/schaltplan.py` mit fünf Werkzeugen (+ `schaltplan_geraeteliste`), Tests mit gemocktem HTTP — facegmbh/Odoo#2, auf Wunsch direkt nach main (Prelive ging nicht), 21.11.
- [x] Task 21: Leitfaden-Abschnitt „Schaltplan“, Pull-Request (gemergt 21.11., Produktion 19.0.6.51.0)

### Checkpoint F (Jean-Luc merged nach Produktion)
- [x] In claude.ai: Zeichnung „Medientechnik Kapelle“ aus KALK-0003 am Projekt Kapelle Spelle, 17 Geräte, 19 Verbindungen (21.11.) — Aufbau schlecht → Phase 6

### Phase 6: schaltplan-layout (SPEC-schaltplan-layout.md)

Entscheidungen:
- **Erst messen, dann bauen:** Task 22 klärt als Spike, woher Gerätegrößen (`measured`) und
  verlegte Linien kommen und ob der Bild-Export im Hintergrund-Tab geht. Erst danach stehen die
  Befunde von `check_layout` fest.
- **Reine Funktionen** für Prüfen (`src/layoutCheck.ts`) und Anordnen (`src/layoutArrange.ts`),
  Handler nur als dünne Schicht: testbar ohne DOM, wie `alignUtils`.
- **Kapelle-Zeichnung vom 21.11. als Fixture** (aus `get_schematic` nachgebaut): Vorher-Befunde
  und Nachher-Ziel sind Tests.

- [x] Task 22: Spike + `check_layout` (Überlappung, Ragen, Raum/Raum, Raster; Linien durch Geräte, Kreuzungen, Umwege)
  Spike-Ergebnis (21.11.): Gerätegrößen stehen im Store (`measured`), verlegte Linien in
  `routedEdges` (Wegpunkte); headless routet `routingHarness/routeFixture`. `computeRoutingMetrics`
  zählt Kreuzungen/Umwege nur gesamt – `layoutCheck.ts` rechnet je Linie selbst (mit
  `extractSegments`/`segmentsCross`). Bild-Export im Hintergrund-Tab: offen bis Task 26.
  Kapelle-Fixture (Größen im Browser gemessen) meldet: 3 Überlappungen, Switch ragt heraus, Linie
  durch Control Server, 4 Umwege, 22 Kreuzungen, 17 Geräte neben dem Raster.
- [x] Task 23: Verschachtelte Orte und Racks — `create_room` mit `parentRoomId`, `add_rack_to_room` (Kasten + Rack-Ansicht), `place_device_in_rack` setzt in beide (Undo von `add_rack_to_room` noch mehrstufig)
- [x] Task 24: `arrange_room` (Signalfluss, Raster, Racks als Block) und `fit_room`

### Checkpoint G1 (Zwischenstand zeigen, kein Push)
- [x] Kapelle-Fixture: je Raum nach `arrange_room` keine `overlap`/`outside` (Test)
- [x] Kapelle örtlich mit den neuen Befehlen in der laufenden App aufgebaut (21.11.): keine Überlappung,
  nichts ragt heraus, Schrank in HE-Reihenfolge, Technik in der Mitte. Dabei gefunden und behoben:
  Gerät in keinem Raum wurde nicht gemeldet (`no_room`), großes Gerät passte nicht in kleinen Raum
  (Raum wächst jetzt), Rack anlegen schaltete die Ansicht weg, Kasten-Reihenfolge verkehrt,
  Rack-interne Leitungen galten als Umweg, Orte ohne Reihenfolge ungünstig (Mittelpunkt-Regel).
  Lücke für bestehende Zeichnungen: kein Befehl, um Räume umzubenennen oder aufzulösen

- [x] Task 25: `arrange_rooms` und `route_connections`
- [x] Task 25a: `rename_room` und `dissolve_room` — bestehende Gewerke-Räume in Orte umbauen (G1-Lücke)
- [x] Task 26: `render_schematic` (PNG) — und im Odoo-Connector als Bild durchreichen (Sichtprüfung in claude.ai bei Checkpoint G)
- [x] Task 27: Playbook „build-schematic“ + Odoo-Leitfaden (Orte, Racks, prüfen, Bild), Ende-zu-Ende über `/face/service/call` (Kreuzungen offen, siehe todo)

### Checkpoint G (Freigabe, Push auf master; Odoo-Teil direkt auf main)
- [ ] Alle Tests und Build grün; Ende-zu-Ende: Kapelle neu ordnen, `check_layout` leer, Bild kommt an
- [ ] In claude.ai: „Mach aus KALK-0003 eine Zeichnung“ gliedert örtlich mit Rack und Rack-Ansicht

### Phase 7: schaltplan-leitungen (SPEC-schaltplan-leitungen.md)
Ausgangsmessung Kapelle (G-Anordnung): 2432 px Leitung außerhalb der Orte, 5 Abschnitte über
Ortsnamen, 37 Kreuzungspaare; mit Seitenwahl 672 px / 3 / 48.
- [x] Task 28: `choose_port_sides` — zweiseitige Ports zum Gegenüber (reine Funktion + Befehl, ein Undo-Schritt)
- [x] Task 29: Router — Ortsnamen und Notizen als Hindernisse (`buildObstacles`), Routing-Tests/Harness grün
- [x] Task 30: `check_layout` meldet `line_outside` und `over_text`; `gap` für `arrange_rooms`, `margin` für `arrange_room`/`fit_room`
- [x] Task 31: `set_connection_path` — Claude legt eine Leitung selbst (Stützpunkte, Raster, Undo)

### Checkpoint H1 (Zwischenstand zeigen, kein Push)
- [x] Kapelle mit neuem Ablauf, nur über Claudes Befehle (21.11., App im Browser, Bild `scratchpad/kapelle/h1.png`):
  alter Ablauf 7 Leitungen / 4048 px außerhalb, 57 Kreuzungspaare, 1 Umweg → `choose_port_sides` (7 gedreht):
  3 / 1392 px, 48 Paare → eine Runde `margin` 80 für die drei genannten Orte + `gap` 128: **0 außerhalb,
  0 über Text**, 46 Paare, kein Umweg

- [x] Task 32: Playbook + Odoo-Leitfaden mit Jean-Lucs Wünschen (Bereiche, Schrank nebeneinander, Reihenfolge,
  Bild ansehen, Switch-Ports nur auf Wunsch); Kapelle nach Leitfaden im Browser: 0 außerhalb, 0 über Text,
  20 Kreuzungspaare, kein Umweg, zweimal gleich (`scratchpad/kapelle/leitfaden.png`)
- [x] Task 33: Schrank-Kasten nach Signalfluss (verknüpft), `dissolve_room` lehnt Schrank-Kästen ab
- [x] Task 34: kompakt anordnen (Bereichs-Spalten umbrechen, Orte in Bändern), `route_connections` wartet auf
  den fertigen Router, `get_schematic` mit `canvas`-Rechtecken

### Checkpoint H (Freigabe, Push)
- [x] Kapelle Ende-zu-Ende über den Dienst: `line_outside` = 0, `over_text` = 0; alle Tests grün (2166 + 95), routing:check 13/13

### Phase 8: schaltplan-rahmen (SPEC-schaltplan-rahmen.md)
Ausgangsmessung Jean-Lucs Kapelle (Odoo, 22.11.): 7 Leitungen auf Rahmen, 3 durch fremde Rahmen.
- [x] Task 35: Router — Rahmenfelder kosten (`FRAME_COST` 40), Felder außerhalb der Zeichnung kosten
  (`OUTSIDE_COST` 4), Spaltenverteiler meidet Rahmen und fremde Räume; für alle Zeichnungen
- [x] Task 36: `check_layout` meldet `on_frame` und `through_room`
- [x] Task 37: `straighten_lines` — Geräte leicht verschieben für gerade Leitungen
- [x] Task 38: Playbook, Leitfaden, Ende-zu-Ende über den Dienst

### Checkpoint I (Freigabe, Push)
- [ ] Jean-Luc gibt frei; FACESchematic master, Odoo main

### Phase 9: odoo-device-library (SPEC-odoo-device-library.md, Plan 27.11.)

Entscheidungen beim Planen:
- **Zwei Prüfstufen in einer Datei** `src/mcp/templateValidation.ts`, die nur `protocol.ts`
  importiert und von `sync-protocol` ins Backend kopiert wird:
  - `checkStoredTemplate` ist locker. Sie prüft Form, Größe und bekannte Listen und nimmt jede
    gültige Vorlage aus dem Editor an, auch mit Slots und `passthrough`.
  - `parseTemplateInput` ist streng und gilt für Claude (Phase 10).
- **Erlaubte Werte als Konstanten in `protocol.ts`:** Signaltypen, Stecker und Gerätetypen. Ein
  App-Test vergleicht sie mit `DEFAULT_SIGNAL_COLORS`, `CONNECTOR_TO_CABLE` und
  `DEVICE_TYPE_TO_CATEGORY`, damit keine Liste unbemerkt abweicht. Die App-Module selbst kann das
  Backend nicht importieren.
- **Schreiben sofort, Rückweg bei Fehler:** Die Store-Aktionen bleiben synchron und rufen eine
  Senke, die `centralLibrary.ts` beim Start anmeldet (der Store importiert `centralLibrary` nicht, sonst
  gäbe es einen Kreis). Schlägt Odoo fehl, nimmt die Senke die Änderung zurück und zeigt den
  Fehler.
- **Angemeldet, aber Backend nicht erreichbar:** Zentrale Vorlagen lassen sich dann nicht ändern.
  Die Änderung wird zurückgenommen. Neue Geräte entstehen lokal und lassen sich später hochladen.
- **Odoo-Arbeit in einem Worktree von `origin/main`** (`~/dev/Odoo-main-wt`), nicht im alten
  `prelive`-Checkout. Odoo-Tests laufen nur auf Odoo.sh.

- [x] Task 39: Gemeinsame Vorlagen-Prüfung (`checkStoredTemplate`, Werte-Listen, sync)
- [x] Task 40: Odoo-Modul `face_schematic_library` (Modell, Rechte, Ansichten, Chatter, Tests) — Branch `feat/schematic-library` gepusht, Odoo.sh-Tests stehen aus
- [x] Task 41: Backend `/face/api/library` mit Mock-Odoo-Tests

### Checkpoint J1 (Zwischenstand, Odoo-Modul installiert)
- [x] `cd mcp-server && npm test`, `npx vitest run`, `npx tsc -b` grün
- [ ] Odoo-Modul auf main, Odoo.sh-Build grün, Jean-Luc installiert es in Produktion (Branch `feat/schematic-library` gepusht 27.11.)
- [x] Freigabe für Push der Backend-Routen (Editor nutzt sie noch nicht) — gepusht 27.11. (52afb07)

- [x] Task 42: Editor lädt die zentrale Bibliothek (`centralLibrary.ts`, `libraryMeta`, Kennzeichen „nur in diesem Browser“)
- [x] Task 43: Editor schreibt zentral (Senke in den Store-Aktionen, Rückweg, Versionskonflikt)
- [x] Task 44: Hochladen der Browser-Geräte und eingebettete Vorlagen beim Laden einer Zeichnung
- [x] Task 45: Odoo-Artikel im Geräte-Editor und Handbuch-Absatz

### Checkpoint J (Freigabe, Push)
- [ ] Alle Tests und Build grün
- [ ] Jean-Luc: zwei Browser, anlegen und sehen; ändern und Drift; hochladen; Artikel verknüpfen; Chatter in Odoo
- [ ] Freigabe, FACESchematic master

### Phase 10: device-template (SPEC-device-template.md)
- [x] Task 46: Strenge Eingabeprüfung `parseTemplateInput` und Port-Abgleich
- [x] Task 47: Befehle `get_device_template`, `create_device_template`, `update_device_template`
- [x] Task 48: Leitfaden, Handbuch, Ende-zu-Ende über den Dienst

### Checkpoint K (Freigabe, Push)
- [ ] Alle Tests grün; über `/face/service/call` angelegt, gesetzt, verbunden, geändert
- [ ] Jean-Luc in claude.ai: fehlende Endstufe anlegen, Melderreichweite nachtragen, Artikel verknüpfen
- [ ] Freigabe, FACESchematic master (Odoo unverändert)

### Phase 11: plansymbole-elektro (SPEC-plansymbole-elektro.md)
- [x] Task 49: `tools/qetSymbols.mjs` + `tools/qetElement.mjs`, 213 Symbole unter `public/symbols/qet/` (Commit 661f5e9), Kontaktbogen geprüft, Tests `qetSymbols.test.ts`
- [x] Task 50: `symbolLibrary.ts` für mehrere Bibliotheken (Präfix `qet:`, Laden je Bibliothek, Suche, Name), Regeln EN 60617-11 nach BHE, Test gegen alle bekannten Gerätetypen; pc10/pc11 ausgenommen (211 Symbole)
- [x] Task 51: Auswahldialog mit Umschalter „Alle · BHE · EN 60617-11“, „Plansymbol…“, Quellenangabe, nginx `/symbols/qet/` ohne Anmeldung (lokal mit nginx 1.24 geprüft), Vorab-Cache in der PWA, E2E `plan-symbols-qet.spec.ts`
- [x] Task 52: Connector: `symbolLibraryId`/`tintSymbol` in den Gruppenbefehlen (geprüft, mit Vorschlägen), `search_plan_symbols`, `symbolName` in `list_floorplans`, Playbook „floorplan“ Schritt 3a; Odoo unverändert
- [x] Task 53: Handbuch (Grundriss, de/en: „Normsymbol“, `search_plan_symbols`), `CAPABILITY-MAP.md`

### Checkpoint L (Freigabe, Push)
- [x] Alle Tests grün; Symbole sichtbar ohne Anmeldung und offline (29.11. live: qet 200 ohne Anmeldung, bhe 401, 212 Dateien im Vorab-Cache)
- [ ] Jean-Luc: echten Grundriss mit Steckdosen, Schaltern, Datendosen belegen, PDF; Claude belegt eine Gruppe über den Connector
- [ ] Freigabe, Push

### Phase 12a: stromlaufplan-symbole (SPEC-stromlaufplan-symbole.md, freigegeben 29.11.)
Gebaut im Branch `feat/stromlaufplan`.
- [x] Task 54: `qetElement.mjs` liefert Anschlusspunkte (Option `terminals`, Ausschnitt schließt sie ein) und Grundformen; die 211 Plansymbole bleiben byte-gleich
- [x] Task 55: `tools/schaltzeichen.mjs`: Rollentabelle mit Pol-Zuordnung, Rasterprüfung, eigene Zeichnungen, Kontaktbogen; Auswahl am Kontaktbogen festlegen
- [x] Task 56: `src/verteiler/schaltzeichen.generated.ts` + `schaltzeichen.ts` (Zugriff, SVG aus Grundformen), Tests, LICENSE-Abschnitt „Schaltzeichen“

### Checkpoint M1 (Zwischenstand, kein Push auf master)
- [ ] Jean-Luc sieht den Kontaktbogen durch

### Phase 12b: verteilerplan (SPEC-verteilerplan.md, freigegeben 29.11.)
- [x] Task 57: Typen, Modell (Kennzeichen hierarchisch, Phasen, Klemmen, Potentiale, Prüfung, Festschreiben), Store-Aktionen mit Undo; kein Schema-Sprung (Spec geändert)
- [x] Task 58: Prüfstein-Fixture (1002 anonymisiert) und Layout allpolig auf einem durchgehenden Band: Schienen, Gruppen-Schleifen, Strompfade, Ketten (Schütz, Shelly, Schalter), Klemmleisten; SVG-Ausgabe
- [x] Task 59: Seite, Tab „⚡+“, Seitenleiste mit Baum (Anlegen auch mehrfach, Verschieben, Entfernen), Plan mit Auswahl, Eigenschaften mit Abgängen und Kanälen, Einspeisung, Schriftfeld, Prüfung; E2E

### Checkpoint M2 (Zwischenstand am Prüfstein neben dem Vorbild, kein Push)
- [x] Jean-Luc vergleicht Blatt 2–4 mit dem Vorbild (29.11.: passt; Symbole nicht 1:1 → neu gezeichnet, mehrere Blätter → Task 60)

- [x] Task 60: Blätter A4/A3 mit Spaltenraster 1–8 und Schriftfeld, Schnitt nur zwischen Spalten, Querverweise `/Blatt.Spalte` (Blattrand und fortgesetzte Schienen), Deckblatt, Aktor-Kanäle wie im Vorbild, KNX-Linien; vorher Schaltzeichen im Normstil (Jean-Luc: „nicht 1:1 richtig“)
- [x] Task 60b: REG-Geräte aus der Vorlage (`DeviceTemplate.verteiler`, Klemmenbild aus Hersteller-DXF wie MDT, Geräte-Editor mit Vorschau, Auswahl in den Eigenschaften, Prüfung für Claude)
- [x] Task 61: einpolig nach DIN 18015-1 Bild C.2 (eine Linie, Schrägstriche je Leiter, Schienennamen „L1–L3/N v. Q1“, Phase in den Kennwerten)
- [x] Task 62: Hand-Änderungen im Plan (Stromkreis ziehen, Beschriftung ziehen, Notizen setzen/ziehen, Abstand und Blattumbruch in den Eigenschaften), Klärpunkte [P]/[?] mit Filter; E2E mit echter Maus
- [x] Task 63: PDF als Vektor (jsPDF, Inter), Deckblatt und Schriftfeld aus den Blättern, Klärpunkte nur auf Wunsch, Dateiname mit Zeichnungsnummer; E2E-Download
- [x] Task 64: Handbuch „Verteiler“ (de/en, Navigation, Suchindex), Capability-Map; E2E (3 Tests: anlegen, Prüfstein mit PDF-Download, Hand-Änderungen)

### Checkpoint M (Freigabe, Push)
- [x] Code-Review vor der Freigabe (29.11.): 10 Befunde, alle behoben mit Tests — erstes Blatt unabhängig vom Abstand der ersten Spalte, Phasen hinter 2P nur L1/L2 (Prüfung meldet L3), Kanalliste im Geräte-Editor erst bei Enter/Verlassen, Gruppen bleiben Schaltzeichen auch mit Vorlage, Kanal-Übernahme ohne Doppelbelegung (übrige Abgänge ans Element), 2P-Schütz und -Schalter auf zwei Außenleitern (`schuetz-2pp`, `schalter-hand-2pp`), Attribut-Escaping im SVG, Art-Wechsel räumt Kanäle und Vorlage auf, Plan zieht die Bibliothek nach dem Laden nach, Abstand/Blattumbruch nur für Spalten an der Schiene
- [x] Erster Live-Gang (29.11., 02db73f)
- [x] Nach dem ersten Blick (29.11.): alle Elementarten in der Leiste (auch LS 3P, FI/LS, Hauptschalter, SLS, Zähler, ÜSS, Stromstoß, Zeitschaltuhr, Netzteil), Schriftfeld füllt sich aus Firmenprofil, Odoo-Projekt und Anmeldung, Revisionen auf Deckblatt und im Schriftfeld
- [ ] Alle Tests und `tsc -b` grün; Prüfstein komplett, PDF neben dem Vorbild ohne fehlende Information
- [ ] Jean-Luc legt einen echten Verteiler an und speichert ihn in Odoo
- [ ] Freigabe, Push auf master

### Vorgemerkt: Bibliothek füllen (Jean-Luc, 29.11.: „später“)
- [ ] Task 65: Alle MDT-Komponenten in die zentrale Bibliothek (Odoo). Stand 29.11.: Leser kennt MDTs Schreibweisen, JSON-Import behält das Klemmenbild, Freigabeliste als Seite. Nachgebessert: Geräte im Plan als CAD-Frontansicht ohne Schaltzeichen, Leiter an den echten Klemmenplätzen; AMI/AMS und SCN-MBGRTU01 per LibreDWG umgewandelt, jetzt 87 Vorlagen. Offen: Freigabe, Live-Gang, Import in Odoo, Produktbilder. Ursprünglich: je Gerät eine Vorlage mit Klemmenbild aus den MDT-CAD-Paketen (`MDT_CAD_*.zip`, DXF je Gerät, `klemmenDxf.ts`), Typ, Bezeichnung, TE; Produktdaten und Bild von MDT; Odoo-Artikel verknüpfen, wo vorhanden. Vor dem Schreiben in die Produktions-Bibliothek: Liste zeigen, Freigabe.
- [ ] Task 66: Phoenix Contact Catan C1 Building Controller (1886438, 6 TE, 3× Ethernet, 2× RS-485, KNX-TP) mit allen Erweiterungen (E/A-Module über Single Pair Ethernet, Catan Control Panel) als Vorlagen mit Klemmenbild; Klemmen aus den CAD-/Datenblattangaben von Phoenix Contact. Vorher prüfen, welche CAD-Formate Phoenix liefert.

### Phase 13: verteiler-aufbau (SPEC-verteiler-aufbau.md, Entwurf 29.11.)
Reihenfolge: Daten → Regeln → Platz → Zeichnung → PDF. Jede Stufe ist für sich testbar; Task 69 und 70 brauchen 68.

- [x] Task 67: Weidmüller AITB in die Bibliothek. `DeviceTemplate.klemme` (Breite, Etagen, Querschnitt, Sammelschiene, Art, Pole, Abschlussplatte) mit strenger Prüfung in `templateValidation.ts`, und `tools/weidmuellerBibliothek.ts` erzeugt die Vorlagen und eine Freigabeliste. Abgedeckt sind AITB 2.5/4 (NDT-L-PE, N-L-PE, L-L-PE, L-L), Einspeiseklemmen, Abschlussplatte, Halteplatte, Endwinkel, Sammelschiene, ZQV und DEK.
  - Akzeptanz: Die Maße stammen aus den Weidmüller-Datenblättern, was fehlt, ist als Klärpunkt markiert. Der JSON-Import behält `klemme`. Vor dem Schreiben nach Odoo zeige ich die Liste und warte auf deine Freigabe.
  - Prüfen: Unit-Tests für Prüfung und Import; Generator-Lauf.
  - Dateien: `types.ts`, `templateValidation.ts`, `parseJson.ts`, `tools/weidmuellerBibliothek.ts`, Test.
  - Stand 30.11.: 32 Vorlagen (Gerätetyp `terminal-block`, ohne Ports), 7 mit Klärpunkt. `klemme` hat `art` und `serien` statt eines Verweises auf die Abschlussplatte, dazu `bestellNr` und `klaerung`. Claude darf Klemmen ohne Ports anlegen. Die Freigabeliste liegt beim Nutzer; Odoo bleibt bis zur Freigabe unberührt.
- [x] Task 68: Klemmen aus den Abgängen (`src/verteiler/klemmenAusAbgaengen.ts`). Regeln:
  - die Regel der Spec: NDT-L-PE, je zwei weitere Phasen L-L, ab 4 mm² AITB 4;
  - je FI-Gruppe eine N-Sammelschiene mit Einspeiseklemme, dazu Einspeiseklemmen der Hauptleitung;
  - Reserve in Prozent je Leiste;
  - `VerteilerAbgang.klemmenWahl` von Hand hat Vorrang;
  - Zubehör: Abschlussplatte, Halteplatte alle 20 cm, Endwinkel, Sammelschienenlänge, ZQV;
  - Ergebnis: je Leiste die Klemmenfolge mit Breite in mm, dazu die Stückliste.
  - Akzeptanz: Am Prüfstein 1002 stimmt die Klemmenzahl mit dem Nachzählen von Hand überein.
  - Prüfen: Unit-Tests, je Zeile der Regel einer.
  - Dateien: `klemmenAusAbgaengen.ts`, `types.ts`, Test.
  - Stand 30.11.: gebaut, 25 Tests; Prüfstein 1002 ergibt 32 NDT-L-PE und 5 L-L plus 10 Reserve,
    10 Sammelschienen-Abschnitte, 1 Stab Schiene. Die Teiletabelle liegt jetzt in
    `tools/weidmuellerTeile.ts`, gemeinsam für Generator und Tests.
- [x] Task 69: Gehäuse, Reihen, Platz (`src/verteiler/aufbau.ts`).
  - `VerteilerPage.aufbau` mit Gehäuse, Reihen (Geräte oder Klemmen, TE), Reserve und Hand-Platz.
  - Geräte füllen die Reihen in Plan-Reihenfolge; Breite aus der Vorlage, sonst aus der TE-Tabelle.
  - Klemmleisten kommen in die Klemmenreihen und laufen bei Überlauf in der nächsten weiter.
  - Die Prüfung meldet Überlauf und zu wenig Reserve mit Reihe und mm.
  - Eigenschaften: Abschnitt „Gehäuse und Reihen“.
  - Akzeptanz: 4 × 12 TE ohne Überlappung, freie TE und mm je Reihe.
  - Prüfen: Unit-Tests.
  - Dateien: `aufbau.ts`, `types.ts`, `VerteilerProperties.tsx`, Test.
  - Stand 30.11.: gebaut, 32 Unit-Tests und ein E2E-Test. Am Gerät gibt es das Feld „Breite (TE)“;
    0 heißt „nicht auf der Schiene“.
- [x] Task 70: Aufbauplan zeichnen.
  - Klemmen als Weidmüller-CAD-Draufsicht (`klemme.ansicht`, seit 30.11. in der Bibliothek). Die
    Zeichnungen haben keinen gemeinsamen Schienenbezug: die Lage der TS 35 aus der Seitenansicht
    (Aussparung im Rastfuß) lesen und als Wert an der Vorlage speichern, nicht mitteln.
  - Umschalter Stromlaufplan | Aufbauplan.
  - Je Reihe die Hutschiene, die Geräte als CAD-Frontansicht oder schlichtes Gehäuse, die Klemmleisten in echter Breite mit Nummer, Ziel und Markierer, Maße und freie Stellen.
  - Ein Gerät lässt sich in eine andere Reihe oder an einen anderen Platz ziehen.
  - Je Abgang wählst du die Klemmen von Hand.
  - Prüfen: E2E und ein Bild am Prüfstein.
  - Dateien: `aufbauSvg.ts`, `VerteilerRenderer.tsx`, `VerteilerAbgangFields`.
  - Stand 30.11.: gebaut als `aufbauSvg.ts` und `VerteilerAufbau.tsx`; Klemmenwahl und Platz von Hand
    in `VerteilerProperties.tsx`. Schienenlage `klemme.schieneMm` je Bauform aus der Seitenansicht
    gemessen (`SCHIENE_MM` in `tools/weidmuellerTeile.ts`). 8 Unit-Tests, 1 E2E-Test.
- [x] Task 71: PDF und Stückliste. Aufbaublätter mit Schriftfeld kommen hinter die Stromlaufplan-Blätter, dazu ein Blatt Stückliste mit Artikelnummer, Typ, Menge und Odoo-Artikel, wo verknüpft.
  - Prüfen: PDF-Test.
  - Dateien: `verteilerPdf.ts`, `blaetter.ts`, Test.
  - Stand 30.11.: gebaut in `aufbauBlaetter.ts`; Aufbauplan als Grundformen (`aufbauSvg.ts`), die SVG
    und jsPDF gleich zeichnen. Folgeblätter nur mit eingerichtetem Gehäuse; „Blatt x / n“ zählt sie
    auch am Bildschirm mit. 8 Unit-Tests, E2E zählt die PDF-Seiten vor und nach dem Einrichten.
- [x] Task 72: Handbuch „Aufbauplan“ (de/en), Capability-Map, E2E.
  - Stand 30.11.: Seite „Aufbauplan“ / „Board Layout“ hinter „Verteiler“ (`docs/src/pages*/BoardLayout.tsx`);
    Capability-Map `verteiler-aufbau` gebaut; ganze E2E-Suite gegen den Branch gelaufen.

### Checkpoint N1 (Zwischenstand nach Task 68, kein Push)
- [x] Klemmenliste und Stückliste am Prüfstein 1002 zeigen; Jean-Luc prüft die Regel. (30.11.: alle fünf Punkte bestätigt, 1 und 4 mit Änderung)

### Checkpoint N (Freigabe, Push)
- [ ] Aufbauplan an einem echten Verteiler, PDF, Weidmüller-Vorlagen in Odoo nach Freigabe der Liste.

### Phase 14: zeichnung-versionen (SPEC-zeichnung-versionen.md, freigegeben 30.11.)
Reihenfolge: zuerst die Rechte-Frage in Odoo (Ausweg ändert die Ablage), dann reine Logik, dann Backend,
dann der Client, zuletzt der Dialog. Bis Checkpoint O bleibt alles lokal: das Backend geht mit dem Push
live, und „Speichern legt einen Punkt an“ ändert das Speichern für alle.

- [x] Task 73 (01.12., nur lesend; SSH-Schreibtest abgelehnt, Ergebnis in der Spec): Spike Odoo-Rechte. Kann ein normaler Projektnutzer in Odoo 19 einen Anhang mit
  `res_model = ir.attachment`, `res_id = <Zeichnung>` anlegen, lesen, `description` schreiben und löschen?
  - Vorgehen: nur nach deinem OK, an einem Test-Projekt, mit deinem Nutzer; danach alles wieder löschen.
  - Akzeptanz: Ergebnis steht in der Spec. Ist die Antwort Nein, gilt der Ausweg (Anhänge am Projekt
    mit eigener Endung) und die Spec ist angepasst.
  - Prüfen: Lesen und Löschen auch mit einem zweiten Nutzer ohne Schreibrecht auf das Projekt.
  - Dateien: `SPEC-zeichnung-versionen.md` (Ergebnis).
- [x] Task 74 (01.12.): Reine Logik, ohne Netz.
  - `src/mcp/drawingBlobs.ts` (per `sync-protocol.mjs` auch im Backend): Daten-URLs ab 64 KB herauslösen
    → `face-blob:<sha256>` + Liste; wieder einsetzen; Hash-Funktion von außen hereingereicht
    (`crypto.subtle` im Browser, `node:crypto` im Backend).
  - `mcp-server/src/cloud/versionsKeep.ts`: `versionsToKeep(versions, now)` — 24 h alle, 30 Tage je Tag,
    davor je Woche, benannte und der neueste immer.
  - Akzeptanz: Rundreise byte-gleich; kleine Daten-URLs bleiben drin; Grenzen 24 h / 30 Tage / Woche.
  - Prüfen: vitest + node:test.
  - Dateien: `drawingBlobs.ts`, `versionsKeep.ts`, `sync-protocol.mjs`, zwei Tests.
- [x] Task 74a (01.12., Odoo main a490b3ad, 19.0.1.2.0 installiert; FACESchematic 1c2c2ca live): Odoo — Speichern mit Leserecht (SPEC-odoo-drawings.md, Nachtrag 01.12.).
  - `face_schematic_library`: `face.schematic.drawing.store` mit `create_file`, `write_file` und `unlink_file`.
    Geprüft werden interner Nutzer, Name und Ziel sowie das Leserecht auf das Projekt; danach `sudo()`.
  - Akzeptanz: Odoo-Tests mit einem Projekt-Benutzer wie im Nachtrag; Version des Moduls erhöht.
  - Prüfen: Tests auf Odoo.sh (Branch), danach Rückfrage vor dem Merge nach `main`.
  - Dateien (Repo facegmbh/Odoo, eigener Worktree): `models/drawing_store.py`, `models/__init__.py`,
    `__manifest__.py`, `tests/test_drawing_store.py`.
- [x] Task 74b (01.12.): Backend — Zeichnungen über `face.schematic.drawing.store` anlegen und schreiben.
  - Fehlt das Modell, gilt der direkte Weg wie bisher. Das Mock-Odoo bekommt das Modell und einen
    Nutzer, der nur lesen darf.
  - Akzeptanz: Ein Nutzer mit Leserecht speichert gegen das Mock; ohne Modell bleibt alles wie bisher;
    `drawings.test.ts` ist weiter grün.
  - Prüfen: node:test.
  - Dateien: `cloud/drawings.ts`, `cloud/mockOdoo.ts`, `drawings.test.ts`.
- [x] Task 75 (01.12.): Backend — Punkte anlegen, auflisten, laden.
  - `POST /drawings/:id/versions` (Sperre; `409 { missing }` → `PUT /blobs/:hash` mit Hash-Prüfung),
    `GET …/versions`, `GET …/versions/:vid` (Blobs wieder eingesetzt), unverändert → `{ unchanged }`.
  - Mock-Odoo: Anhänge an Anhängen, `description`, `unlink`, `create_uid`/`create_date`.
  - Akzeptanz: ohne Sperre 409; fremde Zeichnung 403/404; Laden byte-gleich zum Hochgeladenen.
  - Prüfen: node:test.
  - Dateien: `cloud/versions.ts`, `cloud/drawings.ts` (Router), `cloud/mockOdoo.ts`, `versions.test.ts`.
- [x] Task 76 (01.12.): Backend — Punkt beim Speichern, Ausdünnen, Benennen, Kopie.
  - `PUT /drawings/:id` legt nach dem Schreiben `reason: "save"` an; scheitert das, bleibt das Speichern
    gültig und die Antwort trägt `versionError`.
  - Ausdünnen und Blob-Aufräumen nach jedem neuen Punkt; `PATCH …/versions/:vid { label }`;
    `POST …/versions/:vid/copy { name }` (409 `exists`).
  - Akzeptanz: Ausdünnen über simulierte Zeit; benannte bleiben; ungenutzte Blobs weg, genutzte nicht.
  - Prüfen: node:test; bestehende `drawings.test.ts` unverändert grün.
  - Dateien: `cloud/versions.ts`, `cloud/drawings.ts`, Tests.

### Checkpoint O1 (Zwischenstand, kein Push)
- [ ] Backend-Tests grün; lokal gegen Mock-Odoo: speichern → Punkt; 30 Punkte über simulierte Tage →
  ausgedünnt. Kurzbericht an Jean-Luc, wie groß eine Version mit Unterlage ist.

- [x] Task 77 (01.12.): Client und Store.
  - `src/drawingVersions.ts`: Punkt anlegen (Blobs herauslösen, fehlende nachreichen), Drossel
    (2 min für große Aktionen, Claude-Fenster 10 min), Liste, Laden, Benennen, Kopie.
  - Store: `beforeBigAction(action)` — klont den Stand synchron, lädt im Hintergrund hoch, tut nichts
    ohne Odoo-Zeichnung oder Sperre; `replaceContent(file)` — Migrationen, ein Undo-Schritt, behält
    Verknüpfung und Sperre, setzt „geändert seit Speichern“.
  - Akzeptanz: Drossel; nichts ohne Sperre; ⌘Z nach `replaceContent` stellt den vorigen Inhalt her.
  - Prüfen: vitest mit Fake-Backend.
  - Dateien: `drawingVersions.ts`, `store.ts`, `faceDrawings.ts` (`versionError` → Hinweis), Test.
- [x] Task 78 (01.12.; route_connections/straighten_lines ohne eigenen Test, der Router läuft in vitest nicht; open/save/new_odoo_drawing ohne Claude-Punkt): Die großen Aktionen und Claude anschließen.
  - `beforeBigAction` vor: Anordnen/Ausrichten von Orten und Racks (`arrangeRoom`, `arrangeRooms`,
    `fitRoomSize` über ihre Aufrufer in UI und Connector), Leitungen neu führen (`routeAllEdges`,
    `straighten_lines`), Datei in die Zeichnung importieren, `setFloorplanUnderlay` (ersetzen/entfernen),
    `removeFloorplanPage`, `removeVerteilerPage`, Seite löschen im Schaltplan, `removeFloorplanGroup`.
  - Claude: in `runCommand` vor jedem Befehl, der nicht mit `get_`, `list_`, `search_`, `check_`,
    `render_` beginnt, `reason: "claude"`.
  - Akzeptanz: je Aktion ein Test, dass der Punkt vor der Änderung entsteht und den alten Inhalt trägt.
  - Prüfen: vitest.
  - Dateien: `store.ts`, `mcpBridge.ts`, die UI-Aufrufer von Anordnen/Leitungen, Test.
- [x] Task 79 (01.12.): Versionen-Dialog.
  - `VersionsDialog.tsx`: nach Tagen gruppiert, Uhrzeit, wer, Anlass, Größe; Wiederherstellen (nur mit
    Sperre, vorher Punkt „Vor Wiederherstellen“), Als neue Zeichnung speichern…, Benennen.
  - Datei → „Versionen…“ und „Version jetzt anlegen…“, nur FACE-Build und verknüpfte Odoo-Zeichnung,
    sonst ausgegraut mit Hinweis. Deutsch über `t()`.
  - Akzeptanz: Tastatur und Rolle dialog wie die Odoo-Dialoge; Lesende sehen Wiederherstellen ausgegraut
    mit Grund.
  - Prüfen: vitest (Komponente) + Sichtprüfung im Dev-Server.
  - Dateien: `VersionsDialog.tsx`, `MenuBar.tsx`, `i18n/de/*`, Test.
- [x] Task 80 (01.12.; Handbuch nur deutsch, die englische Seite beschreibt noch die Upstream-Cloud): Ende-zu-Ende, Handbuch, Pläne.
  - Playwright gegen Dev-Server + Backend mit Mock-Odoo: speichern → ändern → „Anordnen“ → Dialog zeigt
    beide Punkte → Wiederherstellen → Inhalt wie vorher → ⌘Z.
  - Handbuch „Versionen“ (de/en), `CAPABILITY-MAP.md` (gebaut), `SPEC-odoo-drawings.md` (Verweis).
  - Dateien: `e2e/versions.spec.ts`, `docs/src/pages*/…`, die beiden Pläne.

### Checkpoint O (Freigabe, Push)
- [ ] Abnahme durch Jean-Luc an einer echten Zeichnung mit PDF-Unterlage in Odoo: Punkte beim Speichern
  und vor „Anordnen“, Größe der Versionen klein, Wiederherstellen samt ⌘Z, „Als neue Zeichnung“ als
  Kollege ohne Sperre.

### Phase 15: Stromkreise, Listen und Kabel (Entwurf 13.12., Specs noch nicht freigegeben)
Anlass: Vergleich mit myElectricPlan. Specs: `SPEC-verteiler-listen.md`, `SPEC-verteiler-grundriss.md`,
`SPEC-grundriss-kabel.md`, `SPEC-verteiler-hinweise.md`. Reihenfolge: Listen (nur abgeleitet, kein
neues Datenfeld) → Symbol trägt Stromkreis → Kabel → Hinweise. Jede Stufe ist für sich nutzbar.

**15a verteiler-listen**
- [x] Task 81: Zeilen der vier Listen (`src/verteiler/listen.ts`): Stromkreisliste, Klemmenplan, Kabelplan, KNX-Belegung; Kabelnummer abgeleitet, Verweis Blatt.Spalte.
  - Akzeptanz: Prüfstein 1002: jeder Abgang und jede Klemme genau einmal, Verweise wie an den Abbruchstellen im Plan.
  - Prüfen: Unit-Tests je Liste. · Dateien: `listen.ts`, Test.
- [x] Task 82: Ansicht „Listen“ am Bildschirm (Umschalter Plan / Aufbau / Listen, Reiter je Liste, Klick wählt, Doppelklick springt in den Plan).
  - Prüfen: E2E. · Dateien: `VerteilerListen.tsx`, `VerteilerPage.tsx`, i18n.
- [x] Task 83: Listenblätter im PDF hinter Plan und Aufbau (Umbruch, Kopfzeile, durchgehende Blattzahl), Haken je Liste in der Seitenleiste (`VerteilerPage.listen`).
  - Prüfen: Unit-Test Umbruch, E2E Blattzahl. · Dateien: `listenBlaetter.ts`, `verteilerPdf.ts`, `VerteilerSidebar.tsx`, `types.ts`.
- [x] Task 84: Stromkreisliste für die Tür (PDF A4 hoch) und als CSV; Handbuch, Neuigkeiten.

  - Stand 13.12.: gebaut auf Branch `feat/verteiler-listen`. Abweichungen von der Spec: die vierte Liste heißt „Belegungsplan Aktoren“ (KNX und Shelly; „KNX-Belegungsplan“, wenn nur KNX), ihr Schalter `listen.aktoren`; die Haken „Im PDF“ sitzen in der Listen-Ansicht statt in der Seitenleiste; das Tür-PDF hat einen eigenen Kopf statt des Schriftfelds (das passt nicht aufs Hochformat) und lässt die Kabelspalten weg; die abgeleitete Kabelnummer steht noch nicht im Plan am Abgang.

### Checkpoint P1 (Freigabe, Push)

**15b verteiler-grundriss**
- [x] Task 85: `FloorplanSymbol.stromkreis`, Ableitung `verbraucherJeAbgang`, toter Verweis in der Prüfung.
  - Prüfen: Unit-Tests. · Dateien: `types.ts`, `src/verteiler/verbraucher.ts`, `model.ts`, Test.
- [x] Task 86: Zuweisen im Grundriss (Eigenschaften, Rechtsklick, Mehrfachauswahl als ein Undo-Schritt), „Neuer Stromkreis aus der Auswahl“.
  - Prüfen: Unit-Test, E2E. · Dateien: `FloorplanSidebar.tsx`, `FloorplanSymbolContextMenu.tsx`, `verbraucher.ts`.
- [x] Task 87: Schild am Symbol, Ebene „Stromkreise“ (auch PDF), Einfärben nach Stromkreis, „Im Grundriss zeigen“ und Zeile „Verbraucher“ im Verteiler, Spalte in der Stromkreisliste.
  - Prüfen: E2E, PDF-Test. · Dateien: `FloorplanRenderer.tsx`, `floorplanPdf.ts`, `VerteilerProperties.tsx`, `listen.ts`.
  - Stand 13.12.: gebaut auf Branch `feat/verteiler-grundriss`. Abweichungen von der Spec: „Im Grundriss zeigen“ wählt die Symbole des Stromkreises aus (statt eigener Hervorhebung) und sitzt an der Zeile „Verbraucher“ des Abgangs, noch nicht in Plan und Liste; die Ebene „Stromkreise“ erscheint erst, wenn ein Symbol einen Stromkreis hat; der Rechtsklick zeigt höchstens acht Stromkreise (die des Plans zuerst), alle stehen in den Eigenschaften; „Abgang ohne Verbraucher“ steht gelb unter „Prüfung“ der Verteiler-Seite und markiert nichts im Baum; den Zähler „Symbol ohne Stromkreis“ zeigt die Ebene als „4/5“; die Vorlage rät aus dem Gruppennamen (Herd, Leuchte/Licht, sonst Steckdose) und ist vor dem Anlegen wählbar; im Grundriss-PDF gibt es keinen Unit-Test (der Export liefert kein Dokument zurück), geprüft per Browser-Export.

**15c grundriss-kabel**
- [x] Task 88: Datenmodell und Rechnung (`src/floorplanCables.ts`): `FloorplanCable`, Deckenhöhe am Plan, Montagehöhe am Symbol, Länge je Verlegung, Zuschläge, Summe und längster Weg.
  - Akzeptanz: Rechenbeispiele der Spec. · Prüfen: Unit-Tests. · Dateien: `types.ts`, `floorplanCables.ts`, Test.
- [x] Task 89: Werkzeug „Kabel“ (W): zeichnen, einrasten, fortsetzen, Stichleitung, Punkte bearbeiten, Rechtsklick; Linienart je Verlegung, Beschriftung; Kanal- und Bühnenstrecken, auf denen Kabel mitlaufen.
  - Prüfen: E2E. · Dateien: `FloorplanCableLayer.tsx`, `FloorplanToolbar.tsx`, `FloorplanRenderer.tsx`.
- [x] Task 90: Bezug zum Abgang: Auswahl und Vorschlag, Nummer/Typ aus dem Abgang, Länge zurück nach `leitung.laengeM` (Handwert bleibt), „Im Stromlaufplan zeigen“ / „Im Grundriss zeigen“.
  - Prüfen: Unit-Tests Rückschreiben, E2E. · Dateien: `floorplanCables.ts`, `FloorplanSidebar.tsx`, `VerteilerProperties.tsx`.
- [x] Task 91: Bezug zur Verbindung im Schema: Auswahl und Vorschlag, Kabel-ID/Typ/Signalfarbe, Länge zurück nach `cableLength`, gemessene Länge schlägt die Schätzung in `cableSchedule.ts`.
  - Prüfen: Unit-Tests, E2E. · Dateien: `floorplanCables.ts`, `cableSchedule.ts`, `EdgeContextMenu.tsx`.
- [x] Task 92: Ebene „Kabel“, PDF, Legendenblock mit Metern je Typ, Kabelliste des Plans (Seitenleiste, CSV).
  - Prüfen: PDF-Test, Unit-Test Liste. · Dateien: `floorplanPdf.ts`, `floorplan.ts`, `FloorplanSidebar.tsx`.
- [x] Task 93: Kabelzugliste über alle Pläne (PDF mit Abhak-Kästchen, CSV; gruppiert nach Startpunkt oder Raum, Summen je Typ, nicht gezeichnete Abgänge und Feldkabel mit Vermerk).
  - Prüfen: Unit-Tests Zeilen und Summen, PDF-Test. · Dateien: `src/kabelzugliste.ts`, `reportPdf.ts`, `ReportsDialog.tsx`.
- [x] Task 94: Handbuch „Kabel im Grundriss“ (de/en), Neuigkeiten, MCP-Werkzeuge für Claude (Kabel lesen und anlegen).
  - Stand 13.12.: gebaut auf Branch `feat/grundriss-kabel`. Abweichungen von der Spec: nichts wird zurückgeschrieben – die Länge aus dem Grundriss gilt abgeleitet am Abgang (`mitGrundrissLaengen`) und ersetzt in der Kabelliste die Schätzung (`measuredM`); „übernehmen“ löscht den Handwert; das Längen-Schild auf der Schema-Linie nimmt die Messung noch nicht. Kabel sind nur als Ebene gesamt schaltbar, nicht je Gewerk; die Ebene „Kabel“ erscheint erst mit dem ersten Kabel oder der ersten Trasse. Punkt einfügen über den Mittelgriff, löschen per Doppelklick; der Rechtsklick führt zu den Eigenschaften statt zu „Bezug wählen“. Trassen-Meter stehen in der Legende, nicht in der Stückliste. Kabelzugliste filtert nach Plan und Kabeltyp, nicht nach Gewerk; Feldkabel nur mit `cableUse: "field"`; der längste Weg wird über mehrere Pläne addiert. Kein Hinweis „Maßstab setzen“. Dazu die Regel vom 13.12.: Elektrisches bekommt immer das Schaltzeichen (`elektroSymbolFuerName` beim Anlegen und Umbenennen einer Ebene, auch über MCP); bestehende Ebenen alter Pläne werden nicht still umgestellt. Kein Unit-Test für das Grundriss-PDF (Browser-Export und Sichtprüfung).

### Checkpoint P2 (Freigabe, Push)

**15d verteiler-hinweise**
- [x] Task 95: Regeln (`src/verteiler/hinweise.ts`) mit Grenzwerten je Projekt, `Befund.art`/`regel`.
  - Prüfen: je Regel ein Test mit Rechenbeispiel. · Dateien: `hinweise.ts`, `model.ts`, `types.ts`, Test.
- [x] Task 96: Anzeige in der Seitenleiste, Abhaken je Element, Spalte „ΔU %“ in der Stromkreisliste; Handbuch, Neuigkeiten.
  - Stand 13.12.: gebaut auf Branch `feat/verteiler-hinweise`. Strombelastbarkeit 1,5–120 mm² für A1–E aus dem ABB-Blatt 2CDC401002D0106 (DIN VDE 0298-4:2013-06, Tabelle für 30 °C); Bühne = E. Abweichungen von der Spec: `Befund.art`/`regel` sind optional (fehlt = Fehler); die Hinweise stehen in der rechten Leiste unter „Prüfung“ (nichts ausgewählt), nicht im Baum links; abgehakt wird je Abgang, sonst je Element, sonst für die Seite; die Tabelle der Strombelastbarkeit ist nicht je Projekt änderbar, dafür Verlegeart, ΔU-Grenze, LS je FI und jede Regel einzeln; „Reserve zu klein“ bleibt beim Aufbau stehen und wird nicht doppelt gelistet; „FI überlastet“ schweigt, wenn eine Vorsicherung ≤ FI-Nennstrom eingetragen ist (auch aus dem Freitext der Einspeisung); „Phasen ungleich“ erst ab drei Stromkreisen; ein FI ohne eingetragenen Differenzstrom gilt für die Steckdosen-Regel als 30 mA; ΔU % steht in Ansicht und CSV der Stromkreisliste, nicht im PDF; die Verlegeart wird nicht aus der Verlegung der Grundriss-Kabel abgeleitet. Offen: Standard-Verlegeart (gesetzt: C) und „6 LS je FI“ (gesetzt, abschaltbar).

### Checkpoint P (Freigabe, Push)

**15e cat-verkabelung** (`SPEC-cat-verkabelung.md`, Entwurf 13.12., offene Fragen zuerst)
- [x] Task 97: Zuordnung Dose ↔ Panel-Port (`src/catVerkabelung.ts`): Datendosen-Symbole sammeln, Ports in Reihenfolge belegen, Nummernschema, Verbindungen im Schema anlegen bzw. vorhandene erkennen.
  - Prüfen: Unit-Tests. · Dateien: `catVerkabelung.ts`, `types.ts`, Test.
  - Stand 13.12.: Logik gebaut auf Branch `feat/cat-verkabelung` (ab `feat/verteiler-hinweise`). Nach Jean-Lucs Antworten: Dosen nur im Plan, im Schema entsteht nichts (anders als im Task-Text); Nummer durchlaufend je Panel (`PP1.07`). `wegeZuSymbolen` in `floorplanCables.ts` liefert die Länge je Dose und hat noch keinen eigenen Test (kommt mit Task 99).
- [x] Task 98: Bedienung: „Auf Patchpanel legen“ für die Auswahl im Grundriss, Port-Nummer als Schild an der Dose, Belegungsplan je Panel mit Raum und Dosennummer (bestehende Patchpanel-Liste erweitert).
  - Prüfen: E2E. · Dateien: `FloorplanSidebar.tsx`, `patchPanelSchedule.ts`, `PatchPanelPage.tsx`.
- [x] Task 99: Längenprüfung (90 m Installationsstrecke) aus den Grundriss-Kabeln, Beschriftungsliste für Dosen und Panel (CSV), Handbuch, Neuigkeiten.
  - Stand 13.12.: Tasks 98 und 99 gebaut auf Branch `feat/cat-verkabelung`. Abweichungen von der Spec: Dosen nur im Plan (Jean-Luc), im Schema entsteht nichts; die Belegung steht in den Eigenschaften der Dose (Zeile „Patchpanel“), kein Rechtsklick-Eintrag; Anschlüsse je Dose aus dem Ebenennamen („2-fach“) oder im Feld daneben; Reihenfolge „wie der Plan“ oder „wie ausgewählt“, keine Raum-Reihenfolge (der Grundriss kennt keine Räume); kein wählbarer erster Port (es gilt der nächste freie); Kabeltyp fest „Cat.7 S/FTP“, noch nicht je Projekt; der Belegungsplan ist die Patchpanel-Liste in den Berichten (Dose, Plan, Nummer, Länge auf der Rückseite des Ports), die Patchpanel-Seite selbst zeigt die Dosen noch nicht; Länge ohne gezeichnetes Kabel wird bis zum Panel-Symbol im selben Plan geschätzt (rechtwinklig, mit Zuschlag) und ab 90 m sofort gewarnt (Jean-Luc: „beim Setzen am besten schon“); die Warnung steht am Schild und in den Eigenschaften, nicht im PDF; Etiketten-CSV im Dialog der Kabelzugliste; das Schild hat keine eigene Ebene zum Ausblenden. Offen: Geschossübergänge (Steigepunkte), siehe Wunsch vom 13.12.

**15f geschoss-uebergaenge** (`SPEC-geschoss-uebergaenge.md`, freigegeben 13.12.)
- [x] Task 100: Geschoss am Plan und Steigepunkt als Objekt des Projekts (`src/steigepunkte.ts`): Orte in den Nachbarplänen ableiten, Versatz über einen ausgerichteten Punkt, Höhensprung.
  - Akzeptanz: Rechenbeispiel der Spec (3,60 m). · Prüfen: Unit-Tests. · Dateien: `types.ts`, `steigepunkte.ts`, `store.ts`, Test.
- [x] Task 101: Setzen und Anzeigen: Art „Steigepunkt“ im Kabel-Werkzeug, erscheint in den Nachbargeschossen, ausrichten, Eigenschaften, Sprung in den anderen Plan, PDF und Legende.
  - Prüfen: E2E. · Dateien: `FloorplanCableLayer.tsx`, `FloorplanCableProperties.tsx`, `FloorplanRenderer.tsx`, `floorplanPdf.ts`.
- [x] Task 102: Kabel am Steigepunkt: einrasten, „hier fortsetzen“, Länge und längster Weg über Geschosse, Durchlaufen; Kabelzugliste „über ST1“; Prüfung „geht nicht weiter“.
  - Prüfen: Unit-Tests Länge, E2E. · Dateien: `floorplanCables.ts`, `kabelzugliste.ts`.
- [x] Task 103: CAT-Schätzung über den Steigepunkt; Handbuch, Neuigkeiten, MCP (Steigepunkte lesen und setzen).
  - Prüfen: Unit-Test. · Dateien: `catPanels.ts`, `docs`, `releaseNotes.ts`, `mcpBridge.ts`.
  - Stand 13.12.: Tasks 100–103 gebaut auf Branch `feat/steigepunkte`. Abweichungen von der Spec: Punkte liegen je Plan mit gemeinsamer Id, kein eigenes Projekt-Objekt; der längste Weg über Geschosse ist die Summe der Wege plus Sprung; statt „hier fortsetzen“ schlägt das Kabel am Punkt den ankommenden Bezug vor und übernimmt ihn; keine Legendenzeile; „geht nicht weiter“ steht nur als Bemerkung „endet an ST1“ in der Kabelzugliste; Textverweise bleiben; nur Kabel, keine Trassen; Deckenstärke 0,30 m je Projekt (Jean-Luc: passt). MCP nachgezogen: `set_floorplan_storey`, `set_floorplan_riser`, `remove_floorplan_riser`, Kabelenden `fromRiserId` / `toRiserId`, `list_floorplans` nennt `storey` und `riserPoints`. Offen: Trassen.

### Checkpoint Q (Freigabe, Push)

Vorgemerkt danach: `knx-gruppenadressen` (Export für ETS), Räume als Objekt im Grundriss (dann
Stromkreise vorschlagen, je Raum eine PDF-Seite), Raumerkennung.

### Danach: zeichnung-mitlesen (Spec folgt nach Checkpoint O)

### Phase 16: verteiler-mcp (`SPEC-verteiler-mcp.md`, freigegeben 18.12.)

Claude liest und baut Verteilerpläne über MCP, lokal und über den Odoo-Connector. Jeder Befehl
bekommt seine Tool-Definition in `mcp-server/src/tools.ts` im selben Task. Odoo bleibt
unverändert: der Dienst nimmt jeden Befehl aus `TOOLS` an.

- [x] Task 142: `list_verteiler`: `CommandType`, Handler in `src/mcpVerteiler.ts`, Zusammenfassung mit Baum, Kennzeichen, Abgängen, KNX-Linien, Aufbau und Befunden.
  - Prüfen: Unit-Tests. · Dateien: `protocol.ts`, `mcpVerteiler.ts`, `mcpBridge.ts`, `tools.ts`, Test.
- [x] Task 143: `create_verteiler`, `update_verteiler` (Kopf, Einspeisung, KNX-Linien, Aufbau ohne `platz`, Listen).
  - Prüfen: Unit-Tests. · Dateien: dieselben.
- [x] Task 144: `add_verteiler_elements` mit `children`, Abgängen, freien Klemmen, Kennzeichen als Adresse, Vorlage nur für REG.
  - Prüfen: Unit-Tests (FI + vier LS = -Q1, -F1…-F4). · Dateien: dieselben.
- [x] Task 145: `update_verteiler_element`, `remove_verteiler_element`, `clear_verteiler` (mit Notizen, Kopf und Gehäuse bleiben).
  - Prüfen: Unit-Tests, ein Aufruf = ein Undo-Schritt. · Dateien: dieselben.
- [x] Task 146: Playbook `verteiler`, `SERVER_INSTRUCTIONS`, Release-Note.
  - Prüfen: MCP-Tests. · Dateien: `prompts.ts`, `prompts.test.ts`, `releaseNotes.ts`.

### Checkpoint V (Durchlauf über den lokalen MCP-Server, Freigabe, Push)

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Kaputtes nginx.conf ersetzt die laufende App | Hoch | `nginx -t` im Image-Build; Laufzeit-Auflösung von `backend` |
| Kein Docker lokal, Container erst auf face-docker1 testbar | Mittel | Backend lokal per Node getestet; Healthcheck im Workflow durch den App-nginx |
| Workflow-Checkout löscht `.env` | Mittel | Geheimnis außerhalb des Checkouts, vor `compose up` kopiert |
| Odoo sperrt die IP nach Fehlversuchen (Fail2Ban) | Hoch | Rate-Limit je IP; 5 min Pause je E-Mail nach abgelehnter Anmeldung, 5 min für alle erst nach 3 Ablehnungen in 15 min (21.11.) |
| `/web/database/list` auf Odoo.sh abgeschaltet | Niedrig | `ODOO_DB` setzbar; face-odoo-mcp nutzt dieselbe Ermittlung erfolgreich |
| Große Zeichnungen (PDF-Unterlage) sprengen Odoo-Upload-Grenze | Mittel | 64 MB-Grenze in nginx; Fehlermeldung von Odoo durchreichen; beim Abnahme-Test eine Zeichnung mit Unterlage speichern |
| Zuordnung bleibt nach „Neu“/„Datei öffnen“ hängen → Strg+S überschreibt die falsche Odoo-Zeichnung | Hoch | Zuordnung endet bei jedem fremden Laden (loadSeq), Test dafür in Task 8 |
| Sperre verfällt bei Funkloch, ein anderer speichert dazwischen | Mittel | Veraltet-Prüfung über `write_date` (Task 7/11) |
| Nginx Proxy Manager beendet lange Anfragen | Mittel | Poll wartet höchstens 25 s (NPM-Standard 60 s, App-nginx 90 s); Dienst-Aufruf 60 s → Odoo-Seite wartet 65 s |
| Hintergrund-Tab wird gedrosselt und fällt nach 40 s aus der Bindung | Mittel | Nächster Poll direkt nach der Antwort statt per Timer; Ende-zu-Ende mit verstecktem Tab prüfen |
| Claude überschreibt Ungespeichertes oder einen fremden Stand | Hoch | Odoo-Befehle verweigern ohne `discardChanges`/`force`; Leitfaden sagt: nur auf ausdrücklichen Wunsch |
| Befehl landet beim falschen Nutzer | Hoch | uid nur aus dem Token-geschützten Dienst-Aufruf, Bindung je uid aus der Sitzung; Test mit zwei Nutzern in Backend und Ende-zu-Ende |
| Token-Leck | Hoch | Nur in `backend.env` (umask 077) und Odoo-Systemparameter; zeitkonstanter Vergleich; nie im Browser oder Repo |
| Gerätegrößen nur im DOM gemessen, Linienverläufe nur in der Ansicht berechnet | Hoch | Task 22 als Spike zuerst; notfalls Größen aus Ports schätzen wie der Editor beim Einfügen |
| Bild-Export braucht sichtbaren Tab | Mittel | Spike in Task 22; sonst Export aus dem Datenmodell (SVG) statt DOM |
| Auto-Anordnen zerstört eine von Hand geordnete Zeichnung | Mittel | Undo; Leitfaden: nur auf Wunsch bei bestehenden Zeichnungen |
| Odoo-Tests laufen nur auf Odoo.sh | Mittel | Modul klein halten und früh bauen (Task 40 vor dem Editor); Backend-Tests mit Mock-Odoo decken die Aufrufe ab |
| Werte-Listen in `protocol.ts` laufen der App davon | Mittel | Gleichheitstest gegen die App-Tabellen (Task 39) |
| Sechs Schreibwege im Editor, einer wird vergessen | Hoch | Senke sitzt in den Store-Aktionen, nicht in den Komponenten; je Aktion ein Test (Task 43) |
| Zwei Leute ändern dieselbe Vorlage | Mittel | Version mit 409 und Name des anderen; Editor lädt neu und zeigt den Hinweis |
| Zentrale Vorlage überschreibt eine lokale Änderung beim Laden | Mittel | Höhere Version gewinnt; lokale Änderungen an zentralen Vorlagen gibt es nur über Odoo |
| Claude ändert eine Vorlage, die viele Zeichnungen nutzen | Mittel | Geräte in Zeichnungen ändern sich nie selbst (Drift); Leitfaden: vorher nennen; Chatter zeigt die Änderung |
| Fremde OneDrive-Ausführbar-Bits und parallele Sitzungen | Mittel | Nur eigene Dateien stagen, nie `git add -A` |
| Odoo erlaubt normalen Nutzern keine Anhänge an Anhängen | Mittel | Spike zuerst (Task 73); Ausweg: am Projekt mit eigener Endung, Spec beschreibt ihn |
| Versionen füllen den Odoo-Speicher | Mittel | Große Inhalte je Hash nur einmal; Ausdünnen; Größe im Abnahme-Test messen |
| SHA-256 einer 20-MB-Unterlage bremst jede große Aktion | Niedrig | Hash je Daten-URL zwischenspeichern; Hochladen im Hintergrund, die Aktion wartet nicht |
| Alte Version mit älterem Schema | Mittel | `replaceContent` läuft durch `migrateSchematic` wie das Öffnen; Test mit einer v51-Version |
| Sperre geht zwischen großer Aktion und Hochladen verloren | Niedrig | Punkte sind „bestmöglich“: 409 → still verwerfen, beim Speichern entsteht ohnehin einer |
| Ein ändernder Connector-Befehl heißt wie ein lesender | Niedrig | Präfix-Liste an einer Stelle mit Test über alle Befehlsnamen der Werkzeugliste |

## Open Questions

Keine.

**15g raeume** (`SPEC-raeume.md`, freigegeben 13.12.)
- [x] Task 104: Raumstempel aus PDF- und DXF-Text lesen (Nummer, Name, Fläche, Raumhöhe).
  - Prüfen: Unit-Test am Kundenplan. · Dateien: `raumErkennung.ts`, `pdfWalls.ts`, Test.
- [x] Task 105: Umriss aus der Wand-Ebene (Maske, Türen schließen, füllen, Vieleck), Flächenprüfung ±5 %.
  - Checkpoint: Trefferquote am Kundenplan zeigen, bevor Oberfläche gebaut wird. Stand 13.12.: 4 von 4 Stempeln gelesen, alle 4 Umrisse auf unter 3 % an der Stempelfläche (Küche und Vorraum aus Teilflächen zusammengelegt), 4 Vorschläge ohne Stempel. DXF-Text noch nicht angebunden.
- [ ] Task 106 (Teil a gebaut 13.12.: Modell, Ebene, Erkennen samt Wänden, Anzeige, Eigenschaften, PDF-Schalter, E2E; Werkzeug „Raum“ zum Zeichnen und Ecken ziehen gebaut 13.12.; Doppelklick füllt aus den Wänden gebaut 14.12.): Modell `FloorplanRoom`, Ebene „Räume“, Knopf Erkennen (übernimmt Wände mit, wenn keine da sind), Werkzeug Raum, Eigenschaften, PDF.
  - Prüfen: E2E.
- [ ] Task 107 (gebaut 13.12.: Raumhöhe am Kabelende, Zugliste „Nach Plan und Raum“, Etiketten mit Raum, Dosen „Raum für Raum“, Raum am Symbol; Volumen des Raums für die Raumantwort der Simulation gebaut 13.12.; Raum-Spalte der Stückliste aus dem Plan gebaut 14.12.): Raum nutzen: Raumhöhe und Volumen für die Beschallung, Raumhöhe in der Kabellänge, Kabelzugliste, Dosen nach Raum, Etiketten, Stückliste.
- [x] Task 108: MCP (`detect_floorplan_rooms`, `set_floorplan_room`, `remove_floorplan_room`, `rooms` in `list_floorplans`), Handbuch, Neuigkeiten.

**15h netzwerk-vlan** (`SPEC-netzwerk-vlan.md`, 14.12.; Gegenstück Odoo `face_netzplan` 2.0)
- [x] Task 109: A + B + F — VLAN-Tabelle `netzwerk` (Schema v54, Migration), `vlanKey` je Port, Vorbelegung, `danteNetz`, `netzStatus`, `poeUnbekannt`, Geschoss am Raum; Dialog „Netzwerk“.
  - Prüfen: `netzwerk.test.ts` (Abnahme „Alte Zeichnungen“, Schlüssel-Regel). · Dateien: `netzwerk.ts`, `migrations.ts`, `store.ts`, `NetzwerkDialog.tsx`, `DeviceEditor.tsx`, `RoomEditor.tsx`.
  - Entscheidungen: Vorbelegung erst, wenn die Tabelle ein VLAN hat (Zeichnungen ohne Netzplanung bleiben unberührt); fehlt das VLAN eines Profils, entsteht es aus dem Profil. Vorbelegt werden neue Geräte, neue Ports und neu verbundene Ports (Store-Abonnent, deckt alle Wege ab, auch MCP). Ein von Hand geleerter Port bleibt leer. Eingebaute Profile = `face_netzplan/data/vlan_profiles.xml`, bis der Katalog aus Odoo geholt ist (K). VLAN-Tabelle liegt im Undo-Schnappschuss.
- [x] Task 110: E — Topologie-Helfer `angeschlossenerSwitchPort` durch Stubs, Patch-Hops und Patchfelder; PoE-Budget, Subnetz-Prüfung und DHCP-Erreichbarkeit darauf.
  - Prüfen: `netzTopologie.test.ts` (Abnahme „PoE über Patchfeld“), bestehende PoE-/DHCP-Tests unverändert grün. · Dateien: `netzTopologie.ts`, `networkReport.ts`, `networkValidation.ts`.
  - Durchgang = Port mit Richtung `passthrough` (Patchfeld, Dose), nicht der Gerätetyp. Netzwerk-Lauf = ein Endport ist ein Netzwerkport; der Kanten-Signaltyp zählt nur, wo kein Endport etwas sagt. DHCP trennt VLANs nach Schlüssel, ohne Schlüssel nach Nummer.
- [x] Task 111: C + D — Switch-Ports mit Automatik (`SwitchPortConfig`, `manuell`), `switchConfig`, Tabelle im Geräte-Editor des Switches.
  - Prüfen: `switchPorts.test.ts` (Abnahmen „Uplinks“, „Nummer der IT“, Automatik/manuell/zurück im Store). · Dateien: `switchPorts.ts`, `SwitchAbschnitt.tsx`, `store.ts`, `DeviceEditor.tsx`, `NetzwerkDialog.tsx`.
  - Entscheidungen: Kern = Router, sonst `betreutVon: kunde`, sonst meiste Switch-Links, sonst Reihenfolge. Link-Trunk trägt alles hinter dem Link (vom Kern weg), nativ Management; ein Querlink zwischen zwei Ästen trägt beide Seiten. Endgerät mit `tagged` → Trunk nativ in seinem eigenen VLAN (Spec sagt Management; das eigene VLAN des Ports ist aber genau sein untagged-VLAN). AMP-Switch: keine Ableitung, für den Rest ein Gerät in Steuerung; `nurEigene`-VLANs (JAP VLAN-Switching) stehen auf keinem Trunk. Die Automatik läuft im Store-Abonnenten bei Änderung von Kanten, VLAN-Tabelle oder Geräten.
- [x] Task 112: G — Prüfungen im Netzwerkbericht und in `check_layout`.
  - Prüfen: `switchPorts.test.ts` (Abnahme „JAP-VLAN-Switching“, je Regel ein Fall). · Dateien: `netzPruefung.ts`, `ReportsDialog.tsx`, `mcpBridge.ts`, `mcp-server/src/tools.ts`.
  - Wie Odoo: 101 Encoder, JAP-Gerät nur an AMP-Switch und Familien nur im VLAN-Switching; Encoder/Decoder am Typ, bei „av-over-ip“ am Modell (rx/tx); JAP-Last je Switch = eigene Encoder + bei Decodern alle anderen; Uplink-Tempo vom Uplink-Port (`linkSpeed`, sonst 1 G). Nur mit VLAN-Tabelle; `check_layout` liefert sie als `network` (nur ohne `roomId`).
- [x] Task 113: I — Export-Block `netzwerk.export` beim Speichern. Ab hier kann Odoo übernehmen.
  - Prüfen: `netzExport.test.ts` (Abnahme „Mikulla nachgezeichnet“: Export gleich Port für Port der Fixture `mikulla_drawing()` aus face_netzplan, Summen 40 / 20·7·13 / PoE 13, offen 14 / Reserve 3 / ein Verteiler). · Dateien: `netzExport.ts`, `store.ts` (exportToJSON, Laden), `faceDrawings.ts`, `MenuBar.tsx`.
  - Feldnamen wie `face_netzplan/models/drawing_import.py` (prelive 14.12.): dazu `notiz` (Portnotiz), `geschoss` am Switch, `netzStatus` „fest“/„reserve“. Port im Block = Endgeräte-Netzwerkport mit VLAN oder Kabel. `stand` setzt erst das Speichern (`mitStand`), damit der Fingerabdruck „ungespeichert“ stabil bleibt; beim Laden wird der Block verworfen, der Editor hält ihn nie. Autosave ohne Block.
- [x] Task 114: H — Zeichnung am Angebot speichern/öffnen (`sale.order`).
  - Prüfen: `mcp-server/src/cloud/drawings.test.ts` (Angebote erst ab Modulversion, Liste/Speichern/Öffnen am Angebot, nach AB folgt das Speichern dem Projekt), `faceDrawings.test.ts`. · Dateien: `mcp-server/src/cloud/drawings.ts`, `drawingFiles.ts`, `mockOdoo.ts`, `faceDrawings.ts`, `OdooProjectPicker.tsx`, `OdooSaveDialog.tsx`, `OdooOpenDialog.tsx`, `MenuBar.tsx`.
  - Angebote bietet das Backend erst an, wenn `face_schematic_library` ≥ 19.0.1.3.0 installiert ist (ir.module.module `latest_version`; Production hatte am 14.12. 1.2.0, prelive 1.3.0) — vorher wäre jedes Speichern am Angebot ein Odoo-Fehler. Neue Routen `/targets`, `/orders/:id/drawings`; `/projects…` bleiben unverändert für offene Tabs mit altem Stand. Nur Angebote im Status Entwurf/versendet. Das Speichern meldet zurück, wo die Zeichnung jetzt hängt (Umhängen bei der AB).
- [ ] Task 115–117: K (Vorgaben aus Odoo), L (MCP), J (Switch-Konfiguration PDF/CSV, UniFi) — sobald die Odoo-Seite steht.


**15i elektro-schema-verbindung** (`SPEC-elektro-schema-verbindung.md`, freigegeben 14.12.)

Entscheidungen für diese Phase:
- **Seite am Panel nach Switch-Rolle:** Eine Hilfsfunktion `panelSeiten(edge)` in `patchCircuits.ts` entscheidet, welches Ende vorne liegt. `getPatchSegments`, `netzIndex` und die Patchfeld-Seite nutzen alle diese Funktion. Bisher hing die Seite an der Richtung der Linie, und jede Stelle rechnete sie selbst.
- **Kabel-Overrides nach Bedeutung, nicht nach Position:**
  - `patchSegments` bleiben nach Position gespeichert.
  - Kommt das Kabel zur Dose dazu oder dreht sich die Seite, schreibt die Store-Aktion die Overrides einmal um. Beim Lesen wird nichts verschoben.
  - Alte Dateien sind schon richtig, weil es dort noch kein Kabel zur Dose gibt.
  - Dreht sich eine Seite, wandern die Overrides beim Laden in der Migration mit.
- **Odoo-Export nur ergänzen:** `netzwerk.export.ueberPatchfeld` bleibt eine Liste von Panel-IDs, weil `face_netzplan` diese Form liest. Neu kommt `ueberPorts` dazu (Panel, Port, Nummer, Dose).
- **Fähnchen berechnet, nicht gespeichert:** `src/stromkreisFahnen.ts` liefert je Gerät `{portId, text, title, herkunft, tot}`, zwischengespeichert wie `ampLoadBadgeString`. `DeviceNode` zeichnet nur.
- **Schema-Version:** Es gibt eine Migration 54 → 55 (`DatenPort.nr` → `portId`, Overrides drehen). Vor dem Bau prüfen, ob eine parallele Sitzung v55 schon vergeben hat.

*Schritt 1: Dose als Station, Fehler beheben*
- [x] Task 118: `DatenPort { panelNodeId; portId }` statt `nr`, Migration 54 → 55. Ein Eintrag, der sich nicht auflösen lässt, bleibt mit `nr` als tote Belegung stehen. Die angezeigte Nummer wird aus der Lage des Ports berechnet.
  - Akzeptanz: Bestehende Fixture mit Dosen öffnen, alle Nummern bleiben gleich. Port 3 ausblenden: Die Dosen bleiben an ihren Ports, und die Prüfung meldet die Dose auf dem ausgeblendeten Port.
  - Prüfen: `migrations.test.ts`, `catVerkabelung.test.ts`, `patchDosen.test.ts`. · Dateien: `types.ts`, `migrations.ts`, `patchDosen.ts`, `catVerkabelung.ts`, `catPanels.ts`, `FloorplanDatenField.tsx`, `mcpBridge.ts` (falls Dosen dort gelesen werden). · Scope: M
  - Stand 15.12.: gebaut auf Branch `feat/elektro-schema`. `panelReihe` (in `catVerkabelung.ts`) legt die Reihenfolge der Nummern fest, gleich wie die Panel-Liste; alte Panels ohne Durchgangs-Ports zählen hinten vor vorne. `Panel` trägt jetzt `ports` (IDs) statt `plaetze`, `imSchema` und `besetzt` arbeiten mit Port-IDs. Ein Port ohne Nummer zeigt am Schild „PP1.?“. Tote Einträge aus der Migration haben `portId: ""` und `altNr`. MCP liest keine Dosen, dort war nichts zu tun. Kein Eintrag in den Neuigkeiten, kommt gesammelt mit Task 123. Geprüft: vitest 275 Dateien grün, `tsc -b` grün, i18n vollständig; Fixture auf v55 neu erzeugt.
- [x] Task 119: Eine Panel-Liste. `panelsVon` und `dosenAnPorts` nutzen dieselbe Quelle, nur `deviceType "patch-panel"`. Alte Panels mit Ein- und Ausgang zählen ihre Plätze einfach.
  - Akzeptanz: Ein Wanddosen-Gerät erscheint nicht in der Panel-Auswahl der Dose. Ein altes 24er-Panel mit Ein- und Ausgang bietet 24 Plätze, nicht 48.
  - Prüfen: Unit-Tests. · Dateien: `catPanels.ts`, `patchDosen.ts`, `patchPanelSchedule.ts`. · Scope: S
  - Stand 15.12.: gebaut auf `feat/elektro-schema`. Zeilen der Panel-Liste von Geräten, die kein `patch-panel` sind, tragen `_keinPatchpanel` und fallen aus `plaetze`. Ein altes Panel zählt nur seine hinteren Ports (`panelReihe`: Durchgang, sonst Eingänge, sonst alle). Eine Dose auf einer Wanddose meldet die Prüfung als „Kein Patchpanel: gelöscht oder ein anderes Gerät.“. Die Migration v55 bildet alte Nummern auf vordere Ports eines alten Panels deshalb als tote Einträge ab (v55 war noch nicht ausgeliefert).
- [x] Task 120: Seite am Panel nach Switch-Rolle: `panelSeiten`. `getPatchSegments` und `netzIndex` (Reihenfolge `ueber`) nutzen sie. Die Migration dreht die Overrides bestehender Linien, wenn sich die Seite ändert.
  - Akzeptanz: Switch → Kamera und Kamera → Switch ergeben dieselben Kabel (A am Switch, vorne). Ohne Switch an beiden Enden bleibt das Ergebnis wie heute. Eine Beschriftung an Kabel A bleibt nach dem Drehen an demselben physischen Kabel.
  - Prüfen: `patchCircuits.test.ts`, `cableSchedule`-Tests, `netzTopologie.test.ts`. · Dateien: `patchCircuits.ts`, `cableSchedule.ts`, `netzTopologie.ts`, `migrations.ts`. · Scope: M
  - Stand 15.12.: Seiten am Panel aus der Patchfeld-Sitzung (5ba9786, `panelSeiteZurQuelle`, `hopSeiten`). Dazu auf `feat/elektro-schema`: `vomZielGezaehlt`, die Buchstaben zählen vom Switch aus, und die Kabelliste zeigt eine zum Switch gezogene Linie von dort aus (A zuerst, Switch → Panel → Gerät). **Abweichung vom Plan:** keine Migration. Die Segment-Indizes und damit die Hand-Overrides bleiben in Linienrichtung, sie sitzen also schon am richtigen Kabel; nur die automatischen Buchstaben drehen sich. `netzIndex` führt jeden Lauf in beiden Richtungen, dort war nichts zu tun. Neuigkeiten 2026-12-15d (auch für 118/119).
*Eingeschoben vor Task 121: plansymbole-je-symbol* (`SPEC-plansymbole-je-symbol.md`, freigegeben 15.12.). Muss vor den Schritten 2 und 4 stehen, weil Datendose und Verbraucher dann am Zeichen statt am Ebenennamen hängen.
- [x] Task 136: Datenmodell und Auflösung.
  - Neues Feld `FloorplanSymbol.symbolLibraryId`.
  - Neue Datei `src/planZeichen.ts` mit `zeichenVon(symbol, group)`.
  - Flag `normzeichen` an beiden Bibliotheken, Funktion `istNormzeichen`.
  - Migration 55 → 56: `tintSymbol` fällt weg, eine Füllung ungleich Weiß ebenso.
  - Zeichnen nach dem wirksamen Zeichen: `FloorplanSymbolSvg`, `FloorplanRenderer`, PDF. Den PDF-Raster-Zwischenspeicher dafür je Zeichen, Füllung und Winkel statt je Ebene.
  - Akzeptanz: Ein alter Plan sieht gleich aus. Ein Symbol mit eigenem Zeichen zeigt es auf dem Bildschirm und im PDF.
  - Prüfen: `planZeichen.test.ts`, `migrations.test.ts`. · Dateien: `types.ts`, `migrations.ts`, `symbolLibrary.ts`, `planZeichen.ts`, `FloorplanSymbolSvg.tsx`, `FloorplanRenderer.tsx`, `floorplanPdf.ts`. · Scope: M
  - Stand 15.12.: gebaut auf `feat/elektro-schema`. `zeichenVon` gibt die Ebene selbst zurück, wenn das Symbol nichts Eigenes hat (Identität bleibt für Memos). Das eigene Zeichen gewinnt auch über ein hochgeladenes Bild der Ebene. Genutzt auf dem Plan, in der Seitenleiste, im Eigenschaften-Kopf, im Kontextmenü, in „Plansymbole ohne Gerät“ und im PDF. Das PDF rastert je `zeichenSchluessel` (Zeichen, Einfärben, Füllung); die Legende bleibt je Ebene bis Task 138. Ein eigenes Zeichen setzen geht erst mit Task 138 (Oberfläche) und 141 (MCP). Unit-getestet, nicht im Browser; das kommt am Prüfpunkt S. Fixture auf v56.
- [x] Task 137: Normzeichen gesperrt.
  - Für Normzeichen zeigt der Ebenen-Editor nur „Weißer Hintergrund“.
  - Normzeichen sind auf dem Bildschirm, im PDF und in der Legende immer schwarz.
  - MCP lehnt Farbe und Füllung für Normzeichen mit Begründung ab.
  - Akzeptanz: Bei einer BHE-Ebene und bei einer Elektro-Ebene fehlen die Gestaltungsfelder. Eine Ebene mit Form oder hochgeladenem Bild behält sie.
  - Prüfen: Unit-Test, E2E. · Dateien: `FloorplanOptionsPanel.tsx`, `floorplanPdf.ts`, `mcpBridge.ts`. · Scope: S
  - Stand 16.12.: `zeichenGesperrt`/`normiert` in `planZeichen.ts`; `FloorplanSymbolSvg` und PDF zeichnen nur noch normiert. Editor: Farbfeld bleibt als Ebenenfarbe (Anzeigebalken, Abdeckung), Form/Glyphe/Umriss/„farbig“/Füllfarbe weg, dafür „Weißer Hintergrund“. MCP lehnt `tintSymbol` und nicht-weiße `symbolFill` mit Grund ab, auch nach Vorlagen-Zeichen. E2E `plan-symbols-qet` (Zählung 213/11 nachgezogen) und `bhe-symbols` (veralteter Selektor) laufen.
- [x] Task 138: Ebene als Behälter.
  - Ziehen aus der Palette:
    - landet in der aktiven freien Ebene;
    - sonst in der Ebene „Elektro“ oder „Sicherheitstechnik“, die bei Bedarf angelegt wird.
  - „Zeichen…“ für die Auswahl, in den Eigenschaften und im Kontextmenü.
  - Legende je Ebene und Zeichen, mit `zeichenTexte`.
  - Inventar je Zeichen.
  - Umbenennen einer Ebene setzt kein Zeichen mehr.
  - Akzeptanz: Drei verschiedene Zeichen in „Elektro“ ergeben drei Legendenzeilen mit Anzahl. Eine Ebene mit einem Zeichen sieht aus wie heute.
  - Prüfen: `floorplan`-Legendentest, E2E. · Dateien: `FloorplanRenderer.tsx` (handleDrop), `floorplan.ts` (`buildLegendRows`), `inventar.ts`, `FloorplanOptionsPanel.tsx`, `FloorplanSymbolContextMenu.tsx`, `store.ts`. · Scope: M
  - Stand 17.12.: `zielEbene`, `eigenesZeichen`, `zeichenDerEbene`, `zeichenPatches`, `zeichenText` in `planZeichen.ts`. Die aktive freie Ebene nimmt nur Zeichen derselben Bibliothek auf, sonst „Elektro“/„Sicherheitstechnik“ (eine Kamera landet nicht in „Elektro“). Bei mehreren Zeichen tragen die Legendenzeilen keine Ebenen-Beschreibung, Montagehinweis oder Produktbild; Legendentexte je Zeichen im Ebenen-Editor. „Zeichen…“-Picker im Kontextmenü öffnet der Renderer. E2E `floorplan-symbol-palette` neu.
- [x] Task 139: Einordnung nach Zeichen. (Stand: `symbolArt`, `dosenPorts`, `symbolBenennung` in `planZeichen.ts`; eigenes Zeichen entscheidet, sonst Ebenenname, sonst Zeichen der Ebene — alte Pläne unverändert.)
  - `symbolArt(symbol, group)`, für alte Pläne mit dem Namen als Rückfall.
  - Eingesetzt in `istDatendose`/`portsAusName`/`FloorplanDatenField`, `verbraucherText`, `vorlageFuer`/`verbraucherVorschlag`/`FloorplanStromkreisField`, `hinweise.ts` und `SCHRANK_NAME`.
  - Akzeptanz: In einer Ebene „Elektro“ erkennt die Prüfung eine Keystone-Duplex-Dose als Datendose mit 2 Ports und eine Steckdose als Steckdose. `verbraucherText` zählt nach Zeichen.
  - Prüfen: Unit-Tests. · Dateien: `planZeichen.ts`, `catVerkabelung.ts`, `FloorplanDatenField.tsx`, `verteiler/verbraucher.ts`, `verteiler/hinweise.ts`, `FloorplanStromkreisField.tsx`, `floorplanCables.ts`. · Scope: M
- [x] Task 140: Drehen. (Stand: `drehe`/`turnedBy`/`DREH_SCHRITT` in `planZeichen.ts`; Panel, Kontextmenü, Tastatur; E2E `floorplan-turn.spec.ts`.)
  - ⟲/⟳ um 90° in den Symbol-Eigenschaften.
  - `drehe(symbole, grad)`: jedes Symbol von seinem eigenen Winkel aus, normalisiert auf 0–359°; genutzt von Panel, Kontextmenü und Tastatur.
  - Behebt den Fehler, dass alle ausgewählten Symbole den Winkel des ersten bekamen.
  - Akzeptanz: Zwei Symbole bei 0° und 45° stehen nach ⟳ bei 90° und 135°.
  - Prüfen: Unit-Test, E2E. · Dateien: `planZeichen.ts`, `FloorplanOptionsPanel.tsx`, `FloorplanSymbolContextMenu.tsx`, `FloorplanRenderer.tsx`. · Scope: S
- [x] Task 141: MCP, Handbuch, Neuigkeiten. (Stand: `symbolLibraryId` je Symbol bei place/update, in `list_floorplans`; `tintSymbol` aus den Tools; `istGeraetesymbol` nur noch Ebene mit Vorlage; Handbuch DE/EN, Playbook.)
  - MCP: `symbolLibraryId` bei `place_floorplan_symbols` und `update_floorplan_symbol`; `list_floorplans` je Symbol; `tintSymbol`/Füllfarbe aus der Ebenen-Spec.
  - Akzeptanz: Claude legt in einer Ebene „Elektro“ Steckdose und Schalter mit eigenem Zeichen an.
  - Prüfen: `mcpBridge`-Test, `cd mcp-server && npm test`. · Dateien: `mcpBridge.ts`, `mcp/protocol.ts`, `mcp-server/src/tools.ts`, `docs`, `releaseNotes.ts`. · Scope: S

### Checkpoint S (Freigabe, Push)
- [ ] `npx vitest run`, `npx tsc -b`, `npm run i18n:check` grün
- [ ] Im Browser: Ebene „Elektro“ mit drei Zeichen, Legende, PDF, Drehen, alter Plan unverändert

- [ ] Task 121 (teilweise auf master, 5ba9786: Sperre raus, Zuweisen an Dosen-Ports, `rearUeberStation`; offen: Prüfung „Dose nicht an letzter Station“): Dose und Station auf demselben Port.
  - Änderungen:
    - Die Sperre in `addEdgePatchHop` entfällt.
    - `belegen` überspringt nur Ports, deren Rückseite verbunden ist.
    - `resolvePortDisplay` zeigt vorne die Verbindung und hinten die Dose.
    - Der Zuweisen-Modus der Patchfeld-Seite bietet die Vorderseite an.
    - Die Prüfung meldet eine Dose, die nicht an der letzten Station liegt.
  - Akzeptanz: Switch → Kamera mit Station PP1.07, auf deren Port eine Dose liegt, lässt sich anlegen. Die Patchfeld-Seite zeigt beides.
  - Prüfen: Store-Test, `patchCircuits.test.ts`, E2E Patchfeld-Seite. · Dateien: `store.ts`, `catVerkabelung.ts`, `catPanels.ts`, `patchCircuits.ts`, `PatchPanelRenderer.tsx`. · Scope: M
- [ ] Task 122: Netzwerk-Lauf bis zur Dose.
  - Endet ein Lauf an der Vorderseite und liegt hinten nur eine Dose, entsteht ein Lauf bis zur Dose („Endgerät offen“).
  - Bei einem gezeichneten Panel mit einer Linie hinten zum Gerät läuft die Verbindung über die Dose.
  - Akzeptanz (heutiger Fehler): Switch → PP vorne gezeichnet, Dose hinten. Der Switch-Port steht nicht mehr auf „Reserve“ oder „aus“. PoE wird gezählt, sobald ein Endgerät bekannt ist.
  - Prüfen: `netzTopologie.test.ts`, `switchPorts.test.ts`. · Dateien: `netzTopologie.ts`, `switchPorts.ts`, `patchDosen.ts`. · Scope: M
- [ ] Task 123: Prüfung sichtbar: `datenPruefung` erscheint in der Prüfung des Grundrisses und auf der Patchfeld-Seite. Dazu ein Eintrag in den Neuigkeiten.
  - Akzeptanz: Jeder Befund aus 1f erscheint mit Sprung zur Dose.
  - Prüfen: E2E. · Dateien: `catVerkabelung.ts`, `FloorplanOptionsPanel.tsx` (Prüfung), `PatchPanelSidebar.tsx`, `releaseNotes.ts`. · Scope: S

### Checkpoint R1 (Freigabe, Push)
- [ ] `npx vitest run`, `npx tsc -b`, `npm run i18n:check` grün
- [ ] Im Browser: altes Projekt mit Dosen öffnen, Nummern unverändert. Switch → PP vorne zeichnen, Switch-Port gilt als belegt.

*Schritt 2: Verknüpfen und Anzeigen*
- [ ] Task 124: Drei Kabel.
  - Eine Station mit Dose ergibt drei Kabel: A Patchkabel, B Verlegekabel mit Typ und Länge aus `cat-verkabelung`, C Patchkabel.
  - Beim Hinzufügen der Dose schreibt der Store die Overrides um.
  - Die Kabelzugliste führt B nur einmal, als Zeile der Dose mit dem Endgerät in der Bemerkung.
  - Akzeptanz: E001-A, E001-B, E001-C. B hat die gemessene Länge der Dose. Die Kabelzugliste hat keine doppelte Zeile.
  - Prüfen: `cableSchedule`-Tests, `kabelzugliste.test.ts`. · Dateien: `patchCircuits.ts`, `cableSchedule.ts`, `kabelzugliste.ts`, `store.ts`. · Scope: M
- [ ] Task 125: Schild an der Linie.
  - `OffsetEdge` zeichnet am Ende auf der Dosen-Seite „PP1.07 · 0.03-2“, ohne Dose die letzte Station. Den Raum zeigt der Tooltip.
  - Bei einem Stub-Paar steht das Schild am Stub des Endgeräts.
  - Projekt-Einstellung: aus / Nummer / Nummer und Raum.
  - Neue Projekte bekommen Ethernet gestrichelt (`signalLineStyles` im Standard-Projekt).
  - Das Schild kommt auch ins DXF.
  - Akzeptanz: Ein Schild pro Verbindung, keine Überdeckung mit der Kabel-ID (Abstand wie `sourceLabel`). Im PDF sichtbar.
  - Prüfen: Unit-Test für den Text, E2E. · Dateien: `OffsetEdge.tsx`, neu `src/linienWeg.ts` (Text), `store.ts`, `defaultSchematic.json`, `dxfExport/`. · Scope: M
- [ ] Task 126: Verknüpfen aus dem Schema. Im Kontextmenü der Linie gibt es „Über Dose …“ mit einer Liste der freien Dosen (Nummer, Raum, Dose; sortiert nach Raum). Die Wahl setzt die Station.
  - Akzeptanz: Eine Kamera in drei Klicks an Dose 0.03-2. Belegte Dosen fehlen in der Liste.
  - Prüfen: E2E. · Dateien: `EdgeContextMenu.tsx`, neu `DoseWahl.tsx`, `store.ts`. · Scope: S
- [ ] Task 127: Verknüpfen aus dem Grundriss.
  - In den Eigenschaften der Dose gibt es je Anschluss „Endgerät“: Ethernet-Linien, die noch über keine Dose laufen.
  - Hat die Dose kein Panel, wird zuerst auf ein gewähltes Panel gelegt.
  - Gespeichert wird dasselbe wie in Task 126.
  - Akzeptanz: Anfangen im Grundriss oder im Schema ergibt dieselben Daten (Test vergleicht beide Wege).
  - Prüfen: Store-Test, E2E. · Dateien: `FloorplanDatenField.tsx`, `store.ts`. · Scope: M
- [ ] Task 128: Listen, Export, MCP.
  - Patchfeld-Seite und Belegungsplan zeigen „Switch P3 → PP1.07 ← 0.03-2 → Kamera 2“.
  - In der Switch-Tabelle steht unter Gegenstelle „Kamera 2 · PP1.07 · 0.03-2“.
  - `netzwerk.export` bekommt `ueberPorts` dazu.
  - MCP: eine Verbindung über die Dosennummer legen und lesen.
  - Dazu Handbuch und Neuigkeiten.
  - Akzeptanz: `netzExport.test.ts` (Mikulla) bleibt grün, `ueberPatchfeld` ist unverändert.
  - Prüfen: Unit-Tests, `cd mcp-server && npm test`. · Dateien: `patchCircuits.ts`, `PatchPanelSidebar.tsx`, `patchPanelPdf.ts`, `switchPorts.ts`, `netzExport.ts`, `mcpBridge.ts`, `mcp-server/src/tools.ts`, `docs`, `releaseNotes.ts`. · Scope: M

### Checkpoint R2 (Freigabe, Push)
- [ ] Alle Tests und `npx tsc -b` grün
- [ ] Im Browser: sechs Doppeldosen auf ein Panel legen. Die Kamera aus dem Schema an eine Dose hängen, ein zweites Gerät aus dem Grundriss. Schild, Kabelliste, Switch-Tabelle und PDF prüfen.

*Schritt 3: Stromkreis-Fähnchen*
- [ ] Task 129: Daten und Berechnung.
  - Neues Feld `Port.stromkreis?: StromkreisRef`.
  - Neue Datei `src/stromkreisFahnen.ts`:
    - `istNetzEingang` (Signal power/L1–L3, Eingang, Stecker IEC/Schuko/powerCON/CEE 230 V, Bezeichnung ohne „DC“);
    - `fahnenFuer(nodes, edges, pages)` mit Ableitung: zuerst eigener Eintrag, dann Grundriss-Symbol (`deviceNodeId` + `stromkreis`), dann Steckdosenleiste oder Distro über die Strom-Kette wie in `powerReport`;
    - ein Befund, wenn eigener Eintrag und Ableitung voneinander abweichen.
  - Akzeptanz:
    - `istNetzEingang` gegen Vorlagen: IEC „AC Power“ ja, „12V DC In“ nein, powerCON ja, zwei Eingänge beide.
    - Das Fähnchen zeigt nach einer Neunummerierung im Verteiler den neuen Kennzeichen-Text.
    - Ein Gerät an einer Leiste auf -F1.3 zeigt „-F1.3“ als abgeleitet.
  - Prüfen: `stromkreisFahnen.test.ts`. · Dateien: `types.ts`, neu `stromkreisFahnen.ts`, `verteiler/verbraucher.ts` (nur lesen). · Scope: M
- [ ] Task 130: Anzeige.
  - In `DeviceNode` sitzt das Fähnchen neben der Port-Bezeichnung. Abgeleitete Werte sind blasser. Ein toter Verweis zeigt ein rotes „?“.
  - Tooltip: Verteiler, LS, Phase, Ziel, Herkunft.
  - Ein Schalter in der Ansicht blendet die Fähnchen aus. Im DXF steht ein Text am Port.
  - Akzeptanz: Die Fähnchen verändern die Gerätebreite nicht. Im PDF sichtbar.
  - Prüfen: E2E, DXF-Test. · Dateien: `DeviceNode.tsx`, `store.ts` (Schalter), `dxfExport/nodes.ts`, i18n. · Scope: M
- [ ] Task 131: Setzen.
  - Im Port-Kontextmenü „Stromkreis …“ mit derselben Auswahl wie `FloorplanStromkreisField`, inklusive „+ neuer LS“.
  - In den Geräte-Eigenschaften auch für die Mehrfachauswahl; der Kreis gilt dann für alle Netz-Eingänge.
  - Weichen eigener Eintrag und Ableitung ab, steht ein Hinweis in der Prüfung.
  - Akzeptanz: Fünf Geräte markieren, ein Kreis, fünf Fähnchen. Mit ⌘Z rückgängig.
  - Prüfen: Store-Test, E2E. · Dateien: `PortContextMenu.tsx`, Geräte-Eigenschaften, neu `StromkreisWahl.tsx` (aus `FloorplanStromkreisField` herausgelöst), `store.ts`. · Scope: M
- [ ] Task 132: MCP und Bericht.
  - MCP: Stromkreis am Port setzen und lesen (`set_port_circuit`, Feld in `get_device`).
  - `powerReport` bekommt eine Spalte „Stromkreis“.
  - Dazu Handbuch und Neuigkeiten.
  - Prüfen: `mcpBridge`-Test, `cd mcp-server && npm test`. · Dateien: `mcpBridge.ts`, `mcp/protocol.ts`, `mcp-server/src/tools.ts`, `powerReport.ts`, `docs`, `releaseNotes.ts`. · Scope: S

### Checkpoint R3 (Freigabe, Push)
- [ ] Alle Tests und `npx tsc -b` grün
- [ ] Im Browser: Fähnchen setzen, im Verteiler neu nummerieren, das Fähnchen folgt. Ableitung über Grundriss und Leiste prüfen. PDF.

*Schritt 4: Verteiler-Kürzel und Verbraucher*
- [ ] Task 133: Kürzel.
  - Neues Feld `VerteilerPage.kuerzel?` in den Verteiler-Eigenschaften.
  - Ein gemeinsames Format „UV1 -F1.3“, nur wenn das Projekt mehr als einen Verteiler hat. Es gilt für das Fähnchen, das Grundriss-Schild (Bildschirm und PDF) und `stromkreisName`.
  - Akzeptanz: Mit einem Verteiler ändert sich nichts. Mit zwei Verteilern zeigen alle drei Stellen dasselbe.
  - Prüfen: Unit-Test für das Format, `floorplanPdf`-Test. · Dateien: `types.ts`, `verteiler/verbraucher.ts`, `VerteilerProperties.tsx`, `FloorplanRenderer.tsx`, `floorplanPdf.ts`, `stromkreisFahnen.ts`. · Scope: S
- [ ] Task 134: Verbraucher aus dem Schema.
  - `verbraucherJeAbgang` zählt Geräte mit eigenem oder abgeleitetem Kreis mit, ohne Doppelzählung über das Grundriss-Symbol.
  - Das wirkt in `verbraucherText`, in der Spalte „Verbraucher“ der Stromkreisliste, in `verknuepfungsBefunde`, bei der Leistung für den Spannungsfall (`hinweisKontext`) und in `toteVerweise` (mit Ports).
  - Ein Klick auf ein Gerät springt ins Schema.
  - Akzeptanz: Ein Abgang mit 2 Steckdosen im Plan und einer Kamera im Schema ergibt „2 × Steckdose · Kamera 2“. Hängt die Kamera auch über ihr Symbol am Kreis, zählt sie einmal. ΔU nutzt `powerDrawW` der Kamera.
  - Prüfen: `verbraucher.test.ts`, `hinweise.test.ts`, `listen.test.ts`. · Dateien: `verteiler/verbraucher.ts`, `verteiler/hinweise.ts`, `verteiler/listen.ts`, `VerteilerProperties.tsx`, `FloorplanOptionsPanel.tsx`. · Scope: M
- [ ] Task 135: Abschluss: Handbuch-Kapitel „Grundriss, Schema und Verteiler verbinden“, Neuigkeiten, E2E über den ganzen Weg (Dose → Kamera → Stromkreis → Verteiler).
  - Prüfen: E2E. · Dateien: `docs`, `releaseNotes.ts`, `e2e/`. · Scope: S

### Checkpoint R4 (Freigabe, Push)
- [ ] Alle Tests, `npx tsc -b`, `npm run i18n:check` grün
- [ ] Im Browser mit zwei Verteilern: Kürzel überall gleich, Kamera unter „Verbraucher“, Sprung ins Schema

Risiken 15i:
| Risiko | Folge | Gegenmittel |
|---|---|---|
| Drehen der Seite (Task 120) ändert Kabel-IDs bestehender Projekte | Mittel | Migration dreht die Overrides mit; Test mit beschrifteter alter Linie |
| Overrides rutschen beim Hinzufügen der Dose auf das falsche Kabel | Hoch | Umschreiben nur in der Store-Aktion, je Fall ein Test (Task 124) |
| `face_netzplan` liest `ueberPatchfeld` | Hoch | Feld unverändert, neue Daten nur in `ueberPorts`; Mikulla-Test bleibt grün |
| Parallele Sitzung belegt v55 oder ändert `patchCircuits.ts` | Mittel | Vor Task 118 `git log` prüfen, nur eigene Hunks stagen |
| `istNetzEingang` verfehlt Vorlagen | Niedrig | Regel bestimmt nur das Angebot; ein gesetzter Kreis wird immer gezeigt |
