# Ablauf eines Checks

Ein Check folgt dem Weg eines Kunden von der ersten Suche bis zum Abschluss: gefunden werden, überzeugen, abschließen. Jeder Kunde wird gleich geprüft, mit denselben Suchmustern, Schwellen und derselben Berichtsvorlage.

## Versprechen (Maßstab)

| Versprechen | Was der Ablauf dafür liefert |
| --- | --- |
| Prüfung nur von außen | Nur öffentlich abrufbare Daten. Kein Login, keine Search Console, kein Analytics |
| 360 Grad | 12 Bereiche aus Kundensicht (Katalog) |
| Einschätzung von gut bis dringend | Punkte 0 bis 100 je Bereich, Website-Wert, Gesamtwert |
| Was die KI über Sie sagt | 5 feste Fragen, 5 Dienste, mindestens 3 automatische Läufe mit Rohantworten |
| Konkrete nächste Schritte | Aufgabenliste, getrennt nach „selbst“ und „mit Hilfe“ |
| Bericht gehört dem Kunden | keine Weitergabe, Angebot nur auf Wunsch |

## Zeitplan und Aufwand

| Schritt | Aufwand |
| --- | --- |
| 0. Vorprüfung, Stammdaten, Datenblatt anlegen | 10 Min |
| 1. OpenSEO einrichten, Suchen Tag 1, KI-Lauf 1 starten | 15 Min Betreuung |
| 2. Website messen (Skripte), Screenshots ansehen, Tastatur, Ziel-Aktion durchspielen | 30 bis 45 Min |
| 3. Profil, Bewertungen, Einträge, Social Media | 30 Min |
| 4. KI-Läufe 2 und 3 (mindestens 2 Stunden Abstand), Auswertung | 30 Min |
| 5. Suchen Tag 2, Abgleich | 10 Min |
| 6. Individueller Teil, Datenblatt füllen, Bericht rendern | 60 Min |
| 7. Gegenprüfung, Korrektur | 30 bis 60 Min |

Ziel: rund 4 Stunden Arbeitszeit über zwei Kalendertage. Die ersten Checks dauern meist länger, vor allem Gegenprüfung und Korrektur; nach den ersten zehn Checks neu schätzen. Der Check ist kein Relaunch-Audit (dafür `website-audit`).

OpenSEO-Kosten (gemessen 03.12.2026): SERP Tiefe 20 rund 4 bis 5 Credits je Begriff, Karte rund 13, Google-Profil 7, Bewertungen gering, ein KI-Sofortlauf (5 Fragen × 5 Dienste) rund 380. Ein voller Check mit 3 KI-Läufen und Suchen an zwei Tagen: rund 1.200 Credits. Ab 2.000 Credits pro Auftrag vorher fragen.

## Schritte im Detail

### 0. Vorprüfung und Datenblatt

Siehe SKILL.md, Schritt 0. Dann Art der Website festlegen (Ziel-Aktion, Angebotsseiten, Standort), Branchenprofil wählen und `datenblatt.py neu` ausführen. KI-Fragen und Suchbegriffe einmal lesen: Sie gehen wörtlich an Google und die KI-Dienste.

### 1. OpenSEO einrichten, Suchen Tag 1, KI-Lauf 1

1. Projekt „Check <Kunde>“ anlegen (`create_project`, Domain des Kunden, Markt 2276, Sprache de). Standardmarkt anderer Projekte ist oft US/en: Ort und Sprache bei jeder Abfrage mitgeben.
2. `update_project_context`: Name mit Schreibvarianten, die zwei Mitbewerber aus den Standard-Suchen (nach Tag 1 nachtragen).
3. `save_ai_visibility_tracker` mit K1 bis K5 wörtlich aus dem Datenblatt, Dienste ChatGPT, Google KI-Übersicht, Google KI-Modus, Gemini, Perplexity. Danach sofort `set_ai_visibility_schedule` auf pausiert.
4. `estimate_ai_visibility_cost`, dann `run_ai_visibility_check` mit `maxCostUsd` aus der Schätzung.
5. `search_serp_locations` für den Ort, dann R1 bis R4 mit `get_serp_results` (Tiefe 20, 2276, de, mobile) und M1 mit `get_local_serp_results`. Rohdaten als `serp-<datum>.json`, `maps-<datum>.json`.
6. `get_business_profile`, `get_business_reviews` (und `search_local_businesses`, falls kein Profil gefunden).

