# Herstellerdaten: Stand des GLL-Exports

Erzeugt am 01.12.2026 aus den Läufen von `export.ps1` (EASE GLL Viewer 1.1.61.260). Alle
156 GLL-Dateien wurden vollständig exportiert (je elf Tabellen, kein Fehlschlag). Welche
davon in die Daten gehen, sagen die Zuordnungen `models-*.json`.

**Voller Ballon (08.12.2026):** alle 122 Modelle mit Messdaten (Audac 85, Bose 28, Voice-Acoustic 9), aus `balloon-all.ps1` über 92 GLLs, 398 Richtungen je Modell, kein Fehlschlag.

## Audac

- GLL-Dateien exportiert: 91
- Modelle der Bibliothek mit Messdaten: **85 von 99** (ATEO2S und ATEO2SD nutzen die Daten des ATEO2: derselbe Lautsprecher mit Deckenhalter)
- Ohne Daten (14): AWP06, CSF506, SSP500, CELO8S, CS1000S, VEXO206/OB, VEXO208I/OB, AXIR/OB, HS208TMK2, SP20, SP202, SP22, ARCHI8X, FX1.18

Bewusst nicht übernommene GLLs:

- `ATEO4` (ATEO4)
- `AUDAC-ATEO2-Focus-Address` (ATEO2)
- `AUDAC-ATEO4-Focus-Address` (ATEO4 MKII)
- `AUDAC-ATEO6-Focus-Address` (ATEO6)
- `AUDAC-BASO18-Focus` (BASO18)
- `AUDAC-CELO2` (CELO2)
- `AUDAC-CELO2-Focus-Address` (CELO2)
- `AUDAC-CELO5-Focus-Address` (CELO5)
- `AUDAC-CELO6-Focus-Address` (CELO6)
- `AUDAC-CELO8-Focus-Address` (CELO8)
- `AUDAC-CENA3-Focus-Address` (CENA3)
- `AUDAC-CENA5-Focus-Address` (CENA5)
- `AUDAC-CENA7-Focus-Address` (CENA7)
- `AUDAC-CENA8-Focus-Address` (CENA8)
- `AUDAC-CHA530-Focus` (CHA530)
- `AUDAC-CHA660-Focus` (CHA660)
- `AUDAC-CIRA5-Focus-Address` (CIRA5)
- `AUDAC-CIRA7-Focus-Address` (CIRA7)
- `AUDAC-CIRA8-Focus-Address` (CIRA8)
- `AUDAC-MERO2` (MERO2)
- `AUDAC-MERO5` (MERO5)
- `AUDAC-MERO6` (MERO6)
- `AUDAC-VEXO208-Focus` (VEXO208)
- `AUDAC-XENO6-Focus-Address` (XENO6)
- `AUDAC-XENO8-Focus-Address` (XENO8)
- `CELO6` (CELO6)
- `Celo5` (CELO 5)
- `Celo8` (CELO8)
- `WX302` (WX302)
- `XENO6` (XENO6)
- `XENO8` (XENO8)

## Bose Professional

- GLL-Dateien exportiert: 53, dazu 16 Modelle aus den Sammeldateien „Bose DesignMax v2" und „AMM" (02.12.2026)
- Modelle der Bibliothek mit Messdaten: **28 von 40**
- Ohne Daten (12): FreeSpace FS2SE, FreeSpace FS4SE, FreeSpace FS4P, DesignMax DM8C-SUB, DesignMax DM10S-SUB, DesignMax DM10P-SUB, MB4, MB12, Panaray MA12EX, Panaray 802 Series IV, Panaray 402 Series IV, FreeSpace 360P II — für sie liegt keine GLL vor.
- **DesignMax:** alle 13 Modelle kommen aus der Sammeldatei „Bose DesignMax v2". Sie ist neuer als die Einzeldateien: gleiche Richtwirkung, aber bei DM3C (+1,0 dB), DM3P (+2,4 dB), DM5P (+3,9 dB) und DM6PE (+0,7 dB) eine höhere Empfindlichkeit, die besser zu den Datenblättern passt. Die Einzeldateien bleiben deshalb draußen.
- **DM8S → „DesignMax DM8SE":** Die GLL kennt nur DM8S; die Bibliothek führt das Modell als DM8SE.
- **EdgeMax:** EM180 aus „Top Wall", EM90 aus „Top Right". In unserer Festlegung (Symbolrichtung = Oberseite des Gehäuses) strahlt der EM180 damit in Symbolrichtung von der Wand weg, der EM90 zwischen Symbolrichtung und rechts davon aus der Ecke. Die anderen Lagen sind dieselben Daten gedreht. Beide tragen seit 02.12.2026 den vollen Ballon (`balloon`, aus `balloon.ps1`), die Schnitte bleiben nur als Rückfall. Die Wand ist nicht in den Daten (zur Wandseite strahlt der EM180 in 90° bei 250 Hz fast voll).
- **EdgeMax-LP:** EM180-LP aus „Top Wall“, EM90-LP aus „Top Right“, beide mit vollem Ballon (03.12.2026). Empfindlichkeit 1–3 dB unter EM180/EM90, wie im Bose Design Guide (91 bzw. 95 dB gegen 93 bzw. 96 dB).

