# SPEC: Neuigkeiten beim Öffnen

## Ziel

Wer die App öffnet, sieht, was sich seit seinem letzten Besuch für ihn geändert hat. Nur im
FACE-Build (`VITE_FACE_BACKEND=1`), weil die Einträge FACE-Funktionen beschreiben und auf Deutsch
geschrieben sind.

## Verhalten

- Beim Start (nach Anmeldung und Startseite, nicht im eingebetteten Viewer) öffnet sich
  „Neu seit deinem letzten Besuch“, wenn es Einträge gibt, die nach dem zuletzt gesehenen kommen.
- „Verstanden“, Escape oder ein Klick daneben schließt das Fenster und merkt sich den neuesten
  Eintrag als gesehen. Beim nächsten Start erscheint es erst wieder, wenn Neues dazukommt.
- Hilfe → Neuigkeiten… zeigt jederzeit alle Einträge.
- Wer die App zum ersten Mal öffnet, sieht nichts; er gilt sofort als auf dem neuesten Stand.
- Wer die App schon benutzt hat, aber noch keinen Merker hat (der Tag, an dem diese Funktion
  live geht), sieht die Einträge der letzten 14 Tage.
- „Gesehen“ gilt je Browser (localStorage `face-release-notes-seen`), nicht je Konto.

## Inhalt

`src/releaseNotes.ts`, von Hand gepflegt, neueste zuerst. Ein Eintrag je Auslieferung mit der Id
`YYYY-MM-DD` (zweite am selben Tag: `YYYY-MM-DDb`) und Punkten aus Bereich und Text. Die Texte
sind in Nutzersprache und duzen, wie die App; keine Task-Nummern, Migrationen oder Interna.
Jede Änderung, die ein Nutzer bemerkt, bekommt beim Commit einen Punkt.

## Tests

- `src/__tests__/releaseNotes.test.ts`: Auswahl nach Merker, Erstbesuch, 14-Tage-Fenster;
  die echte Liste ist sortiert, eindeutig und ohne leere Punkte.
- `e2e/whatsNew.spec.ts` (gegen einen FACE-Dev-Server in `FACE_BASE_URL`): einmal zeigen,
  beim nächsten Start nicht mehr, über Hilfe wieder; Erstbesuch ohne Fenster.
