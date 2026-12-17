export default function FloorplansPage() {
  return (
    <>
      <h1>Floorplans</h1>

      <p>
        A floorplan is a scaled plan drawing built on the architect&apos;s drawing: import the
        architect&apos;s PDF or image as an underlay, calibrate it against a known dimension, then
        place device symbols where the gear actually goes. The legend writes itself from the symbol
        groups you use, the project title block sits in the corner, and the whole sheet exports as a
        true-to-scale PDF — the drawing the install team works from on site.
      </p>
      <p>
        This is the physical counterpart to the schematic: the schematic says what is connected to
        what, the floorplan says where it hangs.
      </p>

      <h2>Creating a floorplan</h2>
      <p>
        Click the <strong>🗺+</strong> button at the right end of the page tab bar. The new page
        opens as an A1 landscape sheet at 1:50 between two panels: on the left what is on the plan
        and the devices still to place, on the right everything about how the plan reads. Right-click the
        tab for rename / duplicate / delete — deleting a floorplan removes its underlay and symbols,
        never the devices themselves.
      </p>

      <h2>Importing the architect&apos;s drawing</h2>
      <p>
        <strong>Import Plan…</strong> in the toolbar takes a <strong>PDF</strong> (any page of it)
        or an image (PNG, JPEG, WebP, SVG). A PDF page carries its physical size, so the sheet
        <em>adopts the plan&apos;s format</em> — an A1 portrait drawing becomes an A1 portrait sheet,
        an odd plotter size becomes a custom sheet of exactly that size — and the drawing covers the
        sheet edge to edge. Your legend and drawing block then sit on top of the architect&apos;s own
        boxes, hiding them, instead of the plan being parked on a differently shaped sheet next to a
        second legend. Images have no physical size and are fitted into the current sheet;{" "}
        <strong>⤢ Fill Sheet</strong> re-lays any underlay over the whole sheet. Multi-page sets get
        a page selector next to the file name so you can switch floors without re-importing.
      </p>
      <p>
        A <strong>DXF</strong> is the better source when the architect can send one. It comes in{" "}
        <em>already to scale</em>: a DXF states the unit it is drawn in, so the plan lands on the
        sheet at its real size and needs no calibration. If the drawing fits the page&apos;s scale it
        stays at that scale; if it does not, an empty page moves to the first standard scale it fits
        at (up to 1:5000 for site plans) — a page with devices on it keeps its scale, because
        changing it would move every symbol. Its <strong>layers</strong> are offered straight after
        the import, and it is drawn as lines rather than pixels, so it stays sharp at any zoom. A
        drawing that does not state its unit is read as millimetres, and the toolbar shows that
        guess with a <strong>Unit</strong> selector to correct it. For the PDF export the drawing
        is rasterized at 300 dpi of the sheet. Hatches are left out, and point entities are skipped
        as the construction points they almost always are.
      </p>
      <p>
        <strong>DWG is not supported</strong> — it is a proprietary binary format with no viable
        browser parser. Save the drawing as DXF in AutoCAD or BricsCAD (best — it stays to scale,
        with its layers), or plot it to PDF, and import that.
      </p>
      <p>
        The underlay is stored inside the project file as a rasterized image, so the plan travels
        with the schematic and keeps working offline. Very large drawings can outgrow the
        browser&apos;s autosave budget — the app warns when that happens, and saving the project to
        a file always works.
      </p>
      <p>
        A PDF is rasterized at a <strong>resolution in dpi of the real sheet</strong>, not at a
        fixed pixel count: 2400 px is 203 dpi on A4 but only 72 dpi on A1, so a pixel cap made
        exactly the large drawings — the ones carrying the most detail — come out the coarsest.
        The default is 150 dpi, the usual plotting resolution, which keeps room labels and
        dimension text readable when zoomed. <em>Quality</em> in the toolbar goes from 100 to
        500 dpi. Changing it redraws from the PDF, which the app keeps for you (see below).
      </p>
      <p>
        What each step costs, measured on a dense A1 plan: 0.36 MB at 100 dpi, 0.57 at 150,
        0.98 at 200, 1.8 at 300, 3.0 at 400 and 4.5 at 500. Line art compresses well as PNG,
        but two ceilings apply. Above roughly 300 dpi an A1 plan outgrows the browser&apos;s
        autosave budget, so the project has to be saved to a file. And the raster itself cannot
        exceed what a browser will allocate, about 16384 px on the long edge and 260
        megapixels, which works out to around 495 dpi on A1 and 350 on A0. The toolbar shows
        the resolution actually achieved, and says so when the sheet size capped your choice.
        For detail beyond that the answer is a vector export rather than a bigger image.
      </p>
      <ul>
        <li>
          <strong>Layers</strong> — a PDF from AutoCAD or Revit usually carries its own layers
          (furniture, electrical, dimensions). When the imported plan has any, the
          <em>Layers</em> picker opens with the list and you tick what gets drawn. A
          loudspeaker sheet wants a quieter background than a cable sheet, and importing the
          same plan twice with different layers gives two backgrounds to work on. The choice is
          baked into the raster, so changing it later redraws from the PDF, which the app keeps
          for you (see below). The placement and the calibration are kept.
        </li>
        <li><strong>Opacity</strong> fades the drawing back so symbols stay readable over dense linework.</li>
        <li><strong>Lock</strong> pins the underlay so it can&apos;t be nudged while placing symbols.</li>
        <li>Unlocked, drag the underlay to reposition it; the corner handle resizes it with the aspect ratio locked.</li>
      </ul>

      <h3>The source file is kept</h3>
      <p>
        Switching pages, changing layers and changing the resolution all redraw the plan from
        the original PDF, so the app keeps that file in the browser&apos;s own storage
        (IndexedDB) rather than only for the session. Reloading the tab no longer costs you a
        re-import. The bytes deliberately stay out of the project&apos;s autosave, which has a
        budget of roughly 5 MB for the whole document — an architect&apos;s PDF can be many
        times that on its own.
      </p>
      <p>
        Saving the project <strong>to a file</strong> writes those bytes into it, so a colleague
        who opens the file can redraw the plan too — switch its page, change its layers, raise
        its resolution. The file grows accordingly, and a save over 20 MB says so. A
        <em>cloud</em> save does not carry them: that path has a 10 MB ceiling per schematic,
        which one architect&apos;s PDF would use up on its own.
      </p>
      <p>
        One limit worth knowing: a source over 25 MB is not kept at all, and the app says so at
        import. The plan works, but redrawing it later needs the file again.
      </p>

      <h2>Scale and calibration</h2>
      <p>
        The page scale (1:50, 1:100, …) is what makes the sheet a drawing rather than a picture: at
        1:50, one millimetre on paper is 50 mm in the building. Changing the scale re-fits the
        underlay so the building keeps its real size on the sheet.
      </p>
      <p>
        An architect&apos;s PDF is the exception, because it <em>is</em> the sheet. The import reads
        the scale the plan states in its text (&quot;M 1:50&quot;) and sets it; if the plan names
        several scales or none, you are told and pick it yourself. As long as the PDF lies on the
        sheet at its plotted size, choosing another scale only says what the plan is drawn at —
        the drawing stays where it is and keeps covering the sheet, and only the distances taken
        off it change. Once you have moved or resized the underlay, the scale re-fits it as
        described above.
      </p>
      <p>
        <strong>📏 Calibrate</strong> makes the underlay dimensionally true. Click the two ends of a
        dimension you know — a room width, a grid spacing, a dimension line on the drawing — and
        type that distance in metres. The underlay is resized so the reference measures correctly at
        the page scale, and the toolbar then reports the drawing&apos;s resolution in mm per pixel.
        Until you calibrate, the plan is placed at its nominal size and distances taken off it are
        only as good as the source.
      </p>

      <h2>Measuring and dimension lines</h2>
      <p>
        <strong>📐 Measure</strong> reads a distance off the plan: click two points and the bar at
        the top shows the distance in metres at the page&apos;s scale, with its horizontal and
        vertical share. A third click starts the next measurement. Nothing is drawn onto the plan
        — it is the quick check that an imported plan really has the scale it claims: measure a
        dimension the architect wrote down.
      </p>
      <p>
        The points catch what is drawn, within about ten screen pixels at any zoom: the corners of
        a wall, the faces of a wall (so you measure the clear width, not axis to axis) and the ends
        of existing dimension lines. The second point also holds the horizontal or vertical through
        the first; where that line crosses a wall face it lands on the face, level with the first
        point. An orange marker shows what was caught before you click — a square for a corner, a
        diamond for a wall face, a ring for the level alone. Hold <kbd>Alt</kbd> to place a point
        freely. The lines of the architect&apos;s drawing itself are a picture and are not caught;
        take the walls over from the PDF first if you need them.
      </p>
      <p>
        <strong>Draw dimension</strong>, offered once both points are set, keeps the measurement on
        the plan as a dimension line with end ticks and the figure above it. Only the two points
        are stored: the figure is worked out from the scale every time, so correcting the scale
        corrects every dimension. Dimension lines are exported to the PDF and copied when the page
        is duplicated. To remove one, click it with the Select tool and press <kbd>Delete</kbd>;
        they cannot be moved yet — delete and measure again.
      </p>

      <h2>The two panels</h2>
      <p>
        The <strong>left panel</strong> is the plan&apos;s contents: <em>Inventory</em>, split into categories that fold and can be dragged into your own order, lists every
        placed symbol with its number, its picture and the device behind it — click a row to select
        that symbol on the sheet, shift-click to add to the selection. Below it sit the schematic&apos;s
        devices; drag one onto the sheet to place it. One search box filters both lists.
      </p>
      <p>
        The <strong>right panel</strong> edits. Select a symbol — on the sheet or in the left list —
        and <em>Selected symbol</em> opens at the top with its number, the <strong>group</strong> it
        belongs to (changing it changes the symbol), the line it hangs on, which way it faces, where
        its number sits, and a note. <em>Edit symbol…</em> jumps to that group below, where the
        shape, the color and the uploaded picture live — those apply to every symbol of the group.
        Under it sit the symbol groups, the numbering, the amplifier lines, the legend box, the
        drawing block, the erased areas and the notes. Both panels fold away to a narrow rail.
      </p>

      <h2>Layers</h2>
      <p>
        A symbol group doubles as a layer. The eye next to a group in the right panel switches
        it off: its symbols leave the sheet, the export and the legend, while staying in the
        project. That is how one architect&apos;s drawing yields several sheets — a loudspeaker
        plan and a video plan from the same underlay, each exported with the other trade
        switched off.
      </p>
      <p>
        <strong>Right-click a symbol</strong> for the short path: turn it by 90°, move it to
        another group, hide its layer, hide every other layer (leaving just this one), bring
        hidden ones back, or remove it. A hidden symbol has nothing left to right-click, so
        switching a layer back on always works from the panel too. Symbols of a switched-off
        group stay listed on the left, marked <em>hidden</em>.
      </p>

      <h2>Symbol groups</h2>
      <p>
        A symbol group is one legend row: a color, a shape and the model it stands for. Add groups
        in the sidebar and give each one a title (&quot;Ceiling speakers&quot;), a description line
        (&quot;Bose DM6SE black | cable 2×2.5 mm²&quot;), and optionally a product image for the
        legend.
      </p>
      <p>
        The description line does not have to be typed per plan. A device template can carry a
        fixed <strong>install cable</strong> (&quot;Kabel aus Decke: 2x2,5 mm²&quot;) and a standing{" "}
        <strong>install note</strong> — both editable in the device editor and saved with the
        template. A group created from such a model (dropping the device on the plan, or
        <code>add_floorplan_group</code> with a templateId) gets{" "}
        <em>Manufacturer Model | install cable</em> as its description and the note appended to the
        legend&apos;s installation notes as <em>Model: note</em>. Write the cable once on the
        loudspeaker in the library and every plan&apos;s legend reads the same.
      </p>
      <p>
        Product shots come from three places, in this order: an image you <strong>upload</strong>{" "}
        (stored in the project, always printed), the <strong>device template&apos;s image</strong> when the
        group is bound to one (offered as a button, or picked up automatically when a device is
        dropped on the plan), or any <strong>image URL</strong> you paste — the slot the Odoo product
        image will fill later. Remote images show on screen immediately; the PDF export embeds them
        when the image host allows cross-origin access, and falls back to printing the row without
        its picture when it does not. The legend lists every group by default; switch it to
        &quot;only groups used on this plan&quot; for a shared legend across a sheet set.
      </p>
      <p>
        Where the symbol comes from: a group created from a library model takes the model&apos;s{" "}
        <strong>plan symbol</strong> — shape, color and an optional one- or two-letter glyph inside
        the symbol — set once in the device editor and saved with the template. A model without
        one is drawn by type: loudspeakers round, subwoofers square, microphones as triangles,
        projectors, cameras, racks and displays as top-view pictograms, other video as diamonds,
        with a color derived from the model so it never changes between plans. Every value stays
        editable on the group afterwards.
      </p>
      <ul>
        <li><strong>Color</strong> — from the swatch row or any custom color.</li>
        <li>
          <strong>Shape</strong> — circle, square, diamond or triangle, so groups stay apart on a
          monochrome print; or a pictogram — <em>projector</em>, <em>rack</em>, <em>display</em>,{" "}
          <em>camera</em> — drawn as the top view an installer reads on an architect&apos;s plan.
          Pictograms take the group color for the body and print their details (lens, cabinet
          diagonals, screen face) in the glyph color.
        </li>
        <li>
          <strong>Your own symbol</strong> — <em>Upload symbol…</em> puts a PNG, JPG, WebP or SVG
          in place of the drawn shape. It is rasterized to a square on import and stored in the
          project, so the plan, the legend and the PDF all show the same picture and nothing
          depends on a server being reachable. An uploaded symbol replaces the shape, the color
          and the glyph — the picture is the symbol. Upload it on the device instead (device
          editor → <em>Plan symbol</em>) and every plan that uses the model gets it.
        </li>
        <li>
          <strong>Standard symbol</strong> — <em>Plan symbol…</em> opens the symbol libraries: the{" "}
          <strong>BHE symbols</strong> of German security engineering (cameras, detectors, sounders,
          panels, access control) and the installation symbols of <strong>EN 60617-11</strong> (sockets,
          switches and push-buttons, luminaires, telecom and antenna outlets, meters, door openers). The
          switch at the top shows <em>All</em>, <em>BHE</em> or <em>EN 60617-11</em>; chapters keep the
          standard&apos;s numbering (for example <em>11-13 Steckdosen</em>) and the search finds by name.
          The standard symbol replaces the shape and the glyph and, being a norm symbol, is always drawn in
          black, the way a plan handed over is read; the only setting left is <em>White background</em>. The
          layer colour only marks the layer on screen. Chosen on the device
          (device editor → <em>Plan symbol…</em>), every plan that uses the model gets it. New groups get
          their standard symbol by themselves where the device type is clear — cameras and detectors the
          BHE one; sockets, data outlets, light switches, push-buttons, luminaires, emergency lights,
          meters and door openers the EN 60617-11 one; loudspeakers, microphones and displays keep their
          shapes. The BHE symbols are member material and appear only once signed in; the EN 60617-11
          symbols come from the QElectroTech collection (CC-BY 3.0, source named at the foot of the
          picker) and are always there, offline too.
        </li>
        <li>
          <strong>Outline</strong> — the line around the symbol body, in color and in
          thickness. The thickness is given in paper mm, so it prints the same weight whatever
          the symbol size; <code>0</code> drops the outline entirely for a flat, filled symbol.
          Left empty it scales with the symbol. The pictogram details (lens, cabinet diagonals,
          screen face) keep their own dark ink so they read on white paper.
        </li>
        <li>
          <strong>Turn</strong> — a projector, a display or a camera faces a direction. Select
          symbols on the sheet and use <em>⟲ ⟳</em> to turn them by 90°, each from its own angle; the
          fine step is on <kbd>R</kbd> / <kbd>Shift</kbd>+<kbd>R</kbd> and in the angle field. The number
          beside it stays upright. <em>Apply to line / group</em> copies the turn to the rest, and a
          group&apos;s <em>Turn</em> field sets the direction new symbols start at.
        </li>
        <li>
          <strong>Number prefix</strong> — seeds the auto-numbering. Type <code>1.1</code> and the
          group numbers 1.1, 1.2, 1.3…; type <code>SB.</code> and it runs SB.1, SB.2, …
        </li>
      </ul>

      <h2>Loudspeaker plans: lines and labels</h2>
      <p>
        The toolbar&apos;s <strong>Type</strong> switches a page to a <strong>loudspeaker plan</strong>. That
        applies the Beschallungsplan presets — German legend title and notes heading, revision
        headers <em>Index · Datum · Änderungen · Bearb. · Gepr.</em>, drawing block fields Bauvorhaben,
        Bauherr, Maßstab, Blattgröße, Datum, Planersteller:in — and changes how symbols are numbered:
        per <strong>amplifier line</strong>. Set the active <strong>Line</strong> in the sidebar
        (&quot;4&quot;, &quot;SB&quot;) and every symbol you drop reads <em>line.speaker</em>: 4.1, 4.2, …
        The sidebar lists the lines on the plan with their counts and renumbers a line in placement
        order. The label template (<code>{"{{line}}.{{n}}"}</code> by default, also{" "}
        <code>{"{{group}}"}</code> and <code>{"{{device}}"}</code>) is editable per page.
      </p>
      <p>
        Every label can be <strong>placed around its symbol and rotated</strong>: select one or more
        symbols and a panel appears with the eight compass positions, a rotation field and ±45°
        buttons, and &quot;apply to line / group&quot; to copy the placement to all speakers on that
        line or in that group. Dragging the number itself still works for free placement. The PDF
        reproduces alignment and rotation exactly.
      </p>

      <h2>Lines, amplifier channels and load</h2>
      <p>
        A line is an amplifier channel&apos;s circuit. On a loudspeaker plan the lines are{" "}
        <strong>read off the schematic</strong>: every speaker-level output of an amplifier (or any
        device that is not a speaker and has such outputs) is a channel, and the speakers wired to
        it — loop-through from speaker to speaker included — are the channel&apos;s load. Drop a
        wired speaker on the plan and it lands on its channel&apos;s line automatically, the line
        being created with the next free number when the channel has none yet; <strong>Sync from
        schematic</strong> in the sidebar&apos;s <em>Lines &amp; load</em> panel does the same for
        everything at once and renumbers the placed symbols per channel. From then on the plan
        follows the schematic <strong>live</strong>: rewire a speaker to another channel and its
        symbol moves to that channel&apos;s line at once, on every loudspeaker plan, with no
        button to press (undoing the wiring undoes the move). Lines that are not wired
        yet (a number typed into the <em>Line</em> field) stay as they are; each line card lets you
        pick the channel, rename the line (its symbols are relabelled), name it for the legend and
        set how the channel runs: <strong>Lo-Z</strong>, <strong>70 V</strong> or{" "}
        <strong>100 V</strong> with the transformer tap per speaker.
      </p>
      <p>
        With the channel known, every line shows its <strong>load check</strong>, modeled on the
        Bose PowerShareX Design Tool and usable for any brand whose templates carry the data
        (Audac, JBL, Voice-Acoustic, Tennax …): the speakers&apos; <code>speakerLoad</code>{" "}
        (impedance, continuous power, taps, profile) and the amplifier&apos;s <code>ampLoad</code>{" "}
        (rated power per channel by load, shared total, peak voltage / current) — see the{" "}
        <a href="/device-template-schema">template schema</a>; both are edited on the device under{" "}
        <em>Load</em>. Per channel the model computes the requested burst power (twice the
        continuous rating in Lo-Z, the tap sum on a 70/100 V line), the load impedance and its
        expected minimum, peak voltage and current, and the average power after the profile&apos;s
        crest factor; it then compares against the amplifier&apos;s peak voltage, peak current,
        per-channel and shared (PowerShare-style) power and reports the smallest headroom in dB
        with what limits it. <strong>OK</strong> above +1 dB, <strong>Nearing limit</strong> down
        to −2 dB, <strong>Exceeds</strong> below — or a load below the amplifier&apos;s minimum
        impedance. Speakers or amplifiers without data are reported as such rather than guessed.
        The legend prints a <strong>line table</strong> (line → amplifier · channel, quantity,
        load) on loudspeaker plans; switch it off or retitle it in the legend settings.
      </p>
      <p>
        Some amplifiers deliver 70 V / 100 V only by <strong>bridging two channels</strong> into
        one output — Blaze PowerZone Connect, Audac SCP and MFA. Their model says so, and the check
        follows the hardware: channels 1+2, 3+4, … are one line each, the 70 V / 100 V rating is
        that of the pair and is shared by whatever hangs on either channel, and a pair run that
        way has no low-impedance channel left (a Lo-Z line on the other channel is reported as
        not supported). Where power sharing works only inside a group of channels rather than
        across the whole amplifier, the check holds each channel to its rated power — the
        cautious reading.
      </p>

      <h2>Simulationsplan: the loudspeaker level map</h2>
      <p>
        A <strong>Simulationsplan</strong> shows how loud the loudspeakers&apos; direct sound arrives on the
        listening plane. It is a tab of its own that comes from a floorplan: <strong>+ Add →
        Simulationsplan</strong>, or &quot;Loudspeaker simulation&quot; in the floorplan&apos;s right panel.
        Building, walls and loudspeakers come from the floorplan and follow it; the floorplan itself stays free
        of map and colour key.
      </p>
      <ul>
        <li>
          <strong>Top view and side section</strong> switch at the top. The section runs along the section
          line, which can be moved in the top view, and shows the level from the floor to the room height.
        </li>
        <li>
          <strong>Aiming:</strong> loudspeakers can be moved, turned and tilted on the Simulationsplan; mounting
          height, heading and tilt are on the right. Every change applies to the floorplan too.
        </li>
        <li>
          <strong>Snapshots</strong> remember an arrangement (place, heading, mounting). One click jumps
          between the variants.
        </li>
        <li>
          <strong>What the map shows:</strong> the broadband level in dB(A) or dB(C) (for music, the bass counts) or a single octave band from
          63 Hz to 16 kHz — the low bands are where a subwoofer shows at all.
        </li>
        <li>
          <strong>Listening areas</strong> give figures for a region: lowest, highest and mean level and the
          share of the area within ±3 dB.
        </li>
        <li>
          <strong>Show cancellations</strong> adds the loudspeakers with the phase of their path lengths
          instead of as energy. Where two loudspeakers on the same signal are equally far away they gain
          3 dB, beside that they cancel — clearly in the low bands, over a few centimetres only in the high
          ones. With it come <strong>Third-octave instead of octave</strong> (a sharper picture) and{" "}
          <strong>Walls reflect</strong>: up to 250 Hz the plan&apos;s walls mirror the loudspeakers.
        </li>
        <li>
          <strong>Setting up subwoofers:</strong> under &quot;Mounting&quot; every loudspeaker has gain, delay
          and reversed polarity. Together with &quot;Show cancellations&quot; that shows cardioid and delayed
          set-ups and what the distance to a wall does — best in the 63 and 125 Hz bands.
        </li>
        <li>
          <strong>Room reverberation</strong> adds the reverberant level from reverberation time and room
          volume to the direct sound and names the critical distance. It shows how far the direct sound stays
          above the room; it is not echoes or room modes.
        </li>
        <li>
          <strong>Floor reflects</strong> shows the difference between ground-stacking and flying: a
          subwoofer on the floor (mounting height 0) gains almost 6 dB, a flown one gets a notch from the
          floor&apos;s bounce. In a right-angled corner the bounce off both walls counts too. A
          <strong> crossover</strong> (low-pass, high-pass, 24 dB per octave) keeps a subwoofer to its range;
          without one the cabinet is taken as the manufacturer&apos;s data describes it, across all bands.
        </li>
        <li>
          <strong>At maximum level</strong> draws the map with what the loudspeakers can deliver at most
          according to their data, instead of at their tap.
        </li>
        <li>
          <strong>Measuring points</strong> report the level in every octave band at one seat — the frequency
          response of the whole system there, with everything that is switched on. Drag the point on the
          sheet to another seat; it is printed in the PDF with its level.
        </li>
        <li>
          <strong>Room modes and ceiling:</strong> under “Show cancellations”, <strong>Room modes</strong>{" "}
          sums the low bands over the room&apos;s resonances instead of mirrors and reverberation — up to the
          frequency where the modes merge (Schroeder frequency). The room is the walls left, right, above and
          below the loudspeaker on the sheet plus the room height; the size found and the first modes are
          shown underneath. Rectangular rooms only. <strong>Ceiling reflects</strong> mirrors the loudspeakers
          in the ceiling up to 250 Hz.
        </li>
        <li>
          <strong>Speech intelligibility (STI):</strong> once the room&apos;s reverberation is switched on or a
          background noise in dB(A) is given, listening areas (mean, worst and best seat) and measuring points
          show the STI — an estimate from direct sound, arrival times, reverberation time and noise.
        </li>
        <li>
          <strong>Distribute loudspeakers:</strong> select one ceiling loudspeaker, then “Distribute
          loudspeakers” in a listening area. The spacing follows from mounting height, listening height and
          the pattern at 2 kHz, in three densities. <strong>Target</strong> shows how far the area&apos;s mean
          is from the level wanted.
        </li>
        <li>
          <strong>Report (PDF):</strong> prints this Simulationsplan alone: top view, side section and a sheet
          with the assumptions, the figures of every listening area, the measuring points, the parts list
          and the loudspeaker list.
        </li>
        <li>
          <strong>Rising floor (grandstand):</strong> a listening area can rise in one direction. Give the
          height of the floor at the front and at the back; map, figures and side section follow the slope.
        </li>
        <li>
          <strong>Air:</strong> temperature and humidity can be set. Cold or dry air takes more of the highs
          over a distance; the temperature sets the speed of sound.
        </li>
      </ul>
      <p>
        The acoustic data comes from the makers&apos; GLL files (Audac, Bose, Voice-Acoustic) or from datasheet
        values in the device dialog: sensitivity, coverage angle, maximum SPL. The voltage follows from the
        100 V tap or the power of the line. The computation follows EASE Focus: pink noise over ten octaves,
        air absorption at 20 °C and 60 % humidity, energy sum. Compared with EASE Focus 3 the levels agree
        within a few tenths of a dB up to 1 kHz; from 4 kHz the map reads 1 to 2 dB higher off the axis. Bose EdgeMax throws away from the wall into
        the room: the EM180's symbol points away from the wall, the EM90's out of the corner along the wall
        with the room on its right.
      </p>
      <p>
        <strong>Limits:</strong> the map shows direct sound only — no reverberation, no reflections. In a real
        room it is louder and more even away from the loudspeakers. The directivity comes from the horizontal
        and the vertical cut; directions in between are mixed, which gets less exact for horns and columns in
        the high bands. Walls shadow completely. The loss of the 100 V transformer (about 1 dB) is not
        included. &quot;Show cancellations&quot; assumes the same signal on all loudspeakers, without delays
        and without the cabinet&apos;s phase response.
      </p>

      <h2>Placing symbols</h2>
      <p>
        Drag a device from the sidebar onto the plan — the symbol stays linked to that device on the
        schematic, so its model and cable details are the same thing the pack list and cable
        schedule report. Devices already on the plan show their symbol number next to them.
      </p>
      <p>
        The <strong>✚ Place</strong> tool drops symbols of the active group wherever you click,
        useful for positions that have no device yet.
      </p>
      <ul>
        <li>Each new symbol continues its group&apos;s numbering (4.1 → 4.2, SB.09 → SB.10).</li>
        <li>Double-click a symbol or its number to rename it.</li>
        <li>Drag the number itself to move the label clear of the linework.</li>
        <li>Shift-click to multi-select; <kbd>Delete</kbd> removes the selected symbols.</li>
        <li>Positions snap to 0.5 mm on paper — hold <kbd>Alt</kbd> for free placement.</li>
        <li><strong>Renumber</strong> in the group editor re-runs a group&apos;s numbers in placement order.</li>
      </ul>
      <p>
        Deleting a device on the schematic removes its symbols from every floorplan, the same way it
        clears its rack placements.
      </p>

      <h2>Detection areas</h2>
      <p>
        A <strong>coverage area</strong> shows what a device reaches: the wedge of a motion
        detector, the circle under a ceiling detector, what a camera sees. It is measured in the
        building, not on paper — a 15 m detector stays 15 m when the plan is re-scaled — and it
        is tied to its symbol: move or turn the detector and the area follows. Add one from the
        symbol&apos;s right-click menu or under <em>Planning</em> in the panel; range, angle, colour
        and opacity are set there.
      </p>
      <p>
        A detector whose model states its reach arrives with it. The Telenot and Ajax motion and
        glass-break detectors in the library carry the maker&apos;s figures — a histar 1015 comes
        with 15 m / 90°, a curtain detector with its narrow 25 m wedge, a ceiling detector with
        its circle — so the area is drawn the moment the device is dropped on the plan, ready to
        be aimed. The figures are the datasheet&apos;s nominal reach at the stated mounting
        height and are fixed. Where a wall stands in the way the area ends at the wall;
        furniture is not taken off it.
      </p>
      <p>
        The same models name their <strong>BHE symbol</strong>, so a plan draws the infrared
        detector, the dual detector, the magnetic contact or the panel without anyone picking
        one. Where the BHE library is not installed, the model&apos;s own shape and letters are
        drawn instead. Telenot&apos;s buses are kept apart as signals of their own — com2BUS, BUS-1
        and the DSS2 radio link — next to Ajax Fibra and Jeweller, so the schematic shows which
        line a detector is on.
      </p>

      <h2>Planning a projector</h2>
      <p>
        Select a projector on the plan and press <strong>▷ Plan projection</strong> in the right
        panel. The picture appears ahead of the projector as a line of its real width, with the cone
        to it. Drag that line to the wall it hangs on; the round handle at its end turns it. From
        then on <em>the picture stays put and the projector is what moves</em>.
      </p>
      <p>
        Pick the <strong>model</strong> by typing part of its name (Epson; for other makes leave it
        empty and enter the throw ratio and the light output from the datasheet), choose the{" "}
        <strong>format</strong> and give the picture its size as a diagonal, a width or a height. The
        padlocks pin a side so it survives a change of format. The <strong>distance</strong> slider
        runs exactly from the nearest to the farthest position the lens allows and slides the
        projector along its line — you can also just drag the projector. The dashed line on the plan
        marks the same stretch.
      </p>
      <p>
        Zoom and horizontal lens shift follow from where the projector stands; outside the limits
        the cone turns red and the panel says by how much. <strong>Brightness</strong> is written out
        as lumens ÷ picture area = lux. Under <strong>More</strong> are the lens of an
        interchangeable-lens model, the two heights that also check the vertical shift and give the
        allowed mounting height, and the screen gain.
      </p>

      <h3>The section: who stands in the picture</h3>
      <p>
        A plan cannot show whether someone standing in the room throws a shadow. Under{" "}
        <strong>More</strong>, enter the picture&apos;s lower edge and the lens height, optionally the
        room height, and the height of the person to test (<em>standing</em> 1.80 m or{" "}
        <em>seated</em> 1.30 m). The panel then draws the vertical section through lens and picture
        and says, for example, &ldquo;in the picture up to 1.78 m in front of it&rdquo;. On the plan
        that stretch of the cone is hatched. <strong>Show the section on the sheet</strong> puts the
        section on the plan as a box you can move and widen, so it is exported with the sheet.
      </p>
      <p>
        If the architect has drawn a section, use it instead: <strong>Attach a section drawing…</strong>{" "}
        takes a PDF or a picture, then asks for two clicks on its floor line — below the picture and
        below the projector&apos;s lens. That fixes position and scale (the distance between them is
        the throw distance the plan already knows), and beam, picture and person are drawn over the
        architect&apos;s lines.
      </p>

      <h2>Cables on the floor plan</h2>
      <p>
        With the <strong>Cable</strong> tool (key <kbd>W</kbd>) you draw click by click where a cable runs. It
        catches symbols, ducts, trays and other cables; <kbd>Shift</kbd> keeps it square. A second click on the
        last point or <kbd>Enter</kbd> finishes the cable, <kbd>Esc</kbd> abandons it.
      </p>
      <ul>
        <li>
          <strong>Reference:</strong> a cable belongs to an outgoing cable of a distribution board or to a
          connection of the schematic. Number, type and colour come from there. When it ends on a symbol with a
          circuit, or joins two devices that are connected in the schematic, the plan suggests the reference.
        </li>
        <li>
          <strong>Laying:</strong> ceiling (solid), wall (dashed), floor (dotted), duct and tray (double line).
          Pick it next to the tool; change it later under Properties or with a right-click.
        </li>
        <li>
          <strong>Length:</strong> the course at the plan&apos;s scale, plus the height at each end up or down to
          where the cable is laid, plus the extras. This needs the room height of the plan and the mounting
          height of the symbol; where one is missing the end counts 0 m and the cable shows a warning. The extras
          apply to the whole project: 10 % and 2 m per end at a board, rack or patch panel.
        </li>
        <li>
          <strong>Ends:</strong> an end on a symbol moves with the symbol. An open end takes a pointer such as
          &quot;UV EG&quot; or &quot;→ OG&quot; with the metres the cable still runs there.
        </li>
        <li>
          <strong>Continue and branch:</strong> a click on the free end of a cable continues it. A cable that
          starts on another one, or on a symbol of it, becomes a branch with the same reference.
        </li>
        <li>
          <strong>Points:</strong> on the selected cable drag its points; the small grip in the middle of a
          segment adds one, a double-click removes one.
        </li>
      </ul>
      <p>
        <strong>Ducts and cable trays</strong> are drawn once with the same tool, as a run with height and width.
        Cables whose points lie on it run along: they take its height, and the run shows how many cables lie in
        it.
      </p>
      <p>
        The measured length appears at the outgoing cable of the distribution board and in its cable list, as
        long as no length is typed there by hand, and it replaces the estimate from room distances in the
        schematic&apos;s cable schedule. &quot;Show in the floor plan&quot; leads from the board and from the
        connection to the cable; &quot;Show in the circuit diagram&quot; and &quot;Show in the schematic&quot;
        lead back.
      </p>
      <p>
        The layer <strong>Cables</strong> takes cables, ducts and trays off the sheet and out of the PDF. Behind
        it is the plan&apos;s cable list with CSV. The legend gets rows for the ways of laying and the metres per
        cable type.
      </p>
      <h3>Cable pulling list</h3>
      <p>
        <strong>Reports → Cable pulling list</strong> has one row per cable over all plans: number, type, from,
        to, laying, length and remark. The PDF has three boxes per row to tick on site (pulled, connected,
        tested). The list is grouped by start or by plan, with metres per cable type for each group and the total
        at the end. Outgoing cables and field cables that are not drawn yet are listed as &quot;not on a
        plan&quot;.
      </p>
      <p>
        Layers with an electrical name such as &quot;Steckdosen&quot;, &quot;Schalter&quot; or &quot;Leuchten&quot;
        take their EN 60617-11 symbol when they are created or renamed.
      </p>

      <h2>The legend box</h2>
      <p>
        The legend is generated from the groups in use: swatch, title, description and product
        image, followed by your free-text installation notes (one line per note — mounting details,
        cable specs, anything the fitter needs). Drag the box anywhere on the sheet; the handle on
        its right edge sets its width, and its height follows its content.
      </p>
      <p>
        Switch it to list every group, not just the ones placed, when the plan is one sheet of a set
        that shares a legend.
      </p>

      <h3>Your company on every plan</h3>
      <p>
        <strong>Preferences → Company</strong> holds the planning company&apos;s identity: logo, name,
        address lines, phone, e-mail, web. It is saved in the browser and snapshotted into each project
        file, and prints at the foot of every floorplan legend without anyone typing it — switch it
        off per legend if a sheet must not carry it. The drawing block falls back to the company logo
        when the project title block has none, and its fields can use{" "}
        <code>{"{{companyName}}"}</code>, <code>{"{{companyAddress}}"}</code> and{" "}
        <code>{"{{companyContact}}"}</code>.
      </p>

      <h2>Taking things out of the architect&apos;s plan</h2>
      <p>
        The underlay is a raster, so nothing in it can be deleted — but it can be covered. The{" "}
        <strong>▭ Erase</strong> tool drags out a white cover over any part of the plan: the
        architect&apos;s symbol legend, revision table, title block, a note that no longer applies.
        Covers move, resize from the corner and go with <kbd>Delete</kbd>; the panel lists them.
        Your legend and drawing block sit on top, so the printed sheet carries one set of boxes.
      </p>
      <p>
        <strong>Right-click a cover</strong> for everything else it can do: turn it by 15° or 90°
        when the block underneath is not square to the sheet, fade it to 75, 50 or 25 % so the
        linework goes quiet instead of disappearing, <strong>lock</strong> it in place, or remove
        it. Both the turn and the fade print. Lock one once it sits right — symbols then get
        placed on top of it, and every one of those clicks would otherwise risk nudging it. Set
        the size before turning: the corner handle measures in the cover&apos;s unturned frame.
      </p>
      <p>
        Both boxes also stretch: the bottom handle on the legend and on the drawing block sets a
        minimum height, so either can be pulled down to cover the architect&apos;s block exactly
        (the drawing block gives the extra room to its title band, the way architects&apos; blocks do).
      </p>

      <h2>Data outlets and patch panels</h2>
      <p>
        Data outlets are symbols on the plan; nothing is created in the schematic for them. With a
        patch panel in the schematic, a data outlet's properties show the row <strong>Patch
        panel</strong>: pick the panel, <strong>Assign</strong>. The selection takes the next free
        numbers, counted through per panel (PP1.01, PP1.02 …), in the order of the plan or of the
        selection. A full panel hands over to the next; ports wired in the schematic stay free.
      </p>
      <ul>
        <li>The number stands as a tag at the outlet, in the PDF too.</li>
        <li>
          The length comes from the cable drawn to the outlet; several outlets may share one
          trunk. Without a cable it is estimated to the panel's symbol on the same plan (≈). Above
          90 m the tag turns red.
        </li>
        <li>
          Reports: the patch panel list names outlet, plan and length per port. The cable pulling
          list carries a row per connector and offers the <strong>Labels</strong> as CSV.
        </li>
      </ul>

      <h2>Symbol palette</h2>
      <p>
        Standard symbols are dragged from the left panel onto the plan: under <strong>Symbols</strong> open the
        group <strong>Electrical</strong>, open a chapter (sockets, switches, luminaires …) and drag the symbol
        onto the sheet. It lands in the active layer, else in <em>Elektro</em> (BHE symbols in{" "}
        <em>Sicherheitstechnik</em>), made when missing. A layer holds any number of symbols; its legend then
        has one row per symbol with its count, the text set in the layer editor. <em>Symbol sign…</em> in the
        properties and the right-click menu gives the selected symbols another one. Sockets, data outlets (a
        Keystone duplex with two ports), luminaires and boards are known by their symbol — for circuits, the
        RCD check and the patch panel. The search on top finds symbols too. The star on a symbol makes it a favourite: favourites stand on top of the palette and belong to your sign-in, so they are there on another computer too. Every
        section of the left panel folds away.
      </p>
      <h2>Rooms</h2>
      <p>
        With the plan as a vector PDF or a DXF, <strong>Detect</strong> on the <strong>Rooms</strong> layer
        reads the architect&apos;s room labels – number, name, area, room height – and takes each
        room&apos;s outline from the wall layer. A plan without walls gets them along the way.
      </p>
      <ul>
        <li>
          The outline&apos;s area is checked against the stated one. More than 5 % apart, the room
          is marked (⚠); the tick in its properties means &quot;looked at it, right as it is&quot;.
        </li>
        <li>
          Where the architect counts two spaces as one room (a kitchen with a scullery behind a
          door), they are put together until the area fits.
        </li>
        <li>Closed areas without a label are offered dashed; a name makes them a room.</li>
        <li>What you change by hand stays when you detect again.</li>
        <li>The <strong>Room</strong> tool draws a room by hand: click corner by corner, double-click or Enter to finish. A double click inside drawn walls fills the room they close in. The corners of a selected room can be dragged.</li>
        <li>On a simulation plan the <strong>Volume</strong> field of the room reverberation offers the room the loudspeakers stand in (area × room height).</li>
        <li>The outline comes from the layer named after walls. Without one only the labels come in, and <strong>Wall layer</strong> appears below the row to choose it. It works best when that layer holds walls only.</li>
        <li>The parts list shows the plan&apos;s room in its <strong>Room</strong> column where the schematic names none.</li>
        <li><strong>▭→</strong> on the layer makes a box on the schematic for every room devices stand in and files them in it. What already lies in a box of its own (a rack, an area) stays there.</li>
        <li>Rooms are left out of the PDF unless the <strong>PDF</strong> switch on the layer is on.</li>
        <li>
          The room is used for cable lengths (the drop from the room&apos;s height instead of
          the plan&apos;s), in the cable pulling list (grouping &quot;By plan and room&quot;), on
          the labels, and for numbering data outlets &quot;room by room&quot;.
        </li>
      </ul>
      <p>Scanned plans and images carry neither text nor layers; there is nothing to detect in them.</p>

      <h2>Riser points between storeys</h2>
      <p>
        A riser point is where cables change storey. In the <strong>Cable</strong> tool pick
        <strong>Riser point</strong> and click: the point gets a name (ST1, ST2 …) and stands on
        the plans of the storeys above and below by itself. There it is dashed until you have
        moved it into place.
      </p>
      <ul>
        <li>
          A plan&apos;s storey is read from its name (UG, EG, 1. OG …) and can be changed in the
          point&apos;s properties, as can room height and slab thickness.
        </li>
        <li>
          <strong>Reaches</strong> sets the storeys the point runs through; <strong>Also
          on</strong> opens the other plan.
        </li>
        <li>
          A cable catches the point. Drawn on from the point on the next storey it takes number
          and type. The climb (room height plus slab) counts into the length, for voltage drop and
          data runs too; the pulling list notes &quot;via ST1&quot;.
        </li>
        <li>With the patch panel on another storey, a data outlet&apos;s length is estimated over the point.</li>
      </ul>

      <h2>Notes on the plan</h2>
      <p>
        Free text goes anywhere on the sheet: pick the <strong>✎ Note</strong> tool and click, or
        add one from the sidebar. Notes wrap at their width (drag the handle on the right edge),
        print at the size you set in paper mm, and can sit in a white box so they stay legible
        over the architect&apos;s linework. Double-click to edit inline, <kbd>Delete</kbd> removes.
        Use them for the remarks a fitter needs next to the symbol they concern — cable
        clearance, ceiling reinforcement, a door to keep clear.
      </p>

      <h2>The drawing block</h2>
      <p>
        Every issued plan carries a title block — the <em>Plankopf</em>. On a floorplan it is a
        movable object you drag into place and edit in the sidebar. Top to bottom it holds:
      </p>
      <ul>
        <li>
          <strong>Revision table</strong> — index, date, change, drawn by, checked by. Column
          headers are editable (so <em>Index · Datum · Änderungen · Bearb. · Gepr.</em> is one edit
          away). <strong>+ Revision</strong> appends a row with the next index and today&apos;s
          date; the newest issue prints on top.
        </li>
        <li><strong>Disclaimer</strong> — small print such as the site-verification clause.</li>
        <li><strong>Title</strong> and subtitle — the floor and what the drawing shows.</li>
        <li>
          <strong>Fields</strong> — a two-column grid of label/value pairs (project, client,
          scale, sheet, date, drawn by …). Mark a field <em>wide</em> to span both columns for an
          address. Values may use tokens that resolve from the project title block and the page:
          <code>{"{{showName}}"}</code>, <code>{"{{venue}}"}</code>, <code>{"{{designer}}"}</code>,
          <code>{"{{engineer}}"}</code>, <code>{"{{date}}"}</code>, <code>{"{{drawingTitle}}"}</code>,
          <code>{"{{company}}"}</code>, <code>{"{{revision}}"}</code>, <code>{"{{scale}}"}</code>,
          <code>{"{{sheetSize}}"}</code>, <code>{"{{pageLabel}}"}</code>, <code>{"{{projectName}}"}</code>.
          Scale and sheet size therefore never go stale when the page changes.
        </li>
        <li><strong>Logo and north arrow</strong> — the project logo from the title block and a rotatable north arrow.</li>
      </ul>
      <p>
        The fixed corner title block the print sheets use is off by default on floorplans (the
        drawing block carries the same data) and can be switched back on in the toolbar.
      </p>

      <h2>Filling a plan from the AI assistant</h2>
      <p>
        Everything above except the underlay can be generated over the{" "}
        <a href="/ai-assistant">MCP bridge</a>: <code>create_floorplan</code>,{" "}
        <code>add_floorplan_group</code>, <code>place_floorplan_symbols</code> (positions in
        real-world metres from the drawing area&apos;s corner), <code>set_floorplan_legend</code>{" "}
        (headline and installation notes), <code>set_floorplan_drawing_block</code> and{" "}
        <code>add_floorplan_revision</code> (title, fields, revision table, disclaimer), and{" "}
        <code>add_floorplan_notes</code>. Lines and load are covered by{" "}
        <code>sync_floorplan_lines</code>, <code>list_floorplan_lines</code>,{" "}
        <code>update_floorplan_line</code> (channel, mode, tap, name, rename) and{" "}
        <code>speaker_load_report</code> (every amplifier on the schematic, channel by channel).
        Standard symbols are found with <code>search_plan_symbols</code> (by name or chapter, BHE or
        EN 60617-11); the id goes to <code>add_floorplan_group</code> or{" "}
        <code>update_floorplan_group</code> as <code>symbolLibraryId</code> — or per symbol to{" "}
        <code>place_floorplan_symbols</code> and <code>update_floorplan_symbol</code>, so one layer{" "}
        <em>Elektro</em> holds sockets, switches and luminaires each with its own symbol.
        The server ships a <em>floorplan</em> playbook that walks
        the assistant through the right order. The architect&apos;s drawing itself is imported and
        calibrated in the editor — the assistant is told so when it is missing.
      </p>

      <h2>Export</h2>
      <p>
        <strong>Export PDF</strong> (toolbar, or <strong>File → Export → Export Floorplans</strong>)
        writes every floorplan page at true paper size, one PDF page each. Printed at 100 %, the
        result is a scaled drawing: distances measured off the paper are the distances on site.
      </p>
    </>
  );
}
