# Loki Messenger

Ein vollständiger Messenger – als Android-App (APK) und als Web-App.
Chats, Gruppen, Status-Updates, Anrufe, Kontakte, Reaktionen, Fotos und
Sprachnachrichten. Kein Konto, keine Cloud: Chats bleiben auf dem Gerät.
Nur die Lizenzprüfung läuft über einen kleinen Server.

## Download-Seite

`index.html` ist die Website mit dem Download-Button. Sie verlinkt auf
`dist/loki-messenger.apk`. Die App selbst liegt unter `app.html`.

## APK bauen

Die APK wird von GitHub Actions gebaut (`.github/workflows/build-apk.yml`):

1. Push auf `main` startet den Workflow.
2. Der Workflow baut `android/` mit Gradle, legt die APK als
   `dist/loki-messenger.apk` ins Repository, hängt sie an das Release `apk`
   und lädt sie als Workflow-Artefakt hoch.
3. Der zweite Job veröffentlicht die statische Download-Seite über GitHub Pages.
   Die Lizenz-API läuft auf dem FreeMilk-Server (`server.js`, `Dockerfile`)
   und wird dort mit „Publish“ veröffentlicht.

Direkter Download:

```
https://github.com/agrammstein53-ui/loki-messenger/releases/download/apk/loki-messenger.apk
```

Download-Seite über GitHub Pages:

```
https://agrammstein53-ui.github.io/loki-messenger/
```

Die Lizenz-API läuft unter `https://loki-messenger-h4px.freemilk.app`
(FreeMilk-Publish; bei anderem Slug `LICENSE_API_ABSOLUTE` in `license.js`
anpassen).

Lokal bauen:

```bash
cd android
gradle assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

Die Web-Dateien (`app.html`, `app.js`, `license.js`, `styles.css`,
`manifest.webmanifest`, `icon.svg`) werden beim Bauen automatisch in die
Android-Assets kopiert.

## Lizenzserver

Website und Lizenzprüfung laufen auf einem kleinen Node-Server (`server.js`,
`Dockerfile`), ohne Datenbank und ohne npm-Abhängigkeiten.

- Der Server braucht `OWNER_KEY` (dein Inhaberschlüssel) als Umgebungsvariable.
  Ohne ihn antwortet die API mit 503; es lässt sich kein Schlüssel prüfen oder
  erzeugen.
- Kunden brauchen einen Schlüssel, der an ihre 8-stellige Geräte-ID gebunden ist
  und nach der gewählten Zeit abläuft. Jeder Schlüssel gehört zu genau einer
  Geräte-ID.
- Der Inhaber gibt seinen Inhaberschlüssel beim ersten Start einmal ein. Danach
  erscheint unter Einstellungen → Lizenz der Punkt „Lizenzschlüssel erzeugen“.
- Nach der Freischaltung bleibt Loki geöffnet; die Lizenz wird alle 6 Stunden im
  Hintergrund geprüft. Ist der Server kurz nicht erreichbar, bleibt die App offen.
- Schlüssel liegen unter `loki.license.v1`, die Geräte-ID unter `loki.device.v1`.
- API: `POST /api/activate`, `POST /api/verify`, `POST /api/keys`,
  `GET /api/health`.
- `LICENSE_API_ABSOLUTE` in `license.js` zeigt auf die veröffentlichte
  FreeMilk-Adresse; bei einem anderen Slug dort anpassen.

Wichtig: Eine Neuinstallation bekommt eine neue Geräte-ID und braucht damit einen
neuen Schlüssel. Das ist Absicht: Die Lizenz ist an die Installation gebunden.
Schlüssel lassen sich nicht widerrufen; sie laufen nach der gewählten Zeit ab.

Inhaberschlüssel setzen: Beim Einrichten wird `OWNER_KEY` als API-Key eingetragen
und beim nächsten Run/Publish als Umgebungsvariable in den Server geladen. Der Wert
wird nur im Server gespeichert und ist in der App nicht sichtbar.

## Aufbau

| Datei | Zweck |
| --- | --- |
| `index.html` | Download-Website |
| `landing.css` | Styles der Download-Website |
| `app.html` | Messenger-Oberfläche (Web-App und Inhalt der APK) |
| `license.js` | Lizenzprüfung, Sperrbildschirm und Schlüsselerzeugung |
| `server.js` | Website und Lizenz-API (Schlüssel prüfen und erzeugen) |
| `Dockerfile` | Baut den Lizenzserver für FreeMilk |
| `app.js` | Messenger-Logik, Rendering, lokale Speicherung |
| `styles.css` | Styles des Messengers |
| `android/` | Android-Projekt (WebView, Assets, Icon) |
| `.github/workflows/build-apk.yml` | Baut die APK und veröffentlicht die Website |

## In der App

- Chats, Gruppen, Anpinnen, Stummschalten, Archiv, Suche
- Status posten und als Story ansehen
- Anrufliste und Anruf-Oberfläche
- Kontakte anlegen, anschreiben, anrufen
- Antworten, Emoji-Reaktionen, Kopieren, Löschen
- Fotos senden (werden vor dem Speichern verkleinert)
- Sprachnachrichten aufnehmen und abspielen
- Profil, Farbe, Emoji, Hell/Dunkel/System, Hintergründe
- Export als JSON und Zurücksetzen

## Hinweise

- Die APK ist ein Debug-Build und wird direkt installiert (kein Play Store).
- Android fragt beim Installieren nach der Erlaubnis für unbekannte Quellen.
- Für Sprachnachrichten braucht die App die Mikrofon-Berechtigung.
- Eine neue APK über die alte installieren – die lokalen Daten bleiben erhalten.
- Die Antworten der Kontakte sind in dieser Fassung lokal simuliert; es gibt
  keine Verbindung zu anderen Geräten. Nur die Lizenzprüfung läuft über den
  Lizenzserver.
