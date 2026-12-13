# Spec: verteiler-grundriss

Modul für `CAPABILITY-MAP.md` · hängt ab von `verteilerplan` · Stand 2026-12-13 · **Entwurf**

## Objective

Eine Steckdose oder Leuchte im Grundriss **trägt ihren Stromkreis**. Grundriss und Verteiler
zeigen dasselbe: am Symbol steht das Kennzeichen des Schutzorgans, am Abgang stehen seine
Verbraucher. Das ist die Grundlage für Kabel im Grundriss (`grundriss-kabel`) und für Hinweise
(`verteiler-hinweise`).

Erfolg heißt:
1. Zwanzig Steckdosen sind in einem Zug einem Stromkreis zugewiesen.
2. Ein Klick auf einen Stromkreis zeigt im Grundriss, was daran hängt.
3. Die Stromkreisliste nennt je Abgang die Verbraucher mit Raum und Anzahl.

## Verknüpfung

- `FloorplanSymbol.stromkreis?: { pageId: string; abgangId: string }` zeigt auf einen Abgang
  eines Verteilers derselben Projektdatei. Ein Symbol hat höchstens einen Stromkreis.
- Verschwindet der Abgang oder der Verteiler, bleibt das Symbol und verliert die Verknüpfung;
  die Prüfung meldet es.
- Der Abgang wird nicht geändert. Seine Verbraucher sind abgeleitet (Suche über alle Grundrisse).

## Bedienung im Grundriss

- **Zuweisen:** Eigenschaften des Symbols, Feld „Stromkreis“ (Auswahl: Verteiler → Abgang, mit
  Kennzeichen und Ziel, Suche). Gilt für die ganze Auswahl. Dasselbe im Rechtsklick-Menü.
- **Neuer Stromkreis aus der Auswahl:** legt im gewählten Verteiler einen LS mit Abgang an
  (Vorlage nach Symbolart: Steckdose B16 mit 3×2,5, Leuchte B10 mit 3×1,5, Herd B16 3P mit 5×2,5)
  hinter dem gewählten FI und weist die Auswahl zu.
- **Anzeige:** kleines Schild am Symbol mit dem Kennzeichen (`-1F3`), abschaltbar über die Ebene
  „Stromkreise“ (Auge, gilt auch im PDF).
- **Hervorheben:** Ansicht „nach Stromkreis einfärben“; Symbole ohne Stromkreis grau gestrichelt.
  Klick auf einen Abgang in Plan oder Liste des Verteilers hebt seine Symbole im Grundriss hervor
  („Im Grundriss zeigen“).

## Bedienung im Verteiler

- Formular des Abgangs: Zeile „Verbraucher“ (z. B. „6 Steckdosen, 2 Leuchten · EG“), Klick
  springt in den Grundriss.
- Ist `ziel` leer, schlägt das Formular einen Text aus den Verbrauchern vor.
- Stromkreisliste (`verteiler-listen`): Spalte „Verbraucher“.

## Prüfung

Neue Befunde: Symbol mit totem Verweis; Abgang ohne Verbraucher, obwohl der Verteiler sonst
verknüpft ist; Elektro-Symbol ohne Stromkreis (nur als Zähler in der Seitenleiste, kein Fehler).

## Project Structure

- `src/verteiler/verbraucher.ts`: `verbraucherJeAbgang(file)`, `stromkreisVon(symbol, file)`,
  `stromkreisAusAuswahl(…)`.
- `types.ts`: Feld am Symbol; `migrations.ts` braucht nichts (optional).
- `FloorplanSidebar.tsx`, `FloorplanSymbolContextMenu.tsx`, `FloorplanRenderer.tsx`,
  `floorplanPdf.ts`: Feld, Menü, Schild, Einfärben.
- `VerteilerProperties.tsx`: Zeile „Verbraucher“.

## Testing Strategy

Unit-Tests für Ableitung, toten Verweis und „Neuer Stromkreis aus der Auswahl“. E2E: zwei
Steckdosen zuweisen, Schild sichtbar, im Verteiler stehen beide am Abgang.

## Boundaries

- Immer: eine Quelle je Angabe (Schutzorgan im Verteiler, Ort im Grundriss).
- Nie: Stromkreisdaten am Symbol kopieren; nur der Verweis.
- Nicht Teil: automatischer Vorschlag aller Stromkreise nach Raum. Der Grundriss kennt Räume
  bisher nicht als Objekt; das kommt erst, wenn es sie gibt.

## Success Criteria

- Mehrfachauswahl zuweisen ist ein Undo-Schritt.
- Abgang löschen hinterlässt keinen toten Verweis ohne Befund.
- `tsc -b` und Tests grün; Grundrisse ohne Verteiler sehen aus wie bisher.

## Open Questions

1. Gilt die Verknüpfung nur für Elektro-Symbole, oder für jedes Symbol (z. B. Lautsprecher-
   Verstärker an eigener Steckdose)? Entwurf: jedes Symbol.

Entschieden (Jean-Luc, 13.12.): die drei Vorlagen B16 / 3×2,5, B10 / 3×1,5 und Herd 3P / 5×2,5.
