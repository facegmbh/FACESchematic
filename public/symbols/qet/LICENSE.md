# Plansymbole EN 60617-11 — Quelle und Lizenz

Die Symbole in diesem Verzeichnis stammen aus der Elementsammlung von QElectroTech:
https://github.com/qelectrotech/qelectrotech-elements, Commit `661f5e9ce5caa76277cafd3ebf0e0320fc4af229`.

Autor: The QElectroTech team. Lizenz: Creative Commons Namensnennung 3.0 (CC-BY 3.0),
https://creativecommons.org/licenses/by/3.0/ — siehe auch
https://qelectrotech.org/wiki/doc/elements_license.

Aus der Lizenz der Sammlung (ELEMENTS.LICENSE): Die Verwendung, Änderung und Einbindung
der Elemente in Schaltpläne ist ohne Bedingung erlaubt, gleich unter welcher Lizenz die
Pläne stehen. Wer die Sammlung ganz oder teilweise außerhalb eines Plans weitergibt, muss
die Bedingungen der CC-BY-Lizenz einhalten.

Ebenfalls aus ELEMENTS.LICENSE: Es wird keine Erlaubnis erteilt, diese Software oder
zugehörige Dateien als Beispieldaten zum Erstellen von Machine-Learning-Modellen zu
verwenden.

Änderungen gegenüber dem Original (tools/qetSymbols.mjs): aus dem .elmt-Format in SVG
umgewandelt, auf die gezeichnete Fläche beschnitten, Bezeichnungsfelder (dynamic_text)
und Anschlusspunkte entfernt. Aufgenommen sind 211 Symbole aus „Haustechnik
Installation“ (Architektur, Zähler) und EN 60617-11, Gruppen 03–17.

## Schaltzeichen des Verteilerplans

Aus derselben Sammlung und demselben Commit stammen die Schaltzeichen des Verteilerplans
(LS, FI, Sicherungen, Schütze, Kontakte und weitere, SPEC-stromlaufplan-symbole.md). Sie
liegen nicht in diesem Verzeichnis, sondern im Programmcode
(src/verteiler/schaltzeichen.generated.ts), erzeugt von tools/schaltzeichen.mjs.
Änderungen gegenüber dem Original: in einfache Grundformen (Linie, Polygon, Ellipse,
Bézierkurve, Text) umgewandelt, auf ein Raster von 10 Einheiten verschoben,
Bezeichnungsfelder entfernt, Anschlusspunkte behalten und je einem Leiter zugeordnet.
Aus der Sammlung stammen dort nur noch Spulen, Öffner, Wechsler, Zeitschaltuhr und Netzteil.
LS, FI, FI/LS, Schalter, Schütz- und Relaiskontakte, Sicherungen, Überspannungsschutz,
Zähler, SLS, Einspeisungspfeil und Erde sind eigene Zeichnungen der FACE GmbH nach
DIN EN 60617-7 im Stil von DIN 18015-1 Anhang C (tools/schaltzeichen-eigen/erzeugen.mjs).

## Eigene Plansymbole

„Fernmeldesteckdose, Keystone 1-fach (Simplex)“ und „… 2-fach (Duplex)“ in 11-13 sind
eigene Zeichnungen der FACE GmbH: das Zeichen 11-13-09 aus der Sammlung mit einer bzw.
zwei RJ45-Keystone-Öffnungen im Bügel (tools/plansymbole-eigen/).