### 2. Website messen

Zuerst das **System der Website** (CMS, Baukasten, Shop, Desktop-Editor), denn es steuert, welche Prüfpunkte gelten und welches Angebot möglich ist:

```bash
python3 scripts/system.py https://www.example.com --aus <kundenordner>/belege --datenblatt <kundenordner>/check-daten.json
```

Das Skript liest nur die öffentliche Startseite: Generator-Tag, typische Pfade (`/wp-content/`, `/typo3conf/`, `/typo3temp/`, `/_assets/<Prüfsumme>/`, `/media/jui/` …), Server-Kopfzeilen (`X-Powered-By`, `Link: api.w.org`, `X-Drupal-Cache` …) und Cookie-Namen (`fe_typo_user`, `wordpress_` …). „Sicher“ nur mit zwei unabhängigen Merkmalen, davon eins stark (bei Desktop-Editoren wie Freeway reicht das Generator-Tag, weil es das einzige Merkmal ist). Sonst steht `name: null` und „nicht sicher erkennbar“ im Bericht, mit `vermutung` nur intern. Rohbeleg: `belege/system-<datum>.json`.

Ist die Domain aus der Arbeitsumgebung gesperrt, nichts an der Umgebung ändern, sondern:

1. **Browser mit deutscher IP** (ohnehin für die Consent-Messung offen): Startseite öffnen, `python3 scripts/system.py --js` ausgeben und das Skript im Browser ausführen (etwa `javascript_tool`). Es holt Quelltext und Kopfzeilen derselben Adresse und liefert nur die Zeilen mit Merkmalen. Rückgabe unverändert als `belege/system-browser-<datum>.json` speichern, dann `system.py <url> --browser <datei> --aus … --datenblatt …`.
2. **OpenSEO** `scrape_page` mit `includeHtml: true` (gerenderter Quelltext, ohne Kopfzeilen): HTML speichern, dann `system.py <url> --html <datei> --quelle "OpenSEO scrape_page" …`.

Danach im Arbeitsordner mit installiertem `playwright` und `axe-core`:

```bash
node scripts/hauptseiten.mjs https://www.example.com <kundenordner>/belege/hauptseiten.json [--angebot wort1,wort2] # Seitenauswahl, Lesbarkeit, Gliederung
python3 scripts/eindruck_auswerten.py <kundenordner>/belege/hauptseiten.json            # Anteile und Punkte
node scripts/layout.mjs https://www.example.com <kundenordner>/belege/layout                    # 390 und 1440 px, seitliches Scrollen bei 320 px, Bildschärfe, erster Bildschirm
node scripts/messen.mjs kunde <kundenordner>/belege https://www.example.com https://www.example.com/angebot   # Handy/Computer, axe, Tastatur, tel/mailto, Bewegung
node scripts/fokus.mjs https://www.example.com <kundenordner>/belege/fokus.png 8                # Fokus sichtbar?
node scripts/ohne-banner.mjs https://www.example.com <kundenordner>/belege/handy-ohne-banner.png
node scripts/karten.mjs <kundenordner>/belege/karten.json https://www.example.com https://www.example.com/angebot   # Karten, Schein-Buttons, Logo-Hover
node scripts/navigation.mjs https://www.example.com <kundenordner>/belege/navigation.json   # Seiten ohne Weg über das Menü
python3 scripts/gliederung.py <kundenordner>/belege <kundenordner>/belege/gliederung.json      # alle Seiten aus belege/*sitemap*.xml (requests, bs4)
```

