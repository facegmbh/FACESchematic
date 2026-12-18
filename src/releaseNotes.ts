/**
 * "What's new" — what changed for the user since they last opened the app (SPEC-release-notes.md).
 *
 * The list is written by hand, in the user's words, not generated from commits: a commit says
 * "Migration v52" or "Task 69", the user wants to know what they can do now. Add an entry with
 * every change a user would notice, newest first.
 *
 * Ids are the release date, `YYYY-MM-DD`; a second release on the same day gets a letter,
 * `2026-11-30b`. They compare as strings, which is how "after the last seen one" is decided.
 */

export interface ReleaseNoteItem {
  /** Where in the app, e.g. "Grundriss", "Verteiler", "Claude". */
  area: string;
  /** One or two sentences, in German, addressing the user with "du". */
  text: string;
}

export interface ReleaseNote {
  id: string;
  items: ReleaseNoteItem[];
}

/** Newest first. */
export const RELEASE_NOTES: ReleaseNote[] = [
  {
    id: "2026-12-18",
    items: [
      { area: "Claude", text: "Claude kann jetzt Verteiler lesen und bauen, auch über Odoo: Seite anlegen, Einspeisung, FI-Gruppen mit ihren LS, Abgänge mit Klemmen, Aktoren mit Kanälen, KNX-Linien und Gehäuse. Ändern, Entfernen und Leeren gehen ebenso, jeder Auftrag ist ein Rückgängig-Schritt." },
    ],
  },
  {
    id: "2026-12-17",
    items: [
      { area: "Grundriss", text: "Symbole aus der Palette landen in der aktiven Ebene oder in „Elektro“ bzw. „Sicherheitstechnik“ – nicht mehr in einer eigenen Ebene je Zeichen. Jedes Symbol behält sein Zeichen; die Legende hat eine Zeile je Zeichen mit Anzahl, den Text änderst du in der Ebene." },
      { area: "Grundriss", text: "„Zeichen…“ in den Eigenschaften und im Rechtsklick-Menü gibt ausgewählten Symbolen ein anderes Zeichen. Das Umbenennen einer Ebene ändert ihr Zeichen nicht mehr." },
      { area: "Grundriss", text: "Steckdosen, Datendosen, Leuchten und Verteiler werden am Zeichen erkannt, nicht mehr nur am Ebenennamen: Eine Keystone-Duplex-Dose in „Elektro“ belegt zwei Patchfeld-Ports, die Stromkreisliste zählt „3 × Schutzkontaktsteckdose, 1 × Leuchte“, die FI-Prüfung findet Steckdosen auch dort." },
      { area: "Grundriss", text: "⟲ und ⟳ in den Symbol-Eigenschaften drehen um 90°; der feine Schritt bleibt auf R / Shift+R. Mehrere ausgewählte Symbole drehen jedes von seinem eigenen Winkel aus – vorher bekamen alle den Winkel des ersten." },
      { area: "Claude", text: "Claude legt in einer Ebene „Elektro“ Steckdosen, Schalter und Leuchten mit je eigenem Zeichen an, statt einer Ebene je Zeichen. Normzeichen bleiben auch dort schwarz, nur „Weißer Hintergrund“ ist möglich." },
      { area: "Grundriss", text: "„Zeichen…“ gibt es jetzt auch für Symbole, die mit einem Gerät im Schaltplan verbunden sind, solange ihre Ebene nicht zu einem Gerätemodell gehört." },
    ],
  },
  {
    id: "2026-12-16",
    items: [
      { area: "Grundriss", text: "Normzeichen aus BHE und EN 60617 bleiben schwarz – auf dem Bildschirm, im PDF und in der Legende. Einstellbar ist nur noch „Weißer Hintergrund“; „farbig“, Füllfarbe, Form und Umriss fallen bei diesen Ebenen weg. Die Ebenenfarbe bleibt für Anzeigebalken und Abdeckung." },
    ],
  },
  {
    id: "2026-12-15d",
    items: [
      { area: "Kabelliste", text: "Läuft eine Verbindung über ein Patchfeld, ist Kabel A jetzt immer das Patchkabel am Switch – auch wenn die Linie vom Gerät zum Switch gezogen ist. Von Hand vergebene Kabelnamen bleiben am selben Kabel." },
      { area: "Grundriss", text: "Eine Datendose bleibt an ihrem Port, wenn du am Patchfeld Ports ausblendest oder umsortierst; die Nummer wandert mit. Hat der Port keine Nummer mehr, steht „PP1.?“ an der Dose." },
      { area: "Grundriss", text: "Datendosen lassen sich nur noch auf echte Patchfelder legen, nicht auf Wanddosen aus dem Schema. Alte Patchfelder mit getrennten Ein- und Ausgängen bieten ihre Plätze einmal an (24 statt 48)." },
    ],
  },
  {
    id: "2026-12-15c",
    items: [
      { area: "Grundriss", text: "Symbole, Notizen, Legende und Flächen lassen sich wieder flüssig ziehen, auch auf Plänen mit großer PDF-Unterlage. Eine Ziehbewegung ist jetzt ein einziger Rückgängig-Schritt." },
    ],
  },
  {
    id: "2026-12-15b",
    items: [
      { area: "Grundriss", text: "Neue Symbole unter Elektro › Steckdosen: Fernmeldesteckdose mit einem Keystone (Simplex) und mit zwei (Duplex). Sie gelten als Datendose mit 1 bzw. 2 Ports und lassen sich auf ein Patchfeld legen." },
    ],
  },
  {
    id: "2026-12-15",
    items: [
      { area: "Patchfeld", text: "Am Patchfeld steckt der Switch jetzt immer vorne, Dose oder Gerät hinten – egal, in welche Richtung die Linie im Schema gezogen ist. Ohne Switch an der Verbindung gilt weiter die Linienrichtung." },
      { area: "Patchfeld", text: "Ein Port mit Datendose aus dem Grundriss nimmt vorne die Verbindung vom Switch an. Hinten steht dann die Dose mit dem Gerät dahinter." },
    ],
  },
  {
    id: "2026-12-14c",
    items: [
      { area: "Patchfeld", text: "Neu: Keystone-Modulträger 19″ 1 HE 24-fach. Er kommt leer; je Platz wählst du das Modul – RJ45, HDMI, BNC, LWL, USB, XLR …" },
      { area: "Patchfeld", text: "Die Patchfeld-Seite ist neu: Die Front ist maßstäblich nach 19″-Norm gezeichnet – weiß, zwei Schrauben je Seite und Höheneinheit, Keystone-Module und D-Gehäuse in echter Größe – und wächst mit dem Fenster. Ab 24 Ports zweireihig. Klick auf einen Port zeigt, was hinten und vorn dranhängt; an einem freien Port suchst du die Verbindung, die durchlaufen soll – angeboten werden nur passende." },
      { area: "Patchfeld", text: "„+ Panel hinzufügen“ bietet nur noch Vorlagen an, die sich patchen lassen – Vorlagen ohne durchgehende Ports aus der Community-Bibliothek fallen weg. Der Keystone-Modulträger steht oben." },
      { area: "Patchfeld", text: "Datendosen, die du im Grundriss auf ein Patchfeld gelegt hast, stehen jetzt am Port (PP1.07 · Dose · Raum) und auf den Beschriftungsstreifen." },
    ],
  },
  {
    id: "2026-12-14b",
    items: [
      { area: "Netzwerk", text: "Neu: Die Zeichnung hat eine VLAN-Tabelle (Bearbeiten › Netzwerk (VLANs)…). „Standard-VLANs“ legt Steuerung, Dante, Kamera und Management an und ordnet alle Netzwerkports zu; danach bekommen neue Geräte ihr VLAN von selbst. Ändert sich die Nummer eines VLANs, folgen alle Ports." },
      { area: "Netzwerk", text: "Am Port wählst du das VLAN jetzt aus der Tabelle statt eine Nummer zu tippen. Dazu kommen „Dante-Netz“ (Primary/Secondary), „PoE-Bedarf hängt vom Modell ab“ und am Gerät „Netzwerk: Reserve“ – Odoo nutzt das für die Netzwerkdokumente." },
      { area: "Schaltplan", text: "Räume haben ein Geschoss (Raumeigenschaften); Räume darin übernehmen es. Ältere Zeichnungen mit VLAN-Nummern bekommen beim Öffnen ihre VLAN-Tabelle." },
      { area: "Netzwerk", text: "Switches stellen ihre Ports jetzt selbst ein: Access im VLAN des Geräts, Trunks zwischen Switches mit allen VLANs, die dahinter gebraucht werden, Uplink zum Kern. Im Geräte-Editor des Switches siehst du die Tabelle; was du dort änderst, bleibt, „Automatik wiederherstellen“ gibt es zurück." },
      { area: "Netzwerk", text: "Netzwerk-Prüfung im Netzwerkbericht (und für Claude in check_layout): fehlende VLANs, Dante/JAP im falschen VLAN, VLAN fehlt am Uplink, Subnetze, IGMP-Querier, PoE-Reserve, JAP-Last und AMP-Switches – nach denselben Regeln wie Odoo." },
      { area: "Odoo", text: "Zeichnungen lassen sich auch an einem Angebot speichern, solange es noch kein Projekt gibt – sobald Odoo das kann. Mit der Auftragsbestätigung wandert die Zeichnung ans Projekt. Beim Speichern schreibt die Zeichnung außerdem die Netzwerkdaten mit, aus denen Odoo die Netzwerkdokumente erzeugt." },
      { area: "Berichte", text: "PoE-Budget, Subnetz-Prüfung und DHCP-Abdeckung folgen dem Kabel bis zum Ende: Eine Kamera, die über Datendose und Patchfeld am Switch hängt, belastet jetzt dessen PoE-Budget." },
    ],
  },
  {
    id: "2026-12-14",
    items: [
      { area: "Grundriss", text: "Räume erkennen geht jetzt auch aus einem DXF: Die Stempel kommen aus dem Text der Zeichnung, die Umrisse aus der Ebene, die nach Wänden benannt ist. Ohne solche Ebene kommen die Stempel allein." },
      { area: "Grundriss", text: "DXF-Import: Ältere Zeichnungen (vor AutoCAD 2007) zeigen Umlaute und „m²“ jetzt richtig, und eingepasste Texte stehen an ihrer Stelle statt nach rechts versetzt." },
      { area: "Berichte", text: "Die Stückliste nennt in der Spalte „Raum“ den Raum aus dem Grundriss, wenn das Schema für das Gerät keinen nennt." },
      { area: "Grundriss", text: "Räume erkennen: Ist im Plan keine Ebene nach Wänden benannt, erscheint unter der Zeile „Räume“ die Auswahl „Wand-Ebene“. Der Plan merkt sich die Wahl. Claude kann die Ebene ebenfalls angeben." },
      { area: "Grundriss", text: "Werkzeug „Raum“: Ein Doppelklick zwischen Wänden füllt den Raum, den sie einschließen – bis an die Wandflächen, Türöffnungen bis 2 m bleiben zu." },
      { area: "Schaltplan", text: "Raum-Kästen aus dem Grundriss: Der Knopf „▭→“ an der Ebene „Räume“ legt im Schema für jeden Raum, in dem Geräte stehen, einen Kasten an und die Geräte hinein. Von Hand Einsortiertes bleibt, ein Schritt zurück nimmt alles zurück. Claude kann das ebenfalls." },
      { area: "Grundriss", text: "Neu: Die Liste links heißt jetzt „Inventar“ und ist nach Kategorien aufgeteilt, jede einklappbar. Kategorien – im Inventar wie in der Symbol-Palette – lassen sich per Ziehen frei sortieren; die Reihenfolge gilt je Benutzer. Die Aufklapp-Dreiecke sind überall größer und gleich wie in der Geräte-Leiste des Schemas." },
      { area: "Grundriss", text: "Neu: Symbol-Palette in der linken Leiste. Unter „Symbole“ die Gruppe „Elektro“ aufklappen und ein Schaltzeichen in den Plan ziehen – Ebene und Legendenzeile entstehen von selbst. Die Suche findet Symbole mit. Alle Abschnitte der linken Leiste, auch „Auf dem Plan“, lassen sich einklappen." },
      { area: "Grundriss", text: "Favoriten in der Symbol-Palette: Der Stern an einem Symbol stellt es oben unter „Favoriten“ bereit. Die Favoriten gehören zu deiner Anmeldung und sind an jedem Rechner da." },
    ],
  },
  {
    id: "2026-12-13h",
    items: [
      { area: "Grundriss", text: "Räume von Hand: Das Werkzeug „Raum“ zeichnet einen Raum Ecke für Ecke, Doppelklick oder Enter schließt ab. Am gewählten Raum lassen sich die Ecken ziehen – auch bei erkannten Räumen." },
      { area: "Simulationsplan", text: "Die Raumantwort kennt den Raum: Am Feld „Volumen“ steht der Raum, in dem die Lautsprecher stehen. Ein Klick übernimmt Fläche × Raumhöhe als Volumen." },
    ],
  },
  {
    id: "2026-12-13g",
    items: [
      { area: "Grundriss", text: "Neu: Räume erkennen. Liegt der Plan als Vektor-PDF vor, liest „Erkennen“ in der Ebene „Räume“ die Raumstempel des Architekten (Nummer, Name, Fläche, Raumhöhe) und zieht die Umrisse aus der Wand-Ebene. Stimmt die Fläche nicht mit dem Stempel überein, ist der Raum gelb markiert. Flächen ohne Stempel werden gestrichelt vorgeschlagen und mit einem Namen zum Raum." },
      { area: "Grundriss", text: "Der Raum wird genutzt: Ein Kabel fällt an der Dose von der Höhe des Raums ab, in dem sie sitzt. Die Kabelzugliste gruppiert nach Plan und Raum, die Etiketten nennen den Raum, Datendosen lassen sich „Raum für Raum“ nummerieren, und am Symbol steht, in welchem Raum es sitzt." },
      { area: "Claude", text: "Claude kann Räume aus dem Plan erkennen, anlegen, benennen und entfernen und sieht, welche Symbole in welchem Raum stehen." },
      { area: "Grundriss", text: "„Erkennen“ übernimmt die Wände gleich mit, wenn der Plan noch keine hat – für WLAN-Heatmap, Beschallung und Erfassungsbereiche. Räume stehen standardmäßig nicht im PDF; der Schalter „PDF“ an der Ebene nimmt sie auf." },
    ],
  },
  {
    id: "2026-12-13f",
    items: [
      { area: "Grundriss", text: "Neu: Steigepunkte zwischen Geschossen. Im Kabel-Werkzeug die Art „Steigepunkt“ wählen und klicken; der Punkt (ST1, ST2 …) steht von selbst auch in den Plänen darüber und darunter, dort gestrichelt, bis du ihn an seine Stelle gezogen hast. Das Geschoss kommt aus dem Plannamen (UG, EG, 1. OG)." },
      { area: "Grundriss", text: "Kabel rasten am Steigepunkt ein und übernehmen im nächsten Geschoss Nummer und Typ. Die Steigung (Raumhöhe plus Decke, Standard 0,30 m) zählt zur Länge, auch für Spannungsfall und die 90 m der Datendosen." },
      { area: "Berichte", text: "Die Kabelzugliste rechnet die Steigung ein und vermerkt „über ST1“." },
      { area: "Claude", text: "Claude kann Geschoss und Raumhöhe eines Plans setzen, Steigepunkte setzen, verschieben und entfernen und Kabel daran anschließen." },
    ],
  },
  {
    id: "2026-12-13e",
    items: [
      { area: "Grundriss", text: "Neu: Datendosen auf ein Patchpanel legen. In den Eigenschaften einer Datendose wählst du das Panel und klickst „Belegen“; die Auswahl bekommt die nächsten freien Nummern, durchlaufend je Panel (PP1.01, PP1.02 …). Die Nummer steht als Schild an der Dose. Im Schema entsteht dafür nichts." },
      { area: "Grundriss", text: "Die Länge je Dose kommt vom gezeichneten Kabel, auch über einen gemeinsamen Strang. Ohne Kabel wird sie sofort bis zum Panel im selben Plan geschätzt; über 90 m wird das Schild rot." },
      { area: "Berichte", text: "Die Patchpanel-Liste nennt je Port Dose, Plan und Länge. Die Kabelzugliste führt die Datenstrecken mit und liefert die Etiketten für Dosen und Panel als CSV." },
    ],
  },
  {
    id: "2026-12-13d",
    items: [
      { area: "Verteiler", text: "Neu: Hinweise beim Planen. Ist nichts ausgewählt, nennt die rechte Leiste zu hohen Spannungsfall (über 3 %), zu kleinen Querschnitt für das Schutzorgan (nach DIN VDE 0298-4, je Verlegeart), überlastete FI, Steckdosen ohne FI, ungleiche Phasen und fehlende Angaben. Ein Häkchen heißt „geprüft, so gewollt“; Grenzwerte und Regeln stellst du je Verteiler ein. Hinweise sind kein Nachweis und sperren keinen Export." },
      { area: "Verteiler", text: "Am Abgang stehen Verlegeart, Betriebsstrom und der Spannungsfall in Prozent; die Stromkreisliste bekommt die Spalte „ΔU %“. Die Länge dafür kommt vom Abgang oder vom längsten Weg der Kabel im Grundriss." },
      { area: "Berichte", text: "Die Kabelzugliste nennt unter „von“ nur noch die Verteilung." },
    ],
  },
  {
    id: "2026-12-13c",
    items: [
      { area: "Grundriss", text: "Neues Werkzeug „Kabel“ (Taste W): Du zeichnest, wo ein Kabel läuft, und wählst, was es ist: ein Abgang im Verteiler oder eine Verbindung im Schema. Nummer, Typ und Farbe kommen von dort. Die Länge ergibt sich aus Strecke, Raum- und Montagehöhe und dem Zuschlag (10 % und 2 m je Schrank-Ende)." },
      { area: "Grundriss", text: "Kanäle und Kabelbühnen zeichnest du einmal als Strecke; Kabel rasten darauf ein und laufen mit. Die Ebene „Kabel“ blendet alles aus, auch im PDF, und zeigt die Kabelliste des Plans. Die Legende nennt Verlegearten und Meter je Kabeltyp." },
      { area: "Grundriss", text: "Ebenen mit elektrischem Namen (Steckdosen, Schalter, Leuchten, Datendosen) bekommen beim Anlegen oder Umbenennen das Schaltzeichen nach EN 60617-11 statt eines Kreises." },
      { area: "Verteiler", text: "Am Abgang steht die im Grundriss gemessene Leitungslänge; sie gilt im Kabelplan, solange du keine Länge von Hand einträgst. Ein Klick zeigt die Kabel im Grundriss." },
      { area: "Berichte", text: "Neu: Kabelzugliste über alle Pläne als PDF mit Kästchen zum Abhaken (gezogen, aufgelegt, geprüft) und als CSV, gruppiert nach Startpunkt oder Plan, mit Metern je Kabeltyp. Die Kabelliste des Schemas nimmt die gemessene Länge statt der Schätzung." },
    ],
  },
  {
    id: "2026-12-13b",
    items: [
      { area: "Grundriss", text: "Ein Symbol trägt jetzt seinen Stromkreis: In den Eigenschaften wählst du für die ganze Auswahl einen Abgang des Verteilers, oder legst mit „+“ einen neuen Stromkreis an. Unter dem Symbol steht das Kennzeichen der Sicherung; die Ebene „Stromkreise“ blendet es aus oder färbt den Plan nach Stromkreis ein." },
      { area: "Verteiler", text: "Am Abgang steht, was im Grundriss daran hängt, zum Beispiel „6 × Steckdose, 2 × Leuchte · EG“. Ein Klick zeigt die Symbole im Grundriss; die Stromkreisliste hat dafür die Spalte „Verbraucher“." },
    ],
  },
  {
    id: "2026-12-13",
    items: [
      { area: "Verteiler", text: "Neue Ansicht „Listen“ neben Stromlaufplan und Aufbauplan: Stromkreisliste, Klemmenplan, Kabelplan und Belegungsplan der Aktoren entstehen aus dem Plan. Jede Zeile nennt Blatt und Spalte; ein Doppelklick zeigt das Gerät im Plan." },
      { area: "Verteiler", text: "Die Listen stehen im PDF hinter Plan und Aufbauplan, je Liste abwählbar. Dazu gibt es jede Liste als CSV und die Stromkreisliste als „PDF für die Tür“ auf A4 hoch." },
    ],
  },
  {
    id: "2026-12-10b",
    items: [
      { area: "Grundriss", text: "Exportierst du einen einzelnen Plan, steht sein Plantitel aus dem Plankopf im Dateinamen, zum Beispiel „Müller Büro - Erdgeschoss - 2026-12-10.pdf“. Mehrere Pläne in einer Datei heißen weiter „Grundrisse“." },
      { area: "Grundriss", text: "„PDF exportieren“ in der Grundriss-Leiste exportiert jetzt nur den Plan, den du gerade siehst. Alle Pläne in einer Datei bekommst du über das Menü Export → Grundrisse exportieren." },
    ],
  },
  {
    id: "2026-12-10",
    items: [
      { area: "Export", text: "Jeder Export meldet jetzt, welche Datei er geschrieben hat; bei längeren PDF-Exporten siehst du, dass er läuft, und bei einem Fehler den Grund." },
      { area: "Export", text: "Die Dateien heißen jetzt „Projekt - Dokument - Datum“, zum Beispiel „Müller Büro - Grundrisse - 2026-12-10.pdf“. Umlaute bleiben erhalten." },
    ],
  },
  {
    id: "2026-12-08c",
    items: [
      { area: "Grundriss", text: "Rechtsklick geht jetzt auch auf Balken, Traversen, Wände, Notizen, Maßketten, Projektionen, Unterlage, Legende und Plankopf. Duplizieren, Kopieren, Sperren und Entfernen stehen dort, bei Wänden auch der Aufbau." },
      { area: "Grundriss", text: "⌘D dupliziert, was ausgewählt ist, ⌘C und ⌘V kopieren und fügen ein, Wände und Bauteile auch in einen anderen Grundriss. Rechtsklick auf die leere Fläche fügt an genau dieser Stelle ein oder setzt eine Notiz." },
      { area: "Simulationsplan", text: "Hörflächen und Messpunkte haben einen Rechtsklick zum Duplizieren und Entfernen; auf der leeren Fläche setzt er einen Messpunkt oder eine Hörfläche an die Stelle." },
      { area: "Schaltplan", text: "Rechtsklick auf die leere Fläche: Gerät hinzufügen, hier einfügen, Notiz oder Raum an dieser Stelle." },
      { area: "Verteiler", text: "Rechtsklick auf ein Gerät im Plan, im Aufbauplan oder in der Liste: Duplizieren (auch mit allem dahinter, auf die nächsten freien Klemmen), nach links oder rechts, Beschriftung oder Platz zurücksetzen, Entfernen. Notizen lassen sich dort rahmen und entfernen." },
    ],
  },
  {
    id: "2026-12-08b",
    items: [
      { area: "Simulationsplan", text: "Alle Lautsprecher mit Herstellerdaten rechnen jetzt mit dem vollen Abstrahlverhalten statt mit zwei Schnitten. Abseits der Achse stimmen die hohen Töne damit auf unter 1 dB mit EASE Focus überein; vorher zeigte die Karte dort bis 2,4 dB zu viel." },
    ],
  },
  {
    id: "2026-12-08",
    items: [
      { area: "Schaltplan", text: "Gebrückt wird immer das Kanalpaar, egal an welchem der beiden Ausgänge du es einschaltest. Eine violette Klammer verbindet die beiden Ausgänge, der freie zeigt „3+4“; die Lastprüfung rechnet mit dem Kanal, an dem die Lautsprecher hängen." },
    ],
  },
  {
    id: "2026-12-07b",
    items: [
      { area: "Grundriss", text: "Mit der linken Maustaste ziehst du jetzt ein Auswahlrechteck über die Symbole, wie im Schaltplan. Die Ansicht verschiebst du mit Leertaste oder Mausrad-Taste; mit Umschalt kommt die neue Auswahl zur alten dazu." },
    ],
  },
  {
    id: "2026-12-07",
    items: [
      { area: "Grundriss", text: "Melder mit Herstellerangaben haben jetzt auch eine feste Reichweite. Steht eine Wand davor, endet die Fläche an der Wand; die Nummer bleibt im Raum." },
      { area: "Grundriss", text: "Kameras mit Festobjektiv halten Bildwinkel und Auflösung fest, den Zweck (Erkennen, Identifizieren …) wählst du weiter. Kameraflächen enden an Wänden, nicht an Glas." },
      { area: "Gerätebibliothek", text: "Neu: Ajax TurretCam, BulletCam und DomeCam Mini (5 MP) je mit 2,8 mm und 4 mm Objektiv." },
    ],
  },
  {
    id: "2026-12-05",
    items: [
      { area: "Simulationsplan", text: "Ein Lautsprecher bis 0,5 m über dem Boden wird jetzt immer am Boden gespiegelt, auch ohne „Auslöschungen zeigen“. Subwoofer auf dem Boden sind dadurch im Bass fast 6 dB lauter, wie im Datenblatt des Herstellers." },
    ],
  },
  {
    id: "2026-12-03",
    items: [
      { area: "Gerätebibliothek", text: "Neu: Bose EdgeMax EM90-LP und EM180-LP, die flachen EdgeMax-Ausführungen, mit Messdaten und vollem Abstrahlverhalten für den Simulationsplan." },
      { area: "Gerätebibliothek", text: "Bose EdgeMax EM180 und EM90 haben jetzt das Gewicht laut Hersteller (10,1 bzw. 10,0 kg statt 5,4 bzw. 5,2 kg)." },
    ],
  },
  {
    id: "2026-12-02i",
    items: [
      { area: "Simulationsplan", text: "Bose EdgeMax rechnet mit dem vollen Abstrahlverhalten statt mit zwei Schnitten. Die Abstrahlfläche ist jetzt der Kegel des Lautsprechers: bei EdgeMax ein Fächer von der Wand in den Raum, bei normalen Deckenlautsprechern ein Kreis. Wände schneiden die Fläche ab." },
    ],
  },
  {
    id: "2026-12-02h",
    items: [
      { area: "Schaltplan", text: "Betriebsart, Abgriff und „Gebrückt“ gehören jetzt zum Verstärkerkanal: Rechtsklick auf einen Lautsprecherausgang des Verstärkers stellt sie ein. Alle Grundrisse, die den Kanal zeigen, übernehmen das — die Linienkarte im Grundriss stellt denselben Wert ein. Bestehende Pläne werden beim Öffnen umgezogen." },
    ],
  },
  {
    id: "2026-12-02g",
    items: [
      { area: "Schaltplan", text: "Lastprüfung am Verstärker: Jeder belegte Lautsprecherausgang zeigt im Schaltplan seine Last — Impedanz bei Lo-Z, Leistung bei 70/100 V — grün, gelb oder rot. Die Einzelheiten stehen im Tooltip." },
      { area: "Grundriss", text: "Abstrahlfläche von Deckenlautsprechern: statt eines Kreises die Fläche, die der Lautsprecher auf der Hörebene wirklich abdeckt — bei Bose EdgeMax also vor der Wand im Raum." },
      { area: "Grundriss", text: "Ein Abdeckbereich an einer Lautsprecherbox nimmt seinen Winkel aus den Lautsprecherdaten und lässt sich darin nicht mehr verstellen („Herstellerwert“ setzt alte Werte zurück). Die Nummer steht nur noch am Symbol, nicht noch einmal am Rand des Bereichs." },
    ],
  },
  {
    id: "2026-12-02f",
    items: [
      { area: "Grundriss", text: "Pegelkarte in dB(C): Unter „Zeigt“ gibt es neben der A-Bewertung jetzt „Breitband, C-bewertet“ — die passende Größe für Musik, weil der Bass darin so zählt, wie man ihn bei Saalpegel hört. dB(A) bleibt richtig für Sprache und Grenzwerte." },
      { area: "Grundriss", text: "Abstrahlkegel auf dem Simulationsplan: Jeder Lautsprecher zeigt gestrichelt, wohin er abstrahlt (−6 dB bei 2 kHz, aus seinen eigenen Daten) — auch im PDF. Abschaltbar über „Abstrahlkegel“; einstellen lässt sich der Winkel nicht, er gehört zum Gerät." },
      { area: "Grundriss", text: "Erfassungsbereiche von Meldern, deren Modell Form und Winkel vorgibt, lassen sich darin nicht mehr verstellen. Reichweite, Richtung und Farbe bleiben frei; ein früher verstellter Winkel lässt sich mit „Herstellerwert“ zurücksetzen." },
      { area: "Grundriss", text: "Pegelkarte korrigiert: Ein Lautsprecher, der genau auf einer Wandlinie sitzt, konnte beim Verschieben auf die andere Wandseite kippen — die Karte sprang dann komplett um. Er klingt jetzt immer von der Seite, in die er zeigt." },
    ],
  },
  {
    id: "2026-12-02e",
    items: [
      { area: "Grundriss", text: "Pegelkarte korrigiert: Audac CENA306, CENA506, CENA510D, CENA706, CENA710D, CENA812, CENA820D, NELO706 und ASP20 wurden rund 20 dB zu leise gerechnet, weil die Herstellerdaten sich auf den 100-V-Eingang beziehen. Pläne mit diesen Modellen zeigen jetzt deutlich höhere, richtige Pegel." },
      { area: "Grundriss", text: "Lastprüfung mit Brückenbetrieb: Eine Lo-Z-Linie lässt sich als „gebrückt“ markieren (Linie aufklappen). Der Kanal zählt dann mit seinem Nachbarn als ein Ausgang — doppelte Spannung und Leistung, doppelte Mindestlast." },
    ],
  },
  {
    id: "2026-12-02d",
    items: [
      { area: "Claude", text: "Claude kann einen Simulationsplan jetzt auslesen: Annahmen, jeden Lautsprecher mit Montage und Leistung, die Kennzahlen der Hörflächen und Messpunkte und den Pegel an beliebigen Punkten. So lässt sich eine Simulation gegenprüfen." },
    ],
  },
  {
    id: "2026-12-02c",
    items: [
      { area: "Grundriss", text: "Simulationsplan mit Raummoden: In einem rechteckigen Raum rechnet die Karte die tiefen Bänder über die Resonanzen des Raums — du siehst, wo ein Subwoofer den Raum am stärksten anregt und wo Plätze im Loch sitzen. Dazu „Decke reflektiert“. Beides unter „Auslöschungen zeigen“." },
      { area: "Grundriss", text: "Sprachverständlichkeit: Mit Nachhall des Raums oder einem Störgeräusch zeigen Hörflächen und Messpunkte den STI (Schätzung)." },
      { area: "Grundriss", text: "Deckenlautsprecher verteilen: Einen Deckenlautsprecher auswählen und in der Hörfläche „Lautsprecher verteilen“ klicken — das Raster ergibt sich aus Montagehöhe, Hörhöhe und Abstrahlung, in drei Dichten. Je Hörfläche gibt es einen Zielpegel mit Abstand zum Mittel." },
      { area: "Grundriss", text: "„Bericht (PDF)“ im Simulationsplan: Draufsicht, Seitenschnitt und ein Blatt mit Annahmen, Kennzahlen je Hörfläche, Messpunkten, Stückliste und Lautsprecherliste." },
      { area: "Grundriss", text: "Weniger Text in der Leiste des Simulationsplans: Erklärungen stehen jetzt in den Fragezeichen." },
    ],
  },
  {
    id: "2026-12-02b",
    items: [
      { area: "Grundriss", text: "Simulationsplan: „Boden reflektiert“ zeigt den Unterschied zwischen Subwoofer auf dem Boden (fast 6 dB mehr) und geflogen (Auslöschung durch die Bodenreflexion). In rechtwinkligen Ecken zählt jetzt auch die Reflexion über beide Wände." },
      { area: "Grundriss", text: "Je Lautsprecher lassen sich Tiefpass und Hochpass einstellen (unter „Montage“, Zeile „Trennung“). Ein Subwoofer zeigt damit nur noch in seinem Bereich Pegel." },
      { area: "Grundriss", text: "Lautsprecher im Simulationsplan schieben geht flüssig: Die Karte wartet während des Ziehens und rechnet beim Loslassen neu." },
      { area: "Grundriss", text: "Lautsprecher lassen sich im Simulationsplan ausblenden: je Gruppe über das Auge unter „Lautsprecher“, einzeln unter „Montage“. Ausgeblendete fehlen in der Karte und werden blass gezeichnet — so siehst du die Subwoofer ohne die Tops." },
      { area: "Bibliothek", text: "Audac ATEO2S und ATEO2SD haben jetzt Messdaten (die des baugleichen ATEO2)." },
    ],
  },
  {
    id: "2026-12-02",
    items: [
      { area: "Grundriss", text: "Simulationsplan mit Messpunkten: Ein Punkt auf dem Plan zeigt den Pegel an diesem Platz in jedem Oktavband — den Frequenzgang der Anlage dort. Der Punkt lässt sich ziehen und steht auch im PDF." },
      { area: "Grundriss", text: "Hörflächen können jetzt ansteigen (Tribüne, ansteigender Saal): Bodenhöhe vorn und hinten angeben, Karte, Kennzahlen und Seitenschnitt folgen der Steigung." },
      { area: "Grundriss", text: "Temperatur und Luftfeuchte der Pegelkarte sind einstellbar. Sie bestimmen, wie viel die Luft den Höhen nimmt, und die Schallgeschwindigkeit." },
      { area: "Bibliothek", text: "Bose mit mehr Messdaten für die Pegelkarte: 26 statt 16 Modelle — neu DesignMax DM2S, DM3SE, DM5SE, DM6SE, DM8SE, EdgeMax EM90 und EM180, AMM108, AMM112 und AMS115. Die übrigen DesignMax-Modelle nutzen jetzt die neuere Herstellerdatei; DM3C, DM3P, DM5P und DM6PE sind dadurch 1 bis 4 dB lauter als bisher." },
      { area: "Grundriss", text: "„Auslöschungen zeigen“ rechnet bei vielen Lautsprechern etwa doppelt so schnell, und der Seitenschnitt im PDF zeigt die ansteigende Hörebene einer Tribüne." },
    ],
  },
  {
    id: "2026-12-01q",
    items: [
      { area: "Grundriss", text: "Simulationsplan mit Raum: „Nachhall des Raums“ addiert aus Nachhallzeit und Volumen den Hallpegel zum Direktschall und nennt den Hallradius." },
      { area: "Grundriss", text: "Subwoofer aufstellen: Je Lautsprecher gibt es jetzt Gain, Delay und gedrehte Polarität. Mit „Auslöschungen zeigen“ siehst du damit Cardioid- und Delay-Aufstellungen — auf Wunsch im Terzband, damit die Auslöschungen scharf bleiben." },
      { area: "Grundriss", text: "„Wände reflektieren“ spiegelt die Lautsprecher bis 250 Hz in den Wänden des Plans: Du siehst, was eine Wand hinter oder neben einem Subwoofer bewirkt." },
      { area: "Grundriss", text: "„Bei Maximalpegel“ zeichnet die Karte mit dem, was die Lautsprecher laut ihren Daten höchstens können, statt mit dem Abgriff." },
      { area: "Grundriss", text: "Hörflächen zeigen jetzt, wie viel Prozent der Fläche welchen Pegel bekommen, und der Seitenschnitt zeichnet die Pegelkurve auf Hörhöhe." },
    ],
  },
  {
    id: "2026-12-01p",
    items: [
      { area: "Grundriss", text: "Simulationsplan gegen EASE Focus 3 geprüft und angeglichen: Die Pegel folgen jetzt derselben Festlegung (Rosa Rauschen über zehn Oktaven). Die Werte je Oktavband liegen dadurch 10 dB tiefer als bisher, der Breitbandwert etwa 1 dB." },
      { area: "Grundriss", text: "Die Pegelkarte rechnet die Luftdämpfung mit: Hohe Töne verlieren auf langen Wegen spürbar, bei 8 kHz rund 2 dB auf 20 m." },
      { area: "Grundriss", text: "Neuer Schalter „Auslöschungen zeigen“ im Simulationsplan: Die Lautsprecher werden mit Phase addiert. Du siehst, wo sich Lautsprecher mit demselben Signal verstärken und wo sie sich auslöschen — auch im Seitenschnitt und im PDF." },
    ],
  },
  {
    id: "2026-12-01o",
    items: [
      { area: "Grundriss", text: "Im Simulationsplan kannst du Lautsprecher jetzt auch verschieben, nicht nur drehen. Die Änderung gilt auch im Grundriss." },
      { area: "Grundriss", text: "Snapshots im Simulationsplan: Rechts oben eine Aufstellung speichern, Lautsprecher umstellen, wieder speichern — ein Klick springt zwischen den Varianten. Ort, Richtung und Montage werden gemerkt." },
      { area: "Grundriss", text: "Behoben: Der Simulationsplan zeigte keine Lautsprecher, wenn sie nur als Symbole auf einer Ebene lagen oder ihr Gerät nicht als Lautsprecher getypt war. Sie werden jetzt auch über die Vorlage der Ebene, die Linien-Nummerierung und den Namen erkannt." },
    ],
  },
  {
    id: "2026-12-01n",
    items: [
      { area: "Seiten", text: "Neue Seiten legst du jetzt über ein einziges „+ Hinzufügen“ in der Reiterleiste an. Es zeigt eine Liste mit Namen — Rack-Ansicht, Grundriss, Simulationsplan, Verteiler, Druckbogen, Patchfeld — statt der einzelnen Symbol-Knöpfe." },
      { area: "Grundriss", text: "Der Simulationsplan hat eine eigene rechte Leiste mit nur dem, was dort einstellbar ist: Pegelkarte, Hörflächen, Seitenschnitt, Richtung und Montage der Lautsprecher. Anlegen kannst du ihn auch über „+ Hinzufügen“, wenn der Grundriss offen ist." },
    ],
  },
  {
    id: "2026-12-01m",
    items: [
      { area: "Grundriss", text: "Neu: Simulationsplan für Lautsprecher. Im Grundriss im Reiter „Planung“ auf „Simulationsplan anlegen“ — es entsteht ein eigener Plan, der Gebäude und Lautsprecher aus dem Grundriss übernimmt und jeder Änderung dort folgt. Er zeigt den Direktschall als Pegelkarte, gerechnet aus Richtwirkung, Abgriff und Montagehöhe, breitbandig oder je Oktavband von 63 Hz bis 16 kHz; der Grundriss selbst bleibt frei davon. Nur Direktschall, kein Nachhall." },
      { area: "Grundriss", text: "Im Simulationsplan schaltest du zwischen Draufsicht und Seitenschnitt um. Die Schnittlinie A–B ziehst du in der Draufsicht; im Schnitt stellst du die Montagehöhe durch Ziehen am Lautsprecher und die Neigung durch Ziehen an seiner Achse. Drehen geht mit R. Verschieben kannst du Lautsprecher nur im Grundriss." },
      { area: "Grundriss", text: "Hörflächen im Simulationsplan: Fläche anlegen, auf dem Blatt an Umriss und Ecken zurechtziehen, und du siehst Mittel, leiseste und lauteste Stelle und den Anteil innerhalb ±3 dB. Das PDF druckt Draufsicht und Seitenschnitt als zwei Blätter." },
      { area: "Gerätebibliothek", text: "Lautsprecher haben im Gerätedialog einen Abschnitt „Akustikdaten“: Tabellen aus dem EASE GLL Viewer importieren oder Empfindlichkeit und Abstrahlwinkel aus dem Datenblatt eintragen. Gemessene Daten aus den Hersteller-GLLs bringen 83 Audac-, 16 Bose- und 9 Voice-Acoustic-Modelle schon mit, Subwoofer eingeschlossen; für sie muss nichts importiert werden." },
    ],
  },
  {
    id: "2026-12-01l",
    items: [
      { area: "Schaltplan", text: "Überlappen sich Räume, legst du per Rechtsklick fest, welcher vorne liegt: In den Vordergrund, eine Ebene nach vorne oder hinten, in den Hintergrund. Geräte und Leitungen bleiben immer über den Räumen." },
    ],
  },
  {
    id: "2026-12-01k",
    items: [
      { area: "Schaltplan", text: "Behoben: Ein passiver Subwoofer mit Link-Ausgang galt in der Lastprüfung als Verstärker und fehlte auf seiner Linie. Er zählt jetzt als Lautsprecher, und im Grundriss nummeriert seine Gruppe pro Linie." },
    ],
  },
  {
    id: "2026-12-01j",
    items: [
      { area: "Gerätebibliothek", text: "Alle passiven Audac-Lautsprecher haben jetzt einen Ausgang zum nächsten Lautsprecher: „Speaker Link“, wo das Modell einen eigenen Anschluss hat, sonst „Speaker Out“ (an der Eingangsklemme weitergeschleift)." },
      { area: "Claude", text: "Claude kann Geräte, die schon in der Zeichnung stehen, auf den Stand ihrer Vorlage bringen — neue Anschlüsse kommen dazu, Verbindungen bleiben." },
    ],
  },
  {
    id: "2026-12-01i",
    items: [
      { area: "Grundriss", text: "Bauteile lassen sich mit der Maus verschieben; im ausgewählten Bauteil ziehst du die Eckpunkte, um Länge und Verlauf zu ändern. Ein Balken ist nach dem zweiten Klick fertig." },
      { area: "Grundriss", text: "Darstellung je Bauteil: Farbe, Linienstärke, durchgezogen oder gestrichelt, Füllung. Die Beschriftung lässt sich abschalten oder auf Typ, Länge und UK-Höhe beschränken, oben oder unten setzen und in der Größe ändern. „Auf alle übertragen“ gibt allen Balken oder Traversen dieselbe Darstellung." },
    ],
  },
  {
    id: "2026-12-01h",
    items: [
      { area: "Allgemein", text: "Behoben: Waren zwei Zeichnungen in zwei Tabs offen, kam ein Tab nach einem Update oder Neuladen mit der Zeichnung des anderen Tabs zurück. Jeder Tab behält jetzt seine eigene Zeichnung." },
    ],
  },
  {
    id: "2026-12-01g",
    items: [
      { area: "Odoo", text: "Versionen: Jede Zeichnung in Odoo hebt frühere Stände auf — bei jedem Speichern, vor großen Änderungen wie Seite löschen oder Planunterlage ersetzen, und bevor Claude etwas ändert. Unter Datei → Versionen… stellst du einen alten Stand wieder her (⌘Z nimmt das zurück), benennst ihn oder speicherst ihn als neue Zeichnung." },
      { area: "Odoo", text: "Mit Datei → Version jetzt anlegen… hältst du einen Stand mit Namen fest, z. B. „vor Umbau Bühne“. Benannte Versionen bleiben immer." },
    ],
  },
  {
    id: "2026-12-01f",
    items: [
      { area: "Grundriss", text: "Die Legende zeigt bei maßstäblich gezeichneten Lautsprechern dieselbe CAD-Draufsicht wie der Plan, am Bildschirm und im PDF." },
    ],
  },
  {
    id: "2026-12-01e",
    items: [
      { area: "Gerätebibliothek", text: "Alle Audac-Lautsprecher sind da: Decke, Pendel, Wand, Säulen, Horn, Subwoofer und aktive Boxen, mit Maßen, Impedanz, Leistung und 100-V-Anzapfungen für die Lastprüfung. Suche einfach nach „audac“ oder dem Modell." },
      { area: "Grundriss", text: "Audac-Lautsprecher kommen maßstäblich auf den Plan, gezeichnet nach Audacs eigenen CAD-Zeichnungen: Deckenlautsprecher von unten, Boxen von oben samt Halter, in der Farbe ihrer Ebene, am Bildschirm und im PDF. Wo Audac keine Draufsicht zeichnet (Säulen, WX-Wandlautsprecher), steht der Umriss in echter Größe. Der Deckenausschnitt steht automatisch in der Legende." },
    ],
  },
  {
    id: "2026-12-01d",
    items: [
      { area: "Grundriss", text: "Balken und Traversen stehen auf Wunsch in der Legende: eine Zeile je Traversentyp und eine für die Balken, mit Muster und Gesamtlänge. Abschalten kannst du das unter Blatt → Legendenkasten." },
    ],
  },
  {
    id: "2026-12-01c",
    items: [
      { area: "Grundriss", text: "Neues Werkzeug „Bauteil“ in der unteren Leiste: Balken und Traversen zeichnen wie eine Wand, in echter Breite. Ein Balken ist gestrichelt (er liegt über Kopf), eine Traverse zeigt ihre Diagonalen. Typ (F34, F44 …), Breite und Unterkante stellst du unter Eigenschaften ein, beschriftet wird automatisch mit Länge und UK-Höhe — auch im PDF." },
    ],
  },
  {
    id: "2026-12-01b",
    items: [
      { area: "Odoo", text: "Zeichnungen in Odoo speichern kann jetzt jeder, der das Projekt sehen darf, nicht nur Projekt-Administratoren. Am Projekt selbst ändern darfst du dadurch nichts weiter." },
    ],
  },
  {
    id: "2026-12-01",
    items: [
      { area: "Claude", text: "Setzt Claude Symbole auf einen Grundriss, steht jedes für ein Gerät im Schaltplan. Fehlt das Gerät, legt Claude es aus der Vorlage mit an — reine Symbole ohne Gerät gibt es von Claude nicht mehr." },
    ],
  },
  {
    id: "2026-11-30b",
    items: [
      { area: "Allgemein", text: "Dieses Fenster: Beim Öffnen zeigt dir die App, was seit deinem letzten Besuch neu ist." },
      { area: "Allgemein", text: "Fehler melden und Wünsche äußern direkt aus der App, unter Hilfe. Daraus wird ein Ticket im Odoo-Kundendienst, Team „Intern“, unter deinem Namen. Unter „Meine Meldungen“ siehst du, was daraus geworden ist." },
      { area: "Grundriss", text: "Die rechte Leiste ist wie in CAD-Programmen aufgebaut: oben fest die Ebenen mit Auge zum Ein- und Ausblenden, darunter die Reiter Eigenschaften, Planung und Blatt. Ein Klick auf eine Ebene macht sie aktiv, ein Doppelklick benennt sie um." },
      { area: "Grundriss", text: "Symbole aus der Bibliothek werden farbig gefüllt; die Füllfarbe kannst du wählen." },
      { area: "Grundriss", text: "Mit R drehst du das gewählte Symbol, den Schritt stellst du ein. Mit den Pfeiltasten verschiebst du es." },
      { area: "Grundriss", text: "Kameras zeigen, wohin ihr Erfassungsbereich schaut, und lassen sich hervorheben." },
      { area: "Grundriss", text: "Die Legende bricht um und zeigt den Montagehinweis an der Gerätezeile. Die Seitenleisten lassen sich breiter ziehen." },
    ],
  },
  {
    id: "2026-11-30",
    items: [
      { area: "Grundriss", text: "Ein Plan kann jetzt mehrere Gewerke enthalten; die Planart gibt es nicht mehr." },
      { area: "Grundriss", text: "Die Werkzeugleiste hat Reiter und lässt sich einklappen. Erklärungen stehen hinter dem „?“." },
      { area: "Grundriss", text: "Die Planunterlage lässt sich drehen, frei oder per Ausrichten an einer Linie." },
      { area: "Verteiler", text: "Aufbauplan: Klemmen entstehen aus den Abgängen, Gehäuse und Reihen werden geplant, Aufbaublätter und Stückliste kommen ins PDF. Weidmüller-AITB-Klemmen sind als Vorlagen da." },
    ],
  },
  {
    id: "2026-11-29",
    items: [
      { area: "Verteiler", text: "Neue Seite Verteiler: Baum, Plan und Eigenschaften nebeneinander, einpolige Darstellung nach DIN 18015-1, Blätter mit Querverweisen, Deckblatt und Schriftfeld, PDF als Vektor." },
      { area: "Verteiler", text: "REG-Geräte erscheinen mit ihrer echten Frontansicht aus den Hersteller-CAD-Daten, die Leiter enden an den echten Klemmen. MDT-Geräte lassen sich als Vorlagen einlesen." },
      { area: "Grundriss", text: "Zwei Bibliotheken für Plansymbole, darunter Elektro-Installationssymbole nach EN 60617-11." },
    ],
  },
  {
    id: "2026-11-27",
    items: [
      { area: "Gerätebibliothek", text: "Eigene Geräte liegen jetzt zentral in Odoo und stehen allen zur Verfügung. Geräte, die nur in deinem Browser lagen, kannst du dorthin hochladen. Vorlagen lassen sich mit einem Odoo-Artikel verknüpfen." },
      { area: "Claude", text: "Claude kann Gerätevorlagen lesen, anlegen und ändern." },
    ],
  },
  {
    id: "2026-11-26",
    items: [
      { area: "Grundriss", text: "Maßstab aus dem PDF übernehmen, messen, Maßlinien setzen und einrasten." },
      { area: "Gerätebibliothek", text: "Telenot und Ajax mit BHE-Symbol und Abdeckung, dazu Blaze- und Audac-Endstufen." },
      { area: "Handbuch", text: "Das Handbuch gibt es auf Deutsch, direkt in der App unter Hilfe → Dokumentation." },
    ],
  },
  {
    id: "2026-11-25",
    items: [
      { area: "Grundriss", text: "Abdeckung für die Shure-Deckenmikrofone MXA920, MXA901 und MXA902." },
      { area: "Projektion", text: "Kontrast-Skala nach Epson mit Legende und Ausführungsplan." },
    ],
  },
  {
    id: "2026-11-23",
    items: [
      { area: "Projektion", text: "Beamer und Displays als Objekte im Grundriss: Kegel und Bildfläche in echter Größe, Betrachtungsabstand nach AVIXA mit Heatmap, Schnittansicht, Modelle aus den Epson-Daten, PDF-Export." },
      { area: "Allgemein", text: "„Jetzt neu laden“ nach einem Update lädt jetzt zuverlässig neu." },
    ],
  },
  {
    id: "2026-11-21",
    items: [
      { area: "Claude", text: "Claude zeichnet Schaltpläne über den Odoo-Connector: ordnet nach Orten, prüft das Layout, legt Leitungen und schaut sich das Ergebnis an. Einschalten unter Einstellungen → KI (Beta)." },
    ],
  },
];

