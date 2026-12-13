# Loki Messenger

Ein vollständiger Messenger – als Android-App (APK) und als Web-App.
Chats, Gruppen, Status-Updates, Anrufe, Kontakte, Reaktionen, Fotos und
Sprachnachrichten. Kein Konto, keine Cloud: Chats bleiben auf dem Gerät.
Die Lizenzprüfung läuft offline in der App.

## Download-Seite

`index.html` ist die Website mit dem Download-Button. Die APK liegt im
GitHub-Release (nicht im FreeMilk-Projekt, weil FreeMilk keine .apk-Dateien
veröffentlicht). Die App selbst liegt unter `app.html`.

## APK bauen

Die APK wird von GitHub Actions gebaut (`.github/workflows/build-apk.yml`):

1. Push auf `main` startet den Workflow.
2. Der Workflow baut `android/` mit Gradle, hängt die APK an das Release `apk`
   und lädt sie als Workflow-Artefakt hoch. Die APK wird bewusst nicht ins
   FreeMilk-Projekt committet: FreeMilk darf keine .apk-Dateien veröffentlichen.
3. Der zweite Job veröffentlicht die statische Download-Seite auf dem Branch
   `gh-pages`. GitHub Pages muss dafür einmal unter Settings → Pages → Source:
   Deploy from a branch → `gh-pages` / root aktiviert werden. Die Lizenzprüfung
   läuft offline in der App; ein Server ist dafür nicht nötig.

Direkter Download:

```
https://github.com/agrammstein53-ui/loki-messenger/releases/download/apk/loki-messenger.apk
```

Download-Seite über GitHub Pages:

```
https://agrammstein53-ui.github.io/loki-messenger/
```

Die Website liegt statisch auf FreeMilk (Publish) und auf GitHub Pages
(`gh-pages`), ohne API. Ein späterer automatischer Kauf ist in `server.js`
vorbereitet, aber nicht veröffentlicht.

Lokal bauen:

```bash
cd android
gradle assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

Die Web-Dateien (`app.html`, `app.js`, `license.js`, `styles.css`,
`manifest.webmanifest`, `icon.svg`) werden beim Bauen automatisch in die
Android-Assets kopiert. Die Kaufseite `kaufen.html` liegt nur auf der Website;
die App öffnet sie im Browser.

## Lizenz und Anfrage

Loki startet gesperrt. Der Schlüssel ist an die 8-stellige Geräte-ID gebunden und
gilt **unbegrenzt (Lifetime)**. Die Prüfung läuft offline in der App; es gibt
keinen Lizenzserver.

- Der Inhaber entsperrt sich mit seinem Inhaberschlüssel (`LOKI-INHABER-2026`).
  Danach erscheint unter Einstellungen → Lizenz der Punkt
  „Lizenzschlüssel erzeugen“.
- Dort trägt der Inhaber die Geräte-ID des Kunden ein und erhält einen
  Lifetime-Schlüssel zum Weitergeben.
- Kunden fordern eine Lizenz über `kaufen.html` an: Geräte-ID eintragen, die
  Anfrage geht als vorausgefülltes GitHub-Issue an den Entwickler, der Schlüssel
  kommt als Antwort und wird in Loki eingegeben.
- Ein Schlüssel gilt nur auf der Geräte-ID, für die er erzeugt wurde. Nach einer
  Neuinstallation gibt es eine neue ID und einen neuen Schlüssel.

Hinweis: Der automatische Stripe-Kauf mit E-Mail-Versand ist in `server.js`
vorbereitet, aber es gibt dafür noch keinen veröffentlichten Server. Deshalb läuft
der Kauf im Moment über die Anfrage. Sobald ein Server veröffentlicht ist, kann
der Automatik-Kauf wieder aktiviert werden.

## Aufbau

| Datei | Zweck |
| --- | --- |
| `index.html` | Download-Website |
| `landing.css` | Styles der Download-Website |
| `kaufen.html` | Lizenz anfragen (Geräte-ID, GitHub-Issue) |
| `app.html` | Messenger-Oberfläche (Web-App und Inhalt der APK) |
| `license.js` | Lizenzprüfung (offline), Sperrbildschirm und Schlüsselerzeugung |
| `server.js` | Optionaler Zukunfts-Server für den automatischen Stripe-Kauf |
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
