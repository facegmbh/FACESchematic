# Vergleich mit EASE (Checkpoint B, Stand 01.12.2026)

Geprüft wurde gegen die AFMG-Rechnung im **EASE GLL Viewer 1.1.61.260**, nicht gegen eine
Szene in EASE Focus: `probe.ps1` exportiert je Lautsprecher das „Frequency Spectrum“ (Pegel
in 10 m bei Nennspannung, AES2 Breitband, 1/1 Oktave) auf der Achse und in 32 Richtungen —
Meridiane 0…315° in 45°-Schritten, Parallelen 30°, 60°, 90°, 120°. Der Viewer rechnet das
aus dem vollen Ballon der GLL; `compare-probe.ts` stellt unser Modell daneben.

Lautsprecher: Bose AMU108 und DM3C, Audac VIRO5, WX502MK2 und CALI660, Voice-Acoustic
CXN-16 und Modular-15. Bänder 250 Hz – 8 kHz.

## Ergebnis

| Frage | Befund |
|---|---|
| Pegel auf der Achse | stimmt: Spektrum in 10 m = unser Maximalpegel in 1 m − 20 dB, auf 0,0 … 0,3 dB (8 kHz: bis 1 dB) |
| Welche Seite ist welche | Im Viewer ist „Left“ Meridian 0°, „Right“ 180°, „Top“ 90°, „Bottom“ 270°. Unsere Tabellen: Horizontalschnitt 0…180° = rechts, Vertikalschnitt 0…180° = oben — so wie das Modell es annimmt. |
| In den Schnitten (Hörner, Koax) | 0,2 … 0,3 dB mittlere Abweichung (AMU108, CXN-16, Modular-15) |
| Zwischen den Schnitten | im Mittel 0,9 dB bis 60° neben der Achse; weiter außen mehr (AMU108: 3,3 dB bei 90°, einzelne Richtungen bis 9 dB) |
| Mischregel | Fünf Regeln verglichen; die elliptische Mischung in dB (die eingebaute) ist die beste. Die Projektionsregel H(αh)+V(αv) ist deutlich schlechter. |

## Offene Abweichung: hohe Bänder bei manchen Modellen

Bei VIRO5 und WX502MK2 fällt der Pegel neben der Achse im Spektrum des Viewers stärker ab,
als die Polartabellen desselben Viewers sagen: bei 8 kHz um 2 bis 4 dB, bei der VIRO5 auch
bei 2 und 4 kHz um rund 1 dB. Bei der AMU108 nicht. Vermutlich mittelt der Viewer das
Polardiagramm über die Oktave anders als die Energie im Band. Unsere Daten stammen aus den
Polartabellen und sind an dieser Stelle also zu gutmütig: die Karte zeigt bei 8 kHz abseits
der Achse bis zu 4 dB zu viel. Für die A-bewertete Karte ist das wenig.

Abhilfe wäre, die Schnitte aus dem Spektrum je Richtung zu bauen (145 Exporte je
Lautsprecher statt 11, rund fünf Minuten statt 21 Sekunden). „Horizontal Map“ und
„Vertical Map“ des Viewers ließen sich nicht als Tabelle speichern.

## Szene in EASE Focus 3: Geometrie und Summe

Geprüft am 01.12.2026 mit EASE Focus 3.1.321 und der VIRO5, 26,8 dBV am Eingang, Hörebene
1,2 m. Focus zeigt den Pegel unter dem Mauszeiger in der Statuszeile; daraus je Einstellung
40 Punkte auf demselben Raster (2 bis 46 m Abstand, vor, neben und hinter der Box).
`compare-focus.ts` rechnet jeden Punkt mit unseren Daten nach. „Versatz" ist der mittlere
Unterschied (wir minus Focus), „Streuung" die Abweichung um diesen Versatz – sie zeigt, was
Geometrie und Richtwirkung falsch machen.