/** localStorage: id of the newest note this browser has seen. */
export const LAST_SEEN_KEY = "face-release-notes-seen";
/** Present once someone has used the app (store.ts autosave). */
const RETURNING_USER_KEY = "easyschematic-autosave";
/** A returning user without a marker (the day this feature ships) sees this many days back. */
const FIRST_LOOK_DAYS = 14;

export function noteDate(id: string): string {
  return id.slice(0, 10);
}

export function newestNoteId(notes: ReleaseNote[]): string | null {
  return notes[0]?.id ?? null;
}

/**
 * The notes to show on opening the app. `lastSeen` is the newest id the user has seen, null if
 * none; `today` is `YYYY-MM-DD`. Someone opening the app for the first time sees nothing — the
 * history of a tool they have never used means nothing to them.
 */
export function notesToShow(
  notes: ReleaseNote[],
  lastSeen: string | null,
  returningUser: boolean,
  today: string,
): ReleaseNote[] {
  if (lastSeen !== null) return notes.filter((n) => n.id > lastSeen);
  if (!returningUser) return [];
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - FIRST_LOOK_DAYS);
  const from = cutoff.toISOString().slice(0, 10);
  return notes.filter((n) => noteDate(n.id) >= from);
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** What to show this browser now; marks a first-time user as up to date right away. */
export function pendingReleaseNotes(): ReleaseNote[] {
  const lastSeen = readStorage(LAST_SEEN_KEY);
  const returning = readStorage(RETURNING_USER_KEY) !== null;
  const today = new Date().toISOString().slice(0, 10);
  const show = notesToShow(RELEASE_NOTES, lastSeen, returning, today);
  if (show.length === 0) markReleaseNotesSeen();
  return show;
}

export function markReleaseNotesSeen(): void {
  const newest = newestNoteId(RELEASE_NOTES);
  if (!newest) return;
  try {
    const current = localStorage.getItem(LAST_SEEN_KEY);
    if (current === null || current < newest) localStorage.setItem(LAST_SEEN_KEY, newest);
  } catch {
    /* private mode / storage disabled */
  }
}
