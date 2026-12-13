# Loki Messenger

Ein vollständiger Messenger – als Android-App (APK) und als Web-App.
Chats, Gruppen, Status-Updates, Anrufe, Kontakte, Reaktionen, Fotos und
Sprachnachrichten. Kein Konto, keine Cloud: Chats bleiben auf dem Gerät.
Nur die Lizenzprüfung läuft über einen kleinen Server.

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
3. Der zweite Job veröffentlicht die statische Download-Seite über GitHub Pages.
   Die Lizenz-API und der Shop laufen auf dem FreeMilk-Server (`server.js`,
   `Dockerfile`) und werden dort mit „Publish“ veröffentlicht.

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
Android-Assets kopiert. Die Kaufseite `kaufen.html` liegt nur auf der Website;
die App öffnet sie im Browser.

## Lizenz, Kauf und Versand

Loki startet gesperrt. Ein Schlüssel ist an die 8-stellige Geräte-ID gebunden und
gilt **unbegrenzt (Lifetime)**. Nach der Freischaltung bleibt Loki auf dem Gerät
geöffnet; alle 6 Stunden prüft die App die Lizenz im Hintergrund.

Der Kauf läuft vollautomatisch über die Website:

1. Kunde öffnet `kaufen.html` (Lifetime-Lizenz, 9,99 €).
2. Kunde trägt E-Mail und Geräte-ID ein und bezahlt über Stripe Checkout.
3. Stripe leitet auf `/api/checkout-success` zurück. Der Server prüft die Zahlung,
   erzeugt eine Lifetime-Lizenz für genau diese Geräte-ID und schickt sie per
   E-Mail (Brevo).
4. Die Erfolgsseite zeigt den Schlüssel zusätzlich an – mit Kopierknopf und Link
   zum Freischalten in der Web-App.

Der Inhaber erzeugt Schlüssel weiterhin selbst: Inhaberschlüssel im
Sperrbildschirm eingeben, danach unter Einstellungen → Lizenz →
„Lizenzschlüssel erzeugen“ (nur Geräte-ID nötig, immer Lifetime).

### Server-Variablen

| Variable | Zweck |
| --- | --- |
| `OWNER_KEY` | Inhaberschlüssel (mind. 20 Zeichen); signiert alle Lizenzen |
| `STRIPE_SECRET_KEY` | Stripe Secret Key für Checkout und Zahlungsprüfung |
| `STRIPE_WEBHOOK_SECRET` | Optional: Signatur für `/api/stripe-webhook` |
| `BREVO_API_KEY` | Brevo API-Key für den Lizenz-Versand |
| `MAIL_FROM` | In Brevo verifizierte Absenderadresse |
| `PRICE_CENTS` | Preis in Cent (Standard `999` = 9,99 €) |
| `PRICE_CURRENCY` | Währung (Standard `eur`) |
| `SITE_URL` | Öffentliche Adresse der Website (Standard `https://loki-messenger-h4px.freemilk.app`) |

Ohne `OWNER_KEY` antwortet die Lizenz-API mit 503. Ohne Stripe + Brevo +
Absender zeigt der Shop „Der Kauf ist noch nicht eingerichtet“; die
Inhaber-Freischaltung funktioniert trotzdem.

API: `POST /api/activate`, `POST /api/verify`, `POST /api/keys`,
`GET /api/shop-config`, `POST /api/checkout`,
`GET /api/checkout-success`, `POST /api/stripe-webhook`, `GET /api/health`.

Wichtig: Eine Neuinstallation bekommt eine neue Geräte-ID und braucht damit einen
neuen Schlüssel. Schlüssel lassen sich nicht widerrufen; sie laufen aber auch
nicht ab. Bewahre die Lizenz-E-Mail auf.

## Aufbau

| Datei | Zweck |
| --- | --- |
| `index.html` | Download-Website |
| `landing.css` | Styles der Download-Website |
| `kaufen.html` | Kaufseite: E-Mail + Geräte-ID, Stripe-Checkout |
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
