# GLL-Export: Akustikdaten aus Hersteller-GLLs

Schematic liest keine GLL-Dateien. Die Richtdaten kommen über den kostenlosen EASE GLL
Viewer (AFMG), der sie als Texttabellen ausgibt; daraus entstehen die Herstellerdateien
unter `src/devices/acoustics/`. Hintergrund: `SPEC-lautsprecher-pegel.md`.

## Ablauf

1. **GLL-Dateien** des Herstellers auf den Windows-Rechner legen.
2. **Stapel-Export** dort starten (`start.ps1`), er schreibt je GLL einen Ordner mit Tabellen.
3. Die Ordner auf den Mac holen und mit **`build-acoustics.ts`** die JSON-Datei erzeugen.

## Windows-Rechner

- Der Viewer (Version 1.1.61.260, .NET 3.5) liegt entpackt unter
  `%USERPROFILE%\gll\app\Program Files\AFMG\EASE GLLViewer\` — mit `msiexec /a` aus dem
  Installer von afmg.eu geholt, ohne Adminrechte, nichts installiert.
- Der Benutzer muss am Bildschirm angemeldet sein: der Viewer braucht einen Desktop.
- `export.ps1` und `start.ps1` nach `%USERPROFILE%\gll\tools\` kopieren.

```powershell
# Liste: eine GLL je Zeile
Get-ChildItem C:\...\in\bose -Filter *.gll | Select-Object -Expand FullName | Set-Content C:\...\in\bose.txt -Encoding UTF8
powershell -ExecutionPolicy Bypass -File start.ps1 -List C:\...\in\bose.txt -Out C:\...\out-bose
# Fortschritt
Get-Content C:\...\out-bose\export.log -Tail 5
```

`start.ps1` legt eine geplante Aufgabe an, die `export.ps1` in der angemeldeten Sitzung
ausführt (32-Bit-PowerShell, weil der Viewer 32 Bit ist), und kehrt sofort zurück. Der Lauf
endet im Protokoll mit `done`.

Eine GLL, die mehrere Modelle enthält (Bose „DesignMax v2", „AMM"), bietet sie in einem
Auswahlfeld des Hauptfensters an. Eine Listenzeile `<Pfad>|<Modell>` exportiert genau dieses:
es wird vor der Ballonrechnung gewählt, das Feld zur Kontrolle zurückgelesen, und die Tabellen
landen unter `<Out>\<GLL-Name> - <Modell>`. Die Tabellen selbst nennen nur den Titel der Datei,
nicht das Modell — die Zuordnung hängt also am Ordnernamen.

## Was `export.ps1` je GLL tut

- Viewer mit der GLL starten (eine Kopie in einem Arbeitsordner).
- Ballon rechnen: 5°, 10 m, ohne Luftdämpfung, AES2 Breitband.
- `Graphs > Polars`, Bandbreite 1/1 Oktave, je Band 63 Hz – 16 kHz die Tabelle über
  `File > Send Table To > File` schreiben.
- Ebenso `Graphs > Sensitivity` und `Graphs > Maximum SPL`.
- **Jede Tabelle wird an ihrer Kopfzeile geprüft** (Frequenz, Bandbreite, Spalten) und bei
  Abweichung neu exportiert, bis zu dreimal. Vor jedem Export werden offene Dialoge geschlossen.
- Viewer beenden, `origin.json` mit Dateiname, Viewer-Version und Datum schreiben.

Ergebnis: `<Out>\<GLL-Name>\polar_<Hz>.txt`, `sens.txt`, `maxspl.txt`, `origin.json`; für den
ganzen Lauf `export.log` und `results.csv` (GLL, Modell, Status, Tabellen, Sekunden, Hinweis).
Ein Ordner, der schon vollständig ist, wird übersprungen: nach einem Abbruch einfach neu starten.

Bedient wird der Viewer ohne Tastatur und Fokus: Menüs über MSAA (`accDoDefaultAction`),
Dialoge über Fenster-Nachrichten. Ein Menüpunkt, der einen Dialog öffnet, kehrt erst zurück,
wenn der Dialog zu ist — deshalb läuft der Klick auf einem eigenen Thread.

Richtwert: 21 Sekunden je Lautsprecher.

## JSON erzeugen (Mac)

```sh
scp -r 'Benutzer@Rechner:gll/out-bose' /tmp/out-bose
npx tsx tools/gll-export/build-acoustics.ts /tmp/out-bose src/devices/acoustics/bose.json "Bose Professional"
```

Das Skript nennt je Ordner, was gelesen wurde, was fehlt und was abgelehnt wurde.

## Grenzen

- Die Polartabellen des Viewers sind Horizontal- und Vertikalschnitt, nicht der volle Ballon, und abseits der Achse ab 4 kHz 1–4 dB zu breit. Deshalb trägt seit dem 08.12.2026 jedes Modell den vollen Ballon: `balloon.ps1` holt das „Frequency Spectrum“ je Richtung (Raster 10° × 15°, rund 10 min je Modell; Argumente in `tools\xargs.txt`: GLL unter `gll\in`, auch `<Pfad>|<Modell>`, Zielordner unter `gll\balloon`, Meridian- und Parallelenschritt), `build-balloon.ts <Ordner> <maker.json> <Modell>` schreibt es zum Modell.
- Alle Modelle in einer Nacht: `balloon-all.ps1` als geplante Aufgabe in der angemeldeten Sitzung (Liste `balloon-list.txt` nach `gll\tools`, Fortschritt `gll\balloon\all.log`, neu startbar). Danach `gll\balloon` auf den Mac holen und `npx tsx tools/gll-export/build-balloons.ts <Ordner> tools/gll-export/balloon-list.txt`. **`build-acoustics.ts` schreibt die Herstellerdatei neu und ohne Ballon** — danach `build-balloons.ts` wieder laufen lassen.
- Bei GLLs mit mehreren Konfigurationen (Arrays, Voreinstellungen) wird die
  Grundkonfiguration exportiert, mit der der Viewer die Datei öffnet.
- Die Empfindlichkeit gilt für den Eingang, den die GLL als Vorgabe hat. Bei Lautsprechern
  mit Übertrager ist das nicht immer der niederohmige Eingang — gegen das Datenblatt prüfen.
