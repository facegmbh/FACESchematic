export default function DistributionBoardsPage() {
  return (
    <>
      <h1>Distribution Boards</h1>

      <p>
        A distribution board page is the circuit documentation of a (sub-)distribution board in the
        German style (Verteilerdokumentation): supply, upstream fuses, RCD groups, circuits,
        contactors, actuators and the outgoing cables down to the terminal strip. It lives in the
        same project file as the schematic, floorplans and racks.
      </p>
      <p>
        The plan is <strong>generated from data</strong>: the board is kept as a tree on the left (what
        feeds what), the plan draws itself sheet by sheet in the middle, properties are on the right.
        It can also be <strong>changed in the plan</strong> — reorder circuits, move labels, add space
        and sheet breaks, place notes — and those changes survive every new circuit.
      </p>

      <h2>Creating one</h2>
      <p>
        Click <strong>⚡+</strong> in the page-tab bar. With nothing selected, the right panel holds the{" "}
        <strong>supply</strong> (earthing system, conductors, supply cable, upstream fuse), the{" "}
        <strong>title block</strong> fields, the <strong>load per phase</strong> and the{" "}
        <strong>checks</strong>.
      </p>
      <p>
        The title block fills itself: company, address and logo from the company profile, the project
        from the Odoo project the drawing is saved to (else the project's title block), “drawn by” from
        who is signed in. A value typed in wins. <strong>+ Revision</strong> adds the next issue (index,
        date, change, by, checked); the cover sheet lists the newest five, every title block shows the
        newest index.
      </p>

      <h2>Groups and circuits</h2>
      <ul>
        <li><strong>Supply and groups:</strong> main switch, SLS, meter, SPD, fuse, RCD — anything feeding a busbar of its own.</li>
        <li><strong>Circuits:</strong> MCB, MCB 3P, RCBO, or several at once: enter a number and click <strong>× MCB B16</strong>.</li>
        <li><strong>Behind the selection:</strong> contactor, impulse relay, time switch, switch, Shelly, KNX actuator, power supply, other — in series.</li>
      </ul>
      <p>
        Equipment identifiers follow EN 81346-2 hierarchically (<code>-Q1</code>, <code>-F1.1</code> …{" "}
        <code>-F1.20</code>, <code>-K</code>, <code>-S</code>, <code>-P</code>, <code>-T</code>); a
        hand-set one stays. <strong>Write in Kennzeichen</strong> freezes the derived ones once the board
        is labelled. Single-phase circuits are spread over L1, L2, L3 per group unless set by hand.
      </p>

      <h2>Cables and terminals</h2>
      <p>
        Each element gets its outgoing cables: destination, terminal strip (<code>-X3</code>), terminal
        numbers as one line (<code>6, 8, 11</code> becomes br, sw, gr plus N and PE) and the cable. A new
        cable suggests the next free terminal. Shelly and KNX actuators have <strong>channels</strong>,
        each with its own cables.
      </p>

      <h2>DIN-rail devices with their real terminals</h2>
      <p>
        Choose a library template under <strong>Device from the library</strong> and the actuator, power
        supply or Shelly is drawn as it looks — the manufacturer's CAD front view, no symbols inside —
        and the conductors end at its terminals where they are on the device: the phase at L and the
        channel inputs, N at N, each cable from its output terminal, the bus at − and +. The terminal
        layout and the front view of a template come from the device editor under{" "}
        <strong>Distribution board (DIN rail)</strong>, fastest with <strong>From CAD file (DXF)…</strong>{" "}
        (MDT publishes one per device). Without a CAD file, <strong>Standard actuator</strong> gives a
        plain housing with its terminals in order.
      </p>

      <h2>Representation, sheets, PDF</h2>
      <p>
        <strong>All-pole</strong> draws every conductor (N blue dashed, PE green dash-dotted) with
        EN 60617 symbols; <strong>single-line</strong> draws one line per busbar and circuit with the
        conductor count as strokes, after DIN 18015-1. The plan is laid out on A4 (or A3) landscape
        sheets with a 1–8 column grid, title block and an optional cover sheet; busbars running over a
        sheet edge carry cross references like <code>/4.1</code>. <strong>PDF</strong> exports it as a
        vector PDF; open points ([P], [?]) only with <strong>with open points</strong>.
      </p>

      <h2>Circuits on the floor plan</h2>
      <p>
        A symbol on a floor plan carries its circuit: in the symbol's properties pick an outgoing
        cable of the board under <strong>Circuit</strong>. It applies to the whole selection as one
        undo step; the right-click menu offers the plan's circuits first. <strong>+</strong> next to
        it makes a new circuit from the selection: outlets B16 with 3×2.5, light B10 with 3×1.5, a
        cooker three-pole with 5×2.5.
      </p>
      <ul>
        <li>The breaker's designation, e.g. -F1.3, is printed under the symbol.</li>
        <li>
          The <strong>Circuits</strong> layer hides the tags with its eye, in the PDF as well. The
          dot next to it colours the plan by circuit; symbols without one get a grey dashed ring.
        </li>
        <li>
          In the board the cable shows a <strong>Consumers</strong> row, e.g. “6 × Steckdose,
          2 × Leuchte · EG”. A click opens the floor plan with those symbols selected. The circuit
          list gains a consumers column.
        </li>
        <li>
          When a cable is deleted the symbol stays and shows a red question mark; the layer counts
          them. Cables nothing hangs on are named in the board's checks.
        </li>
      </ul>

      <h2>Hints</h2>
      <p>
        With nothing selected, the <strong>Hints</strong> stand on the right below the checks. They
        help while planning, are no proof after DIN VDE 0100 and never block an export. A click
        selects the element; the tick in front means "checked, meant this way".
      </p>
      <ul>
        <li>
          <strong>Voltage drop</strong> above 3 % (DIN 18015-1): from length, cross-section and
          current. The length comes from the cable or from the longest way of the cables on the
          floor plan. The current is the breaker's rated current; where only devices of the
          schematic with a power rating hang on the circuit, their load current. A load current
          can be typed at the cable; ΔU in percent stands there and as a column of the circuit
          list.
        </li>
        <li>
          <strong>Cross-section and breaker</strong>: rated current against the ampacity of DIN
          VDE 0298-4 (copper, PVC, 30 °C, no grouping) for 1.5 to 120 mm². The laying method is
          set per board (default C) and can differ per cable.
        </li>
        <li>
          <strong>RCD</strong>: rated currents behind it per phase above the RCD's rating while no
          matching upstream fuse is entered; more than six circuits per RCD; sockets on the floor
          plan without an RCD up to 30 mA.
        </li>
        <li><strong>Phase balance</strong>: the largest phase is above 1.5 times the smallest and moving one circuit would help.</li>
        <li><strong>Missing data</strong>: a cable without destination, type, cross-section or length.</li>
      </ul>
      <p>
        <strong>Limits and rules</strong> changes the limits for this board and switches single
        rules off.
      </p>

      <h2>Changing it in the plan</h2>
      <ul>
        <li>Drag a <strong>symbol</strong> to move the circuit, also into another group.</li>
        <li>Drag a <strong>text</strong> to move the label.</li>
        <li><strong>+ Note</strong>, then click on a sheet to place a note; drag it to move it.</li>
        <li>Under <strong>In the plan</strong>: space before an element, a new sheet before it.</li>
      </ul>
    </>
  );
}
