export default function DistributionBoardsPage() {
  return (
    <>
      <h1>Verteiler</h1>

      <p>
        Eine Verteiler-Seite ist die Verteilerdokumentation einer Unter- oder Hauptverteilung: der
        Stromlaufplan mit Einspeisung, Vorsicherungen, FI-Gruppen, Stromkreisen, Schützen, Aktoren und
        den Abgängen bis zur Klemmleiste. Sie liegt wie Schaltplan, Grundriss und Rack in derselben
        Projektdatei und reist mit „In Odoo speichern“ an das Projekt.
      </p>
      <p>
        Der Plan entsteht <strong>aus den Daten</strong>: Links wird der Verteiler als Baum gepflegt —
        was speist was —, in der Mitte zeichnet sich der Plan Blatt für Blatt selbst, rechts stehen die
        Eigenschaften. Man kann aber auch <strong>im Plan selbst</strong> ändern: Stromkreise
        umsortieren, Beschriftungen verschieben, Abstände und Blattumbrüche setzen, Notizen anbringen.
        Diese Änderungen bleiben erhalten, wenn danach ein Stromkreis dazukommt.
      </p>

      <h2>Einen Verteiler anlegen</h2>
      <p>
        Die Schaltfläche <strong>⚡+</strong> in der Seitenreiter-Leiste anklicken. Ein Rechtsklick auf
        den Reiter bietet Umbenennen, Duplizieren und Löschen. Ohne Auswahl zeigt die rechte Leiste die{" "}
        <strong>Einspeisung</strong> (Netzform, Leiter, Zuleitung, Vorsicherung in der übergeordneten
        Verteilung), das <strong>Schriftfeld</strong> (Titel, Zeichnungsnummer, Erstellt durch, Genehmigt
        von, letzte Änderung), die <strong>Revisionen</strong>, die <strong>Belastung je Phase</strong> und
        die <strong>Prüfung</strong>.
      </p>
      <p>
        Das Schriftfeld füllt sich selbst: Firma, Adresse und Logo aus dem Firmenprofil, das Projekt aus
        dem Odoo-Projekt, an dem die Zeichnung gespeichert ist (sonst aus dem Schriftfeld des Projekts),
        „Erstellt durch“ vom angemeldeten Nutzer. Die Felder zeigen den automatischen Wert grau; was man
        einträgt, hat Vorrang.
      </p>
      <p>
        <strong>+ Revision</strong> legt die nächste Ausgabe an — Index (A, B, …), Datum, Änderung, Name
        (Kürzel des angemeldeten Nutzers), Geprüft. Das Deckblatt listet die fünf neuesten unten als
        Tabelle, jedes Schriftfeld zeigt den neuesten Index, und „Letzte Änderung“ nimmt dessen Datum.
      </p>

      <h2>Gruppen und Stromkreise</h2>
      <p>
        Die Knöpfe über dem Baum legen hinter oder neben der Auswahl an, in drei Gruppen:
      </p>
      <ul>
        <li><strong>Einspeisung und Gruppen:</strong> Hauptschalter, SLS, Zähler, ÜSS, Vorsicherung, FI — was eine eigene Sammelschiene speist.</li>
        <li><strong>Stromkreise:</strong> LS (1P), LS 3P, FI/LS, oder gleich mehrere: Anzahl eintragen und <strong>× LS B16</strong>.</li>
        <li><strong>Hinter der Auswahl:</strong> Schütz, Stromstoß, Zeitschaltuhr, Schalter, Shelly, KNX-Aktor, Netzteil, Sonstiges — in Reihe hinter dem gewählten Element.</li>
      </ul>
      <p>
        Pole, Charakteristik und Nennstrom stellt man rechts um; der Baum zeigt die Pole, sobald es mehr
        als 1P ist (<code>-F2.1 B16 3P</code>).
      </p>
      <p>
        Ist ein FI gewählt, kommt ein LS dahinter; ist ein LS gewählt, kommt der neue direkt daneben.
        ↑ und ↓ verschieben unter den Geschwistern, <strong>Entfernen</strong> nimmt das Element mit allem
        dahinter weg. Was elektrisch keinen Sinn ergibt — ein dreipoliges Schütz hinter einem
        einpoligen LS —, wird mit einem Hinweis abgelehnt.
      </p>

      <h2>Kennzeichen und Phasen</h2>
      <p>
        Die Kennzeichen entstehen nach EN 81346-2 von selbst und hierarchisch: FI und Hauptschalter
        zählen <code>-Q1</code>, <code>-Q2</code> …, die LS hinter <code>-Q1</code> heißen{" "}
        <code>-F1.1</code> … <code>-F1.20</code>, alles andere zählt je Kennbuchstabe durch
        (<code>-F1</code> Vorsicherung, <code>-K</code> Schütz und Aktor, <code>-S</code> Schalter,{" "}
        <code>-P</code> Zähler, <code>-T</code> Netzteil). Ein von Hand gesetztes Kennzeichen bleibt, wie
        es ist. Weil die automatischen der Reihenfolge der Verteilung folgen, schreibt{" "}
        <strong>Kennzeichen festschreiben</strong> sie fest, sobald die Verteilung beschriftet ist — dann
        verschiebt ein neuer Stromkreis keine Nummer mehr.
      </p>
      <p>
        Einphasige Kreise werden je Gruppe reihum auf L1, L2, L3 gelegt; ein Schalter hinter einem LS
        bleibt auf dessen Phase. Von Hand lässt sich jede Phase festlegen.
      </p>

      <h2>Abgänge und Klemmen</h2>
      <p>
        Unter <strong>Abgänge</strong> bekommt jedes Element seine Leitungen: Ziel, Klemmleiste
        (<code>-X3</code>), die Klemmennummern als eine Zeile — <code>6, 8, 11</code> wird zu den
        Klemmen br, sw, gr, dazu N und PE — und die Leitung (NYM-J 3×1,5 mm²). Ein neuer Abgang schlägt
        die nächste freie Klemme der zuletzt benutzten Leiste vor; eine doppelt belegte Klemme meldet
        die Prüfung.
      </p>
      <p>
        Ein Shelly oder KNX-Aktor hat <strong>Kanäle</strong>, jeder mit seinen eigenen Abgängen.
      </p>

      <h2>REG-Geräte mit ihren echten Klemmen</h2>
      <p>
        Ein Aktor, Netzteil oder Shelly aus der Gerätebibliothek wird gezeichnet, wie er aussieht:
        rechts unter <strong>Gerät aus der Bibliothek</strong> die Vorlage wählen. Der Plan zeigt die
        Frontansicht aus der CAD-Datei des Herstellers, ohne Schaltzeichen darin, und die Leitungen
        enden an den Klemmen, wo sie am Gerät sitzen: die Phase an L und den Kanaleingängen, N an N,
        jeder Abgang an seiner Ausgangsklemme, der Bus unten an − und +. Ein Abgang von einer Klemme
        oben biegt über dem Gerät nach rechts ab und läuft zur Klemmleiste; Auf und Ab eines
        Jalousiekanals gehen auf die zwei Adern des Abgangs. Die Kanäle übernimmt das Element aus der
        Vorlage.
      </p>
      <p>
        Das Klemmenbild einer Vorlage entsteht im Geräte-Editor unter{" "}
        <strong>Verteiler (Hutschiene)</strong>. Am schnellsten aus der CAD-Datei des Herstellers:{" "}
        <strong>Aus CAD-Datei (DXF)…</strong> liest die Frontansicht, Breite in TE, Klemmen mit ihrem
        Platz, Seite und Kanäle, auch die Busklemme, die MDT nur als Zeichnung ohne Text hat. MDT etwa
        stellt je Gerät eine DXF-Frontansicht bereit (Downloads → CAD-Zeichnungen); eine DWG lässt sich
        vorher als DXF speichern. Was die Datei nicht hergibt, nennt der Import; es lässt sich in der
        Tabelle ergänzen. <strong>Standard-Aktor</strong> legt für Geräte ohne CAD-Datei ein Klemmenbild
        mit n Kanälen an; der Plan zeichnet es als schlichtes Gehäuse mit den Klemmen. Die Vorschau
        zeigt sofort, wie das Gerät im Plan aussieht.
      </p>

      <h2>KNX-Linien</h2>
      <p>
        Ohne Auswahl legt <strong>+ KNX-Linie</strong> in der rechten Leiste eine Linie mit Netzteil und
        IP-Router an; weitere Geräte mit Kennzeichen und physikalischer Adresse kommen dazu. Die Linie
        erscheint im Plan hinter den Gruppen.
      </p>

      <h2>Darstellung, Blätter, Schriftfeld</h2>
      <p>
        <strong>Allpolig</strong> zeigt jeden Leiter einzeln — L1, L2, L3 schwarz, N blau gestrichelt, PE
        grün strichpunktiert — mit den Schaltzeichen nach DIN EN 60617, wie ein Prüfer den Plan liest.{" "}
        <strong>Einpolig</strong> zeichnet je Sammelschiene und Stromkreis eine Linie und die Leiterzahl
        als Schrägstriche, nach DIN 18015-1 Bild C.2; die Phase eines Kreises steht dann in den
        Kennwerten („B16 · L2“).
      </p>
      <p>
        Der Plan steht auf Blättern A4 quer (oder A3) mit Spaltenraster 1–8 und Schriftfeld; davor ein
        Deckblatt, das sich abschalten lässt. Geschnitten wird nur zwischen zwei Stromkreisen. Wo eine
        Sammelschiene über den Blattrand läuft, steht <code>/4.1</code> (Blatt 4, Spalte 1), auf dem
        Folgeblatt der Rückverweis; ebenso dort, wo eine Schiene nach einer Gruppe weitergeht.
      </p>

      <h2>Im Plan ändern</h2>
      <ul>
        <li><strong>Zeichen ziehen</strong> verschiebt den Stromkreis an eine andere Stelle, auch in eine andere Gruppe; eine Linie zeigt, wo er landet.</li>
        <li><strong>Text ziehen</strong> verschiebt die Beschriftung; <em>Beschriftung zurücksetzen</em> holt sie zurück.</li>
        <li><strong>+ Notiz</strong> und ein Klick aufs Blatt setzt eine Notiz, gerahmt oder frei; ziehen verschiebt sie.</li>
        <li>Rechts unter <strong>Im Plan</strong>: <em>Abstand davor</em> in mm und <em>Neues Blatt vor diesem Element</em>.</li>
      </ul>
      <p>Jede Änderung ist ein Rückgängig-Schritt.</p>

      <h2>Klärpunkte</h2>
      <p>
        Was nur abgeleitet oder noch offen ist — etwa die Zuordnung eines LS zu einem FI, die nur aus der
        Anordnung geschlossen wurde —, bekommt unter <strong>Verlässlichkeit</strong> „[P] plausibel
        abgeleitet“ oder „[?] offen“. Der Plan markiert es orange, die Seitenleiste filtert mit{" "}
        <strong>Nur Klärpunkte</strong> darauf.
      </p>

      <h2>Stromkreise im Grundriss</h2>
      <p>
        Ein Symbol im Grundriss trägt seinen Stromkreis: In den Eigenschaften des Symbols wählst du
        unter <strong>Stromkreis</strong> einen Abgang des Verteilers. Das gilt für die ganze Auswahl
        und ist ein Schritt für Rückgängig; der Rechtsklick bietet die Stromkreise des Plans zuerst
        an. <strong>+</strong> daneben legt aus der Auswahl einen neuen Stromkreis an: Steckdosen mit
        B16 und 3×2,5, Licht mit B10 und 3×1,5, Herd dreipolig mit 5×2,5.
      </p>
      <ul>
        <li>Unter dem Symbol steht das Kennzeichen der Sicherung, zum Beispiel -F1.3.</li>
        <li>
          Die Ebene <strong>Stromkreise</strong> blendet die Schilder mit dem Auge aus, auch im PDF.
          Der Punkt daneben färbt den Plan nach Stromkreis ein; Symbole ohne Stromkreis bekommen
          einen grauen, gestrichelten Ring.
        </li>
        <li>
          Im Verteiler steht am Abgang die Zeile <strong>Verbraucher</strong>, zum Beispiel
          „6 × Steckdose, 2 × Leuchte · EG“. Ein Klick öffnet den Grundriss mit diesen Symbolen
          ausgewählt. Die Stromkreisliste bekommt die Spalte Verbraucher.
        </li>
        <li>
          Wird ein Abgang gelöscht, bleibt das Symbol stehen und zeigt ein rotes Fragezeichen; die
          Ebene zählt solche Symbole. Abgänge ohne Verbraucher nennt die Prüfung des Verteilers.
        </li>
      </ul>

      <h2>Hinweise</h2>
      <p>
        Ist nichts ausgewählt, stehen rechts unter der Prüfung die <strong>Hinweise</strong>. Sie
        helfen beim Planen, sind kein Nachweis nach DIN VDE 0100 und sperren keinen Export. Ein
        Klick wählt das Element, das Häkchen davor heißt „geprüft, so gewollt“.
      </p>
      <ul>
        <li>
          <strong>Spannungsfall</strong> über 3 % (DIN 18015-1): aus Länge, Querschnitt und Strom.
          Die Länge kommt vom Abgang oder vom längsten Weg der Kabel im Grundriss. Als Strom gilt
          der Nennstrom des Schutzorgans; hängen nur Geräte aus dem Schema mit Leistung daran,
          deren Betriebsstrom. Am Abgang lässt sich ein Betriebsstrom eintragen; dort steht auch
          ΔU in Prozent, ebenso als Spalte in der Stromkreisliste.
        </li>
        <li>
          <strong>Querschnitt und Schutzorgan</strong>: Nennstrom gegen die Strombelastbarkeit
          nach DIN VDE 0298-4 (Kupfer, PVC, 30 °C, ohne Häufung) für 1,5 bis 120 mm². Die
          Verlegeart gilt je Verteiler (Standard C) und lässt sich je Abgang ändern.
        </li>
        <li>
          <strong>FI</strong>: Nennströme dahinter je Phase über dem Nennstrom des FI, solange
          keine passende Vorsicherung eingetragen ist; mehr als sechs Stromkreise je FI;
          Steckdosen im Grundriss ohne FI bis 30 mA davor.
        </li>
        <li><strong>Phasenlast</strong>: die größte Phase liegt über dem 1,5-Fachen der kleinsten und ein Stromkreis ließe sich umlegen.</li>
        <li><strong>Fehlende Angaben</strong>: Abgang ohne Ziel, Leitungstyp, Querschnitt oder Länge.</li>
      </ul>
      <p>
        Unter <strong>Grenzwerte und Regeln</strong> änderst du die Grenzen für diesen Verteiler
        und schaltest einzelne Regeln ab.
      </p>

      <h2>PDF</h2>
      <p>
        <strong>PDF</strong> in der Toolbar exportiert die Verteilerdokumentation als Vektor-PDF —
        Deckblatt, Blätter, Schriftfeld, Text durchsuchbar. Klärpunkte kommen nur mit{" "}
        <strong>mit Klärpunkten</strong> hinein. Der Dateiname folgt Zeichnungsnummer und Verteiler,
        z. B. „1002 - UV EG - Verteilerdokumentation.pdf“.
      </p>

      <h2>Schaltzeichen</h2>
      <p>
        Die Schaltgeräte (LS, FI, Schalter, Schütz, Sicherung, Überspannungsschutz, Zähler) sind eigene
        Zeichnungen der FACE GmbH nach DIN EN 60617-7 im Stil von DIN 18015-1 Anhang C; Spulen, Öffner,
        Wechsler, Zeitschaltuhr und Netzteil stammen aus der Elementsammlung von QElectroTech
        (CC-BY 3.0).
      </p>
    </>
  );
}
