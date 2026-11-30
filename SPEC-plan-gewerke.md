# Spec: plan-gewerke

Stand 2026-11-30 · **Entwurf, wartet auf Freigabe**

## Objective

Aus dem Praxistest am 30.11.: „Innerhalb von Plan muss man mehrere Arten nutzen können. Also
nicht umschalten wie jetzt.“

Heute hat jeder Grundriss genau eine **Planart**: allgemein, Beschallung oder WLAN. Sie steht in
der Werkzeugleiste unter Blatt → Typ. Lautsprecher und Access Points im selben Plan gehen deshalb
nur halb. Je nach Planart werden die Lautsprecher nicht nach Linie nummeriert, oder die
WLAN-Farbskala fehlt in der Legende.

Ziel: **Es gibt keine Planart mehr.** Was ein Symbol braucht, hängt an seiner Gruppe. Was die
Legende zeigt, hängt an dem, was auf dem Plan liegt. Ein Plan kann Lautsprecher, Access Points,
Kameras und Melder gleichzeitig tragen, jedes Gewerk mit seiner eigenen Nummerierung.
Gewerkeweise Ausdrucke gehen weiter über die Ebenen. Eine Symbolgruppe lässt sich schon heute
ausblenden und fehlt dann auch im PDF.

User Stories:
1. Ich ziehe Lautsprecher und Access Points auf denselben Plan. Die Lautsprecher heißen 4.1,
   4.2 … nach ihrer Verstärkerlinie, die Access Points AP1, AP2 …, die Kameras 1, 2 … Nichts
   muss ich vorher umschalten.
2. Die Legende zeigt die Linientabelle, sobald es Linien gibt. Die WLAN-Farbskala zeigt sie,
   sobald die Heatmap an ist. Beides steht zusammen auf einem Blatt.
3. Für den Elektriker blende ich die Ebene „Access Points“ aus und exportiere. Für den
   WLAN-Plan blende ich die Lautsprecher aus.
4. Ein bestehender Beschallungs- oder WLAN-Plan sieht nach dem Update aus wie vorher: gleiche
   Nummern, gleiche Überschriften, gleiche Legende.

## Was sich ändert

| Heute an der Planart | Künftig |
|---|---|
| Nummerierung nach Linie (Beschallung) | an der **Symbolgruppe**: `numbering: "line"` (4.1, 4.2 …), sonst fortlaufend (1, 2 … bzw. mit Präfix) |
| Lautsprecher übernimmt automatisch die Linie seines Endstufenkanals (nur Beschallung) | für jede Gruppe mit `numbering: "line"` |
| Feld „Linie“ am Symbol (nur Beschallung) | sichtbar, wenn die Gruppe nach Linie nummeriert oder das Symbol schon eine Linie hat |
| Beschriftungsvorlage `{{n}}` / `{{line}}.{{n}}` / `AP{{n}}` | eine Vorgabe `{{line}}.{{n}}`. Ohne Linie entfällt der Punkt, aus „.3“ wird „3“. Die eigene Vorlage je Plan bleibt. |
| Linientabelle in der Legende (nur Beschallung) | sobald der Plan Linien hat. Der Schalter in der Legende bleibt und hat Vorrang. |
| WLAN-Farbskala in der Legende (nur WLAN) | sobald die Heatmap an ist. Der Schalter bleibt und hat Vorrang. |
| Heatmap geht beim Wechsel auf WLAN an | sie geht **beim ersten Access Point** auf dem Plan einmal an, danach nur noch über den Schalter unter Planung |
| Legendentitel „BESCHALLUNG - …“ / „WLAN-AUSLEUCHTUNG - …“ | Vorgabe „LEGENDE & MONTAGE“, eigener Titel wie heute |
| Schriftfeld-Untertitel und Feldnamen der Planart | Vorgabe ist der Seitenname (`{{drawingTitle}}`), eigene Texte wie heute |
| Auswahl „Typ“ unter Blatt | **entfällt** |

## Neue Gruppen bekommen ihre Nummerierung vom Gerät

Ein Gerät, das auf den Plan gezogen wird, legt seine Gruppe an. Dabei gilt:

- **Lautsprecher:** Die Vorlage hat Lastdaten (`speakerLoad`) oder ist als Lautsprecher
  typisiert. Die Gruppe bekommt `numbering: "line"`.
- **Access Point:** Das Gerät hat ein Funkmodell, also dieselbe Prüfung wie bei der Heatmap. Die
  Gruppe bekommt das Präfix „AP“ und wird fortlaufend nummeriert: AP1, AP2 …
