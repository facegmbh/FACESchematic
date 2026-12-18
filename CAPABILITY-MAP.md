# Capability Map: Odoo-Speicher und Cloud-Connector

Stand: 2026-10-19 · freigegeben von Jean-Luc Doijen · geändert 2026-11-10 (Claude über den Odoo-Connector statt eigenem Connector; Gerätedatenbank vorgemerkt) · geändert 2026-11-27 (Gerätedatenbank zentral für alle eigenen Geräte, neues Modul `device-template`) · geändert 2026-11-29 (Stromlaufplan für Verteiler, ersetzt stromlaufplan.de: sechs neue Module, freigegeben) · geändert 2026-11-30 (`verteiler-aufbau` gebaut; neue Module `zeichnung-versionen` und `zeichnung-mitlesen` freigegeben)

Ziel: Zeichnungen liegen zentral an Odoo-Projekten, jeder mit Projektzugriff kann sie
öffnen; Claude (claude.ai, Desktop, Handy, Jarvis) bearbeitet den offenen Schaltplan über den
FACE-Odoo-Connector, den alle schon verbunden haben. Ersetzt in diesem Punkt die Richtung „nur Zeichnung → Odoo“ aus
`ODOO_INTEGRATION_PLAN.md` (14.08.).

| Modul | Aufgabe | Hängt ab von |
|---|---|---|
| `backend-deploy` | Backend-Container, nginx-Weiterleitung, Geheimnis, Deploy-Workflow | — |
| `face-identity` | Anmeldung mit Odoo (E-Mail + API-Schlüssel), Browser-Sitzung, verschlüsselte Schlüssel | backend-deploy |
| `odoo-drawings` | Projekte und Zeichnungen in Odoo lesen/schreiben, Sperre, „Aus Odoo öffnen“ / „In Odoo speichern“ | face-identity |
| `cloud-bridge` | Tab ↔ Backend (Long-Polling), Weiterleitung der Werkzeugaufrufe, KI-Einstellung ohne Token | face-identity |
| ~~`claude-connector`~~ | entfällt (10.11.): kein zweiter Connector mit eigener Anmeldung | — |
| `odoo-mcp-schaltplan` | Schaltplan-Werkzeuge im Odoo-Connector (`face_mcp_server`, Repo `facegmbh/Odoo`), rufen das Backend mit Dienst-Token + Odoo-Nutzer | cloud-bridge, odoo-drawings |
| `odoo-device-library` | Alle eigenen Geräte zentral in Odoo (Modell `face.schematic.template`), Editor liest und schreibt dort, Hochladen der Browser-Vorlagen, optional verknüpft mit dem Odoo-Artikel (27.11.) — **Spec-Entwurf** | face-identity |
| `device-template` | Claude legt Gerätevorlagen über den Connector an, liest und bearbeitet sie, auch mit Last-, Melder- und Mikrofondaten (27.11.) — **Spec-Entwurf** | odoo-device-library, odoo-mcp-schaltplan |
| `schaltplan-layout` | Claude gliedert örtlich (Orte → Racks), prüft Überlappungen und Leitungsführung, ordnet, verlegt neu und sieht das Ergebnis als Bild (21.11.) | cloud-bridge |
| `schaltplan-leitungen` | Keine Linien außerhalb der Zeichnung und über Text: Port-Seiten wählen, Ortsnamen/Notizen als Hindernisse, Ränder und Abstände, eigene Stützpunkte (21.11.) | schaltplan-layout |
| `schaltplan-rahmen` | Keine Linien auf Rahmen oder durch fremde Orte/Bereiche (Router, für alle Zeichnungen), Geräte leicht verschieben für gerade Leitungen (22.11.) | schaltplan-leitungen |
| `plansymbole-elektro` | Symbole der Elektro- und Fernmeldeinstallation (EN 60617-11) im Grundriss: 211 Symbole aus der QElectroTech-Bibliothek in SVG umgewandelt (CC-BY), neben BHE im Dialog „Plansymbol“, automatisch für Steckdose, Schalter, Leuchte & Co., ohne Anmeldung und offline, über den Connector mit `search_plan_symbols` (29.11.) — **gebaut, Freigabe offen (Checkpoint L)** | — |
| `stromlaufplan-symbole` | 34 Rollen, 60 Schaltzeichen allpolig und einpolig mit Anschlusspunkten und Pol-Zuordnung, als erzeugtes Modul für Bildschirm und Vektor-PDF; Schaltgeräte als eigene Zeichnungen im Stil von DIN 18015-1, Spulen/Kontakte aus QElectroTech (29.11.) — **gebaut, Freigabe mit Checkpoint M** | — |
| `verteilerplan` | Seitenart „Verteiler“: Verteilerdokumentation aus Daten (Einspeisung → Vorsicherung → FI → LS → Schütz/Aktor/Schalter → Abgang mit Klemmleiste und Leitung), Kennzeichen nach EN 81346 hierarchisch, REG-Geräte mit echtem Klemmenbild (auch aus Hersteller-DXF wie MDT), KNX-Linien, allpolig/einpolig, Blätter A4/A3 mit Querverweisen, Deckblatt und Schriftfeld, Hand-Änderungen im Plan, Notizen, Klärpunkte, Vektor-PDF, Handbuch; ersetzt stromlaufplan.de (29.11.) — **gebaut (Tasks 57–64), Freigabe offen (Checkpoint M)** | stromlaufplan-symbole, odoo-device-library |
| `verteiler-aufbau` | Aufbauplan der Hutschienen aus denselben Daten: Gehäuse und Reihen (TE), Geräte in Plan-Reihenfolge mit Breite aus Element, Vorlage oder TE-Tabelle, Ziehen in andere Reihe; Klemmen aus den Abgängen (Weidmüller AITB, N-Sammelschiene je N-Potential, Reserve, Zubehör, Wahl von Hand) mit CAD-Draufsicht in echter Breite und gemessener Schienenlage; Aufbaublätter und Stückliste mit Odoo-Artikel im PDF; Handbuch (`SPEC-verteiler-aufbau.md`) — **gebaut (Tasks 67–72), Freigabe offen (Checkpoint N)** | verteilerplan |
| `verteiler-listen` | Tabellenblätter aus den Verteilerdaten: Stromkreisliste (Sicherungslegende), Klemmenplan, Kabelplan, KNX-Belegungsplan, mit Verweis Blatt.Spalte; im PDF hinter dem Plan, Stromkreisliste auch als CSV (13.12.) — **Spec-Entwurf** | verteilerplan |
| `verteiler-grundriss` | Steckdose/Leuchte im Grundriss trägt ihren Stromkreis, beide Seiten zeigen dasselbe; Zuweisen einzeln und in Mengen, Stromkreis hervorheben (13.12.) — **Spec-Entwurf** | verteilerplan |
| `grundriss-kabel` | Kabel im Grundriss zeichnen, mit Bezug zum Abgang im Stromlaufplan oder zur Verbindung im Schema; Länge aus Strecke, Maßstab und Höhen, zurück in Stromlaufplan und Kabelliste (13.12.) — **Spec-Entwurf** | verteiler-grundriss |
| `verteiler-hinweise` | Hinweise in der Prüfung des Verteilers: Spannungsfall, Querschnitt zum Schutzorgan, FI-Belastung, Stromkreis ohne Verbraucher, Reserve (13.12.) — **Spec-Entwurf** | grundriss-kabel |
| `cat-verkabelung` | Datenverkabelung planen: Datendosen im Grundriss auf Patchpanel-Ports legen, Nummern und Beschriftung, Belegungsplan je Panel, Längenprüfung 90 m, Kabel in Grundriss und Kabelzugliste (13.12.) — **Spec-Entwurf** | grundriss-kabel |
| `plansymbole-je-symbol` | Jedes Plansymbol trägt sein eigenes Zeichen, die Ebene ist der Behälter (Ebene „Elektro“ mit Steckdose, Schalter, Leuchte); Normzeichen aus BHE und EN 60617 nicht gestaltbar außer „Weißer Hintergrund“; Legende je Zeichen; Einordnung nach Zeichen statt Ebenenname; ⟲/⟳ 90° (`SPEC-plansymbole-je-symbol.md`, freigegeben 15.12.) — **geplant (Tasks 136–141, vor Task 121)** | plansymbole-elektro |
| `elektro-schema-verbindung` | Ganzer Netzwerk-Weg Switch → Patchpanel → Dose → Gerät als eine Linie mit Stationen (Switch vorne, Dose hinten), Schild an der Linie, drei Kabel; Stromkreis-Fähnchen am 230-V-Eingang der Geräte, Verteiler-Kürzel, Geräte unter den Verbrauchern im Verteiler (`SPEC-elektro-schema-verbindung.md`, freigegeben 14.12.) — **geplant (Tasks 118–135)** | cat-verkabelung, verteiler-grundriss |
| `knx-gruppenadressen` | Gruppenadressen aus Aktorkanälen und Grundriss-Symbolen, Export für ETS — **vorgemerkt** | verteiler-grundriss |
| `stromlaufplan-import` | Bestehende Projekte von stromlaufplan.de über deren offizielle API (`export/json`) übernehmen — **vorgemerkt** | verteilerplan |
| `verteiler-pruefung` | Verteiler ↔ Anlage und Prüfprotokoll (Benning-Prüfgeräte) in „FACE Wartung“ — **vorgemerkt, später** | verteilerplan |
| `verteiler-mcp` | Claude liest und baut Verteiler über MCP, lokal und über den Odoo-Connector: Seite, Einspeisung, Elemente mit Unter-Elementen, Abgänge mit freien Klemmen, Aktorkanäle, KNX-Linien, Gehäuse; ändern, umhängen, entfernen, leeren; Playbook „verteiler“ (`SPEC-verteiler-mcp.md`, 18.12.) — **gebaut (Tasks 142–146), Freigabe offen (Checkpoint V)** | verteilerplan, verteiler-aufbau, cloud-bridge |
| `zeichnung-versionen` | Versionen einer Odoo-Zeichnung: Punkte beim Speichern, vor großen Aktionen und vor Änderungen durch Claude, Liste, Wiederherstellen (⌘Z-fähig), benannte Versionen, Ausdünnen (24 h / Tag / Woche); große Inhalte wie die Planunterlage je Inhalt nur einmal abgelegt (`SPEC-zeichnung-versionen.md`, 30.11.) — **gebaut** (01.12., Tasks 73–80 lokal; Abnahme und Push an Checkpoint O offen) | odoo-drawings |
| `zeichnung-mitlesen` | Stufe 2: Lesende sehen die ungespeicherten Änderungen des Bearbeiters nach wenigen Sekunden (Long-Polling, Live-Stand nur im Arbeitsspeicher des Backends, Unterlage per Kennung); eigene Änderung pausiert das Mitlesen (30.11.) — **vorgemerkt, Spec folgt** | odoo-drawings, zeichnung-versionen |
| `schaltplan-lebenszyklus` | Zeichnung durch Kalkulation → Angebot → Auftrag → Montage/Abnahme → Wartung: Abgleich Zeichnung ↔ Positionen, Seriennummern/Asset-IDs, Verknüpfung mit der Anlage (`face.installation`) — **vorgemerkt, Spec folgt** | odoo-mcp-schaltplan, odoo-device-library |

