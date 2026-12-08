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
- **Summe stimmt, und Focus summiert energetisch.** Vier Boxen bei 1 kHz: 0,09 dB Streuung
  mit unserer Energiesumme. Eine Summe mit Phase (über das Oktavband gemittelt) passt
  schlechter zu Focus (0,57 dB) – getrennte Schallquellen addiert Focus also als Energie.
  Die 1,8 dB bei 250 Hz in Szene C kommen demnach nicht von der Phase; naheliegend ist die
  Richtwirkung schräg zwischen den beiden Schnitten (Box 4 ist 45° gedreht und geneigt).
- **Versatz 10 dB je Oktavband**: Focus verteilt die Eingangsspannung auf zehn Oktaven
  (31,5 Hz bis 16 kHz). Die Tabelle oben zeigt den Stand vor der Angleichung.
- **Luftdämpfung**: Focus zieht bei 8 kHz rund 0,1 dB je Meter ab, bei 4 kHz 0,015 bis
  0,03 dB je Meter (20 °C, 60 %).
- **Hohe Bänder abseits der Achse** streuen um 0,9 dB (4 kHz) und 1,6 dB (8 kHz, ohne den
  Anteil der Luft) – dieselbe Schwäche wie oben: zwei Schnitte statt des ganzen Ballons.

### Nach der Angleichung (01.12.2026)

Daraufhin übernommen: Rosa Rauschen über zehn Oktaven (jedes Band −10 dB, unabhängig davon,
welche Bänder ein Lautsprecher trägt) und Luftdämpfung nach ISO 9613-1 bei 20 °C und 60 %.
Dieselben Messwerte, neu gerechnet:

| Szene | Band | Versatz | Streuung (rms) |
|---|---|---|---|
| A: eine Box | 250 Hz | −0,1 dB | 0,06 dB |
| | 1 kHz | +0,1 dB | 0,17 dB |
| | 4 kHz | +1,1 dB | 0,93 dB |
| | 8 kHz | +2,4 dB | 1,64 dB |
| | Breitband Z | +0,5 dB | 0,47 dB |
| | Breitband A | +0,8 dB | 0,57 dB |
| C: vier Boxen | 250 Hz | +0,1 dB | 0,61 dB |
| | 1 kHz | 0,0 dB | 0,07 dB |
| | 4 kHz | +1,4 dB | 0,34 dB |
| | Breitband Z | +0,8 dB | 0,48 dB |
| | Breitband A | +1,2 dB | 0,44 dB |

Bis 1 kHz stimmen jetzt auch die absoluten Werte. Der Abstand je Meter ist weg (Luft). Es
bleibt ein Versatz von 1 bis 2,4 dB in den Bändern ab 4 kHz, der auch den Breitbandwert um
rund 1 dB hebt. Auf der Achse stimmen auch diese Bänder (4 kHz +0,4 dB, 8 kHz −0,7 dB);
der Versatz entsteht abseits der Achse, wo unsere Mischung aus zwei Schnitten zu breit
abstrahlt. Beheben würde das ein Export weiterer Schnitte (Diagonalen) je Modell. Kriterium 9 der Spec (höchstens 1,5 dB) ist damit für die
Breitbandwerte und die Bänder bis 4 kHz erfüllt, für 8 kHz nicht.

Die Summe mit Phase („Auslöschungen zeigen") ist eine eigene Rechnung ohne Gegenstück in
dieser Messung: Focus zeigt für getrennte Quellen die Energiesumme.

### Mit vollem Ballon (08.12.2026)

Seit alle Modelle den vollen Ballon tragen (`balloon-all.ps1`, STAND.md), dieselben Messwerte
noch einmal nachgerechnet:

| Szene | Band | Versatz vorher | Versatz jetzt | Streuung vorher | Streuung jetzt |
|---|---|---|---|---|---|
| A: eine Box | 1 kHz | +0,1 dB | −0,1 dB | 0,17 dB | 0,11 dB |
| | 4 kHz | +1,1 dB | +0,3 dB | 0,93 dB | 0,19 dB |
| | 8 kHz | +2,4 dB | −0,7 dB | 1,64 dB | 0,36 dB |
| | Breitband Z | +0,5 dB | −0,1 dB | 0,47 dB | 0,08 dB |
| | Breitband A | +0,8 dB | −0,1 dB | 0,57 dB | 0,11 dB |
| B: gedreht | 4 kHz | +1,2 dB | +0,4 dB | 0,82 dB | 0,16 dB |
| C: vier Boxen | 4 kHz | +1,4 dB | +0,3 dB | 0,34 dB | 0,09 dB |
| | Breitband Z | +0,8 dB | −0,1 dB | 0,48 dB | 0,25 dB |
| | Breitband A | +1,2 dB | −0,1 dB | 0,44 dB | 0,06 dB |

Der Versatz in den hohen Bändern war die Mischung aus zwei Schnitten; Kriterium 9 (höchstens
1,5 dB) gilt jetzt für alle Bänder. Unverändert bleibt Szene C bei 250 Hz (Streuung 0,6 dB,
einzeln 1,8 dB) — die Richtwirkung zwischen den Schnitten war es also nicht. Die Karte rechnet
mit Ballon nicht langsamer (20 Lautsprecher, 14 400 Punkte: 0,62 s gegen 0,71 s).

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
