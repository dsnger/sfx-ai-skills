# Belegregeln und Messregeln

Ein einziger Satz, den der Kunde selbst widerlegen kann, kostet das Vertrauen in den ganzen Bericht. Diese Regeln gelten für jeden Check.

## 1. Keine Aussage ohne Abfrage mit Nummer

- Jede Aussage zu Platzierung, Nennung oder Richtigkeit verweist auf eine Zeile im Abfrageprotokoll (R1, M1, K3 …). Was nicht im Protokoll steht, kommt nicht in den Bericht.
- Jede Zahl hat eine Datei unter `<kundenordner>/belege/` (Audit, Server-Header, Benutzerliste, Bewertungen mit und ohne Zustimmung, Rohantworten). Pfade nur in der Protokollspalte `datei`, nie im Belegtext (sonst laufen Seiten über).
- Kein Wert aus dem eigenen Wissen des Modells, kein geschätzter Wert. Fehlt eine Messung: `nicht_pruefbar` und unter „Was wir nicht geprüft haben“.

## 2. Google-Suche und Karte

- Nur über OpenSEO: `get_serp_results` (Tiefe 20, Land 2276, Sprache de, `locationName` der Stadt aus `search_serp_locations`, Gerät mobile) und `get_local_serp_results` (Ortsmitte, Zoom 12, mobile). Nie aus dem eigenen Browser, nie geschätzt.
- Zwei Abfragen an zwei Tagen. Weichen sie ab, beide Plätze mit Datum nennen („Platz 7 (04.12.) und Platz 6 (05.12.)“) und nach dem schlechteren werten.
- Platzierung zählt nur, wenn die Domain des Kunden im Treffer steht. Verzeichnisse über den Kunden zählen nicht.
- Auf dem Handy gibt es kein „rechts“: Lage und Reihenfolge aus der SERP-Liste beschreiben.
- Google-Profil: `get_business_profile` per Name kann leer sein, obwohl ein Profil existiert. Vor „kein Profil“ immer `search_local_businesses` nahe der Adresse.
- Nicht behaupten: „Sie werden nicht gefunden“ ohne Tiefe 20 und Kartenabfrage; Suchvolumen oder Klicks (dafür bräuchte es die Search Console); dass Änderungen bessere Plätze garantieren („verbessert die Voraussetzungen“).

## 3. KI-Antworten

- Vollautomatisch über OpenSEO AI Visibility. Keine manuellen Abfragen, keine Screenshots, keine Abfrage über eine eigene Claude-API (beides abgelehnt).
- Eigenes OpenSEO-Projekt je Kunde (`create_project`, Markt 2276, Sprache de), Marke und Mitbewerber im Kontext (`update_project_context`), Tracker mit K1 bis K5 wörtlich (`save_ai_visibility_tracker`), Wochenplan sofort pausieren (`set_ai_visibility_schedule`).
- Mindestens drei Läufe (`run_ai_visibility_check` mit `maxCostUsd` aus `estimate_ai_visibility_cost`), Abstand mindestens 2 Stunden. Rohantworten exportieren (`export_ai_visibility_data`) nach `<kundenordner>/ki/lauf<n>.json`.
- Es zählt nur, was in allen Läufen gleich war, sonst `schwankend`. Jede Zelle der Antworttabelle braucht den Wortlaut aller Läufe in der Auswertung. Lücken (Dienst nicht erreichbar, Lauf nicht auswertbar) stehen in `ki.hinweis`.
- Zitate wörtlich, Kürzungen mit „…“, mit Antwort-ID (`observationId`) im Feld `id`. Keine Ursache behaupten, die die Antwort nicht nennt; keine Quelle behaupten, die nicht gespeichert ist.
- „Falsch“ nur, wenn die Angabe nachweislich dem Impressum oder der Website widerspricht.
- Google KI-Übersicht nicht angezeigt = „keine KI-Antwort“, nicht „nicht genannt“.

## 4. Website-Messung

- Website immer selbst ansehen, auf dem Handy und am Computer, nicht nur Messwerte.
- Inhalte hinter der Cookie-Zustimmung (Bewertungs-Widgets, Karten, Videos) in beiden Zuständen messen und so benennen.
- axe, Kontrast und Tippziele nur mit geschlossenem Cookie-Dialog messen oder dessen Treffer herausrechnen. Tippziele nur nach axe target-size (WCAG 2.5.8).
- W3C-Zahlen ohne Filter nennen.
- Lighthouse-Werte immer „mit simuliertem Mobilnetz“ nennen. Eine Ursache (etwa Bilder) nur mit Beleg.
- „Fanden wir nicht“ (Foto, Kundenstimme, Mindestalter, Preis für Lernmaterial …) erst nach Volltextsuche auf allen verlinkten Seiten.
- Interne Links auf Soft-404 prüfen: 302 auf eine Fehlerseite mit Status 200 zählt als kaputt, auch wenn Crawler das nicht melden.
- Titel heißt Title-Tag, nicht H1. Klickzahlen an echten Link-Zielen zählen.
- WCAG 1.4.8 ist Stufe AAA: „angelehnt an“, nicht „Regel nach“.
- Zoom-Sperre: Chrome auf Android hält sie ein, Safari auf dem iPhone nicht.

## 5. Messungen, die eine deutsche IP brauchen

