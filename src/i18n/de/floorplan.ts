/** German dictionary — floorplan surface. Keys are the English source strings. */
export const DE_FLOORPLAN: Record<string, string> = {
  // Right-click menu on a plan symbol (FloorplanSymbolContextMenu).
  "90° clockwise": "90° im Uhrzeigersinn",
  "90° counter-clockwise": "90° gegen den Uhrzeigersinn",
  "Upright again": "Wieder aufrecht",
  "Move to group": "In Gruppe verschieben",
  "this group": "diese Gruppe",
  "Hide “{group}”": "„{group}“ ausblenden",
  "Takes this group off the sheet, the export and the legend. It stays in the project — switch it back on in the panel on the right.":
    "Nimmt diese Gruppe vom Blatt, aus dem Export und aus der Legende. Sie bleibt im Projekt — im rechten Panel wieder einschalten.",
  "Hide every other group": "Alle anderen Gruppen ausblenden",
  "Leaves only this group on the sheet — one export per trade from the same drawing.":
    "Lässt nur diese Gruppe auf dem Blatt — ein Export je Gewerk aus derselben Zeichnung.",
  "Show the 1 hidden group": "Die eine ausgeblendete Gruppe einblenden",
  "Show all {n} hidden groups": "Alle {n} ausgeblendeten Gruppen einblenden",
  "Remove {n} symbols from the plan": "{n} Symbole aus dem Plan entfernen",
  "{n} symbols": "{n} Symbole",
  // Legend line table — the same four headings are drawn on screen and in the PDF.
  "LINES / AMPLIFIER CHANNELS": "LINIEN / ENDSTUFENKANÄLE",
  // ─── Toolbar: plan type, paper, scale ──────────────────────────
  "Paper": "Papier",
  "Loudspeaker plans number symbols per amplifier line (4.1, 4.2 …) and carry the Beschallungsplan presets":
    "Beschallungspläne nummerieren die Symbole je Endstufenlinie (4.1, 4.2 …) und bringen die Voreinstellungen des Beschallungsplans mit",
  "Drawing scale — 1:50 means 1 mm on paper is 50 mm on site":
    "Zeichnungsmaßstab — 1:50 heißt: 1 mm auf dem Papier sind 50 mm vor Ort",
  "Custom scale denominator": "Eigener Maßstabsnenner",
  "Drawing scale": "Zeichnungsmaßstab",

  // ─── Toolbar: underlay ─────────────────────────────────────────
  "Import an architect's drawing (PDF or image) as the underlay":
    "Eine Architektenzeichnung (PDF oder Bild) als Planhintergrund importieren",
  "Importing…": "Wird importiert…",
  "Import Plan…": "Plan importieren…",
  "Replace Plan…": "Plan ersetzen…",
  "How finely the PDF is rasterized, in dots per inch of the real sheet. Higher keeps room labels and dimension text readable when zoomed, at the cost of project size. Above roughly 300 dpi an A1 plan outgrows the browser autosave, so save the project to a file. The value shown is what was actually achieved — a big sheet caps it.":
    "Wie fein das PDF gerastert wird, in Punkten pro Zoll des realen Blatts. Höhere Werte halten Raumbeschriftungen und Maßtexte beim Zoomen lesbar, kosten aber Projektgröße. Ab etwa 300 dpi sprengt ein A1-Plan die automatische Browser-Sicherung — dann das Projekt in eine Datei speichern. Angezeigt wird der tatsächlich erreichte Wert; ein großes Blatt deckelt ihn.",
  "QUALITY": "QUALITÄT",
  "Layers of the source PDF — pick what gets drawn into the plan":
    "Ebenen des Quell-PDFs — auswählen, was in den Plan gezeichnet wird",
  "PDF layers": "PDF-Ebenen",
  "DXF layers": "DXF-Ebenen",
  "Layers of the drawing — pick what is drawn on the plan": "Ebenen der Zeichnung — wählen, was auf dem Plan erscheint",
  "Ticking redraws the plan from the DXF. Its position and scale stay as they are.":
    "Ein Haken zeichnet den Plan neu aus der DXF. Lage und Maßstab bleiben, wie sie sind.",
  "Re-import the plan to change this — its source file isn't available any more.":
    "Den Plan neu importieren, um das zu ändern — seine Quelldatei ist nicht mehr verfügbar.",
  "UNIT": "EINHEIT",
  "inch": "Zoll",
  "feet": "Fuß",
  "(assumed)": "(angenommen)",
  "Unit the drawing is measured in. It sets the plan's size on the sheet — no calibration needed.":
    "Einheit, in der die Zeichnung gemessen ist. Sie bestimmt die Größe des Plans auf dem Blatt — Kalibrieren ist nicht nötig.",
  "The drawing does not say what it is measured in, so millimetres were assumed. If the plan is the wrong size, it is in another unit.":
    "Die Zeichnung sagt nicht, worin sie gemessen ist, deshalb wurden Millimeter angenommen. Hat der Plan die falsche Größe, ist er in einer anderen Einheit.",
  "Ticking redraws the plan from the PDF, so the source file has to still be open in this session. The placement and the calibration stay as they are.":
    "Ein Häkchen zeichnet den Plan neu aus dem PDF — die Quelldatei muss in dieser Sitzung noch geöffnet sein. Platzierung und Kalibrierung bleiben erhalten.",
  "Underlay opacity": "Deckkraft des Planhintergrunds",
  "OPACITY": "DECKKRAFT",
  "Underlay is locked — click to unlock": "Planhintergrund ist gesperrt — zum Entsperren klicken",
  "Lock the underlay so it can't be dragged while placing symbols":
    "Den Planhintergrund sperren, damit er beim Setzen von Symbolen nicht verrutscht",
  "Locked": "Gesperrt",
  "Unlocked": "Entsperrt",
  "Lay the plan over the whole sheet again (edge to edge, aspect kept)":
    "Den Plan wieder über das ganze Blatt legen (randlos, Seitenverhältnis bleibt)",
  "Fill Sheet": "Blatt füllen",
  "Click two points a known distance apart, then enter that distance":
    "Zwei Punkte mit bekanntem Abstand anklicken, dann diesen Abstand eintragen",
  "Calibrate": "Kalibrieren",
  "Measure": "Messen",
  "Draw dimension": "Maß einzeichnen",
  "Keep this measurement on the plan as a dimension line. Select it with the Select tool and press Delete to remove it.":
    "Diese Messung als Maßlinie in den Plan einzeichnen. Zum Entfernen mit „Auswählen“ anklicken und Entf drücken.",
  "Click two points on the plan to read the distance between them at the plan's scale":
    "Zwei Punkte im Plan anklicken — der Abstand wird im Maßstab des Plans angezeigt",
  "Click the first point to measure from.": "Ersten Messpunkt anklicken.",
  "Click the second point.": "Zweiten Messpunkt anklicken.",
  "Catches walls and dimensions — hold Alt to place freely.": "Rastet an Wänden und Maßen ein — mit Alt frei setzen.",
  "{dx} across, {dy} up — at {scale}": "{dx} waagerecht, {dy} senkrecht — bei {scale}",
  "Plan imported at {scale}, as the plan states — the sheet now has the plan's format. Check a known dimension with the measuring tool.":
    "Plan mit {scale} importiert, wie auf dem Plan angegeben — das Blatt hat jetzt das Format des Plans. Ein bekanntes Maß mit dem Messwerkzeug gegenprüfen.",
  "Plan imported — it states several scales ({scales}). Pick the floor plan's one in the toolbar.":
    "Plan importiert — er nennt mehrere Maßstäbe ({scales}). Den des Grundrisses oben in der Leiste wählen.",
  "Plan imported — the sheet now has the plan's format. No scale was found on it: set it in the toolbar, or calibrate against a known dimension.":
    "Plan importiert — das Blatt hat jetzt das Format des Plans. Ein Maßstab steht nicht darauf: oben in der Leiste einstellen oder an einem bekannten Maß kalibrieren.",
  "Real-world size of one pixel of the imported drawing":
    "Reale Größe eines Pixels der importierten Zeichnung",
  "not calibrated": "nicht kalibriert",
  "Remove the underlay? Symbols stay where they are.":
    "Planhintergrund entfernen? Die Symbole bleiben, wo sie sind.",

  // ─── Toolbar: symbol size, sheet, export ───────────────────────
  "Symbol diameter on paper (mm)": "Symboldurchmesser auf dem Papier (mm)",
  "SYMBOL": "SYMBOL",
  "Height of the number next to a symbol on paper (mm)":
    "Höhe der Nummer neben einem Symbol auf dem Papier (mm)",
  "LABEL": "BESCHRIFTUNG",
  "Export PDF": "PDF exportieren",

  // ─── Toolbar: import toasts ────────────────────────────────────
  "The plan is too large to keep in the browser (over {mb} MB). Changing its page, layers or resolution will need a re-import after a reload.":
    "Der Plan ist zu groß, um im Browser gehalten zu werden (über {mb} MB). Seite, Ebenen oder Auflösung zu ändern verlangt nach einem Neuladen einen erneuten Import.",
  "Rasterized at {actual} dpi — {wanted} dpi would need a bigger image than the browser can build for this sheet size.":
    "Mit {actual} dpi gerastert — {wanted} dpi bräuchten ein größeres Bild, als der Browser für dieses Blattformat bauen kann.",
  "The plan is {mb} MB — autosave to browser storage may fail. Save the project to a file.":
    "Der Plan hat {mb} MB — die automatische Sicherung im Browser kann fehlschlagen. Das Projekt in eine Datei speichern.",
  "Plan imported — calibrate it against a known dimension next.":
    "Plan importiert — als Nächstes an einem bekannten Maß kalibrieren.",
  "Could not import that file.": "Diese Datei ließ sich nicht importieren.",

  // ─── Sidebar (left): what is on the plan ───────────────────────
  "Plan": "Plan",
  "Collapse": "Einklappen",
  "Show what is on the plan and the devices to place":
    "Anzeigen, was auf dem Plan liegt und welche Geräte noch zu setzen sind",
  "Search plan and devices…": "Plan und Geräte durchsuchen…",
  "On the plan ({n})": "Auf dem Plan ({n})",
  "No symbol matches the search.": "Kein Symbol passt zur Suche.",
  "group switched off": "Gruppe ausgeschaltet",
  "Its group is switched off — not on the sheet, not in the export":
    "Seine Gruppe ist ausgeschaltet — weder auf dem Blatt noch im Export",
  "hidden": "ausgeblendet",
  "filled": "gefüllt",
  "Fill colour": "Füllfarbe",
  "Fill the symbol inside its outline. The library symbols are line drawings, so the inside is found from the drawing; a symbol without a closed outline stays empty.":
    "Das Symbol innerhalb seines Umrisses füllen. Die Bibliothekssymbole sind Strichzeichnungen, die Innenfläche wird deshalb aus der Zeichnung ermittelt; ein Symbol ohne geschlossenen Umriss bleibt leer.",
  "Mounting note under this row in the legend": "Montagehinweis unter dieser Zeile in der Legende",
  // Spotlight on one device's coverage area, picked by its symbol in the plan list.
  "Only the area of {labels}": "Nur der Erfassungsbereich von {labels}",
  "Show every coverage area again (Esc)": "Alle Erfassungsbereiche wieder zeigen (Esc)",
  "Showing only this area — click to show all again":
    "Nur dieser Bereich ist an — klicken, um wieder alle zu zeigen",
  "Show only this device's coverage area (Shift adds another)":
    "Nur den Erfassungsbereich dieses Geräts zeigen (Shift nimmt einen weiteren dazu)",
  "Devices — drag onto the plan": "Geräte — auf den Plan ziehen",
  "No devices on the schematic yet.": "Noch keine Geräte im Schaltplan.",
  "Already on this plan as {label} — drag to place a second symbol":
    "Schon auf diesem Plan als {label} — ziehen, um ein zweites Symbol zu setzen",

  // ─── Sheet: tools, calibration, empty state ────────────────────
  "Select and move (Esc)": "Auswählen und verschieben (Esc)",
  "Click the plan to drop symbols of the active group":
    "In den Plan klicken, um Symbole der aktiven Gruppe zu setzen",
  "Place": "Setzen",
  "Click the plan to add a text note (installation hint, remark)":
    "In den Plan klicken, um einen Texthinweis zu setzen (Montagehinweis, Bemerkung)",
  "Drag a white cover over part of the architect's plan to take it out (legend, notes, title block)":
    "Eine weiße Abdeckung über einen Teil des Architektenplans ziehen, um ihn verschwinden zu lassen (Legende, Hinweise, Schriftfeld)",
  "Erase": "Abdecken",
  "Fit": "Einpassen",
  "Add a symbol group first — it defines the color and legend row.":
    "Zuerst eine Symbolgruppe anlegen — sie bestimmt Farbe und Legendenzeile.",
  "Enter the real distance in metres.": "Den realen Abstand in Metern eintragen.",
  "The plan is locked, so it stayed where it is — the page's scale is now {scale}.":
    "Der Plan ist gesperrt und ist deshalb geblieben, wo er ist — die Seite steht jetzt im {scale}.",
  "Plan calibrated at {scale}.": "Plan auf {scale} kalibriert.",
  "Could not calibrate from those two points.": "Aus diesen beiden Punkten ließ sich nicht kalibrieren.",
  "Click the first end of a known dimension on the plan.":
    "Das erste Ende eines bekannten Maßes im Plan anklicken.",
  "Click the other end.": "Das andere Ende anklicken.",
  "That distance is": "Dieser Abstand beträgt",
  "Floorplan underlay": "Planhintergrund des Grundrisses",
  "Resize the underlay (aspect locked)": "Planhintergrund skalieren (Seitenverhältnis fest)",
  "Cover — hides the underlay beneath it. Drag to move, corner to resize, Delete to remove.":
    "Abdeckung — verdeckt den Planhintergrund darunter. Ziehen zum Verschieben, Ecke zum Skalieren, Entf zum Entfernen.",
  "Resize the legend box": "Breite des Legendenkastens ändern",
  "Stretch the legend box downwards (to cover what lies beneath)":
    "Den Legendenkasten nach unten ziehen (um zu verdecken, was darunter liegt)",
  "Change the note's wrap width": "Umbruchbreite des Hinweises ändern",
  "Resize the drawing block": "Breite des Schriftfelds ändern",
  "Stretch the drawing block downwards (the title band grows)":
    "Das Schriftfeld nach unten ziehen (das Titelband wächst mit)",
  "Import the architect's drawing from the toolbar, then drag devices onto it.":
    "Die Architektenzeichnung über die Werkzeugleiste importieren, dann Geräte darauf ziehen.",

  // ─── Legend on the sheet ───────────────────────────────────────
  "Amplifier · channel": "Endstufe · Kanal",
  "Load": "Last",

  // ─── Options panel (right): frame ──────────────────────────────
  "Plan options": "Planoptionen",
  "Plan options — lines, legend, drawing block, notes":
    "Planoptionen — Linien, Legende, Schriftfeld, Hinweise",

  // ─── Selected symbol ───────────────────────────────────────────
  "Selected symbol": "Ausgewähltes Symbol",
  "{n} symbols selected": "{n} Symbole ausgewählt",
  "no device linked": "kein Gerät verknüpft",
  "Number": "Nummer",
  "The number printed next to the symbol": "Die Nummer, die neben dem Symbol gedruckt wird",
  "The group decides how the symbol is drawn and which legend row it belongs to. Moving it here changes the symbol.":
    "Die Gruppe bestimmt, wie das Symbol gezeichnet wird und zu welcher Legendenzeile es gehört. Ein Wechsel hier ändert das Symbol.",
  "— mixed —": "— gemischt —",
  "(unnamed)": "(ohne Namen)",
  "Amplifier line this speaker hangs on. Renumbering happens from the Lines section.":
    "Endstufenlinie, an der dieser Lautsprecher hängt. Neu nummeriert wird im Abschnitt Linien.",
  "e.g. 4": "z. B. 4",
  "Turn": "Drehen",
  "Turn the symbol; the number beside it stays upright.":
    "Das Symbol drehen; die Nummer daneben bleibt aufrecht.",
  "Turn {deg}° counter-clockwise (Shift+R)": "{deg}° gegen den Uhrzeigersinn drehen (Shift+R)",
  "Turn {deg}° clockwise (R)": "{deg}° im Uhrzeigersinn drehen (R)",
  "Turn step": "Drehschritt",
  "R turns clockwise by this step, Shift+R counter-clockwise, Alt+R by 1°. Arrow keys move the selection by 1 mm, with Shift by 10 mm.":
    "R dreht um diesen Schritt im Uhrzeigersinn, Shift+R dagegen, Alt+R um 1°. Die Pfeiltasten verschieben die Auswahl um 1 mm, mit Shift um 10 mm.",
  "Symbol rotation in degrees clockwise": "Symboldrehung in Grad im Uhrzeigersinn",
  "Put the number {dir} of the symbol": "Die Nummer {dir} vom Symbol setzen",
  "Number rotation in degrees (clockwise)": "Drehung der Nummer in Grad (im Uhrzeigersinn)",
  "Reset the turn and the number placement": "Drehung und Platzierung der Nummer zurücksetzen",
  "Apply to": "Übernehmen für",
  "Copy this turn and number placement to every symbol on line {line}":
    "Diese Drehung und Nummernplatzierung auf jedes Symbol der Linie {line} übertragen",
  "line": "Linie",
  "Copy this turn and number placement to every symbol of the group":
    "Diese Drehung und Nummernplatzierung auf jedes Symbol der Gruppe übertragen",
  "group": "Gruppe",
  "Note for this symbol (appears in the plan schedule)":
    "Hinweis zu diesem Symbol (erscheint in der Planliste)",
  "Its layer is switched off.": "Seine Ebene ist ausgeschaltet.",
  "Draw this group again": "Diese Gruppe wieder zeichnen",
  "Open this group below to change the shape, the color or the uploaded picture — that applies to every symbol of the group":
    "Diese Gruppe unten öffnen, um Form, Farbe oder das hochgeladene Bild zu ändern — das gilt für jedes Symbol der Gruppe",
  "Edit symbol…": "Symbol bearbeiten…",
  "Remove from the plan": "Vom Plan entfernen",

  // ─── Symbol groups ─────────────────────────────────────────────
  "Symbol Groups": "Symbolgruppen",
  "Add a symbol group": "Eine Symbolgruppe hinzufügen",
  "A group is one legend row — a color, a shape and the model it stands for. Add one, then drag devices onto the plan.":
    "Eine Gruppe ist eine Legendenzeile — eine Farbe, eine Form und das Modell, für das sie steht. Eine anlegen, dann Geräte auf den Plan ziehen.",
  "Make this the active group for placing symbols":
    "Diese Gruppe zur aktiven Gruppe für das Setzen von Symbolen machen",
  "Symbols on this plan": "Symbole auf diesem Plan",
  "Switched off — click to draw it again": "Ausgeschaltet — klicken, um sie wieder zu zeichnen",
  "On the sheet — click to switch this layer off":
    "Auf dem Blatt — klicken, um diese Ebene auszuschalten",
  "Edit group": "Gruppe bearbeiten",
  "Legend title, e.g. Ceiling speakers": "Legendentitel, z. B. Deckenlautsprecher",
  "Model | cable spec": "Modell | Kabeltyp",
  "Symbol color": "Symbolfarbe",
  "Symbol shape — abstract or a top-view pictogram":
    "Symbolform — abstrakt oder Piktogramm in der Draufsicht",
  "An uploaded symbol carries no glyph — the picture is the symbol":
    "Ein hochgeladenes Symbol trägt kein Zeichen — das Bild ist das Symbol",
  "Up to two characters drawn inside the symbol": "Bis zu zwei Zeichen im Symbol",
  "Outline": "Kontur",
  "Outline color around the symbol body": "Konturfarbe um den Symbolkörper",
  "Outline thickness on paper in mm. 0 draws no outline.":
    "Konturstärke auf dem Papier in mm. 0 zeichnet keine Kontur.",
  "Back to the default outline": "Zurück zur Standardkontur",
  "Upload your own symbol (PNG, JPG, WebP or SVG). It replaces the shape, the color and the glyph, and prints on the plan and in the legend.":
    "Ein eigenes Symbol hochladen (PNG, JPG, WebP oder SVG). Es ersetzt Form, Farbe und Zeichen und wird im Plan und in der Legende gedruckt.",
  "Upload symbol…": "Symbol hochladen…",
  "Replace symbol…": "Symbol ersetzen…",
  "Back to the drawn shape": "Zurück zur gezeichneten Form",
  "Direction new symbols of this group start at, in degrees clockwise. Turn a placed symbol with the Symbol control on the sheet.":
    "Ausrichtung, mit der neue Symbole dieser Gruppe starten, in Grad im Uhrzeigersinn. Ein gesetztes Symbol wird über die Symbolangaben auf dem Blatt gedreht.",
  "No. prefix": "Nummernpräfix",
  "Seed for auto-numbering, e.g. “SB.” or “4.1”":
    "Startwert der automatischen Nummerierung, z. B. „SB.“ oder „4.1“",
  "Upload a product shot (stored in the project, always printed)":
    "Ein Produktbild hochladen (im Projekt gespeichert, wird immer gedruckt)",
  "Upload image…": "Bild hochladen…",
  "Replace image": "Bild ersetzen",
  "Use the device template's image": "Das Bild der Gerätevorlage verwenden",
  "Template image": "Vorlagenbild",
  "Remove image": "Bild entfernen",
  "Image URL (template today, Odoo product later)": "Bild-URL (heute Vorlage, später Odoo-Produkt)",
  "A remote image reference. Shown on screen; the PDF embeds it when the host allows — an uploaded image always wins.":
    "Ein Verweis auf ein externes Bild. Am Bildschirm sichtbar; das PDF bettet es ein, wenn der Server es zulässt — ein hochgeladenes Bild gewinnt immer.",
  "Image caption, e.g. DM6SE": "Bildunterschrift, z. B. DM6SE",
  "Show in legend": "In der Legende zeigen",
  "Renumber": "Neu nummerieren",
  "Renumber this group starting at:": "Diese Gruppe neu nummerieren, beginnend bei:",
  "Renumber every symbol of this group in placement order":
    "Jedes Symbol dieser Gruppe in der Reihenfolge des Setzens neu nummerieren",
  "Delete “{group}” and its 1 symbol on this plan?":
    "„{group}“ mit 1 Symbol auf diesem Plan löschen?",
  "Delete “{group}” and its {n} symbols on this plan?":
    "„{group}“ mit {n} Symbolen auf diesem Plan löschen?",

  // ─── Numbering ─────────────────────────────────────────────────
  "Numbering": "Nummerierung",
  "Amplifier line / circuit the next symbols hang on. Speakers are numbered per line: 4.1, 4.2 …":
    "Endstufenlinie / Stromkreis, an der die nächsten Symbole hängen. Lautsprecher werden je Linie nummeriert: 4.1, 4.2 …",
  "e.g. 4 or SB": "z. B. 4 oder SB",
  "optional": "optional",
  "How labels are composed: {{line}}, {{n}}, {{group}}, {{device}}":
    "Wie Beschriftungen gebildet werden: {{line}}, {{n}}, {{group}}, {{device}}",
  "Leave the line empty to continue each group's own numbering (1.1 → 1.2). Set a line to number per amplifier line instead.":
    "Die Linie leer lassen, um die eigene Nummerierung jeder Gruppe fortzuführen (1.1 → 1.2). Mit einer Linie wird stattdessen je Endstufenlinie nummeriert.",

  // ─── Lines & load ──────────────────────────────────────────────
  "Lines & load": "Linien & Last",
  "Read the amplifier channels off the schematic: one line per channel with speakers, placed symbols moved onto their channel's line":
    "Die Endstufenkanäle aus dem Schaltplan lesen: eine Linie je Kanal mit Lautsprechern, gesetzte Symbole wandern auf die Linie ihres Kanals",
  "Sync from schematic": "Aus dem Schaltplan übernehmen",
  "No amplifier with speaker-level outputs on the schematic.":
    "Keine Endstufe mit Lautsprecherausgängen im Schaltplan.",
  "Lines already match the schematic.": "Die Linien stimmen bereits mit dem Schaltplan überein.",
  "1 line added": "1 Linie hinzugefügt",
  "{n} lines added": "{n} Linien hinzugefügt",
  "1 symbol renumbered": "1 Symbol neu nummeriert",
  "{n} symbols renumbered": "{n} Symbole neu nummeriert",
  "Burst pool {burst} of {maxBurst} · average {avg} of {maxAvg}":
    "Burst-Reserve {burst} von {maxBurst} · Durchschnitt {avg} von {maxAvg}",
  "No amplifier load data on the template — open the device and fill in its ratings":
    "Keine Lastdaten der Endstufe in der Vorlage — das Gerät öffnen und seine Kennwerte eintragen",
  "Make this the active line for the next symbols":
    "Diese Linie zur aktiven Linie für die nächsten Symbole machen",
  "{n} placed": "{n} gesetzt",
  "{n} wired": "{n} verdrahtet",
  "{n} without load data": "{n} ohne Lastdaten",
  "Wiring, mode and load": "Verdrahtung, Betriebsart und Last",
  "not wired to an amplifier channel": "nicht mit einem Endstufenkanal verdrahtet",
  "Renaming the line relabels its symbols": "Die Linie umzubenennen beschriftet ihre Symbole neu",
  "Channel": "Kanal",
  "Amplifier channel feeding this line (speaker-level output on the schematic)":
    "Endstufenkanal, der diese Linie speist (Lautsprecherausgang im Schaltplan)",
  "— not wired —": "— nicht verdrahtet —",
  "Mode": "Betriebsart",
  "Low impedance or 70 V / 100 V constant-voltage line":
    "Niederohmig oder 70-V-/100-V-Konstantspannungslinie",
  "(amp: n/a)": "(Endstufe: n. v.)",
  "Tap": "Abgriff",
  "highest": "höchster",
  "max ({w} W)": "max. ({w} W)",
  "W per speaker": "W je Lautsprecher",
  "Transformer tap per speaker in watts; empty = each speaker's highest tap":
    "Übertragerabgriff je Lautsprecher in Watt; leer = der höchste Abgriff jedes Lautsprechers",
  "e.g. Terrasse": "z. B. Terrasse",
  "Printed in the legend's line table": "Wird in der Linientabelle der Legende gedruckt",
  "Amp limits: {perCh}/ch · Σ {total} burst · {v} V / {a} A peak · min {z}":
    "Grenzwerte der Endstufe: {perCh}/Kanal · Σ {total} Burst · {v} V / {a} A Spitze · min. {z}",
  "The amplifier has no load data — fill in its ratings on the device (Load section) to get a verdict.":
    "Die Endstufe hat keine Lastdaten — die Kennwerte am Gerät (Abschnitt Last) eintragen, um eine Bewertung zu erhalten.",
  "Renumber this line 1…n in placement order":
    "Diese Linie in der Reihenfolge des Setzens von 1…n neu nummerieren",
  "Drop the wiring / mode of this line; its symbols keep their numbers":
    "Verdrahtung und Betriebsart dieser Linie verwerfen; ihre Symbole behalten die Nummern",
  "Forget wiring": "Verdrahtung verwerfen",

  // ─── Legend box ────────────────────────────────────────────────
  "Legend Box": "Legendenkasten",
  "Show legend on the sheet": "Legende auf dem Blatt zeigen",
  "Legend title": "Legendentitel",
  "Product images": "Produktbilder",
  "Only groups used on this plan": "Nur Gruppen, die auf diesem Plan vorkommen",
  "Logo, name, address and contact from Preferences → Company. Off by default — the drawing block already names who drew the sheet.":
    "Logo, Name, Anschrift und Kontakt aus Einstellungen → Firma. Standardmäßig aus — im Schriftfeld steht ohnehin, wer den Plan gezeichnet hat.",
  "Company block (logo, address)": "Firmenblock (Logo, Anschrift)",
  "Print the line table (line → amplifier channel, quantity, load) under the legend rows":
    "Die Linientabelle (Linie → Endstufenkanal, Menge, Last) unter den Legendenzeilen drucken",
  "Show line table": "Linientabelle zeigen",
  "Heading of the line table": "Überschrift der Linientabelle",
  "Notes heading": "Überschrift der Hinweise",
  "One installation note per line": "Ein Montagehinweis je Zeile",

  // ─── Drawing block (Schriftfeld) ───────────────────────────────
  "Drawing Block": "Schriftfeld",
  "Show drawing block on the sheet": "Schriftfeld auf dem Blatt zeigen",
  "Drawing title, e.g. Ground floor": "Plantitel, z. B. Erdgeschoss",
  "Tokens: {{pageLabel}}, {{showName}}, {{scale}} …":
    "Platzhalter: {{pageLabel}}, {{showName}}, {{scale}} …",
  "Subtitle, e.g. Loudspeaker layout": "Untertitel, z. B. Lautsprecheranordnung",
  "Fields": "Felder",
  "Field": "Feld",
  "Value or {{token}}": "Wert oder {{token}}",
  "Multi-line values (addresses) wrap onto several lines in the block":
    "Mehrzeilige Werte (Anschriften) laufen im Schriftfeld über mehrere Zeilen",
  "Span both columns": "Über beide Spalten",
  "Remove field": "Feld entfernen",
  "Tokens: {tokens} — resolved from the project title block and the page.":
    "Platzhalter: {tokens} — werden aus dem Schriftfeld des Projekts und der Seite aufgelöst.",
  "Revisions": "Revisionen",
  "Revision": "Revision",
  "Column header": "Spaltenkopf",
  "Index": "Index",
  "By": "Von",
  "Drawn by": "Gezeichnet von",
  "Chk": "Gepr.",
  "Checked by": "Geprüft von",
  "Remove revision": "Revision entfernen",
  "Small print above the title, e.g. “All dimensions to be verified on site …”":
    "Kleingedrucktes über dem Titel, z. B. „Alle Maße sind vor Ort zu prüfen …“",
  "Logo": "Logo",
  "North arrow": "Nordpfeil",
  "North arrow rotation (° clockwise)": "Drehung des Nordpfeils (° im Uhrzeigersinn)",

  // ─── Covers (erased areas) ─────────────────────────────────────
  "Erased areas ({n})": "Abgedeckte Bereiche ({n})",
  "White covers over the architect's plan — use": "Weiße Abdeckungen über dem Architektenplan — mit",
  "on the sheet to drag one out over a legend, a note or a title block you want gone. Drag to move, corner to resize,":
    "auf dem Blatt eine über eine Legende, einen Hinweis oder ein Schriftfeld ziehen, das verschwinden soll. Ziehen zum Verschieben, Ecke zum Skalieren,",
  "Delete::key": "Entf",
  "to remove. Turn one when the block underneath is not square to the sheet, and fade it to quiet the linework instead of erasing it.":
    "zum Entfernen. Eine Abdeckung drehen, wenn der Block darunter nicht parallel zum Blatt liegt, und abschwächen, um die Linien zu beruhigen statt sie zu tilgen.",
  "Cover {n}": "Abdeckung {n}",
  "Remove cover": "Abdeckung entfernen",
  "Rotation in degrees clockwise — an architect's title block is not always square to the sheet. Resize the cover before turning it: the corner handle measures in the cover's unturned frame.":
    "Drehung in Grad im Uhrzeigersinn — das Schriftfeld eines Architekten liegt nicht immer parallel zum Blatt. Die Abdeckung vor dem Drehen skalieren: der Eckgriff misst im ungedrehten Rahmen der Abdeckung.",
  "Below 1 the cover fades what is underneath instead of erasing it — a way to quiet the architect's linework without losing it.":
    "Unter 1 schwächt die Abdeckung ab, was darunter liegt, statt es zu tilgen — so lassen sich die Linien des Architekten beruhigen, ohne sie zu verlieren.",
  "Opacity": "Deckkraft",

  // ─── Notes on the plan ─────────────────────────────────────────
  "Notes on the plan ({n})": "Hinweise auf dem Plan ({n})",
  "Adds a note at the sheet center — or use the ✎ Note tool to click it into place":
    "Setzt einen Hinweis in die Blattmitte — oder mit dem Werkzeug ✎ Notiz an die gewünschte Stelle klicken",
  "Font size (mm)": "Schriftgröße (mm)",
  "Text color": "Textfarbe",
  "Box": "Rahmen",
  "Delete note": "Hinweis löschen",

  // ─── Symbol shapes (FLOORPLAN_SYMBOL_SHAPE_LABELS) ─────────────
  "Circle": "Kreis",
  "Square": "Quadrat",
  "Triangle": "Dreieck",
  "Diamond": "Raute",
  "Projector (top view)": "Projektor (Draufsicht)",
  "Rack (top view)": "Rack (Draufsicht)",
  "Display (top view)": "Display (Draufsicht)",
  "Camera (top view)": "Kamera (Draufsicht)",

  // ─── Load verdicts (LOAD_STATUS_LABELS / LOAD_LIMITER_LABELS) ──
  "Nearing limit": "Nahe am Limit",
  "Exceeds": "Überschritten",
  "No speakers": "Keine Lautsprecher",
  "No load data": "Keine Lastdaten",
  "Mode not supported": "Betriebsart nicht unterstützt",
  "peak voltage": "Spitzenspannung",
  "peak current": "Spitzenstrom",
  "channel power": "Kanalleistung",
  "shared power": "gemeinsame Leistung",
  "70/100 V total": "70/100 V gesamt",
  "average power": "Durchschnittsleistung",
  "minimum impedance": "Mindestimpedanz",
  "operating mode": "Betriebsart",

  // Covers (the white patches over the architect's own boxes) and their menu
  "Cover": "Abdeckung",
  "Cover — hides the underlay beneath it. Drag to move, corner to resize, Delete to remove. Right-click for turn, fade and lock.":
    "Abdeckung — verdeckt den Plan darunter. Ziehen zum Verschieben, Ecke zum Ändern der Größe, Entf zum Entfernen. Rechtsklick für Drehen, Transparenz und Sperren.",
  "Cover (locked) — right-click to turn, fade or unlock it.":
    "Abdeckung (gesperrt) — Rechtsklick zum Drehen, Faden oder Entsperren.",
  "15° clockwise": "15° im Uhrzeigersinn",
  "15° counter-clockwise": "15° gegen den Uhrzeigersinn",
  "Square to the sheet again": "Wieder im Winkel zum Blatt",
  "Fade": "Transparenz",
  "Opaque — erases what is under it": "Deckend — löscht, was darunter liegt",
  "Lock in place": "An Ort und Stelle sperren",
  "Unlock": "Entsperren",
  "Pin it, so placing symbols on top of it cannot nudge it. It stays editable from here.":
    "Festsetzen, damit das Platzieren von Symbolen darüber sie nicht verschiebt. Bearbeiten geht weiterhin von hier.",
  "Let it be dragged and resized again.": "Wieder verschiebbar und in der Größe änderbar machen.",
  "Duplicate {n} symbols": "{n} Symbole duplizieren",
  "Click makes this the active group for placing symbols; double-click renames it":
    "Klick macht sie zur aktiven Gruppe zum Setzen von Symbolen, Doppelklick benennt sie um",
  "Sets a copy down beside it — same group, same turn, next number.":
    "Legt eine Kopie daneben — gleiche Gruppe, gleiche Drehung, nächste Nummer.",

  // Placing a model straight from the library
  "Library — search to place a new device": "Bibliothek — suchen, um ein neues Gerät zu setzen",
  "Type at least two letters above to search the device library. Dropping a model on the plan creates the device on the schematic too, in a room named after this plan.":
    "Mindestens zwei Buchstaben oben eingeben, um die Gerätebibliothek zu durchsuchen. Ein Modell auf den Plan zu ziehen legt das Gerät auch im Schema an, in einem Raum mit dem Namen dieses Plans.",
  "No model matches the search.": "Kein Modell passt zur Suche.",
  "{label} — not on the schematic yet. Dropping it here creates it there too.":
    "{label} — noch nicht im Schema. Hier abgelegt wird es dort mit angelegt.",
  "That model is not in the library any more.": "Dieses Modell ist nicht mehr in der Bibliothek.",
  "From the plan": "Aus dem Plan",
  "Locked — click to let it be dragged again": "Gesperrt — klicken, um sie wieder verschiebbar zu machen",
  "Lock it so placing symbols cannot nudge it": "Sperren, damit das Platzieren von Symbolen sie nicht verschiebt",

  // ─── Abdeckungsbereiche (Kameras, Melder) ──────────────────────
  "Coverage": "Abdeckung",
  "Coverage areas ({n})": "Abdeckungsbereiche ({n})",
  "Selected coverage": "Ausgewählte Abdeckung",
  "Click the plan to drop a detection area — what a camera sees, what a motion detector reaches. Drag its edge to aim it.":
    "In den Plan klicken, um einen Erfassungsbereich zu setzen — was eine Kamera sieht, was ein Bewegungsmelder erreicht. Am Rand ziehen, um ihn auszurichten.",
  "Drag to set range and direction": "Reichweite und Richtung ziehen",
  "Remove coverage": "Abdeckung entfernen",
  "Add a coverage area": "Abdeckungsbereich hinzufügen",
  "Add a coverage area to each": "Je Symbol einen Abdeckungsbereich hinzufügen",
  "Draw what the device covers — a camera's field of view, a detector's reach. Adjust the reach and the angle in the panel on the right.":
    "Zeichnet, was das Gerät abdeckt — das Blickfeld einer Kamera, die Reichweite eines Melders. Reichweite und Winkel rechts im Panel einstellen.",
  "Draw what this device covers — a camera's field of view, a detector's reach. It follows the device and turns with it.":
    "Zeichnet, was dieses Gerät abdeckt — das Blickfeld einer Kamera, die Reichweite eines Melders. Der Bereich folgt dem Gerät und dreht mit.",

  // Formen
  "Sector": "Sektor",
  "Corridor": "Korridor",
  "Sector — detector or lens wedge": "Sektor — Melder- oder Objektivkeil",
  "Circle — all-round, ceiling mounted": "Kreis — Rundumsicht, Deckenmontage",
  "Corridor — rectangular field": "Korridor — rechteckiges Feld",

  // Maße und Ausrichtung
  "Range": "Reichweite",
  "Reach on site, in metres — the number off the datasheet. It is converted through the drawing scale, so it stays true when the plan is re-scaled.":
    "Reichweite am Bau, in Metern — die Zahl aus dem Datenblatt. Sie wird über den Zeichnungsmaßstab umgerechnet und bleibt darum richtig, wenn der Plan umskaliert wird.",
  "Angle": "Winkel",
  "Opening angle": "Öffnungswinkel",
  "Fixed by the device": "Vom Gerät vorgegeben",
  "Manufacturer's value": "Herstellerwert",
  "Opening angle — a wide-angle PIR's 90°, a lens's horizontal field of view. 360° covers the full circle.":
    "Öffnungswinkel — die 90° eines Weitwinkel-PIR, das horizontale Blickfeld eines Objektivs. 360° deckt den Vollkreis ab.",
  "Width": "Breite",
  "How wide the corridor is, in metres on site.": "Wie breit der Korridor ist, in Metern am Bau.",
  "Facing": "Richtung",
  "Offset": "Versatz",
  "Direction the area faces, in degrees clockwise. 0° points to the right of the sheet.":
    "Richtung, in die der Bereich zeigt, in Grad im Uhrzeigersinn. 0° zeigt nach rechts auf dem Blatt.",
  "Offset on top of the device's own rotation — 0° means the area faces exactly where the device faces.":
    "Versatz zur Drehung des Geräts — bei 0° zeigt der Bereich genau dorthin, wohin das Gerät zeigt.",
  "Aim it with the device again": "Wieder mit dem Gerät ausrichten",
  "Drop the offset — the area then faces wherever the device faces.":
    "Versatz aufheben — der Bereich zeigt dann dorthin, wohin das Gerät zeigt.",

  // Darstellung
  "Caption": "Beschriftung",
  "e.g. BM 1": "z. B. BM 1",
  "Printed just past the area's far edge. Leave empty for an unlabelled area.":
    "Wird knapp hinter der Außenkante gedruckt. Leer lassen für einen Bereich ohne Beschriftung.",
  "Areas overlap constantly — two detectors on one room is normal. A light fill keeps the overlap readable.":
    "Bereiche überlappen ständig — zwei Melder auf einen Raum sind der Normalfall. Eine leichte Füllung hält die Überlappung lesbar.",
  "Back to the group's color": "Zurück zur Farbe der Gruppe",
  "Its own color, or the group's when left on automatic — that keeps the detector plan and the camera plan telling themselves apart.":
    "Eigene Farbe, oder die der Gruppe bei Automatik — so bleiben Melderplan und Kameraplan unterscheidbar.",
  "Draw the boundary line": "Umrisslinie zeichnen",
  "Show the boundary line": "Umrisslinie zeigen",
  "Hide the boundary line": "Umrisslinie ausblenden",

  // Ebenen, Sperren, Verknüpfung
  "Layer": "Ebene",
  "— always shown —": "— immer sichtbar —",
  "Filing the area under a group makes it switch off with that group's layer, so one drawing yields a detector sheet and a camera sheet.":
    "Einer Gruppe zugeordnet schaltet sich der Bereich mit deren Ebene ab — so werden aus einer Zeichnung ein Melderblatt und ein Kamerablatt.",
  "follows": "folgt",
  "free-standing": "freistehend",
  "on": "an",
  "Detach": "Lösen",
  "Detach from the device": "Vom Gerät lösen",
  "The area stays where it is but stops following the device.":
    "Der Bereich bleibt, wo er ist, folgt dem Gerät aber nicht mehr.",
  "Let it be dragged and aimed again.": "Wieder verschiebbar und ausrichtbar machen.",
  "Locked — click to let it be dragged and aimed again":
    "Gesperrt — klicken, um sie wieder verschieb- und ausrichtbar zu machen",
  "Lock it so placing symbols inside it cannot nudge it":
    "Sperren, damit das Platzieren von Symbolen darin sie nicht verschiebt",
  "Pin it, so placing symbols inside it cannot nudge it. It stays editable from here.":
    "Festsetzen, damit das Platzieren von Symbolen darin sie nicht verschiebt. Bearbeiten geht weiterhin von hier.",
  "Hide on this sheet": "Auf diesem Blatt ausblenden",
  "Hidden — click to draw it again": "Ausgeblendet — klicken, um sie wieder zu zeichnen",
  "Hide it on this sheet": "Auf diesem Blatt ausblenden",
  "Show again": "Wieder einblenden",

  // Erklärtext im Panel
  "What the cameras see and the detectors reach. Select a device above and hit":
    "Was die Kameras sehen und die Melder erreichen. Oben ein Gerät auswählen und",
  "to give it an area that follows and turns with it, or use":
    "drücken für einen Bereich, der mitfolgt und mitdreht, oder",
  "on the sheet for a free-standing one. Drag the dot on its far edge to aim it and set the reach; ranges are metres on site.":
    "auf dem Blatt für einen freistehenden. Den Punkt an der Außenkante ziehen, um Richtung und Reichweite zu setzen; Reichweiten sind Meter am Bau.",

  // ─── Kamera-Optik: Reichweite aus Objektiv und Sensor (DORI) ───
  "Camera — compute the reach from the lens": "Kamera — Reichweite aus dem Objektiv rechnen",
  "It is a camera — compute the reach": "Ist eine Kamera — Reichweite rechnen",
  "Not a camera — set the reach by hand": "Keine Kamera — Reichweite selbst setzen",
  "A camera has no range of its own — it has pixels spread over an angle. Switch this on and the reach is computed from the megapixels, the opening angle and the DORI level you need.":
    "Eine Kamera hat keine eigene Reichweite — sie hat Pixel, verteilt über einen Winkel. Eingeschaltet wird die Reichweite aus Megapixeln, Öffnungswinkel und der benötigten DORI-Stufe gerechnet.",
  "A camera has no range of its own: it has pixels spread over an angle. Computed from the megapixels, the opening angle and the level you need.":
    "Eine Kamera hat keine eigene Reichweite: sie hat Pixel, verteilt über einen Winkel. Gerechnet aus Megapixeln, Öffnungswinkel und der benötigten Stufe.",
  "Drag to aim it — the reach follows the lens": "Zum Ausrichten ziehen — die Reichweite folgt dem Objektiv",
  "Lens": "Objektiv",
  "Sensor": "Sensor",
  "Sensor resolution as the datasheet states it. More megapixels spread over the same angle reach further.":
    "Sensorauflösung wie im Datenblatt. Mehr Megapixel über denselben Winkel reichen weiter.",
  "Sensor aspect ratio — it decides how the megapixels split into width and height.":
    "Seitenverhältnis des Sensors — es entscheidet, wie sich die Megapixel auf Breite und Höhe verteilen.",
  "Purpose": "Zweck",
  "How much of the picture a person has to fill. Identify needs four times the pixel density of Observe, so it reaches half as far.":
    "Wie viel vom Bild eine Person ausfüllen muss. Identifizieren braucht die vierfache Pixeldichte von Beobachten und reicht darum halb so weit.",
  // DORI-Stufen nach EN 62676-4 — die deutschen Begriffe der Norm.
  "Detect": "Entdecken",
  "Observe": "Beobachten",
  "Recognise": "Erkennen",
  "Identify": "Identifizieren",
  "at": "bei",
  "{n} px/m at 5 m": "{n} px/m bei 5 m",
  "{n} px/m at 10 m": "{n} px/m bei 10 m",

  // Vorhandene Abdeckung öffnen statt eine zweite zu stapeln
  "Edit coverage": "Abdeckung bearbeiten",
  "Edit its coverage area": "Abdeckungsbereich bearbeiten",
  "Add another coverage area": "Weiteren Abdeckungsbereich hinzufügen",
  "Open the area this device already has. To give it a second one, right-click the symbol.":
    "Öffnet den Bereich, den dieses Gerät schon hat. Für einen zweiten: Rechtsklick auf das Symbol.",
  "Opens the area this device already has, in the panel on the right.":
    "Öffnet den vorhandenen Bereich rechts im Panel.",
  "A second area on the same device — a corridor lens beside a wide one, say.":
    "Ein zweiter Bereich am selben Gerät — etwa eine Vorhanglinse neben einer Weitwinkel-Erfassung.",

  // ─── Wände und WLAN-Heatmap ────────────────────────────────────
  "Wall": "Wand",
  "Walls ({n})": "Wände ({n})",
  "Wall {n}": "Wand {n}",
  "Remove wall": "Wand entfernen",
  "Build-up": "Aufbau",
  "Thickness": "Dicke",
  "e.g. Brandwand": "z. B. Brandwand",
  "Click the plan to trace a wall run — click the last point again or press Enter to finish, Esc to abandon. Set the build-up and thickness in the panel on the right.":
    "In den Plan klicken, um einen Wandzug zu zeichnen — letzten Punkt erneut klicken oder Enter zum Abschließen, Esc zum Abbrechen. Aufbau und Dicke rechts im Panel.",
  "Trace the building with": "Den Bau nachzeichnen mit",
  "on the sheet: click along a run, click the last point again or press Enter to finish. Thickness is real millimetres — it is what the Wi-Fi heatmap attenuates through.":
    "auf dem Blatt: entlang eines Zuges klicken, letzten Punkt erneut klicken oder Enter zum Abschließen. Die Dicke sind echte Millimeter — sie ist es, wodurch die WLAN-Heatmap dämpft.",
  "Copy this run, offset slightly — for the parallel wall of a corridor.":
    "Diesen Zug leicht versetzt kopieren — für die Gegenwand eines Flurs.",
  "Hidden — and not counted in the heatmap": "Ausgeblendet — und nicht in der Heatmap gerechnet",
  "Hide it, and take it out of the heatmap": "Ausblenden und aus der Heatmap nehmen",

  // Wandaufbauten
  "Drywall / stud partition": "Gipskarton / Ständerwand",
  "Wood / door": "Holz / Tür",
  "Glass": "Glas",
  "Coated glass": "Beschichtetes Glas",
  "Hollow brick": "Hohlblockziegel",
  "Solid brick": "Vollziegel",
  "Concrete": "Beton",
  "Reinforced concrete": "Stahlbeton",
  "Metal / lift shaft": "Metall / Aufzugsschacht",

  // Heatmap
  "Wi-Fi heatmap": "WLAN-Heatmap",
  "Show the heatmap": "Heatmap anzeigen",
  "Band": "Band",
  "Building": "Gebäude",
  "Detail": "Detail",
  "2.0 is free space, 2.6 a normal office, 3.2 a subdivided or cluttered building. After the walls this is the biggest lever on the result.":
    "2,0 ist Freifeld, 2,6 ein normales Büro, 3,2 ein stark unterteiltes oder verbautes Gebäude. Nach den Wänden ist das der größte Hebel am Ergebnis.",
  "Sample spacing on paper. Finer is smoother and slower — the cost is samples × access points × walls.":
    "Abtastweite auf dem Papier. Feiner ist glatter und langsamer — der Aufwand ist Abtastpunkte × Access Points × Wände.",
  "{n} access point(s) on this band": "{n} Access Point(s) auf diesem Band",
  "at -67 dBm or better": "bei -67 dBm oder besser",
  "Free-run reach to -67 dBm, no walls:": "Freie Reichweite bis -67 dBm, ohne Wände:",

  // Kalibrierung
  "Calibrate materials": "Materialien kalibrieren",
  "The starting values are calibrated to typical measurements. Once you have measured on site, correct them here — a wall costs a fixed amount plus a share per centimetre, and the figures travel in the project file.":
    "Die Startwerte sind an typische Messungen angepasst. Sobald du am Bau gemessen hast, hier korrigieren — eine Wand kostet einen festen Anteil plus einen Anteil pro Zentimeter, und die Werte reisen in der Projektdatei mit.",
  "Back to the calibrated default": "Zurück zum kalibrierten Startwert",
  "fixed": "fest",
  "dB/cm": "dB/cm",

  // ─── Plantyp WLAN-Ausleuchtung ─────────────────────────────────

  // ─── Wände aus dem PDF ─────────────────────────────────────────
  "Walls from PDF": "Wände aus PDF",
  "Walls from the PDF": "Wände aus dem PDF",
  "Reading…": "Lese…",
  "Read the walls out of the PDF's own geometry — pick the layer they are drawn on, and their thickness comes from the drawing.":
    "Die Wände aus der Geometrie des PDFs lesen — die Ebene wählen, auf der sie gezeichnet sind; die Dicke kommt aus der Zeichnung.",
  "Could not read the geometry of this PDF.": "Die Geometrie dieses PDFs ließ sich nicht lesen.",
  "Layers to take walls from": "Ebenen, aus denen Wände übernommen werden",
  "all layers (pick by hand)": "alle Ebenen (von Hand auswählen)",
  "all layers": "alle Ebenen",
  "This PDF has no layers, so every line is offered. Put the candidates on the sheet and pick the walls by hand.":
    "Dieses PDF hat keine Ebenen, darum werden alle Linien angeboten. Kandidaten auf das Blatt legen und die Wände von Hand auswählen.",
  "The plan states {plan}, the page is set to {page}. Thicknesses are read at the page's scale.":
    "Der Plan nennt {plan}, die Seite steht auf {page}. Dicken werden im Maßstab der Seite gelesen.",
  "Use {scale}": "{scale} übernehmen",
  "Min. length": "Mindestlänge",
  "Shorter pieces — door jambs, ticks — are left out. Real millimetres.":
    "Kürzere Stücke — Türlaibungen, Striche — bleiben draußen. Echte Millimeter.",
  "walls": "Wände",
  "{n} with thickness read from the drawing": "{n} mit aus der Zeichnung gelesener Dicke",
  "{n} at {mm} mm": "{n} mit {mm} mm",
  "Take all": "Alle übernehmen",
  "Put every listed wall on the plan, as one undo step.": "Alle aufgeführten Wände in den Plan setzen, als ein Rückgängig-Schritt.",
  "Pick on the sheet": "Auf dem Blatt auswählen",
  "Lay the candidates over the plan and take them one by one with a click.":
    "Die Kandidaten über den Plan legen und einzeln per Klick übernehmen.",
  "{n} walls taken from the PDF ({source}).": "{n} Wände aus dem PDF übernommen ({source}).",
  "{n} candidates on the sheet — hide": "{n} Kandidaten auf dem Blatt — ausblenden",
  "Stop offering the remaining candidates on the sheet (Esc does the same).":
    "Die restlichen Kandidaten nicht mehr anbieten (Esc tut dasselbe).",
  "Take as wall": "Als Wand übernehmen",

  "Hide every coverage area on this plan": "Alle Abdeckungen auf diesem Plan ausblenden",
  "Takes them off the sheet and the export in one go — the areas stay in the project. A single group's areas switch off with that group's layer, and one area alone from its right-click menu.":
    "Nimmt sie in einem Zug vom Blatt und aus dem Export — im Projekt bleiben sie. Die Abdeckungen einer einzelnen Gruppe gehen mit deren Ebene aus, eine einzelne über ihr Rechtsklick-Menü.",
  "Printed just past the area's far edge. Empty means it takes the device's number and keeps taking it — renumber the device and this follows.":
    "Steht knapp hinter der äußeren Kante. Leer heißt: sie übernimmt die Nummer des Geräts und behält sie bei — nummerierst du das Gerät um, geht sie mit.",

  // ── Plansymbole (BHE, EN 60617-11) ──
  "Plan symbol": "Plansymbol",
  "Plan symbol…": "Plansymbol…",
  "in colour": "farbig",
  "Draw the library symbol in this group's colour instead of black. A plan handed over is read in black — this is for the screen and for telling trades apart.":
    "Das Bibliothekssymbol in der Farbe dieser Gruppe zeichnen statt in Schwarz. Ein abgegebener Plan wird in Schwarz gelesen — das hier ist für den Bildschirm und zum Auseinanderhalten der Gewerke.",
  "No library symbol — use the drawn shape": "Kein Bibliothekssymbol — gezeichnete Form verwenden",
  "Nothing matches that.": "Dazu passt nichts.",
  "Pick the plan symbol for this group — BHE for security engineering, EN 60617-11 for electrical and telecom installation. An uploaded picture wins over it.":
    "Das Plansymbol dieser Gruppe wählen — BHE für die Sicherheitstechnik, EN 60617-11 für Elektro- und Fernmeldeinstallation. Ein hochgeladenes Bild sticht es.",
  "Pick the plan symbol for this model — BHE for security engineering, EN 60617-11 for electrical and telecom installation. An uploaded picture wins over it.":
    "Das Plansymbol dieses Modells wählen — BHE für die Sicherheitstechnik, EN 60617-11 für Elektro- und Fernmeldeinstallation. Ein hochgeladenes Bild sticht es.",
  "Search all {n} symbols…": "In allen {n} Symbolen suchen…",
  "Search {n} symbols…": "In {n} Symbolen suchen…",
  "Which library to show": "Welche Bibliothek gezeigt wird",
  "No symbol library is installed on this build.": "In dieser Installation ist keine Symbolbibliothek enthalten.",
  "The BHE symbols are not installed on this build: they are BHE member material and not part of the source (tools/bheSymbols.mjs and the symbol CD).":
    "Die BHE-Symbole sind in dieser Installation nicht enthalten: Sie sind BHE-Mitgliedsmaterial und liegen nicht im Quellcode (tools/bheSymbols.mjs und die Symbol-CD).",
  "EN 60617-11 symbols from QElectroTech, CC-BY 3.0": "EN 60617-11: Symbole aus QElectroTech, CC-BY 3.0",
  // Projection planning (FloorplanProjectionPanel, FloorplanProjectionLayer).
  "Brightness": "Helligkeit",
  "Centre": "Mittig",
  "Distance": "Abstand",
  "Drag the picture to its wall": "Bildfläche an ihre Wand ziehen",
  "Drag to turn the picture — the projector swings round with it": "Ziehen dreht die Bildfläche — der Beamer schwenkt mit",
  "Draw the picture this projector throws and work out distance, zoom and brightness": "Bild dieses Beamers einzeichnen und Abstand, Zoom und Helligkeit berechnen",
  "Enter the values by hand instead": "Werte stattdessen von Hand eingeben",
  "Format": "Format",
  "Gain of the screen material. 1 = matt white.": "Gain des Leinwandtuchs. 1 = mattweiß.",
  "Gain": "Gain",
  "Heights": "Höhen",
  "Lens above the floor, m": "Objektiv über dem Boden, m",
  "Lens may hang between {a} and {b} m": "Objektiv darf zwischen {a} und {b} m hängen",
  "Light output ÷ picture area = illuminance on the picture. It changes with the picture size, not with the distance.": "Lichtstrom ÷ Bildfläche = Beleuchtungsstärke auf dem Bild. Sie ändert sich mit der Bildgröße, nicht mit dem Abstand.",
  "Light": "Licht",
  "Lower edge of the picture above the floor, m": "Bildunterkante über dem Boden, m",
  "Lower edge of the picture and the lens above the floor. With both, the vertical lens shift is checked too.": "Bildunterkante und Objektiv über dem Boden. Mit beiden Angaben wird auch der vertikale Lens-Shift geprüft.",
  "More": "Mehr",
  "No horizontal lens shift — put the projector on the picture's centre line": "Kein horizontaler Lens-Shift — Beamer auf die Bildmitte stellen",
  "Picture diagonal in inches": "Bilddiagonale in Zoll",
  "Picture too large — the lens focuses up to {n}″": "Bild zu groß — das Objektiv stellt bis {n}″ scharf",
  "Picture too small — the lens focuses from {n}″": "Bild zu klein — das Objektiv stellt ab {n}″ scharf",
  "Pin the height — it stays when the width or the format changes": "Höhe fixieren — sie bleibt, wenn sich Breite oder Format ändern",
  "Pin the width — it stays when the height or the format changes": "Breite fixieren — sie bleibt, wenn sich Höhe oder Format ändern",
  "Plan projection": "Projektion planen",
  "Projection": "Projektion",
  "Put the projector on the picture's centre line, facing it": "Beamer mittig vor die Bildfläche stellen und darauf ausrichten",
  "Remove projection": "Projektion entfernen",
  "Search Epson model…": "Epson-Modell suchen…",
  "Shift H {v} % > {limit} %": "Shift H {v} % > {limit} %",
  "Shift H": "Shift H",
  "Shift V {v} % > {limit} %": "Shift V {v} % > {limit} %",
  "Shift V": "Shift V",
  "Slide the projector between the nearest and the farthest position the lens allows": "Beamer zwischen dem nächsten und dem fernsten Standort schieben, den das Objektiv zulässt",
  "The lens focuses {a}″ to {b}″": "Das Objektiv stellt {a}″ bis {b}″ scharf",
  "The projector is behind the picture": "Der Beamer steht hinter der Bildfläche",
  "Throw ratio = distance ÷ picture width, from the datasheet. Two values for a zoom lens.": "Projektionsverhältnis = Abstand ÷ Bildbreite, aus dem Datenblatt. Zwei Werte bei einem Zoomobjektiv.",
  "Throw": "Verhältnis",
  "Type part of the model name. Other makes: leave empty and enter the throw ratio.": "Teil des Modellnamens tippen. Andere Hersteller: leer lassen und das Projektionsverhältnis eingeben.",
  "enter the light output": "Lichtstrom eingeben",
  "lens": "Objektiv",
  "picture": "Bild",
  "standard": "Standard",
  "{m} m too far": "{m} m zu weit",
  "{m} m too near": "{m} m zu nah",
  // Projection section (FloorplanProjectionPanel, FloorplanProjectionLayer).
  "A person of the height set in the section stands in the picture here": "Hier steht eine Person der im Schnitt eingestellten Höhe im Bild",
  "Enter both heights above to see the section.": "Für den Schnitt oben beide Höhen eingeben.",
  "Height of the person tested against the beam, m": "Höhe der Person, die gegen den Lichtkegel geprüft wird, m",
  "Puts the section on the plan as a box you can move and widen. It is exported with the sheet.": "Legt den Schnitt als Kasten auf den Plan, verschiebbar und in der Breite ziehbar. Er wird mit dem Blatt exportiert.",
  "Room height, floor to ceiling, m": "Raumhöhe vom Boden bis zur Decke, m",
  "Section": "Schnitt",
  "Show the section on the sheet": "Schnitt auf dem Blatt zeigen",
  "The lens is above the ceiling": "Das Objektiv liegt über der Decke",
  "The picture reaches above the ceiling": "Das Bild reicht über die Decke",
  "The section through lens and picture shows where a standing person reaches into the beam.": "Der Schnitt durch Objektiv und Bild zeigt, wo eine stehende Person in den Lichtkegel ragt.",
  "person": "Person",
  "seated": "sitzend",
  "standing": "stehend",
  "room": "Raum",
  "{h} m tall: in the picture all the way to the projector": "Person {h} m: auf ganzer Strecke bis zum Beamer im Bild",
  "{h} m tall: in the picture from {m} m in front of it to the projector": "Person {h} m: ab {m} m vor der Bildfläche bis zum Beamer im Bild",
  "{h} m tall: in the picture up to {m} m in front of it": "Person {h} m: bis {m} m vor der Bildfläche im Bild",
  "{h} m tall: never in the picture": "Person {h} m: nie im Bild",
  "Lower edge": "Unterkante",
  "Lens height": "Objektiv",
  "Room height": "Raumhöhe",
  "Person": "Person",
  "Enter lower edge and lens height to see the section.": "Für den Schnitt Bildunterkante und Objektivhöhe eingeben.",
  "Attach a section drawing…": "Schnittzeichnung anfügen…",
  "Back to the generated section": "Zurück zum erzeugten Schnitt",
  "Both points are set. Click again to start over.": "Beide Punkte sind gesetzt. Erneut klicken, um neu zu beginnen.",
  "Click the floor below the picture and below the projector, so the beam lands in the right place": "Boden unter der Bildfläche und unter dem Beamer anklicken, damit der Lichtkegel richtig liegt",
  "Click the floor directly below the picture": "Boden direkt unter der Bildfläche anklicken",
  "Now click the floor directly below the projector's lens": "Jetzt den Boden direkt unter dem Objektiv des Beamers anklicken",
  "Picture": "Bildfläche",
  "Projector": "Beamer",
  "Section drawing": "Schnittzeichnung",
  "Set points…": "Punkte setzen…",
  "Set the two floor points to see beam and person on the drawing.": "Die zwei Bodenpunkte setzen, dann erscheinen Lichtkegel und Person auf der Zeichnung.",
  "This file could not be read as a picture.": "Diese Datei ließ sich nicht als Bild lesen.",
  "Use the architect's section (PDF or picture) as the backdrop. Two clicks on its floor line place the beam on it.": "Den Schnitt des Architekten (PDF oder Bild) als Hintergrund verwenden. Zwei Klicks auf seine Bodenlinie legen den Lichtkegel darauf.",
  "Audience area — drag the frame to where people sit": "Zuschauerzone — am Rahmen dorthin ziehen, wo die Leute sitzen",
  "Drag to turn the audience area": "Ziehen dreht die Zuschauerzone",
  "Detail work needs the picture's vertical pixel count — nothing is judged until it is entered": "Detailarbeit braucht die vertikale Pixelzahl des Bildes — bis sie eingetragen ist, wird nichts bewertet",
  "recommended {a} – {b} m": "empfohlen {a} – {b} m",
  "recommended up to {b} m": "empfohlen bis {b} m",
  "The audience area reaches behind the picture": "Die Zuschauerzone reicht hinter die Bildfläche",
  "Front row {m} m too near": "Erste Reihe {m} m zu nah",
  "Seats too far to the side — {deg}° > {limit}°": "Plätze zu weit seitlich — {deg}° > {limit}°",
  "Last row {m} m too far — picture height at least {h} m": "Letzte Reihe {m} m zu weit — Bildhöhe mind. {h} m",
  "Last row {m} m too far": "Letzte Reihe {m} m zu weit",
  "Viewing task": "Nutzung",
  "What the picture is for decides from how far away it can still be read (AVIXA DISCAS)": "Die Nutzung bestimmt, aus welcher Entfernung das Bild noch lesbar ist (AVIXA DISCAS)",
  "Presentation (BDM)": "Präsentation (BDM)",
  "Detail work (ADM)": "Detailarbeit (ADM)",
  "Remove the audience area": "Zuschauerzone entfernen",
  "Puts a rectangle in front of the picture. Drag it to where people sit — it is checked against the recommended viewing distances.": "Legt ein Rechteck vor die Bildfläche. Dorthin ziehen, wo die Leute sitzen — es wird gegen die empfohlenen Betrachtungsabstände geprüft.",
  "Audience area": "Zuschauerzone",
  "Viewing": "Betrachtung",
  "Enlarge the picture to this height": "Das Bild auf diese Höhe vergrößern",
  "Height of the smallest character that must be read, in percent of the picture height. 3 % lets the farthest viewer sit 6 picture heights away.": "Höhe des kleinsten Zeichens, das lesbar sein muss, in Prozent der Bildhöhe. Bei 3 % darf der fernste Platz 6 Bildhöhen entfernt sein.",
  "Character": "Zeichenhöhe",
  "Vertical pixel count of the picture, e.g. 1200 for WUXGA": "Vertikale Pixelzahl des Bildes, z. B. 1200 bei WUXGA",
  "Pixels V": "Pixel vert.",
  "Eyes of a seated viewer above the floor, m. With the picture's lower edge it gives the closest seat.": "Augen eines sitzenden Zuschauers über dem Boden, m. Zusammen mit der Bildunterkante ergibt das den nächsten Platz.",
  "Eye height": "Augenhöhe",
  "good": "gut",
  "Colours the audience area by how well each seat sees the picture": "Färbt die Zuschauerzone danach, wie gut jeder Platz das Bild sieht",
  "Heatmap of the audience area": "Heatmap der Zuschauerzone",
  "Recommended viewing area (AVIXA): within 60° to the side, between the closest and the farthest seat": "Empfohlener Betrachtungsbereich (AVIXA): seitlich bis 60°, zwischen nächstem und fernstem Platz",
  "The dash-dotted outline in front of the picture: within 60° to the side, between the closest and the farthest seat. Switch it off for a calmer plan — the recommendation stays in this panel.": "Die strichpunktierte Linie vor der Bildfläche: seitlich bis 60°, zwischen nächstem und fernstem Platz. Für einen ruhigeren Plan abschalten — die Empfehlung bleibt hier im Panel stehen.",
  "Outline of the recommended area": "Umriss des empfohlenen Bereichs",
  "Draw the display in its true size and work out from where it can be read": "Das Display in echter Größe zeichnen und ermitteln, von wo es lesbar ist",
  "Plan display": "Display planen",
  "Display size": "Display",
  "Diagonal": "Diagonale",
  "The picture's resolution. For detail work it decides how far away the farthest seat may be.": "Die Auflösung des Bildes. Bei Detailarbeit bestimmt sie, wie weit der fernste Platz entfernt sein darf.",
  "Resolution": "Auflösung",
  "For a video wall or an unusual format: type the picture's width and height": "Für eine Videowand oder ein ungewöhnliches Format: Breite und Höhe des Bildes eintippen",
  "Remove display size": "Displaygröße entfernen",
  "Width × height of the picture": "Breite × Höhe des Bildes",
  "limit": "Grenze",
  "outside": "außerhalb",
  "Draws each symbol as the device's own outline at the plan's scale instead of a pictogram. A device without dimensions keeps the pictogram — enter them in the device editor.": "Zeichnet jedes Symbol als Umriss des Geräts im Maßstab des Plans statt als Piktogramm. Ein Gerät ohne Maße behält das Piktogramm — die Maße im Geräte-Editor eintragen.",
  "True size": "Maßstäblich",
  "Which two sides of the device are seen from above": "Welche zwei Seiten des Geräts man von oben sieht",
  "Width × depth (standing, hanging, on a wall)": "Breite × Tiefe (stehend, hängend, an der Wand)",
  "Width × height (flat in the ceiling)": "Breite × Höhe (flach in der Decke)",
  "Not in true size: the device has no width and height. Enter them in the device editor.": "Nicht maßstäblich: Dem Gerät fehlen Breite und Höhe. Im Geräte-Editor eintragen.",
  "Not in true size: the device has no width and depth. Enter them in the device editor.": "Nicht maßstäblich: Dem Gerät fehlen Breite und Tiefe. Im Geräte-Editor eintragen.",
  "Not in true size: no device is linked to this symbol.": "Nicht maßstäblich: Mit diesem Symbol ist kein Gerät verknüpft.",
  "Planning": "Planung",
  "Picture size, distance, brightness and viewing distances are on the Planning tab": "Bildgröße, Abstand, Helligkeit und Betrachtungsabstände stehen im Reiter „Planung“",
  "Plan the picture": "Bild planen",
  "Select a projector, a display or a coverage area on the plan to plan it here.": "Einen Beamer, ein Display oder einen Abdeckungsbereich auf dem Plan auswählen, um ihn hier zu planen.",
  "meeting room": "Besprechungsraum",
  "detail work": "Detailarbeit",
  "a presentation": "Präsentation",
  "enter the room light": "Raumlicht eintragen",
  "enter the display's brightness": "Helligkeit des Displays eintragen",
  "Room light": "Raumlicht",
  "Rectangle — around the device": "Rechteck — um das Gerät",
  "Rectangle": "Rechteck",
  "Length": "Länge",
  "How wide the area is, in metres on site.": "Wie breit die Fläche ist, in Metern vor Ort.",
  "{name} carries no more than {n} coverage areas.": "{name} trägt höchstens {n} Abdeckungsflächen.",
  "Height of the microphone above the floor. The higher it hangs, the less of the talker distance is left for the floor.": "Höhe des Mikrofons über dem Boden. Je höher es hängt, desto weniger bleibt vom Sprecherabstand für die Fläche.",
  "Mounted": "Höhe",
  "Height of a talker's mouth above the floor: about 1.2 m seated, 1.6 m standing.": "Höhe des Mundes über dem Boden: sitzend etwa 1,2 m, stehend 1,6 m.",
  "Talker": "Sprecher",
  "Where the middle of the area lies from the microphone, in metres along and across the direction the device faces. Dragging the area on the plan sets the same two numbers.": "Wo die Mitte der Fläche vom Mikrofon aus liegt, in Metern längs und quer zur Richtung des Geräts. Das Ziehen der Fläche auf dem Plan setzt dieselben zwei Zahlen.",
  "Shifted": "Versatz",
  "The maker states how far a talker may be from the microphone in a straight line. Taking off the height between mouth and microphone leaves the distance along the floor — the dashed circle on the plan. Worked out here from the maker's figure; the maker's own software does not draw it.": "Der Hersteller nennt, wie weit ein Sprecher in gerader Linie vom Mikrofon entfernt sein darf. Zieht man die Höhe zwischen Mund und Mikrofon ab, bleibt der Abstand am Boden — der gestrichelte Kreis auf dem Plan. Hier aus der Herstellerangabe gerechnet; die Software des Herstellers zeichnet ihn nicht.",
  "The maker states no talker distance for this model.": "Der Hersteller nennt für dieses Modell keinen Sprecherabstand.",
  "Talkers up to": "Sprecher bis",
  "from the point under it": "vom Punkt darunter",
  "of the area in reach": "der Fläche in Reichweite",
  "Area {n} of at most {max} on this microphone": "Fläche {n} von höchstens {max} an diesem Mikrofon",
  "steered at one seat": "auf einen Platz gerichtet",
  "Hangs higher than the {n} m the maker recommends.": "Hängt höher als die {n} m, die der Hersteller empfiehlt.",
  "At this height no seat in the area is within the talker distance.": "In dieser Höhe liegt kein Platz der Fläche im Sprecherabstand.",
  "The pale part of the area is farther than the talker distance of {n} m.": "Der blasse Teil der Fläche ist weiter entfernt als der Sprecherabstand von {n} m.",
  "More areas than the {n} this microphone carries.": "Mehr Flächen als die {n}, die dieses Mikrofon trägt.",
  "choose…": "wählen…",
  "What the room is for. It sets the scale the contrast is rated on and a usual room light to start from — a cinema needs far more contrast than a classroom.": "Wofür der Raum da ist. Bestimmt die Skala, auf der der Kontrast bewertet wird, und ein übliches Raumlicht als Startwert — ein Kino braucht viel mehr Kontrast als ein Klassenraum.",
  "Light of the room falling on the picture, in lux — measured on site, or the usual figure of the room chosen above. It is what turns black into grey.": "Licht des Raums, das auf die Bildfläche fällt, in Lux — vor Ort gemessen oder der übliche Wert des oben gewählten Raums. Es macht aus Schwarz Grau.",
  "Rating after Epson's Brightness & Contrast guide for this kind of room. The figures under the bar are the contrast at which one band ends and the next begins.": "Bewertung nach Epsons Leitfaden zu Helligkeit & Kontrast für diese Raumart. Die Zahlen unter dem Balken sind der Kontrast, bei dem eine Stufe endet und die nächste beginnt.",
  "Execution plan — hide the planning": "Ausführungsplan — Planung ausblenden",
  "Takes everything that only serves planning off the sheet and the export: cones, audience areas and heatmaps, the Wi-Fi heatmap, coverage areas and their colour keys. Symbols, pictures and walls stay. Nothing is deleted — untick to get the planning plan back.": "Nimmt alles vom Blatt und aus dem Export, was nur der Planung dient: Kegel, Zuschauerzonen und Heatmaps, die WLAN-Heatmap, Abdeckungsbereiche und ihre Farbschlüssel. Symbole, Bildflächen und Wände bleiben. Nichts wird gelöscht — Haken weg, und der Planungsplan ist wieder da.",
  "Luminance of the display in cd/m² (nits), from its datasheet": "Leuchtdichte des Displays in cd/m² (Nits), aus dem Datenblatt",
  "Estimated contrast with the room light on, after AVIXA ISCR: 7:1 passive viewing, 15:1 presentations, 50:1 detail work, 80:1 moving pictures. An estimate for planning — the standard itself is measured on site.": "Geschätzter Kontrast bei eingeschaltetem Raumlicht, nach AVIXA ISCR: 7:1 passives Betrachten, 15:1 Präsentation, 50:1 Detailarbeit, 80:1 Bewegtbild. Eine Schätzung für die Planung — die Norm selbst wird vor Ort gemessen.",
  "Contrast": "Kontrast",
  "{task} needs {n}:1": "{task} braucht {n}:1",
  "Too little contrast for {task}. It needs the room light on the picture at {lx} lx or less.": "Zu wenig Kontrast für {task}. Dafür darf das Raumlicht auf der Bildfläche höchstens {lx} lx betragen.",
  "Too little contrast for {task} — not reachable with this device even in the dark.": "Zu wenig Kontrast für {task} — mit diesem Gerät auch im Dunkeln nicht erreichbar.",
  "Contrast the device reaches within one picture (checkerboard), not the full-on/full-off or dynamic figure of the datasheet. An assumption until measured.": "Kontrast, den das Gerät innerhalb eines Bildes erreicht (Schachbrett), nicht der Ein/Aus- oder dynamische Wert aus dem Datenblatt. Eine Annahme, bis gemessen wird.",
  "Device contrast": "Gerätekontrast",
  "Share of the room light the display's front throws back. About 5 % for a matt panel, more for a glossy one.": "Anteil des Raumlichts, den die Displayfront zurückwirft. Etwa 5 % bei mattem Panel, mehr bei glänzendem.",
  "Reflection": "Reflexion",
  // Planunterlage drehen
  "TURN": "DREHEN",
  "Turn the plan a quarter turn to the left": "Plan um 90° nach links drehen",
  "Turn the plan a quarter turn to the right": "Plan um 90° nach rechts drehen",
  "Turn of the plan in degrees, clockwise": "Drehung des Plans in Grad, im Uhrzeigersinn",
  "Straighten": "Ausrichten",
  "Click two points along a wall — the plan turns so that wall runs straight": "Zwei Punkte entlang einer Wand anklicken — der Plan dreht sich, bis die Wand gerade läuft",
  "Click one end of a wall that should run straight across or straight down.": "Ein Ende einer Wand anklicken, die waagerecht oder senkrecht laufen soll.",
  "Click the other end — the plan turns so this line is straight.": "Das andere Ende anklicken — der Plan dreht sich, bis diese Linie gerade ist.",
  "Plan turned by {delta}° — it now stands at {total}°.": "Plan um {delta}° gedreht — er steht jetzt bei {total}°.",
  "That line is already straight — the plan stays as it is.": "Die Linie ist schon gerade — der Plan bleibt, wie er ist.",
  // Werkzeugleiste mit Reitern
  "Plan toolbar": "Plan-Werkzeugleiste",
  "Sheet": "Blatt",
  "Underlay": "Unterlage",
  "The architect's plan under the symbols: import, layers, walls, turn, calibrate": "Der Architektenplan unter den Symbolen: importieren, Ebenen, Wände, drehen, kalibrieren",
  "Size of the symbols and their numbers on paper": "Größe der Symbole und ihrer Nummern auf dem Papier",
  "Fold the toolbar away": "Werkzeugleiste einklappen",
  "Show the toolbar": "Werkzeugleiste zeigen",
  // Erklärtexte hinter „?“
  "Help": "Hilfe",
  "No groups yet.": "Noch keine Gruppe.",
  "Placeholders": "Platzhalter",
  "No lines yet.": "Noch keine Linien.",
  "Drop speakers that are wired to an amplifier on the schematic — they take their channel's line automatically on a loudspeaker plan — or press Sync.":
    "Lautsprecher setzen, die im Schaltplan an einer Endstufe hängen — im Beschallungsplan übernehmen sie die Linie ihres Kanals automatisch — oder die Übernahme anstoßen.",
  "No access points on this plan yet.": "Noch keine Access Points auf diesem Plan.",
  "Drop a UniFi AP from the device library onto the sheet — a symbol linked to a model with a radio counts as one.":
    "Einen UniFi-AP aus der Gerätebibliothek auf das Blatt ziehen — ein Symbol mit verknüpftem Funkmodell zählt als AP.",
  "Nothing placed yet.": "Noch nichts gesetzt.",
  "Drag a device from the list below onto the sheet, or use the Place tool.": "Ein Gerät aus der Liste unten auf das Blatt ziehen oder das Werkzeug Setzen benutzen.",
  "Type at least two letters above.": "Mindestens zwei Buchstaben oben eingeben.",
  // Mehrere Gewerke in einem Plan
  "Paper, scale and title block": "Papier, Maßstab und Schriftfeld",
  "Consecutive": "Fortlaufend",
  "Per amplifier line": "Je Verstärkerlinie",
  "Consecutive: 1, 2, 3 … or with the prefix below (AP1, AP2 …). Per amplifier line: 4.1, 4.2 … — a speaker wired to an amplifier channel takes that channel's line by itself. Symbols already placed keep their numbers.":
    "Fortlaufend: 1, 2, 3 … oder mit dem Präfix darunter (AP1, AP2 …). Je Verstärkerlinie: 4.1, 4.2 … — ein Lautsprecher am Endstufenkanal übernimmt dessen Linie von selbst. Schon gesetzte Symbole behalten ihre Nummern.",
  "Turn the device to face this way": "Gerät in diese Richtung drehen",
  "The area stays where it looks; the device symbol turns to face the same way.": "Der Bereich bleibt, wo er hinschaut; das Gerätesymbol dreht sich in dieselbe Richtung.",
  "Panel width": "Breite der Seitenleiste",
  "Drag to make the panel wider or narrower — double-click for the standard width": "Ziehen macht die Seitenleiste breiter oder schmaler — Doppelklick setzt die Standardbreite",
  // Right panel: layers pinned on top, properties below (30.11.2026)
  "A layer is one legend row — a color, a shape and the model it stands for. The eye takes it off the sheet, out of the legend and out of the PDF; nothing is deleted. Click a layer to place on it and to set it under Properties.": "Eine Ebene ist eine Zeile der Legende — Farbe, Form und das Modell, für das sie steht. Das Auge nimmt sie vom Blatt, aus der Legende und aus dem PDF; gelöscht wird nichts. Ein Klick auf eine Ebene setzt die nächsten Symbole darauf und zeigt ihre Einstellungen unter Eigenschaften.",
  "Drag to give the layers more or less room — double-click for the standard height": "Ziehen gibt den Ebenen mehr oder weniger Platz — Doppelklick setzt die Standardhöhe",
  "Height of the layers": "Höhe der Ebenen",
  "Layers and properties": "Ebenen und Eigenschaften",
  "Nothing selected — these settings apply to every symbol on the active layer.": "Nichts ausgewählt — diese Einstellungen gelten für alle Symbole der aktiven Ebene.",
  "On the sheet and in the PDF — click to switch this layer off": "Auf dem Blatt und im PDF — Klick blendet diese Ebene aus",
  // Pegelkarte (SPEC-lautsprecher-pegel.md)
  "Loudspeaker level map": "Pegelkarte Lautsprecher",
  "Show the level map": "Pegelkarte anzeigen",
  "Show cancellations": "Auslöschungen zeigen",
  "Share of the area at each level": "Anteil der Fläche je Pegelstufe",
  "Level at listening height": "Pegel auf Hörhöhe",
  "Third-octave instead of octave": "Terzband statt Oktave",
  "Averages the phase over a third-octave around the band's centre instead of the whole octave. Notches stay deep further from the loudspeakers — the sharper picture a subwoofer set-up is judged by.": "Mittelt die Phase über ein Terzband um die Bandmitte statt über die ganze Oktave. Auslöschungen bleiben weiter weg von den Lautsprechern tief — das schärfere Bild, an dem man eine Subwoofer-Aufstellung beurteilt.",
  "Walls reflect (up to 250 Hz)": "Wände reflektieren (bis 250 Hz)",
  "The plan's walls act as mirrors in the bands up to 250 Hz: a wall right behind a subwoofer makes it louder, a wall a quarter wavelength behind it digs a hole in front of it, and a right-angled corner adds the bounce off both walls. Each loudspeaker is mirrored in its six nearest walls.": "Die Wände des Plans wirken in den Bändern bis 250 Hz als Spiegel: Eine Wand direkt hinter einem Subwoofer macht ihn lauter, eine Wand eine Viertelwellenlänge dahinter reißt ein Loch davor, und eine rechtwinklige Ecke bringt die Reflexion über beide Wände dazu. Jeder Lautsprecher wird in seinen sechs nächsten Wänden gespiegelt.",
  "Floor reflects (up to 250 Hz)": "Boden reflektiert (bis 250 Hz)",
  "Ceiling reflects (up to 250 Hz)": "Decke reflektiert (bis 250 Hz)",
  "Noise": "Störgeräusch",
  "Bridged with CH {n}": "Gebrückt mit CH {n}",
  "CH {pair} bridged into one output": "CH {pair} zu einem Ausgang gebrückt",
  "The channel is bridged with the other one of its pair into one output: twice the voltage and power, and the minimum load doubles. The other channel feeds nothing.": "Der Kanal ist mit dem anderen seines Paars zu einem Ausgang gebrückt: doppelte Spannung und Leistung, die Mindestlast verdoppelt sich. Der andere Kanal speist nichts.",
  "Critical distance {m} m (1 kHz)": "Hallradius {m} m (1 kHz)",
  "Simulation of “{name}”": "Simulation von „{name}“",
  "Area": "Fläche",
  "Point": "Punkt",
  "Parts": "Stückliste",
  "Pol.": "Pol.",
  "Crossover Hz": "Trennung Hz",
  "Sum": "Summe",
  "as energy": "energetisch",
  "with phase, octave": "mit Phase, Oktave",
  "with phase, third-octave": "mit Phase, Terz",
  "floor": "Boden",
  "ceiling": "Decke",
  "down": "nach unten",
  "continued": "Fortsetzung",
  "pink noise, every loudspeaker at its tap": "Rosa Rauschen, jeder Lautsprecher an seinem Abgriff",
  "pink noise, every loudspeaker at its maximum": "Rosa Rauschen, jeder Lautsprecher am Maximum",
  "Report (PDF)": "Bericht (PDF)",
  "This plan alone: top view, side section and the report with figures and loudspeakers.": "Nur dieser Plan: Draufsicht, Seitenschnitt und der Bericht mit Kennzahlen und Lautsprechern.",
  "Computed from the manufacturers' loudspeaker data; a planning aid, not a measurement.": "Berechnet aus den Lautsprecherdaten der Hersteller; eine Planungshilfe, keine Messung.",
  "Select one ceiling loudspeaker as the pattern first.": "Erst einen Deckenlautsprecher als Vorlage auswählen.",
  "Distribute loudspeakers": "Lautsprecher verteilen",
  "wide": "weit",
  "medium": "mittel",
  "dense": "dicht",
  "Background noise in the room, A-weighted. With it or with the room's reverberation, listening areas and measuring points show the speech transmission index (STI) — an estimate.": "Störgeräusch im Raum, A-bewertet. Damit oder mit dem Nachhall des Raums zeigen Hörflächen und Messpunkte den Sprachübertragungsindex (STI) – eine Schätzung.",
  "Room modes": "Raummoden",
  "Rectangular rooms only: the walls left, right, above and below a loudspeaker on the sheet are taken as its room. In the low bands the room's resonances replace the mirrors and the reverberation; they ring down with the reverb time typed below.": "Nur rechteckige Räume: Die Wände links, rechts, über und unter einem Lautsprecher auf dem Blatt gelten als sein Raum. In den tiefen Bändern ersetzen die Resonanzen des Raums Spiegel und Nachhall; sie klingen mit der unten eingetragenen Nachhallzeit ab.",
  "No closed rectangular room around a loudspeaker.": "Kein geschlossener rechteckiger Raum um einen Lautsprecher.",
  "modes up to {hz} Hz": "Moden bis {hz} Hz",
  "too large for modes": "zu groß für Moden",
  "Low-pass": "Tiefpass",
  "High-pass": "Hochpass",
  "Switches the loudspeaker off in the simulation: it is left out of the level map and drawn pale. On the floorplan nothing changes.": "Schaltet den Lautsprecher in der Simulation aus: Er fehlt in der Pegelkarte und wird blass gezeichnet. Am Grundriss ändert sich nichts.",
  "Hidden — not in the map": "Ausgeblendet – nicht in der Karte",
  "Hide a group to see what the others do alone — the subwoofers without the tops, one zone without the next. Hidden loudspeakers are left out of the level map and drawn pale; single loudspeakers are hidden under Mounting.": "Blende eine Gruppe aus, um zu sehen, was die anderen allein tun – die Subwoofer ohne die Tops, eine Zone ohne die nächste. Ausgeblendete Lautsprecher fehlen in der Pegelkarte und werden blass gezeichnet; einzelne Lautsprecher blendest du unter Montage aus.",
  "Show these loudspeakers": "Diese Lautsprecher einblenden",
  "Hide these loudspeakers": "Diese Lautsprecher ausblenden",
  "{n} hidden": "{n} ausgeblendet",
  "Crossover on the loudspeaker, 24 dB per octave: a low-pass for a subwoofer (80 to 120 Hz), a high-pass for the tops above it. Empty: full range, as the manufacturer's data describes the cabinet.": "Trennung am Lautsprecher, 24 dB je Oktave: ein Tiefpass für einen Subwoofer (80 bis 120 Hz), ein Hochpass für die Tops darüber. Leer: voller Bereich, so wie die Herstellerdaten die Box beschreiben.",
  "The floor acts as a mirror for every loudspeaker in the bands up to 250 Hz: a flown one gets a second arrival off the floor, and a notch where that is half a wavelength late. A loudspeaker up to 0.5 m above the floor is always mirrored in it, also without phase — that is the almost 6 dB a subwoofer gains on the floor.": "Der Boden wirkt bei jedem Lautsprecher in den Bändern bis 250 Hz als Spiegel: Ein geflogener bekommt eine zweite Ankunft vom Boden und eine Auslöschung, wo sie eine halbe Wellenlänge zu spät kommt. Ein Lautsprecher bis 0,5 m über dem Boden wird immer gespiegelt, auch ohne Phase — das sind die fast 6 dB, die ein Subwoofer auf dem Boden gewinnt.",
  "Room reverberation": "Nachhall des Raums",
  "Adds the room's reverberant level to the direct sound: the same everywhere, from the loudspeakers' sound power, the room's volume and its reverberation time (Sabine). It shows how far the direct sound stays above the room — not echoes, not the room's modes.": "Addiert zum Direktschall den Hallpegel des Raums: überall gleich, aus der Schallleistung der Lautsprecher, dem Raumvolumen und der Nachhallzeit (Sabine). Das zeigt, wie weit der Direktschall über dem Raum bleibt — keine Echos, keine Raummoden.",
  "Reverb time": "Nachhallzeit",
  "Volume": "Volumen",
  "Direct sound and room are equal {m} m in front of a loudspeaker (critical distance at 1 kHz).": "Direktschall und Raum sind {m} m vor einem Lautsprecher gleich laut (Hallradius bei 1 kHz).",
  "At maximum level": "Bei Maximalpegel",
  "Draws every loudspeaker at the highest level its data allows instead of at its tap — what the system can deliver at most. Loudspeakers whose data states no maximum stay at their tap.": "Zeichnet jeden Lautsprecher mit dem höchsten Pegel, den seine Daten erlauben, statt mit seinem Abgriff — was die Anlage höchstens liefern kann. Lautsprecher ohne Angabe eines Maximums bleiben bei ihrem Abgriff.",
  "Level trim on the loudspeaker, in dB.": "Pegelkorrektur am Lautsprecher, in dB.",
  "Delay": "Delay",
  "Delay on the loudspeaker's signal. It shows with “Show cancellations”: 1 ms is 34 cm of path.": "Verzögerung des Signals am Lautsprecher. Wirkt mit „Auslöschungen zeigen“: 1 ms sind 34 cm Laufweg.",
  "Polarity reversed": "Polarität gedreht",
  "Reverses the loudspeaker's polarity — one half of a cardioid subwoofer set-up. It shows with “Show cancellations”.": "Dreht die Polarität des Lautsprechers — die eine Hälfte einer Cardioid-Aufstellung von Subwoofern. Wirkt mit „Auslöschungen zeigen“.",
  "Adds the loudspeakers with the phase of their path lengths instead of as energy. Where two loudspeakers on the same signal are equally far away they reinforce each other; beside that they cancel. Clear at low frequencies, washed out at high ones. It assumes the same signal on all loudspeakers; delay and polarity are set per loudspeaker under Mounting. EASE Focus draws the energy sum, which is this switch turned off.": "Addiert die Lautsprecher mit der Phase ihrer Laufwege statt als Energie. Wo zwei Lautsprecher mit demselben Signal gleich weit entfernt sind, verstärken sie sich; daneben löschen sie sich aus. Bei tiefen Tönen deutlich, bei hohen verwaschen. Angenommen ist dasselbe Signal auf allen Lautsprechern; Delay und Polarität stellst du je Lautsprecher unter Montage ein. EASE Focus zeichnet die Energiesumme, also diesen Schalter ausgeschaltet.",
  "Direct sound on the listening plane, from each loudspeaker's sensitivity, directivity, tap and mounting height. No room in it: no reflections, no reverberation — in a real room it is louder and more even away from the loudspeakers than this shows.":
    "Direktschall auf der Hörebene, aus Empfindlichkeit, Richtwirkung, Abgriff und Montagehöhe jedes Lautsprechers. Ohne Raum: keine Reflexionen, kein Nachhall — im echten Raum ist es abseits der Lautsprecher lauter und gleichmäßiger, als die Karte zeigt.",
  "No loudspeakers on this plan yet.": "Noch keine Lautsprecher auf diesem Plan.",
  "{n} of {total} loudspeaker(s) in the map": "{n} von {total} Lautsprecher(n) in der Karte",
  "{n} without acoustic data": "{n} ohne Akustikdaten",
  "{n} at an assumed 1 W": "{n} mit angenommenen 1 W",
  "Shows": "Zeigt",
  "Broadband, A-weighted": "Breitband, A-bewertet",
  "Broadband, C-weighted": "Breitband, C-bewertet",
  "Coverage cones": "Abstrahlkegel",
  "Where each loudspeaker is 6 dB below its axis at 2 kHz, from its own data.": "Wo jeder Lautsprecher bei 2 kHz 6 dB unter seiner Achse liegt – aus seinen eigenen Daten.",
  "Listening height": "Hörebene",
  "Height of the listeners' ears above the floor: 1.2 m seated, 1.7 m standing.": "Höhe der Ohren über dem Boden: 1,2 m sitzend, 1,7 m stehend.",
  "Sample spacing on paper. Finer is smoother and slower.": "Abtastweite auf dem Papier. Feiner ist glatter und langsamer.",
  "Mounting": "Montage",
  "— {n} selected loudspeaker(s)": "— {n} ausgewählte(r) Lautsprecher",
  "— all {n} loudspeaker(s) of the plan": "— alle {n} Lautsprecher des Plans",
  "Select loudspeakers on the plan to set them alone; with none selected the fields set every loudspeaker of the plan. An empty field goes back to the model's default. Where the selected loudspeakers differ, the field is empty.":
    "Lautsprecher auf dem Plan auswählen, um nur sie einzustellen; ohne Auswahl gelten die Felder für alle Lautsprecher des Plans. Ein leeres Feld setzt auf die Vorgabe des Modells zurück. Wo sich die gewählten Lautsprecher unterscheiden, bleibt das Feld leer.",
  "Height of the loudspeaker above the floor.": "Höhe des Lautsprechers über dem Boden.",
  "A box: how far it is tilted down from the horizontal. A ceiling speaker: how far it is tilted off straight down, towards where its symbol points.":
    "Box: Neigung aus der Waagerechten nach unten. Deckenlautsprecher: Neigung aus der Senkrechten, in die Richtung, in die das Symbol zeigt.",
  "Tilt": "Neigung",
  "{n} loudspeaker(s) driven above their rating — the map shows a level they cannot hold.":
    "{n} Lautsprecher über der Dauerbelastbarkeit betrieben — die Karte zeigt einen Pegel, den sie nicht halten.",
  "{n} loudspeaker(s) on datasheet figures instead of measured directivity.":
    "{n} Lautsprecher mit Datenblattwerten statt gemessener Richtwirkung.",
  // Simulationsplan
  "Loudspeaker simulation": "Lautsprecher-Simulation",
  "The level map is drawn on a plan of its own, the Simulationsplan. It takes this floorplan's building and loudspeakers and follows every change made here.":
    "Die Pegelkarte liegt auf einem eigenen Plan, dem Simulationsplan. Er übernimmt Gebäude und Lautsprecher dieses Grundrisses und folgt jeder Änderung hier.",
  "Place a loudspeaker on this floorplan first.": "Zuerst einen Lautsprecher auf diesen Grundriss setzen.",
  "Create Simulationsplan": "Simulationsplan anlegen",
  "Create another Simulationsplan": "Weiteren Simulationsplan anlegen",
  "Top view": "Draufsicht",
  "Side section": "Seitenschnitt",
  "Simulation of “{name}” — the building comes from that floorplan. Moving, turning and mounting a loudspeaker here changes it on the floorplan too.":
    "Simulation von „{name}“ — das Gebäude kommt aus diesem Grundriss. Verschieben, Drehen und Montage eines Lautsprechers hier ändern ihn auch im Grundriss.",
  "The floorplan this simulation belonged to no longer exists.": "Den Grundriss zu dieser Simulation gibt es nicht mehr.",
  "Open the floorplan": "Grundriss öffnen",
  "Add a Simulationsplan for “{name}” — the loudspeaker level map, top view and side section": "Simulationsplan für „{name}“ anlegen — Pegelkarte der Lautsprecher, Draufsicht und Seitenschnitt",
  "Add a Simulationsplan — open the floorplan it is for first": "Simulationsplan anlegen — zuerst den Grundriss öffnen, zu dem er gehören soll",
  'Delete Simulationsplan "{name}"? Its map settings and listening areas are removed; the floorplan and its loudspeakers stay.': "Simulationsplan „{name}“ löschen? Karteneinstellungen und Hörflächen gehen verloren; der Grundriss und seine Lautsprecher bleiben.",
  'Delete floorplan "{name}" and its {n} Simulationsplan(s)? The underlay and every symbol on it are removed; devices stay on the schematic.': "Grundriss „{name}“ und seine {n} Simulationspläne löschen? Unterlage und alle Symbole darauf werden entfernt; die Geräte bleiben im Schaltplan.",
  "Loudspeakers": "Lautsprecher",
  "Drag a loudspeaker on the top view to move it; click it to aim it. R turns it, Shift+R the other way.": "In der Draufsicht einen Lautsprecher ziehen, um ihn zu verschieben; anklicken, um ihn auszurichten. R dreht ihn, Umschalt+R in die andere Richtung.",
  "Snapshots": "Snapshots",
  "A snapshot keeps where every loudspeaker stands, which way it points and how it is mounted. Click one to put the loudspeakers back like that — on the floorplan too. Double-click to rename.":
    "Ein Snapshot merkt sich, wo jeder Lautsprecher steht, wohin er zeigt und wie er montiert ist. Ein Klick stellt die Lautsprecher wieder so — auch im Grundriss. Doppelklick benennt um.",
  "Save the arrangement as it is now, move and turn the loudspeakers, save again — and jump between the two.": "Die Aufstellung von jetzt speichern, Lautsprecher verschieben und drehen, wieder speichern — und zwischen beiden springen.",
  "Name of the snapshot": "Name des Snapshots",
  "The loudspeakers stand as this snapshot has them": "Die Lautsprecher stehen so, wie dieser Snapshot sie hat",
  "Put the loudspeakers back as this snapshot has them": "Lautsprecher so stellen, wie dieser Snapshot sie hat",
  "Delete this snapshot": "Diesen Snapshot löschen",
  "{n} selected": "{n} ausgewählt",
  "Which way the loudspeaker points on the plan: 0° is to the right, 90° down the sheet.": "Wohin der Lautsprecher auf dem Plan zeigt: 0° ist nach rechts, 90° auf dem Blatt nach unten.",
  "Direction": "Richtung",
  "The side section is cut along the line A–B on the top view. Drag its ends there, or cut through a loudspeaker along the way it points. Switch between top view and side section in the bar above the plan.":
    "Der Seitenschnitt liegt entlang der Linie A–B in der Draufsicht. Dort an den Enden ziehen, oder durch einen Lautsprecher in seine Abstrahlrichtung schneiden. Umschalten zwischen Draufsicht und Seitenschnitt in der Leiste über dem Plan.",
  "Floor to ceiling. Empty: half a metre above the highest loudspeaker, at least 3 m.": "Boden bis Decke. Leer: ein halber Meter über dem höchsten Lautsprecher, mindestens 3 m.",
  "Select one loudspeaker on the top view first.": "Zuerst in der Draufsicht einen Lautsprecher auswählen.",
  "Cut through the selected loudspeaker": "Schnitt durch den gewählten Lautsprecher",
  "Reset the section line": "Schnittlinie zurücksetzen",
  "No loudspeaker with acoustic data on this plan — nothing to cut through.": "Kein Lautsprecher mit Akustikdaten auf diesem Plan — nichts zu schneiden.",
  "along the section line, m": "entlang der Schnittlinie, m",
  "Drag to tilt the loudspeaker": "Ziehen stellt die Neigung",
  "Drag up or down to set the mounting height": "Nach oben oder unten ziehen stellt die Montagehöhe",
  "beside the cut": "neben dem Schnitt",
  "Listening areas": "Hörflächen",
  "Air": "Luft",
  "r.h.": "r. F.",
  "Temperature and relative humidity of the air. Cold or dry air takes more of the highs over a distance; the temperature also sets the speed of sound. 20 °C and 60 % is what EASE Focus assumes.": "Temperatur und relative Feuchte der Luft. Kalte oder trockene Luft nimmt den Höhen über die Entfernung mehr weg; die Temperatur bestimmt außerdem die Schallgeschwindigkeit. 20 °C und 60 % nimmt EASE Focus an.",
  "Rising floor (grandstand)": "Ansteigender Boden (Tribüne)",
  "The floor of this area rises evenly in one direction, like a grandstand or a raked auditorium. Give the height of the floor at the front and at the back; the listeners' ears are the listening height above it. The map and the figures inside the area follow the slope.": "Der Boden dieser Fläche steigt gleichmäßig in eine Richtung an, wie bei einer Tribüne oder einem ansteigenden Saal. Gib die Höhe des Bodens vorn und hinten an; die Ohren der Zuhörer liegen um die Hörebene darüber. Karte und Kennzahlen folgen innerhalb der Fläche der Steigung.",
  "at the front": "vorn",
  "at the back": "hinten",
  "rises towards": "steigt nach",
  "Direction on the sheet in degrees, clockwise, 0 = to the right.": "Richtung auf dem Blatt in Grad, im Uhrzeigersinn, 0 = nach rechts.",
  "Measuring points": "Messpunkte",
  "A seat whose level is reported in every octave band — the frequency response of the whole system there, with everything switched on above (cancellations, walls, room, air). Drag the point on the sheet to another seat. The bars are unweighted band levels; the figure beside the name is the A-weighted sum.": "Ein Platz, dessen Pegel in jedem Oktavband ausgewiesen wird – der Frequenzgang der ganzen Anlage an dieser Stelle, mit allem, was oben eingeschaltet ist (Auslöschungen, Wände, Raum, Luft). Zieh den Punkt auf dem Blatt an einen anderen Platz. Die Balken sind unbewertete Bandpegel; die Zahl neben dem Namen ist die A-bewertete Summe.",
  "Name of the measuring point": "Name des Messpunkts",
  "Remove this measuring point": "Diesen Messpunkt entfernen",
  "No loudspeaker reaches this point.": "Kein Lautsprecher erreicht diesen Punkt.",
  "Where people sit or stand. Each area reports the quietest and loudest spot, the mean, and how much of it lies within ±3 dB of the mean. On the sheet: drag the outline to move it, a corner to reshape it; double-click the outline for a new corner, a corner to remove it.":
    "Wo Menschen sitzen oder stehen. Jede Fläche nennt die leiseste und lauteste Stelle, das Mittel und den Anteil innerhalb ±3 dB um das Mittel. Auf dem Blatt: am Umriss ziehen verschiebt, an einer Ecke ziehen formt um; Doppelklick auf den Umriss setzt eine neue Ecke, Doppelklick auf eine Ecke entfernt sie.",
  "Area {n}": "Fläche {n}",
  "Name of the listening area": "Name der Hörfläche",
  "Remove this listening area": "Diese Hörfläche entfernen",
  "mean": "Mittel",
  "spread": "Spanne",
  "within ±3 dB": "innerhalb ±3 dB",
  "not reached": "nicht erreicht",
  "No loudspeaker reaches this area.": "Kein Lautsprecher erreicht diese Fläche.",
  "Radiates": "Strahlt",
  "down, at the floor": "nach unten",
  "along the symbol's direction": "in Symbolrichtung",
  "Properties": "Eigenschaften",
  "Select something on the plan to set it here — or add a layer above.": "Etwas auf dem Plan auswählen, um es hier einzustellen — oder oben eine Ebene anlegen.",
  "Shape, color and picture of this symbol's layer — they apply to every symbol on it": "Form, Farbe und Bild der Ebene dieses Symbols — sie gelten für alle Symbole darauf",
  "Switched off — not on the sheet, not in the PDF; click to draw it again": "Ausgeblendet — nicht auf dem Blatt, nicht im PDF. Klick zeigt sie wieder",
  // Beams and trusses (01.12.2026)
  "Beam": "Balken",
  "Truss": "Traverse",
  "Structure": "Bauteil",
  "Structures ({n})": "Bauteile ({n})",
  "Truss type": "Traversentyp",
  "Underside": "Unterkante",
  "Arrows move it, R turns it.": "Pfeiltasten verschieben, R dreht.",
  "Beams and trusses: draw them with": "Balken und Traversen: zeichnen mit",
  "Copy it, offset slightly": "Kopieren, leicht versetzt",
  "Draw a beam or a truss: click along its run, click the last point again or press Enter to finish, Esc to abandon. Type, width and height are set under Properties.": "Balken oder Traverse zeichnen: entlang des Verlaufs klicken, den letzten Punkt noch einmal anklicken oder Enter zum Abschließen, Esc zum Verwerfen. Typ, Breite und Höhe stellst du unter Eigenschaften ein.",
  "Filed under a layer, it switches off with it — on the sheet and in the PDF.": "Einer Ebene zugeordnet, wird es mit ihr ausgeblendet — auf dem Blatt und im PDF.",
  "Height of the underside above the floor, written next to it as UK.": "Höhe der Unterkante über dem Boden, daneben als UK beschriftet.",
  "Real width in millimetres; drawn to the plan's scale.": "Echte Breite in Millimetern; maßstäblich gezeichnet.",
  "e.g. HEB 300": "z. B. HEB 300",
  "e.g. Truss front": "z. B. Traverse vorne",
  "on the sheet like a wall run. They are drawn at their real width, a beam dashed (it is overhead), a truss with its lacing, and labelled with type, length and underside height.": "auf dem Blatt, wie eine Wand. Sie werden in echter Breite gezeichnet, ein Balken gestrichelt (er liegt über Kopf), eine Traverse mit ihren Diagonalen, und mit Typ, Länge und Unterkante beschriftet.",
  "Beams and trusses in the legend": "Balken und Traversen in der Legende",
  "One row per truss type and for the beams, with the total length — only when the plan has some.": "Eine Zeile je Traversentyp und für die Balken, mit der Gesamtlänge — nur wenn der Plan welche hat.",
  "total": "gesamt",
  // Structure appearance (01.12.2026)
  "Apply to all {n} beams": "Auf alle {n} Balken übertragen",
  "Apply to all {n} trusses": "Auf alle {n} Traversen übertragen",
  "Back to the default": "Zurück zum Standard",
  "Colour": "Farbe",
  "Drag it or its corner points; arrows move it, R turns it.": "Ziehen verschiebt, die Eckpunkte ändern den Verlauf; Pfeiltasten verschieben, R dreht.",
  "Fill": "Füllung",
  "Line weight on paper, in millimetres.": "Linienstärke auf dem Papier, in Millimetern.",
  "Line weight": "Linienstärke",
  "Text size": "Schriftgröße",
  "UK height": "UK-Höhe",
  "above": "oben",
  "below": "unten",
  "dashed": "gestrichelt",
  "show": "anzeigen",
  "solid": "durchgezogen",
  // Right-click menu for everything on the sheet (08.12.2026)
  "Copy {n} symbols": "{n} Symbole kopieren",
  "Dimension": "Maßkette",
  "Edit text": "Text bearbeiten",
  "Frame": "Rahmen",
  "Legend": "Legende",
  "Listening area here": "Hörfläche hier",
  "Listening area": "Hörfläche",
  "Make it a beam": "Zum Balken machen",
  "Make it a truss": "Zur Traverse machen",
  "Measuring point here": "Messpunkt hier",
  "Note here": "Notiz hier",
  "Paste here": "Hier einfügen",
  "Remove the display": "Display entfernen",
  "Remove the projection": "Projektion entfernen",
  "Remove the underlay": "Unterlage entfernen",
  "Sets a copy down beside it.": "Legt eine Kopie daneben.",
  "Circuit": "Stromkreis",
  "No circuit": "Kein Stromkreis",
  "— none —": "— keiner —",
  "— no longer there —": "— gibt es nicht mehr —",
  "The breaker and cable this symbol hangs on. Applies to the whole selection; the tag next to the symbol shows the breaker.": "Sicherung und Leitung, an der das Symbol hängt. Gilt für die ganze Auswahl; das Schild am Symbol zeigt die Sicherung.",
  "New circuit from the selection: a breaker with its cable in the distribution board, and the selection on it": "Neuer Stromkreis aus der Auswahl: LS mit Abgang im Verteiler, die Auswahl hängt daran",
  "Behind which RCD or fuse the breaker goes": "Hinter welchen FI oder welche Sicherung der LS kommt",
  "Breaker and cable": "Sicherung und Leitung",
  "Where the cable goes, e.g. Steckdosen Küche": "Wohin die Leitung geht, z. B. Steckdosen Küche",
  "{n} symbols point at a circuit that is no longer there — marked with a red ? on the plan": "{n} Symbole zeigen auf einen Stromkreis, den es nicht mehr gibt — im Plan mit rotem ? markiert",
  "Symbols with a circuit, of all symbols on this plan": "Symbole mit Stromkreis, von allen Symbolen des Plans",
  "Colour by circuit: a ring per symbol in its circuit's colour, grey and dashed without one — on the sheet and in the PDF": "Nach Stromkreis einfärben: Ring je Symbol in der Farbe seines Stromkreises, ohne Stromkreis grau gestrichelt — auf dem Blatt und im PDF",
  "Circuit tags are off — not on the sheet, not in the PDF; click to draw them again": "Stromkreis-Schilder sind aus — nicht auf dem Blatt, nicht im PDF; Klick blendet sie wieder ein",
  "Circuit tags are on the sheet and in the PDF — click to switch them off": "Stromkreis-Schilder stehen auf dem Blatt und im PDF — Klick blendet sie aus",
};
