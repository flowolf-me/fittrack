# FitTrack (Web-App)

Persönlicher Fitness-Tracker als Web-App für das iPhone: Trainingsplan mit Rotation und Steigerungs-Empfehlung, Pausen-Timer, Laufplan bis 10 km, Kalorien und Eiweiß mit Wochenüberblick und Tipps, Schlaf, Gefühlstagebuch.

- Passwortgeschützt. Alle Daten werden mit dem Passwort verschlüsselt (AES-GCM, PBKDF2) und lokal gespeichert.
- Optional automatisches, verschlüsseltes Backup in ein privates GitHub-Repo.
- Dieses öffentliche Repo enthält nur den Programmcode, keine persönlichen Daten.
- Funktioniert offline, sobald die Seite einmal geladen wurde.

## Aufs iPhone holen

1. Link in **Safari** öffnen.
2. Unten auf **Teilen** (Quadrat mit Pfeil nach oben) tippen.
3. **Zum Home-Bildschirm** wählen und **Hinzufügen** tippen.

Danach startet FitTrack wie eine normale App vom Home-Bildschirm.

## Technik

Reines HTML, CSS und JavaScript ohne Build-Schritt: `index.html`, `style.css`, `app.js`, `manifest.webmanifest`, `sw.js` (Offline-Cache). Wird über GitHub Pages ausgeliefert.