Bewusst nicht übernommene GLLs:

- `AMM_v1_05`
- `AMU108-120_v1.1`
- `AMU108-120rot_v1.1`
- `AMU108rot_v1.1`
- `AMU206rot_v1.1`
- `AMU208-120_v1.1`
- `AMU208-120rot_v1.1`
- `AMU208rot_v1.1`
- `Bose DesignMax v2`
- `BosePro_MSA12X_(v1,0)`
- `Bose_AM_array_1.1`
- `Bose_AM_point_1.1`
- `Bose_SMS118_(v1,5)`
- `Bose_ShowMatch_(v1,5)`
- `Bose_ShowMatch_Front_Fill_(v1,5)`
- `DM12SE_v1.1`
- `DM2C-LP` — ersetzt durch die Sammeldatei
- `DM3C` — ersetzt durch die Sammeldatei
- `DM3P` — ersetzt durch die Sammeldatei
- `DM5C` — ersetzt durch die Sammeldatei
- `DM5P` — ersetzt durch die Sammeldatei
- `DM6C` — ersetzt durch die Sammeldatei
- `DM6PE` — ersetzt durch die Sammeldatei
- `DM8C` — ersetzt durch die Sammeldatei
- `DML88P_v1.1`
- `EM180-LP_Bottom_Wall`
- `EM180-LP_Left_Wall`
- `EM180-LP_Right_Wall`
- `EM90-LP_Bottom_Left`
- `EM90-LP_Bottom_Right`
- `EM90-LP_Top_Left`
- `EdgeMax_v2.1`
- `Edgemax_EM180_Bottom_Wall`
- `Edgemax_EM180_Left_Wall`
- `Edgemax_EM180_Right_Wall`
- `Edgemax_EM90_Bottom_Left`
- `Edgemax_EM90_Bottom_Right`
- `Edgemax_EM90_Top_Left`
- `Forum_v1`
- `MA3_v1`
- `STS118SE_v1`

## Voice-Acoustic

- GLL-Dateien exportiert: 12
- Modelle der Bibliothek mit Messdaten: **9 von 28**
- Ohne Daten (19): CXN-12, Ikarray-8, Ikarray-12, Modular-12P, Score-6, Score-8, LA-Stick 4x4, LA-Stick 8x4, LA-Stick 12x4, Alea-5, Aleasub-10, Paveosub-112, Paveosub-115, Paveosub-121, Paveosub-218, Paveosub-112sp-8K4, Paveosub-115sp-8K4, Paveosub-121sp-4K1, Paveosub-218sp-8K4

Bewusst nicht übernommene GLLs:

- `Ikarray-12-V11` (Ikarray-12)
- `Ikarray-6-V10` (Ikarray-6)
- `Ikarray-8-V11` (Ikarray-8)
- `LA-Stick-V10` (LA-Stick)

## Warum manche GLLs draußen bleiben

- **Zweitdateien:** Audac liefert zu vielen Modellen eine EASE- und eine Focus-GLL; es zählt eine je Modell.
- **Arrays und Konfigurationen:** ArenaMatch, ShowMatch, Forum, MA3, MSA12X, Ikarray, LA-Stick enthalten
  Array-Konfigurationen oder Modelle, die nicht in der Bibliothek stehen. Sammeldateien mit einzelnen Modellen
  („Bose DesignMax v2“, „AMM“) exportiert `export.ps1` seit dem 02.12.2026 Modell für Modell (`<Pfad>|<Modell>`).
- **Übrige EdgeMax-Wandlagen:** dieselben Daten gedreht.
- **Nicht in der Bibliothek:** DM12SE, DML88P, AMU…-120 und die gedrehten AMU-Varianten, SMS118, STS118.

