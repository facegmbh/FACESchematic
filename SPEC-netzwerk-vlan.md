# Spec: netzwerk-vlan

VLANs, Switch-Ports und Netzwerk-Export für die Netzwerkdokumente in Odoo · Stand 14.12.2026
Gegenstück in Odoo: `~/Downloads/SPEC_face_netzplan_v2_aus_schematic.md` (Modul `face_netzplan`, läuft auf prelive).

## Objective

Netzwerkplanung findet ab jetzt **in der Zeichnung** statt, nicht in Odoo (Entscheidung JLD 14.12.2026).
Odoo liest die Zeichnung und erzeugt daraus die Dokumente für Kunde und Kunden-IT:
- Portliste je Raum/Geschoss, VLAN-Tabelle, PoE je Switch
- Regeln für Dante/JAP, Freigaben nach außen
- Versand über das Projektportal

Die IT antwortet im Portal mit VLAN-Nummern und Subnetzen. Diese Werte kommen zurück in die Zeichnung, und **die Switch-Ports sind danach richtig konfiguriert**. Alles greift ineinander:

```
FACESchematic                       Odoo (face_netzplan + Projektportal)
─────────────                       ────────────────────────────────────
VLAN-Tabelle (Schlüssel, Profil) ──▶ Übernahme → PDFs Kunde/IT → Portal
Ports → vlanKey                     │
Switch-Ports (Access/Trunk/PoE)     ▼
            ▲                       IT trägt Nr./Subnetz/DHCP ein
            └── „Vorgaben aus Odoo holen“ ◀── schematic_vlan_values()
Switch-Konfiguration (PDF/CSV, später UniFi) entsteht aus Zeichnung + IT-Werten
```

**Grundregel:** Ports und Switch-Ports sprechen ein VLAN über seinen festen **Schlüssel** an (`vlanKey`, z. B. `steuerung`), nie über die Nummer. Ändert die IT die Nummer von 10 auf 120, ändert sich genau ein Eintrag in der VLAN-Tabelle, und alle Ports und Switch-Konfigurationen folgen.

## Bestand (geprüft 14.12.2026)

- **Je Port:** `PortNetworkConfig` (`src/types.ts:34`) hat nur `ip, subnetMask, gateway, vlan:number, dhcp`. Dazu `addressable`, `poeDrawW`, `linkSpeed`. Hostname gibt es nur je Gerät.
- **Keine VLAN-Tabelle:** `SchematicFile` hat keine Liste der VLANs. Es gibt weder Trunk, Tagged/Untagged noch erlaubte VLANs.
- **Switch:** `deviceType: "network-switch"` mit `poeBudgetW` je Gerät. Switch-Ports haben **keine** eigene Konfiguration (kein Modus, kein PoE an/aus, kein Uplink/LAG).
- **DHCP** nur je Gerät (`DhcpServerConfig`), ohne Bezug zum VLAN.
- **Netzwerkbericht** (`src/networkReport.ts`): Portliste, DHCP-Übersicht, PoE-Budget.
  - Das PoE-Budget zählt nur **direkte** Kanten Gerät↔Switch; über ein Patchfeld-Gerät geht die Last verloren.
  - Subnetz-Konflikte prüft er nur an direkten Kanten.
- **Signaltypen:**
  - `NETWORK_SIGNAL_TYPES` = ethernet, ndi, dante, avb, srt, hdbaset, aes67, st2110 (ohne fiber).
  - JAP hat keinen eigenen Signaltyp, nur `deviceType` `av-over-ip`/`avoip-encoder`/`avoip-decoder`.
  - Der Signaltyp einer Kante folgt dem **Startport** (`store.ts:3520`), Dante↔Switch ist also mal `dante`, mal `ethernet`.
- **Geschoss** nur über Grundriss-Symbol + `FloorplanPage.geschoss`. Schaltplan-Räume kennen kein Geschoss.
- **MCP:**
  - `portSummary` gibt `networkConfig` nicht heraus.
  - `SAFE_DEVICE_FIELDS` erlaubt keine Port-Netzwerkdaten.
  - Es gibt keine Werkzeuge für VLAN, IP oder Switch.
- **CAT-Verkabelung** (`SPEC-cat-verkabelung.md:77`) schließt aktive Komponenten ausdrücklich aus. Daran ändert diese Spec nichts: Dose → Patchfeld bleibt dort, Switch-Port → VLAN kommt hier dazu.

