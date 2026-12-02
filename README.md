# FitTrack (Web-App)

Persönlicher Fitness-Tracker als Web-App für das iPhone: Training mit Steigerungs-Empfehlung und Pausen-Timer, Kalorien und Protein zählen mit Wochenüberblick und Tipps, Schlaf eintragen.

- Läuft komplett im Browser, keine Installation, kein Konto.
- Alle Daten bleiben lokal auf dem Gerät (localStorage). Backup über Einstellungen → Datensicherung.
- Funktioniert offline, sobald die Seite einmal geladen wurde.

## Aufs iPhone holen

1. Link in **Safari** öffnen.
2. Unten auf **Teilen** (Quadrat mit Pfeil nach oben) tippen.
3. **Zum Home-Bildschirm** wählen und **Hinzufügen** tippen.

Danach startet FitTrack wie eine normale App vom Home-Bildschirm.

## Technik

Reines HTML, CSS und JavaScript ohne Build-Schritt: `index.html`, `style.css`, `app.js`, `manifest.webmanifest`, `sw.js` (Offline-Cache). Wird über GitHub Pages ausgeliefert.