Dazu: OpenSEO `run_site_audit` (bis 100 Seiten), `get_audit_issues`, `get_audit_lighthouse`; W3C-Prüfer (vnu.jar oder validator.w3.org/nu, JSON speichern); Server-Header (`curl -sI`), `action` aller Formulare im Quelltext (http:// = K.-o.), robots.txt, Sitemap (vor `gliederung.py` als `belege/sitemap.xml` speichern, sonst misst das Skript keine Seite), `/wp-json/wp/v2/users` bei WordPress. Consent und Systemversion über den Browser mit deutscher IP (Belegregeln, Abschnitt 5). Screenshots selbst ansehen, Ziel-Aktion auf dem Handy bis vor dem Absenden durchspielen.

**Alter der Technik** (für die Einschätzung auf der Angebotsseite): Im Quelltext der Startseite eine Datei wählen, die die Seite heute noch lädt und die für die Gestaltung steht (Theme-Ordner wie `wp-content/themes/<name>/`, Pagebuilder, eine alte Bibliothek wie `jquery-1.12.4.min.js`). Dann über OpenSEO `scrape_page` die CDX-Schnittstelle des Internet Archive abrufen: `https://web.archive.org/cdx/search/cdx?url=<domain>/<pfad>&matchType=prefix&fl=timestamp&collapse=timestamp:6`. Die früheste Zeile ist die erste Kopie. Das ergibt eine Untergrenze („seit mindestens“), nie ein Baujahr. Ins Datenblatt als `alter` (`seit`, `was`, `quelle`), Rohantwort unter `belege/`. Meldet das Archiv „Temporarily Offline“, später einmal wiederholen; ohne Ergebnis bleibt `alter` leer und der Bericht nennt kein Alter.

`site-audit.mjs` aus dem Skill `website-audit` (liegt direkt in dessen Ordner) kann den Crawl ergänzen.

### 3. Profil, Bewertungen, Einträge, Social Media

Einträge gegen das Impressum, Verzeichnisse laut Branchenprofil plus allgemeine. Google-Treffer zu den Verzeichnissen auswerten, nach Inhaber- und Firmenname suchen. Jede Abweichung mit Screenshot oder gespeichertem HTML belegen.

Alles automatisch, ohne Login und ohne Handarbeit des Auftraggebers:

- Google-Profil: `get_business_profile`, `get_business_reviews` (Antworten des Inhabers wörtlich speichern).
- Social-Media-Profile: Links aus dem Quelltext der Startseite. Instagram über OpenSEO `scrape_page` mit `parser: "instagram-profile"` (Bio, Links, Beitragszahl, neueste Beiträge mit Datum; angepinnte Beiträge `is_pinned` beim neuesten Beitrag überspringen). TikTok über `parser: "tiktok-profile"`. YouTube über den RSS-Feed `https://www.youtube.com/feeds/videos.xml?channel_id=<id>` im Browser. Ergebnis als `belege/social-<datum>.json`.
- Was so nicht abrufbar ist (etwa Facebook- oder LinkedIn-Beiträge hinter Anmeldung), steht unter `nicht_geprueft`, nie als Bitte an den Auftraggeber.

### 4. KI-Läufe 2 und 3, Auswertung

Mit mindestens 2 Stunden Abstand. `get_ai_visibility_results` je Lauf, `export_ai_visibility_data` als JSON. Auswertung je Frage und Dienst mit Wortlaut aller Läufe (`ki/auswertung.json`), Zitate mit `observationId`.

### 5. Suchen Tag 2

R1 bis R4 und M1 wiederholen. Abweichungen mit beiden Werten und Datum ins Protokoll, nach dem schlechteren werten.

### 6. Datenblatt füllen, rendern

```bash
python3 scripts/datenblatt.py ergaenzen <kundenordner>/check-daten.json
python3 scripts/datenblatt.py pruefen  <kundenordner>/check-daten.json [--daten <ordner>]
node scripts/render-bericht.mjs        <kundenordner>/check-daten.json [--daten <ordner>]  # verweigert bei Fehlern
node scripts/render-bericht.mjs        <kundenordner>/check-daten.json [--daten <ordner>] --versand  # vor dem Versand, auch Warnungen blockieren
node scripts/render-bericht.mjs        <kundenordner>/check-daten.json [--daten <ordner>] --versand --kurz  # immer zusätzlich der Kurzbericht
```

Die Ausgabe nennt Gesamtwert, Website-Wert, Deckel, Empfehlung „Neue Website“ und die Werte je Bereich. Seitenzahl prüfen; bei „ACHTUNG“ Text kürzen. PDF und HTML selbst ansehen.

### 7. Gegenprüfung und Versand

Belegregeln, Abschnitt 7. Nur ein Bericht aus `render-bericht.mjs … --versand` geht raus.

## Was der Check bewusst nicht prüft

Steht im Bericht unter „Was wir nicht geprüft haben“ (Vorschlag in jedem Branchenprofil, `nicht_geprueft`):

- Zahlen aus Search Console oder Analytics
- Rankings über Zeit, vollständige Keyword-Recherche
- Backups und das Innere des Systems
- Rechtliche Prüfung von Impressum, Datenschutz und Cookie-Hinweis
- Werbeanzeigen
- alles, was am Prüftag nicht messbar war (Dienst nicht erreichbar, Profilfotos ohne Datum …)