Reihenfolge: backend-deploy + face-identity → odoo-drawings, cloud-bridge → odoo-mcp-schaltplan → schaltplan-layout → schaltplan-leitungen → schaltplan-rahmen → odoo-device-library → device-template → plansymbole-elektro → stromlaufplan-symbole → verteilerplan → (verteiler-aufbau, verteiler-grundriss, stromlaufplan-import, verteiler-pruefung) → schaltplan-lebenszyklus; zeichnung-versionen → zeichnung-mitlesen (30.11., vor allem anderen Offenen)

## Übergreifende Entscheidungen

- Backend erweitert das Paket `mcp-server/` (zweiter Einstiegspunkt), damit die
  Werkzeugliste und die Playbooks nur einmal existieren.
- Es gelten die Odoo-Rechte des angemeldeten Nutzers; das Backend vergibt keine eigenen.
  Ausnahme ab 01.12.: Wer ein Projekt lesen darf, darf dort Zeichnungen speichern. Das prüft
  das Odoo-Modul `face_schematic_library`, nicht das Backend (Nachtrag in `SPEC-odoo-drawings.md`).
- ~~Speichern überschreibt den Anhang — keine Versionshistorie.~~ Abgelöst 30.11.: Versionen liegen als Anhänge an der Zeichnung in Odoo (`zeichnung-versionen`); die Zeichnung selbst bleibt vollständig.
- Das Backend legt Zeichnungen nicht auf seiner Platte ab. Ausnahme ab `zeichnung-mitlesen`: der Live-Stand einer gesperrten Zeichnung im Arbeitsspeicher, solange die Sperre hält.
- Fremde Sperre: man wartet, oder speichert unter neuem Namen. Niemand übernimmt die
  Sperre eines anderen.
- Datei speichern und Browser-Sicherung bleiben; Odoo kommt dazu, kein Auto-Speichern nach Odoo.
- Claude arbeitet im offenen Tab. Bearbeiten ohne Tab ist nicht Teil dieses Vorhabens.
- Jedes Modul geht erst nach Freigabe auf `master` (= live auf face-docker1).

Spezifikationen: `SPEC-<modul>.md` neben dieser Datei.