## A. VLAN-Tabelle der Zeichnung

Neuer Block `SchematicFile.netzwerk` (Schema-Version hochzählen, Migration legt den Block leer an):

```ts
interface NetzwerkVlan {
  key: string;              // fest, eindeutig, z. B. "steuerung", "dante_primary"; nie ändern
  profil: string;           // Profil-Code aus Odoo: steuerung | dante_primary | dante_secondary | kamera | jap | jap_vlan | management | …
  name: string;             // Anzeige, z. B. "Steuerung"
  nummer?: number;          // 1–4094, Vorschlag aus dem Profil, später Wert der IT
  subnetz?: string;         // "10.0.20.0/24" (jap_vlan: /16)
  gateway?: string;
  dhcp?: "kunde" | "face" | "keins" | "statisch";
  festeIps?: string;        // z. B. ".2–.49"
  dns?: string; ntp?: string;
  internet?: boolean;       // Internet ausgehend
  bestehendesNetz?: boolean;// kein eigenes VLAN, läuft im Kundennetz (nicht für Dante/JAP)
  quelle?: "vorschlag" | "it" | "face"; // woher Nummer/Subnetz stammen
  bestaetigtIt?: boolean;
}
interface NetzwerkEinstellungen {
  vlans: NetzwerkVlan[];
  japBetrieb?: "multicast" | "vlan";      // VLAN-Switching = eigene AMP-Switches
  routing?: "any_to_any" | "eingeschraenkt";
  routingNotiz?: string;
  wlanNativIn?: string;                    // vlanKey, Standard "steuerung"
  odooProfile?: { abgerufen: string; profile: OdooVlanProfil[] }; // Zwischenspeicher des Katalogs, siehe K
}
```

- **Dialog „Netzwerk“** (Menü Bearbeiten oder Reports-Tab „Netzwerk“):
  - Liste der VLANs mit Profil-Auswahl aus dem Odoo-Katalog.
  - Knopf „Standard-VLANs“: Steuerung, Dante Primary, Kamera, Management, dazu JAP, wenn JAP-Geräte da sind.
  - Felder für JAP-Betrieb und Routing.
- **Felder, die die IT liefert** (Nummer, Subnetz, Gateway, DHCP, Bereich, DNS/NTP): Ist `quelle = "it"`, sind sie gesperrt und tragen den Hinweis „von der IT, änderbar in Odoo“.

## B. VLAN je Endgeräteport

- `PortNetworkConfig.vlanKey?: string` ist neu. `vlan:number` bleibt nur als **abgeleitete Anzeige**: Beim Laden und nach jeder Änderung der Tabelle wird die Nummer aus `vlanKey` gesetzt.
- **Migration:**
  - Ports mit `vlan`-Nummer bekommen den `vlanKey` des VLANs mit dieser Nummer.
  - Fehlt so ein VLAN, legt die Migration einen Eintrag `vlan<Nr>` mit Profil `steuerung` und `quelle "vorschlag"` an.
- **Vorbelegung** beim Platzieren oder Verbinden, nur solange `vlanKey` leer ist:
  - Port-Signaltyp `dante` → `dante_primary`. Zweiter Dante-Port des Geräts mit `danteNetz: "secondary"` → `dante_secondary`.
  - `deviceType` `av-over-ip`/`avoip-encoder`/`avoip-decoder` → `jap` bzw. `jap_vlan` je nach `japBetrieb`.
  - Kamera, Sprechstelle, Sprechanlage (Kategorie Security/Intercom) → `kamera`.
  - Alles andere mit Netzwerkport → `steuerung`.
- `Port.danteNetz?: "primary" | "secondary"` ist neu, als Vorlagenfeld: Dante-Geräte mit zwei Ports tragen ihn in der Vorlage.
- `DeviceData.netzStatus?: "fest" | "reserve"` ist neu (entschieden JLD 14.12.2026). Odoo zeigt Reserve-Geräte getrennt (z. B. Videobar „je nach Modell“).
- `Port.poeUnbekannt?: boolean` ist neu: Der PoE-Bedarf hängt vom Modell ab und wird in Odoo zum offenen Punkt „PoE klären“.

## C. Switch-Ports konfigurieren