Die Cloud-Umgebung wird von Google gesperrt (403) oder hat keine EU-IP; Cookie-Banner wie Cookiebot starten geo-abhängig nicht. Ergebnisse von dort sind falsch: Eine Seite sah aus der Cloud „keine Daten“, sendete aber aus Deutschland Google-Analytics-Daten; eine andere sendete aus der Cloud, aus Deutschland nicht.

Deshalb nur über einen Browser auf dem Rechner des Prüfers mit deutscher IP (Claude in Chrome oder der Browser der Claude-App):

- **Dienste vor der Einwilligung:** Seite öffnen, 8 s warten, nicht auf den Banner klicken, dann `performance.getEntriesByType('resource')` und `document.cookie` auslesen und als JSON speichern. Daten an Dritte vor Zustimmung (auch cookielose Pings, Consent Mode v2 Advanced, YouTube- oder Kalender-iFrames) = dringend. Skript nur geladen, sendet nichts = ausbaufähig. Immer: „Nur ein Hinweis, keine Rechtsberatung.“
- **System aktuell:** aktuelle Version beim Hersteller abrufen (z. B. `api.wordpress.org/core/version-check/1.7/`).

Ist kein solcher Browser verfügbar, beide Punkte `nicht_pruefbar`, nicht schätzen.

## 6. Schreiben

- **Einordnungswort zuerst:** Jedes Prüfergebnis beginnt mit einem Wort, das es als gut oder schlecht einordnet: „Korrekt: …“, „Zu langsam: …“, „Lückenhaft: …“, „Teils zu klein: …“.
- **Grenzwert immer dazu**, auch bei grünen Werten: „Zu eng: Zeilenabstand 1,25 (ausreichend ab 1,4)“, „58 Zeichen (höchstens 60)“.
- **Mengen eindeutig:** „60 von 100 Titeln sind länger als 60 Zeichen“, nicht „60 Titel zu lang“.
- **Jeder genannte Mangel kostet Punkte**, auch wenn er nur in „Bedeutung“ oder „Kurz gesagt“ steht. Sonst den Satz streichen.
- **Fachbegriff in zweiter Reihe:** Laiensprache zuerst, darunter der Fachbegriff (Feld `fach`, setzt `datenblatt.py ergaenzen`): HTTP Security Headers, LCP, CLS, Meta-Description, Canonical, doppeltes id-Attribut. Ein Dienstleister muss sofort wissen, was gemeint ist.
- **DSGVO-Pflichten nicht ankreiden:** Wartet ein Widget zu Recht auf die Zustimmung, die Lösung nennen; Abzug nur für fehlenden Ersatz.
- **Preise:** nie pauschal empfehlen, Preise zu nennen (bei Agenturen und Einzelkalkulation unüblich). Nur werten, ob genannte Preise überall übereinstimmen, damit KI-Assistenten keine falschen wiedergeben.
- **Vorlagentexte** (Angebot, Empfehlungen) setzen nichts voraus, was nicht geprüft ist („falls vorhanden“).
- Keine Vermerke wie „Beispiel“, „Demo“, „erfunden“, `[ANNAHME]` im Bericht.

## 7. Gegenprüfung vor Versand

1. `python3 scripts/datenblatt.py pruefen <datei> --streng [--daten <ordner>]` ohne Fehler und ohne Warnungen. `--versand` blockiert auch bei Warnungen; eine Begründung hebt das nicht auf.
2. Satz für Satz gegen die Belege lesen, am besten durch eine zweite Person oder einen Agenten ohne Kenntnis des Entwurfs, der live nachprüft. Funde in `<kundenordner>/gegenpruefung-<datum>.md` mit Status.
3. Jeder dringende Befund und jede Aussage „falsch“ oder „nicht genannt“ am Tag vor dem Versand ein zweites Mal abfragen. Bestätigt er sich nicht: raus oder „schwankt“.
4. Ändert der Kunde zwischen Messung und Versand etwas, die betroffenen Punkte nachmessen (`belege/nachpruefung-<datum>/`) und den Bericht anpassen.

## Screenshot bei brisanten Befunden

Jeder Befund, der einen Sofort-Hinweis (`sofort`) auslöst, bekommt automatisch einen Screenshot als Beleg, ohne manuellen Schritt:

- **Befund in der Google-Suche** (z. B. fremde Seiten im Index): OpenSEO `scrape_page` mit der Google-Such-URL (`https://www.google.com/search?q=<Suche>&hl=de&gl=de`) und `screenshot: "viewport"`. Die Bilddatei aus dem Tool-Ergebnis nach `belege/` kopieren und auf die Trefferliste zuschneiden (Suchfeld sichtbar lassen).
- **Befund auf der Website selbst** (z. B. Schadcode, Formular per http, Datenleck): `scrape_page` der betroffenen Adresse mit `screenshot: "viewport"`, oder der deutsche Browser, wenn die Seite nur dort lädt.
- Rohbild unverändert daneben ablegen (`…-roh.jpg`). In `sofort.bild_text` Suche oder Adresse wörtlich, Land, Sprache, Gerät, Datum, Uhrzeit und Werkzeug nennen.
- `datenblatt.py pruefen` meldet einen Fehler, wenn `sofort` ohne `bild`/`bild_text` steht oder die Datei fehlt. Die Versand-Mail nennt den Screenshot als Anhang, `versand_mail.py` (falls vorhanden) listet ihn mit den PDFs.
- Das Bild belegt den Stand zum Zeitpunkt der Aufnahme. Ist der Befund am Versandtag verschwunden, Sofort-Hinweis und Bild streichen, nicht stehen lassen.

