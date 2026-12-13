export default function BoardLayoutPage() {
  return (
    <>
      <h1>Board Layout</h1>

      <p>
        Every distribution board has a <strong>board layout</strong> (Aufbauplan): the DIN rails of the
        enclosure seen from the front, rail by rail, with every device in its place and the terminal
        strips in their true width. It is built from the same data as the circuit diagram — nothing is
        entered twice. Before ordering you see whether everything fits and how much room is left, and the
        layout gives the bill of materials for terminals and accessories.
      </p>
      <p>
        Data flows one way: the layout never changes the circuit diagram. Its own are only the enclosure,
        the rails, the reserve and where a device was dragged by hand.
      </p>

      <h2>Switching</h2>
      <p>
        <strong>Circuit diagram | Aufbauplan</strong> in the distribution board's toolbar switches the view.
        The tree and the properties stay; clicking a device in the layout selects it.
      </p>

      <h2>Enclosure and rails</h2>
      <p>
        With nothing selected, the right panel holds <strong>Enclosure and rails</strong>. Until it is set
        up, the layout proposes 3 device rails and 1 terminal rail of 12 TE; <strong>Set up enclosure</strong>{" "}
        takes the proposal. Then:
      </p>
      <ul>
        <li><strong>Enclosure:</strong> free text, shown above the layout and on every layout sheet.</li>
        <li><strong>Reserve:</strong> in percent — reserve terminals per strip and free room on the device rails.</li>
        <li><strong>Rails:</strong> devices or terminals, length in TE (1 TE = 18 mm), a name; <strong>+ Rail</strong> and <strong>×</strong>.</li>
      </ul>
      <p>Under each rail: what is taken and free (TE and mm); the checks name rail, TE and mm.</p>

      <h2>Devices on the rails</h2>
      <p>
        Devices fill the device rails in plan order; one that no longer fits starts the next rail. The
        width comes from the device's <strong>Width (TE)</strong>, else its library template, else the TE
        table (MCB 1 TE per pole, RCD 2P/4P 2/4 TE, RCBO 2 TE, main switch 3–4 TE, SPD 4 TE, meter 4 TE).
        Without one it is never guessed: the device counts 0 TE and is tagged in red above its rail.{" "}
        <strong>0</strong> means it is not on the rail. Drag a device before another or onto another rail;
        its properties then show the place and a button back to automatic.
      </p>

      <h2>Terminals from the cables</h2>
      <p>
        Terminals are Weidmüller Klippon Connect AITB multi-level terminals with an N busbar. The rule:
        1 phase + N + PE on an AITB 2.5 BB NDT-L-PE, every two further phases an L-L, AITB 4 from 4 mm², an N
        switched by a circuit device on an AITB 2.5 N-L-PE without busbar, the supply on 16 mm² feed
        terminals. Each busbar section carries one N, with its feed terminal (NLO), end plate and a retaining
        plate every 20 cm; plus reserve, end brackets, cross-connectors and markers. Each cable's terminals
        can be chosen <strong>by hand</strong> in its properties; <strong>Rule</strong> goes back.
      </p>
      <p>
        Strips go on the terminal rails in order; one that does not fit the rest of a rail starts the next,
        one longer than a rail runs on with an end bracket either side of the break.
      </p>

      <h2>PDF and bill of materials</h2>
      <p>
        With the enclosure set up, <strong>PDF</strong> adds the layout sheets and the bill of materials
        behind the circuit diagram, with the same frame and title block. The layout takes the smallest scale
        at which the widest rail fits (1:2 on A4 for 24 TE rails); rails are never cut. The bill lists
        quantity, packs, type, designation, maker, order number and the Odoo product where the template is
        linked to one.
      </p>

      <h2>Lists</h2>
      <p>
        The third view, <strong>Lists</strong>, shows the same data as tables: the{" "}
        <strong>Stromkreisliste</strong> (per outgoing cable its protective device, phase, cable and
        terminals, grouped by RCD; a breaker without a cable is listed as Reserve), the{" "}
        <strong>Klemmenplan</strong> (a row per terminal, strip by strip), the <strong>Kabelplan</strong>{" "}
        (a block per cable, a row per core) and the actuators' <strong>Belegungsplan</strong> (per channel
        its source, terminals, load and group address). Every row names sheet and column in the circuit
        diagram. A click selects the device, a double-click shows it in the plan.
      </p>
      <p>
        Cables without a number of their own count -W1, -W2 … in plan order; numbers set by hand stay.
        The lists are read-only: changes are made in the plan or the form.
      </p>
      <p>
        <strong>In the PDF</strong> decides per list whether it follows the plan and the board layout in
        the PDF; the sheet count includes them. <strong>CSV</strong> saves the open list for Excel.{" "}
        <strong>PDF for the door</strong> prints the Stromkreisliste alone on A4 portrait, without the
        cable columns.
      </p>
    </>
  );
}