Neu am Port eines Switches (`deviceType: "network-switch"`, auch Router/UDM mit Switch-Ports):

```ts
interface SwitchPortConfig {
  modus: "access" | "trunk" | "aus";
  untagged?: string;          // vlanKey (Access-VLAN bzw. natives VLAN am Trunk)
  tagged?: string[] | "alle"; // vlanKeys am Trunk
  poe?: "auto" | "an" | "aus";
  uplink?: boolean;           // Richtung Kern/Kunden-Switch
  lag?: string;               // Kennung, gleiche Kennung = ein LAG
  beschreibung?: string;      // Portname am Switch, Vorgabe: Gerät · Raum
  manuell?: boolean;          // true = nicht mehr automatisch ableiten
}
```

**Automatik** (läuft bei jeder Änderung an Kanten oder VLANs, außer bei `manuell: true`):
- **Endgerät mit einem VLAN:** `access`, `untagged` = `vlanKey` des Endgeräteports, `poe` = `an`, wenn das Gerät PoE zieht, sonst `auto`.
- **Gegenstelle mit mehreren VLANs** (Access Point, Ferneinwahl-PC mit VLAN-Tagging, Hypervisor, anderer Switch): `trunk`, `tagged` = alle VLANs, die hinter dieser Gegenstelle gebraucht werden, `untagged` = Management-VLAN (bei APs: WLAN-nativ-VLAN).
- **Switch↔Switch:** `trunk` und `uplink` auf der Seite zum Kern. `tagged` = die Vereinigung aller VLANs hinter dem Link (rekursiv). So stehen Dante und JAP auf jedem Uplink, über den sie laufen.
- **Freie Ports:** `aus`, oder Access im Steuerungs-VLAN als Reserve, je nach Einstellung.

Im **DeviceEditor des Switches** gibt es eine Tabelle Port · Gegenstelle · Modus · untagged · tagged · PoE · Uplink. Gesperrte (`manuell`) Zeilen sind markiert, „Automatik wiederherstellen“ setzt sie zurück.

## D. Switch als Ganzes

Neu `DeviceData.switchConfig`:

```ts
interface SwitchGeraetConfig {
  betreutVon: "face" | "kunde";      // Kunden-Switch: FACE liefert nur die Vorgaben
  managementVlan?: string;            // vlanKey
  managementIp?: string;
  igmpQuerierFuer?: string[];         // vlanKeys, für die DIESER Switch Querier ist (genau einer je VLAN)
  jumbo?: boolean;                    // Jumbo Frames am Switch (Pflicht, wenn JAP im Multicast-Betrieb drüberläuft)
  japAmp?: boolean;                   // eigener JAP-Switch, AMP konfiguriert ihn (japBetrieb "vlan")
  japFamilie?: "luxul" | "netgear" | "tplink" | "cisco" | "ruckus" | "andere";
}
```

## E. Topologie-Helfer (Grundlage für C, PoE, Export)

`angeschlossenerSwitchPort(nodeId, portId)` liefert `{switchNodeId, switchPortId, ueber: PatchHop[]}`. Der Weg geht durch:
- Stubs (`collapseStubEdges`)
- `patchHops`
- Patchfeld-Geräte (`deviceType: "patch-panel"`, Durchgangsports)

Der Helfer ersetzt den „nur direkte Kante“-Teil in:
- `computePoeBudget`: Die PoE-Last über Patchfelder zählt dann mit.
- `computeSubnetConflicts`
- `findReachableDhcpServers`

**Kanten-Signaltyp nicht mehr zur Einordnung nutzen.** Die Einordnung (Dante/JAP/Ethernet) richtet sich nach dem **Port bzw. Gerät des Endgeräts**, weil die Kante dem Startport folgt.

## F. Geschoss und Raum je Gerät

- `RoomData.geschoss?: number` ist neu (0 = EG, −1 = UG, 1 = 1. OG …) und erbt an verschachtelte Räume.
- Geschoss eines Geräts:
  1. Grundriss-Symbol auf einer Seite mit `geschoss`
  2. sonst Schaltplan-Raum mit `geschoss`
  3. sonst leer (Odoo macht daraus den offenen Punkt „Geschoss festlegen“)
