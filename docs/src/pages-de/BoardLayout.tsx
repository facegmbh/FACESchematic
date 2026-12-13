export default function BoardLayoutPage() {
  return (
    <>
      <h1>Aufbauplan</h1>

      <p>
        Zu jedem Verteiler gehört ein <strong>Aufbauplan</strong>: die Hutschienen des Gehäuses von vorn,
        Reihe für Reihe, mit jedem Gerät an seinem Platz und den Klemmleisten in echter Breite. Er entsteht
        aus denselben Daten wie der Stromlaufplan. Was dort steht, steht auch auf der Schiene, ohne zweite
        Eingabe. Vor dem Bestellen sieht man, ob alles in den Verteiler passt und wie viel Platz frei
        bleibt, und aus dem Aufbauplan entsteht die Stückliste der Klemmen samt Zubehör.
      </p>
      <p>
        Die Daten fließen nur in eine Richtung: Der Aufbauplan ändert den Stromlaufplan nie. Eigen sind ihm
        nur das Gehäuse, die Reihen, die Reserve und der Platz, an den man ein Gerät von Hand gezogen hat.
      </p>

      <h2>Umschalten</h2>
      <p>
        In der Werkzeugleiste der Verteiler-Seite schaltet <strong>Stromlaufplan | Aufbauplan</strong> die
        Ansicht um. Baum links und Eigenschaften rechts bleiben dieselben; ein Klick auf ein Gerät im
        Aufbauplan wählt es aus.
      </p>

      <h2>Gehäuse und Reihen</h2>
      <p>
        Ohne Auswahl zeigt die rechte Leiste den Abschnitt <strong>Gehäuse und Reihen</strong>. Solange
        nichts eingerichtet ist, schlägt der Aufbauplan 3 Gerätereihen und 1 Klemmenreihe zu je 12 TE vor;{" "}
        <strong>Gehäuse einrichten</strong> übernimmt den Vorschlag. Danach:
      </p>
      <ul>
        <li><strong>Gehäuse:</strong> freier Text, etwa „Hager Volta VA48N“. Er steht über dem Plan und im Titel jedes Aufbaublatts.</li>
        <li><strong>Reserve:</strong> in Prozent. Sie gilt doppelt: als Reserveklemmen je Klemmleiste und als freier Platz in den Gerätereihen.</li>
        <li><strong>Reihen:</strong> je Reihe, ob sie <em>Geräte</em> oder <em>Klemmen</em> trägt, ihre Länge in TE (1 TE = 18 mm) und ein Name. <strong>+ Reihe</strong> hängt eine an, <strong>×</strong> nimmt sie weg.</li>
      </ul>
      <p>
        Unter jeder Reihe steht, was belegt und was frei ist, bei Gerätereihen in TE und mm, bei
        Klemmenreihen in mm. Darunter meldet die Prüfung, was nicht passt, immer mit Reihe, TE und mm.
      </p>

      <h2>Geräte auf den Schienen</h2>
      <p>
        Die Geräte füllen die Gerätereihen in der Reihenfolge des Plans: zuerst die Einspeisung und eine
        Gruppe, dahinter ihre Stromkreise. Passt ein Gerät nicht mehr in die Reihe, beginnt es die nächste;
        nichts springt zurück in eine Lücke, so wie ein Monteur setzt.
      </p>
      <p>Die Breite eines Geräts kommt, in dieser Reihenfolge:</p>
      <ol>
        <li>aus dem Feld <strong>Breite (TE)</strong> am Gerät,</li>
        <li>aus der gewählten Vorlage der Bibliothek,</li>
        <li>aus der TE-Tabelle: LS 1 TE je Pol, FI 2P/4P 2/4 TE, FI/LS 2 TE, Hauptschalter 3–4 TE, ÜSS 4 TE, Zähler 4 TE.</li>
      </ol>
      <p>
        Hat ein Gerät keine Breite, wird sie nicht geschätzt: Es zählt 0 TE, steht als rote Marke über
        seiner Reihe („-F1 ?“) und in der Prüfung. Mit <strong>Breite (TE)</strong> lässt sich das am Gerät
        beheben. <strong>0</strong> heißt: Das Gerät sitzt nicht auf der Schiene, etwa ein Shelly in der
        Abzweigdose.
      </p>
      <p>
        Ein Gerät lässt sich im Aufbauplan <strong>ziehen</strong>: vor ein anderes Gerät oder in eine andere
        Reihe; eine gelbe Linie zeigt, wo es landet. Am Gerät steht dann „Reihe 2 von Hand · vor -F1.9“,
        und ein Knopf stellt es zurück auf den automatischen Platz. Jede Änderung ist ein
        Rückgängig-Schritt.
      </p>

      <h2>Klemmen aus den Abgängen</h2>
      <p>
        Die Klemmen kommen aus den Abgängen des Stromlaufplans. Geplant wird mit Weidmüller{" "}
        <strong>Klippon Connect AITB</strong>, Etagenklemmen mit N-Sammelschiene. Die Regel schlägt vor:
      </p>
      <table>
        <thead>
          <tr><th>Abgang</th><th>Klemme</th></tr>
        </thead>
        <tbody>
          <tr><td>1 Phase + N + PE</td><td>1 × AITB 2.5 BB NDT-L-PE (N über Trennschlitten an der Sammelschiene)</td></tr>
          <tr><td>weitere Phasen</td><td>je zwei Phasen 1 × AITB 2.5 BB L-L</td></tr>
          <tr><td>Querschnitt ab 4 mm²</td><td>dieselben Klemmen als AITB 4</td></tr>
          <tr><td>N von einem Schalter oder LS 1P+N geschaltet</td><td>AITB 2.5 N-L-PE ohne Sammelschiene, als eigener Block</td></tr>
          <tr><td>Einspeisung</td><td>eigene Leiste mit AITB 16 BB 2C (L), 2C BL (N), 2C PE</td></tr>
        </tbody>
      </table>
      <p>Dazu, ohne dass man es eingibt:</p>
      <ul>
        <li><strong>Sammelschiene:</strong> Eine Schiene trägt genau ein N. Jeder Abschnitt auf demselben N bekommt eine Einspeiseklemme Sammelschiene (NLO), sein Stück Schiene und eine Abschlussplatte; alle 20 cm eine Halteplatte.</li>
        <li><strong>Reserve:</strong> der Prozentsatz des Gehäuses je Leiste, aufgerundet, mit den nächsten freien Nummern.</li>
        <li><strong>Endwinkel</strong> AEB 35 SCL/1 an beiden Enden, <strong>Querbrücken</strong> zwischen benachbarten Klemmen desselben Geräteausgangs, ein <strong>Markierer</strong> je Klemme.</li>
      </ul>
      <p>
        <strong>Von Hand:</strong> In den Eigenschaften eines Stromkreises steht bei jedem Abgang mit
        Klemmleiste die Zeile <strong>Klemmen</strong> mit dem Vorschlag der Regel. <strong>von Hand</strong>{" "}
        macht daraus eine Liste, in der jede Klemme aus der Bibliothek wählbar ist; <strong>+ Klemme</strong>{" "}
        hängt eine an, <strong>Regel</strong> geht zurück zum Vorschlag. Eine Wahl von Hand bleibt, auch
        wenn sich der Abgang ändert; passt sie nicht (zu wenig Etagen), sagt die Prüfung es.
      </p>

      <h2>Klemmleisten auf den Schienen</h2>
      <p>
        Klemmleisten stehen in den Klemmenreihen, in ihrer Reihenfolge: zuerst die Einspeisung, dann{" "}
        <code>-X1</code>, <code>-X2</code> … Passt eine Leiste nicht mehr in den Rest einer Reihe, beginnt
        sie die nächste. Ist sie länger als eine ganze Reihe, läuft sie in der nächsten weiter, mit einem
        Endwinkel auf jeder Seite des Bruchs; die kommen in die Stückliste. Bricht eine Leiste mitten in
        einem Sammelschienen-Abschnitt, sagt die Prüfung, dass dort eine zweite Einspeiseklemme hingehört.
      </p>

      <h2>Was der Plan zeigt</h2>
      <ul>
        <li>Je Reihe die Hutschiene TS 35 mit ihrer Länge in mm und TE.</li>
        <li>Geräte als CAD-Ansicht aus der Vorlage, sonst als Gehäuse in TE-Breite mit Art und Kennwerten; darunter Kennzeichen und Bezeichnung.</li>
        <li>Klemmen als Draufsicht aus Weidmüllers CAD-Daten in echter Breite, so auf die Schiene gesetzt, wie ihr Rastfuß sitzt. Darüber die Klemmennummern und die Sammelschienen-Abschnitte (blau), darunter das Ziel jedes Kabels.</li>
        <li><strong>Grün gestrichelt</strong> der freie Platz mit TE und mm, <strong>rot</strong> was nicht passt, <strong>orange</strong> Teile ohne Breite, unten „Ohne Platz“ mit allem, was keine Reihe gefunden hat.</li>
      </ul>

      <h2>PDF und Stückliste</h2>
      <p>
        Ist das Gehäuse eingerichtet, hängt <strong>PDF</strong> hinter die Blätter des Stromlaufplans die
        Aufbaublätter und eine Stückliste an, mit demselben Rahmen und Schriftfeld; „Blatt x / n“ zählt sie
        mit, auch am Bildschirm. Ohne eingerichtetes Gehäuse bleibt das PDF der Stromlaufplan allein: Ein
        Vorschlag, den niemand gewählt hat, gehört nicht in einen übergebenen Plan.
      </p>
      <p>
        Die Aufbaublätter nehmen den kleinsten Maßstab, bei dem die breiteste Reihe aufs Blatt passt
        (1:1, 1:1,5, 1:2, 1:2,5 …); eine Reihe wird nie geteilt. Bei 24-TE-Reihen ist das auf A4 1:2, auf
        A3 1:1,5. Für gut lesbare Klemmennummern lohnt sich A3.
      </p>
      <p>
        Die Stückliste nennt je Teil Menge, Packungen, Typ, Bezeichnung, Hersteller, Bestellnummer und den
        Odoo-Artikel, wo die Vorlage in der Bibliothek mit einem verknüpft ist. Darunter stehen der
        Zuschnitt der Sammelschiene, Teile ohne Breite und die enthaltene Reserve.
      </p>

      <h2>Listen</h2>
      <p>
        Die dritte Ansicht <strong>Listen</strong> zeigt dieselben Daten als Tabellen: die{" "}
        <strong>Stromkreisliste</strong> (je Abgang Schutzorgan, Phase, Kabel, Leitung und Klemmen, nach
        FI gruppiert; ein LS ohne Abgang steht als Reserve da), den <strong>Klemmenplan</strong> (je Klemme
        eine Zeile, Leiste für Leiste), den <strong>Kabelplan</strong> (je Kabel ein Block, je Ader eine
        Zeile) und den <strong>Belegungsplan der Aktoren</strong> (je Kanal Quelle, Klemmen, Verbraucher
        und Gruppenadresse). Jede Zeile nennt Blatt und Spalte im Stromlaufplan. Ein Klick wählt das
        Gerät, ein Doppelklick zeigt es im Plan.
      </p>
      <p>
        Kabel ohne eigene Nummer zählen in Plan-Reihenfolge als -W1, -W2 …; von Hand vergebene Nummern
        bleiben stehen. Die Listen lassen sich nicht bearbeiten: geändert wird im Plan oder im Formular.
      </p>
      <p>
        <strong>Im PDF</strong> legt je Liste fest, ob sie hinter Plan und Aufbauplan ins PDF kommt; die
        Blattzahl zählt sie mit. <strong>CSV</strong> speichert die offene Liste für Excel.{" "}
        <strong>PDF für die Tür</strong> druckt nur die Stromkreisliste auf A4 hoch, ohne Kabelspalten.
      </p>

      <h2>Die Weidmüller-Teile in der Bibliothek</h2>
      <p>
        Klemmen und Zubehör sind Vorlagen der zentralen Bibliothek mit dem Gerätetyp „terminal-block“: je
        Teil Art (Klemme, Einspeisung, Abschlussplatte, Halteplatte, Endwinkel, Querbrücke, Sammelschiene,
        Markierer), Serie, Breite, Etagen, Querschnitt, Bestellnummer, Packungseinheit, die Draufsicht aus
        Weidmüllers CAD-Paket und wo die Schiene in ihr liegt. Breiten stammen aus Weidmüllers Datenblättern
        und CAD-Zeichnungen und werden gegeneinander geprüft; fehlt eine, trägt das Teil einen Klärpunkt
        statt einer geschätzten Breite. Die Schienenlage ist am Rastfuß der Seitenansicht abgelesen, auf
        etwa ±1 mm.
      </p>
    </>
  );
}
