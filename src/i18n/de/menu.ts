/** German dictionary — menu surface. Keys are the English source strings. */
export const DE_MENU: Record<string, string> = {
  // ─── Menu bar titles (::menu keeps them apart from the verbs in common) ───
  "File::menu": "Datei",
  "Edit::menu": "Bearbeiten",
  "Insert::menu": "Einfügen",
  "View::menu": "Ansicht",
  "Export::menu": "Export",
  "Reports::menu": "Berichte",
  "Help::menu": "Hilfe",
  "Menu": "Menü",
  "Panels": "Panels",

  // ─── File menu ───────────────────────────────────────────────────
  "Save to Cloud": "In Cloud speichern",
  "Save to Cloud (Offline)": "In Cloud speichern (Offline)",
  "My Schematics...": "Meine Schaltpläne...",
  "Must be logged in": "Anmeldung erforderlich",
  "Save Device Archive": "Gerätearchiv speichern",
  "Import Device Archive...": "Gerätearchiv importieren...",
  "Import Cable Schedule...": "Kabelliste importieren...",

  // ─── Edit menu ───────────────────────────────────────────────────
  "Reset All Routes": "Alle Routen zurücksetzen",
  "Clear every manual route so the whole schematic re-auto-routes (undoable)":
    "Alle manuellen Routen löschen, damit der ganze Schaltplan neu automatisch geroutet wird (rückgängig machbar)",

  // ─── Insert menu ─────────────────────────────────────────────────
  "Add Rectangle": "Rechteck hinzufügen",
  "Add Ellipse": "Ellipse hinzufügen",
  "Add Circle": "Kreis hinzufügen",
  "Add Diamond": "Raute hinzufügen",
  "Add Triangle": "Dreieck hinzufügen",

  // ─── View menu ───────────────────────────────────────────────────
  "Print View": "Druckansicht",
  "Show Owned Gear": "Eigenen Bestand anzeigen",
  "Hide Unconnected Ports": "Unbelegte Ports ausblenden",
  "Minimap": "Minimap",
  "Auto-Route Edges": "Verbindungen automatisch routen",
  "Debug Edges": "Verbindungen debuggen",
  "View Options": "Ansichtsoptionen",
  "Signal Colors": "Signalfarben",

  // ─── Export menu ─────────────────────────────────────────────────
  "Export as PNG": "Als PNG exportieren",
  "Export as SVG": "Als SVG exportieren",
  "Export as DXF": "Als DXF exportieren",
  "Export as PDF": "Als PDF exportieren",
  "Export Rack PDF": "Rack-PDF exportieren",
  "Export Print Sheets": "Druckbögen exportieren",
  "Export Floorplans": "Grundrisse exportieren",
  "Title Block...": "Schriftfeld...",

  // ─── Reports menu ────────────────────────────────────────────────
  "Device List...": "Geräteliste...",
  "Cable Schedule...": "Kabelliste...",
  "Patch Panels...": "Patchfelder...",
  "Pack List...": "Packliste...",
  "Network Report...": "Netzwerkbericht...",
  "Power Report...": "Strombericht...",
  "Room Distances...": "Raumabstände...",

  // ─── Help menu ───────────────────────────────────────────────────
  "Documentation ↗": "Dokumentation ↗",
  "Device Database ↗": "Gerätedatenbank ↗",
  "Landing Page": "Startseite",
  "About FACESchematic": "Über FACESchematic",
  "Device Library ↗": "Gerätebibliothek ↗",
  "What's new…": "Neuigkeiten…",
  "What's new": "Neuigkeiten",
  "What's new since your last visit": "Neu seit deinem letzten Besuch",
  "You can find this again under Help → What's new.": "Du findest das jederzeit unter Hilfe → Neuigkeiten.",
  "Got it": "Verstanden",

  // ─── Title bar & toolbar ─────────────────────────────────────────
  "Offline — cloud sync paused": "Offline — Cloud-Sync pausiert",
  "Cloud saved: {when}": "In Cloud gespeichert: {when}",
  "Cloud-backed schematic": "Schaltplan liegt in der Cloud",
  "Saving to: {file}": "Speichert nach: {file}",
  "Offline": "Offline",
  "No internet connection. Editing works normally — save to your computer via File → Save.":
    "Keine Internetverbindung. Bearbeiten funktioniert normal — über Datei → Speichern auf dem Rechner sichern.",
  "Undo (Ctrl+Z)": "Rückgängig (Ctrl+Z)",
  "Redo (Ctrl+Shift+Z)": "Wiederherstellen (Ctrl+Shift+Z)",
  "Switch to light mode": "Zu hellem Modus wechseln",
  "Switch to dark mode": "Zu dunklem Modus wechseln",

  // ─── Align & distribute ──────────────────────────────────────────
  "Align": "Ausrichten",
  "Distribute": "Verteilen",
  "Align & Distribute": "Ausrichten & Verteilen",
  "Middle": "Mitte",
  "Horizontally": "Horizontal",
  "Vertically": "Vertikal",

  // ─── Save / open / import messages ───────────────────────────────
  "Saved": "Gespeichert",
  "Save failed": "Speichern fehlgeschlagen",
  "Cloud save failed": "Cloud-Speichern fehlgeschlagen",
  "Failed to save to cloud": "Speichern in der Cloud fehlgeschlagen",
  "FACESchematic files": "FACESchematic-Dateien",
  "Saved {mb} MB — the file carries the imported plans so they can be redrawn elsewhere.":
    "{mb} MB gespeichert — die Datei enthält die importierten Pläne, damit sie anderswo neu gezeichnet werden können.",
  "File is too large (max 10 MB). Please use a smaller schematic file.":
    "Datei ist zu groß (max. 10 MB). Bitte eine kleinere Schaltplandatei verwenden.",
  "Invalid schematic file.": "Ungültige Schaltplandatei.",
  "No custom device templates to export.": "Keine eigenen Gerätevorlagen zum Exportieren vorhanden.",
  "{n} added": "{n} hinzugefügt",
  "{n} updated": "{n} aktualisiert",
  "{n} already built in": "{n} bereits enthalten",
  "Imported device templates: {parts}.": "Gerätevorlagen importiert: {parts}.",
  "Nothing to import — the file matched your library exactly.":
    "Nichts zu importieren — die Datei stimmt genau mit der Bibliothek überein.",
  "Invalid device archive file.": "Ungültige Gerätearchiv-Datei.",
  "You're offline. Use File → Save to save a copy to your computer.":
    "Offline. Über Datei → Speichern eine Kopie auf dem Rechner ablegen.",
  "No rack pages to export. Create a rack page first via the page tabs.":
    "Keine Rack-Seiten zum Exportieren. Zuerst über die Seitenreiter eine Rack-Seite anlegen.",

  // ─── Page tabs ───────────────────────────────────────────────────
  "Rack Page {n}": "Rack-Seite {n}",
  "Add rack elevation page": "Rack-Ansichtsseite hinzufügen",
  "Add print sheet": "Druckbogen hinzufügen",
  "Add a page": "Seite hinzufügen",
  "Rack elevation": "Rack-Ansicht",
  "Racks with their devices, front and rear": "Racks mit ihren Geräten, vorn und hinten",
  "Floorplan": "Grundriss",
  "An architect's drawing with device symbols": "Architektenplan mit Gerätesymbolen",
  "Simulationsplan": "Simulationsplan",
  "Loudspeaker level map for “{name}”, top view and side section": "Pegelkarte der Lautsprecher für „{name}“, Draufsicht und Seitenschnitt",
  "Loudspeaker level map — open the floorplan it is for first": "Pegelkarte der Lautsprecher — zuerst den Grundriss öffnen, zu dem er gehören soll",
  "Distribution board": "Verteiler",
  "The circuit diagram of a sub-distribution": "Stromlaufplan einer Unterverteilung",
  "Print sheet": "Druckbogen",
  "A sheet laid out for printing": "Ein Blatt, zum Drucken zusammengestellt",
  "Patch bay": "Patchfeld",
  "The patch bay of the project — there is one": "Das Patchfeld des Projekts — es gibt genau eines",
  "Add floorplan page — an architect's drawing with device symbols":
    "Grundriss-Seite hinzufügen — eine Architektenzeichnung mit Gerätesymbolen",
  "Add patch bay page": "Patchfeld-Seite hinzufügen",
  "Double-click to rename, right-click for options":
    "Doppelklick zum Umbenennen, Rechtsklick für Optionen",
  'Delete print sheet "{name}"?': 'Druckbogen "{name}" löschen?',
  'Delete floorplan "{name}"? The underlay and every symbol on it are removed; devices stay on the schematic.':
    'Grundriss "{name}" löschen? Die Unterlage und alle Symbole darauf werden entfernt; die Geräte bleiben im Schaltplan.',
  'Delete patch bay page "{name}"? Panels and patch assignments are kept — only the tab is removed.':
    'Patchfeld-Seite "{name}" löschen? Panels und Patch-Zuordnungen bleiben erhalten — nur der Reiter wird entfernt.',
  'Delete rack page "{name}"? This will remove all racks and placements on this page.':
    'Rack-Seite "{name}" löschen? Alle Racks und Platzierungen auf dieser Seite werden entfernt.',

  // ─── About dialog ────────────────────────────────────────────────
  "AV signal flow diagram tool for broadcast, live production, and AV integration":
    "Werkzeug für AV-Signalflusspläne in Broadcast, Live-Produktion und AV-Integration",
  "{n}+ bundled device templates": "{n}+ mitgelieferte Gerätevorlagen",
  "2,000+ in the community library": "2.000+ in der Community-Bibliothek",
  "82 signal types": "82 Signalarten",
  "Website": "Website",
  "Docs": "Doku",
  "GitHub": "GitHub",
  "Device Database": "Gerätedatenbank",
  "Support": "Support",
  "Report a Bug": "Fehler melden",
  "Discord": "Discord",
  "Built with React, React Flow, and Zustand": "Gebaut mit React, React Flow und Zustand",
  "Force Update": "Update erzwingen",
  "Reloading…": "Wird neu geladen…",
  "Copied!": "Kopiert!",
  "Copy Debug Info": "Debug-Infos kopieren",
  "Unregister the service worker, clear app cache, and reload. Schematic data is preserved.":
    "Service Worker abmelden, App-Cache leeren und neu laden. Schaltplandaten bleiben erhalten.",
  "Force update: this unregisters the service worker and clears the app cache, then reloads. Your saved schematics (in browser storage) are NOT affected. Continue?":
    "Update erzwingen: Der Service Worker wird abgemeldet und der App-Cache geleert, danach wird neu geladen. Gespeicherte Schaltpläne (im Browser-Speicher) bleiben erhalten. Fortfahren?",

  // ─── Banners ─────────────────────────────────────────────────────
  "New version available.": "Neue Version verfügbar.",
  "Reload to pick up the latest fixes.": "Neu laden, um die neuesten Korrekturen zu übernehmen.",
  "Reload now": "Jetzt neu laden",
  "Beta:": "Beta:",
  "testing new features before they hit production. Your saved schematics are real — don't save anything you can't lose.":
    "Hier werden neue Funktionen getestet, bevor sie produktiv gehen. Gespeicherte Schaltpläne sind echt — nichts speichern, dessen Verlust wehtut.",
  "Dismiss": "Ausblenden",
  // ─── FACE: Zeichnungen in Odoo ─────────────────────────────────
  "Save to Odoo as…": "In Odoo speichern unter…",
  "Saved to Odoo": "In Odoo gespeichert",
  "Saved to Odoo: {project}": "In Odoo gespeichert: {project}",
  "Saving to Odoo failed.": "Speichern in Odoo fehlgeschlagen.",
  "Stored in Odoo on project {project}": "In Odoo gespeichert am Projekt {project}",
  "Project": "Projekt",
  "Project: {project}": "Projekt: {project}",
  "Project or customer, e.g. FACE/26/10/560": "Projekt oder Kunde, z. B. FACE/26/10/560",
  "Projects could not be loaded.": "Projekte ließen sich nicht laden.",
  "Loading projects…": "Projekte werden geladen…",
  "No project found.": "Kein Projekt gefunden.",
  "Choose a project.": "Ein Projekt auswählen.",
  "Drawing name": "Name der Zeichnung",
  "Enter a name for the drawing.": "Einen Namen für die Zeichnung eingeben.",
  "Open from Odoo…": "Aus Odoo öffnen…",
  "Drawings on {project}": "Zeichnungen an {project}",
  "Drawings could not be loaded.": "Zeichnungen ließen sich nicht laden.",
  "Loading drawings…": "Zeichnungen werden geladen…",
  "No drawings yet — save one here with “Save to Odoo as…”.":
    "Noch keine Zeichnungen — mit „In Odoo speichern unter…“ hier eine ablegen.",
  "Last saved by {name}, {when}": "Zuletzt gespeichert von {name}, {when}",
  "Last saved {when}": "Zuletzt gespeichert {when}",
  "Being edited by {name} since {time}": "In Bearbeitung von {name} seit {time}",
  "Opening failed.": "Öffnen fehlgeschlagen.",
  "Unsaved changes": "Ungespeicherte Änderungen",
  "“{name}” has changes that are not saved to Odoo yet. Open “{other}” anyway and discard them?":
    "„{name}“ hat Änderungen, die noch nicht in Odoo gespeichert sind. Trotzdem „{other}“ öffnen und die Änderungen verwerfen?",
  "Discard and open": "Verwerfen und öffnen",
  "Being edited by {name} since {time} — read only. Saving stores a new drawing.":
    "In Bearbeitung von {name} seit {time} — nur lesen. Speichern legt eine neue Zeichnung an.",
  "You are editing this drawing in another tab.": "Diese Zeichnung bearbeitest du gerade in einem anderen Tab.",
  "Edit here": "Hier bearbeiten",
  "Nobody is editing this drawing any more.": "Die Zeichnung bearbeitet niemand mehr.",
  "Also open: {names} (reading)": "Auch geöffnet von: {names} (liest mit)",
  "Saved in the meantime": "Inzwischen gespeichert",
  "{name} saved this drawing at {when}, after you opened it. Overwrite their version, or keep both by saving yours under a new name?":
    "{name} hat diese Zeichnung am {when} gespeichert, nachdem du sie geöffnet hast. Diesen Stand überschreiben, oder beide behalten und deinen unter neuem Namen speichern?",
  "Someone": "Jemand",
  "Overwrite anyway": "Trotzdem überschreiben",

  // ─── Upstream merge: device archive with custom types ──────
  "1 custom type": "1 eigener Typ",
  "{n} custom types": "{n} eigene Typen",
  "No custom device templates or custom types to export.": "Keine eigenen Gerätevorlagen oder eigenen Typen zum Exportieren vorhanden.",
  // ─── FACE: Netzwerk (SPEC-netzwerk-vlan.md) ──────
  "Network (VLANs)...": "Netzwerk (VLANs)…",
  "The drawing's VLAN table, JAP operation and routing": "VLAN-Tabelle der Zeichnung, JAP-Betrieb und Routing",
  "Project or quote": "Projekt oder Angebot",
  "Project, quote or customer, e.g. FACE/26/10/560": "Projekt, Angebot oder Kunde, z. B. FACE/26/10/560",
  "Quote": "Angebot",
  "Choose a project or quote.": "Projekt oder Angebot wählen.",
  "Quote: {project} — when the order is confirmed, Odoo moves the drawing to its project.": "Angebot: {project} – mit der Auftragsbestätigung hängt Odoo die Zeichnung an das Projekt.",
  "Stored in Odoo on quote {project}": "In Odoo am Angebot {project} gespeichert",
  "Quote {name}": "Angebot {name}",
};