- Raum: Raumpfad wie `getRoomLabel`. Hat das Gerät ein Grundriss-Symbol, steht zusätzlich der Planraum (`planRaumJeGeraet`) mit Nummer dabei.

## G. Prüfungen in der Zeichnung (laufend, im Reports-Tab „Netzwerk“ und in `check_layout`)

**Fehler:**
- Endgeräteport im Netzwerk ohne `vlanKey`.
- JAP-Gerät in einem Dante-VLAN oder Dante-Port im JAP-VLAN.
- Fremdgerät im JAP-VLAN.
- Doppelte VLAN-Nummer.
- Subnetz kein /24 (`jap_vlan`: /16).
- Subnetze überschneiden sich (auch mit dem JAP-Netz).
- Access-VLAN eines Ports fehlt auf einem Uplink-Trunk auf dem Weg zum Kern.
- `japBetrieb: "vlan"`: JAP-Gerät an einem Switch ohne `japAmp`.
- `japBetrieb: "vlan"`: JAP-Switches verschiedener Familie.
- Mehr als 101 Encoder.

**Warnungen:**
- PoE-Budget eines Switches mit 20 % Reserve überschritten.
- JAP-Last über 70 % eines Uplinks (MaxColor 950, Omega/Ultra 500 Mbit/s je Encoder).
- Kein IGMP-Querier für ein Dante- oder JAP-Multicast-VLAN.
- Zwei Querier im selben VLAN.
- Feste IP außerhalb des Bereichs „feste IPs“ des VLANs.
- JAP-Switch nicht AMP-freigegeben (UniFi ist es nicht).

Die Regeln entsprechen denen in Odoo (`face_netzplan/models/netzplan.py`, `_run_checks`). Odoo prüft beim Versand noch einmal.

## H. Zeichnung am Angebot (entschieden JLD 14.12.2026: ja)

`SPEC-odoo-drawings.md` erlaubt heute nur `project.project`. Netzwerkdokumente braucht man aber oft schon in der Angebotsphase, und Projekte entstehen erst mit der AB.

**Umsetzung:**
- „In Odoo speichern…“ und „Aus Odoo öffnen…“ suchen auch Angebote (`sale.order`, Nummer/Kunde). In der Liste steht, ob es ein Angebot oder ein Projekt ist.
- Der Backend-Store (`face.schematic.drawing.store`) schreibt dann mit `res_model = sale.order`. Versionen und Blobs hängen wie bisher an der Zeichnung.
- Bei der AB hängt Odoo die Zeichnung ans neue Projekt um (derselbe Anhang, nur `res_model`/`res_id` ändern sich). Eine offene Zeichnung merkt das beim nächsten Speichern nicht einmal; die Kopfzeile zeigt danach „Projekt › Zeichnung“.

## I. Export-Block für Odoo

Damit Odoo nicht die ganze Topologie nachbauen muss, schreibt FACESchematic beim Speichern einen abgeleiteten Block mit (nur lesen, wird bei jedem Speichern neu erzeugt):

```ts
netzwerk.export = {
  stand: string,                      // ISO-Zeit
  ports: [{ nodeId, portId, geraet, hersteller, modell, deviceType, templateId, assetCode,
            raum, planRaum, geschoss, vlanKey, poeW, poeUnbekannt, netzStatus,
            switchNodeId, switchPortId, ueberPatchfeld: string[] }],
  switches: [{ nodeId, name, raum, rack, poeBudgetW, uplinkSpeed, switchConfig,
               ports: [{ portId, label, gegenstelle, modus, untagged, tagged, poe, uplink, lag }] }],
}
```

Odoo liest nur `netzwerk.vlans`, die Einstellungen und `netzwerk.export`.

## J. Switch-Konfiguration ausgeben

- **Reports-Tab „Netzwerk“, neuer Bereich „Switch-Konfiguration“:**
  - Je Switch eine Tabelle Port · Beschreibung · Modus · untagged (Nr.) · tagged (Nr.) · PoE · Uplink/LAG.
  - Darunter Switch-weite Werte: Management-IP/VLAN, Querier, Jumbo.
  - Ausgabe als PDF und CSV.
- **UniFi:**
  - Aus den VLAN-Kombinationen entstehen Port-Profile (z. B. „FACE Steuerung“, „FACE Dante“, „FACE AP-Trunk“).
  - Dazu eine Liste, welcher Port welches Profil bekommt.
  - Später optional direkt über die UniFi-API (Odoo-Modul `face_unifi` kennt die Konsolen der Kunden). **Nicht Teil dieser Spec.**