- **Alles andere:** fortlaufend, wie heute.

Im Gruppenkasten unter Plan-Optionen lässt sich die Nummerierung umstellen, „fortlaufend“ oder
„je Verstärkerlinie“, mit ? zur Erklärung.

## Bestehende Pläne (Migration v49 → v50)

| Alte Planart | Was die Migration tut |
|---|---|
| `kind: "loudspeaker"` | Jede Gruppe bekommt `numbering: "line"`, so wie bisher jedes Symbol des Plans nach Linie lief. Hat der Plan keine eigene Beschriftungsvorlage, bleibt `{{line}}.{{n}}`, das ist die neue Vorgabe. |
| `kind: "wifi"` | Die Heatmap bleibt, wie sie ist. Ohne eigenen Schalter wird `legend.showRssiScale` auf den bisherigen Stand gesetzt, also an, wenn die Heatmap an war. |
| beide | Stammen Legendentitel, Hinweisüberschrift und Linienüberschrift aus der Vorlage der Planart, werden sie als Text in der Sprache der Oberfläche festgeschrieben. Der Plan behält „BESCHALLUNG - LEGENDE & MONTAGE“. Schriftfeld-Untertitel und Feldnamen sind heute schon gespeichert und bleiben. |
| alle | `kind` wird entfernt. |

- **Symbole:** Bestehende Symbole behalten ihre Nummern, die Migration nummeriert nichts neu.
- **Festgeschriebene Überschriften:** Bisher wurden Überschriften aus einer Vorlage beim
  Sprachwechsel übersetzt. Für die festgeschriebenen gilt das nicht mehr. Die Erkennung „das ist
  eine eigene Überschrift“ kennt künftig nur noch die allgemeinen Vorgaben.

## Claude / MCP

- `create_floorplan` und `update_floorplan` nehmen `kind` weiter an, damit bestehende Aufrufe
  nicht brechen.
  - `kind: "loudspeaker"` setzt die Nummerierung aller vorhandenen Gruppen auf „je Linie“ und
    schreibt den Beschallungs-Titel.
  - `kind: "wifi"` schaltet die Heatmap an und schreibt den WLAN-Titel.
  - Gelesen wird `kind` nicht mehr.
- Neu am Gruppen-Werkzeug: `numbering: "sequence" | "line"`.
- Die Protokolldatei bekommt das Feld, `sync-protocol` schreibt es in den mcp-server.

## Bewusst nicht

- **Kein Sammelschalter „nur Beschallung zeigen“.** Dafür sind die Ebenen da, die es gibt.
- **Keine Neu-Nummerierung bestehender Symbole** bei Update oder Umstellen der Gruppe. Neu
  nummerieren geht wie heute über „Neu nummerieren“ an Linie bzw. Gruppe.

## Testing Strategy

- **Unit, Nummerierung:** Ein Lautsprecher in einer Gruppe nach Linie bekommt die Linie seines
  Kanals und heißt 4.1. Ein AP in einer neuen AP-Gruppe heißt AP1, AP2. Eine Kamera heißt 1.
  Alle drei liegen auf einem Plan.
- **Unit, Legende:** Linientabelle bei Linien, Farbskala bei Heatmap, unabhängig voneinander.
  Die Schalter haben Vorrang.
- **Unit, Migration:**
  - Ein Beschallungsplan behält Titel und Nummerierung.
  - Ein WLAN-Plan behält Farbskala und Titel.
  - Ein allgemeiner Plan bleibt unverändert.
  - `kind` ist danach weg.
- **MCP:** `create_floorplan({kind})` macht das Beschriebene. `update_floorplan_group({numbering})`.
- **e2e:** Lautsprecher und AP auf einen Plan ziehen, die Nummern prüfen, im PDF beide Tabellen
  der Legende finden.

## Boundaries

- Immer: alte Projektdateien laden ohne sichtbare Änderung (Migration), Tests grün, deutsche
  Texte.
- Fragen: alles, was bestehende Nummern ändern würde.
- Nie: Symbole beim Laden umnummerieren.

## Success Criteria

- Kein „Typ“ mehr in der Werkzeugleiste.
- Lautsprecher, APs und Kameras auf einem Plan bekommen ihre Nummern ohne Umschalten.
- Ein vorhandener Beschallungsplan (z. B. aus Odoo) sieht nach dem Update gleich aus.
