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

## Was dieser Vergleich nicht prüft

- **Die Geometrie**: Abstand im Raum, Neigung, Drehung, Montagehöhe. Das rechnet unser Code,
  der Viewer kennt keinen Raum. Dafür braucht es eine Szene in EASE Focus.
- **Mehrere Lautsprecher**: Wir addieren energetisch. EASE Focus kann phasenrichtig
  summieren und zeigt dann Auslöschungen; das tut die Karte nicht.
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