- **JAP-Switches mit `japAmp`:** keine Port-Tabelle, sondern der Hinweis „Konfiguration durch AMP“. Ausgegeben werden nur Uplink-Port, Uplink-IP und die statische Route.

## K. Vorgaben aus Odoo holen

- **Backend** (`api/`):
  - `GET /face/api/drawings/:id/netzwerk-vorgaben` ruft in Odoo `face.netzplan.schematic_vlan_values(attachment_id)` auf, mit dem Schlüssel des angemeldeten Benutzers.
  - `GET /face/api/netzwerk/profile` ruft `face.netzplan.vlan_profiles()` auf.
- **App, Menü Netzwerk → „Vorgaben aus Odoo holen“:**
  - Zeigt eine Liste der Änderungen (z. B. „Steuerung: VLAN 10 → 120, Subnetz 10.0.10.0/24 → 192.168.120.0/24“), dann Übernehmen.
  - Gesetzt wird `quelle: "it"` bzw. `"face"`, wenn FACE die Werte in Odoo korrigiert hat (erlaubt, entschieden 14.12.2026). Die abgeleiteten Nummern an Ports und Switch-Ports aktualisieren sich von selbst (Grundregel).
- Ohne Odoo-Anmeldung oder ohne Netzplan zur Zeichnung: Hinweis, nichts passiert.

## L. MCP (Claude per Diktat)

- **`portSummary` und `get_device`:** liefern zusätzlich `networkConfig` (inkl. `vlanKey`), `danteNetz`, `poeDrawW` und `switchPort`.
- **Neue Werkzeuge:**
  - `get_network`: VLAN-Tabelle, Einstellungen, Prüfergebnis.
  - `set_vlan`: VLAN anlegen oder ändern, Schlüssel bleibt.
  - `assign_vlan`: Ports oder ganze Geräte (auch je Raum) einem VLAN zuordnen.
  - `set_switch_port`: Port-Konfiguration setzen; `manuell` wird gesetzt.
  - `get_switch_config`: Tabelle wie in Abschnitt J.
  - `pull_odoo_network`: wie Abschnitt K, mit Trockenlauf.
- **Vorlagen:** `create_device_template` darf `danteNetz` und `poeDrawW` je Port setzen.

## Reihenfolge

1. A + B (Tabelle, `vlanKey`, Migration, Vorbelegung) und F (Geschoss am Raum).
2. E (Topologie-Helfer), danach PoE und Subnetz-Prüfung darauf umstellen.
3. C + D (Switch-Ports mit Automatik) und G (Prüfungen).
4. I (Export-Block). **Ab hier kann Odoo übernehmen.**
5. K (Vorgaben aus Odoo) und L (MCP), sobald die Odoo-Seite steht (Odoo-Spec Abschnitt 6).
6. J (Switch-Konfiguration PDF/CSV, UniFi-Profile). H nach Entscheidung.

## Abnahme

- **Mikulla nachgezeichnet** (40 Ports: 20 Steuerung, 7 Dante, 13 Kamera; Switch im Technikraum): Der Export-Block ergibt in Odoo dieselben Summen wie die heutige Fixture.
- **PoE über Patchfeld:** Kamera → Patchfeld → Switch belastet das Budget des Switches.
- **Uplinks:** Zwei Switches, Dante nur an Switch 2. Der Uplink-Trunk von Switch 2 zum Kern trägt Dante tagged. Fehlt Dante am Trunk (manuell entfernt), meldet die Prüfung einen Fehler.
- **Nummer der IT:** Steuerung wird über „Vorgaben aus Odoo holen“ VLAN 120. Alle Access-Ports der Steuerungsgeräte und alle Trunks zeigen 120, ohne dass ein Port angefasst wurde.
- **JAP-VLAN-Switching:** Encoder an einem Switch ohne `japAmp` ergibt einen Fehler. Die Switch-Konfiguration des AMP-Switches zeigt nur Uplink und Route.
- **Alte Zeichnungen:** Eine Zeichnung mit `vlan`-Nummern an Ports lädt und hat danach `vlanKey` und eine VLAN-Tabelle.