| Szene | Band | Versatz | Streuung (rms) | größte Abweichung |
|---|---|---|---|---|
| A: eine Box, 4,2 m hoch, 20° geneigt | 250 Hz | +9,9 dB | 0,06 dB | 0,1 dB |
| | 1 kHz | +10,2 dB | 0,16 dB | 0,4 dB |
| | 4 kHz | +11,6 dB | 0,94 dB | 3,0 dB |
| | 8 kHz | +14,4 dB | 2,04 dB | 4,3 dB |
| | Breitband Z | +1,6 dB | 0,90 dB | 1,7 dB |
| | Breitband A | +1,9 dB | 0,91 dB | 1,9 dB |
| B: dieselbe Box, zusätzlich 30° gedreht | 250 Hz | +9,9 dB | 0,06 dB | 0,1 dB |
| | 1 kHz | +10,2 dB | 0,17 dB | 0,4 dB |
| | 4 kHz | +11,8 dB | 0,90 dB | 2,9 dB |
| C: vier Boxen, verschiedene Höhen, Drehungen, Neigungen | 250 Hz | +10,1 dB | 0,61 dB | 1,8 dB |
| | 1 kHz | +10,2 dB | 0,09 dB | 0,2 dB |
| | 4 kHz | +12,0 dB | 0,50 dB | 1,3 dB |
| | Breitband Z | +1,9 dB | 0,47 dB | 1,4 dB |
| | Breitband A | +2,6 dB | 0,48 dB | 1,3 dB |

Was das heißt:

- **Geometrie stimmt.** Abstand, Montagehöhe, Neigung und Drehung ergeben bei 250 Hz und
  1 kHz dieselbe Verteilung wie in Focus, auf 0,1 bis 0,2 dB. Vorzeichen: Focus „Hor."
  positiv dreht gegen den Uhrzeigersinn, „Ver." negativ neigt nach unten.
- **Summe stimmt.** Vier Boxen bei 1 kHz: 0,09 dB Streuung. Bei 250 Hz weicht Focus an
  einzelnen Punkten bis 1,8 dB ab – bei einer Box nicht. Das spricht dafür, dass Focus dort
  mit Phase summiert; wir addieren energetisch.
- **Versatz 10 dB je Oktavband ist eine Festlegung, kein Fehler in der Geometrie.** Focus
  verteilt die Eingangsspannung auf zehn Oktaven (31,5 Hz bis 16 kHz); unsere Bandanzeige
  gibt jedem Band die volle Spannung. Die Bandwerte der Karte liegen deshalb 10 dB über
  denen von Focus.
- **Breitband liegen wir 1,6 bis 2,6 dB über Focus.** 0,5 dB davon erklärt die Zahl der
  Bänder (wir teilen auf die neun getragenen, Focus auf zehn), ein weiterer Teil die
  Luftdämpfung. Der Rest ist nicht aufgeklärt.
- **Luftdämpfung fehlt bei uns.** Focus zieht bei 8 kHz rund 0,1 dB je Meter ab, bei 4 kHz
  0,015 bis 0,03 dB je Meter (20 °C, 60 %). Auf 20 m sind das bei 8 kHz 2 dB.
- **Hohe Bänder abseits der Achse** streuen um 0,9 dB (4 kHz) und 1,6 dB (8 kHz, ohne den
  Anteil der Luft) – dieselbe Schwäche wie oben: zwei Schnitte statt des ganzen Ballons.

Kriterium 9 der Spec (fünf Punkte, höchstens 1,5 dB): für die Verteilung erfüllt, für den
absoluten Breitbandwert nicht – dort entscheidet die Festlegung, wie die Spannung auf die
Bänder verteilt wird.

## Was der Viewer-Vergleich nicht prüft

- **Geometrie und Summe mehrerer Lautsprecher**: Der Viewer kennt keinen Raum. Das prüft
  die Szene in EASE Focus im Abschnitt davor.
- **Deckenlautsprecher hinter der Decke**: Der Viewer gibt für Richtungen ab 90° praktisch
  nichts aus, unsere Tabellen enthalten dort Werte. Für die Hörebene unter der Decke ist
  das ohne Belang.

## Wiederholen

```powershell
powershell -File probe.ps1 -Gll C:\...\AMU108_v1.1.gll -Out C:\...\probe\amu108   # in der angemeldeten Sitzung, 32-Bit
```
```sh
npx tsx tools/gll-export/compare-probe.ts <probe-Ordner> src/devices/acoustics/bose.json AMU108
```

Szene in Focus: Lautsprecher und Hörfläche von Hand oder mit `drive.ps1` einstellen
(Felder mit `set`, Band und Art mit `combo`), Pegel mit `grid` ablesen, dann:

```sh
npx tsx tools/gll-export/compare-focus.ts tools/gll-export/focus/C.txt tools/gll-export/focus/C.json
```
