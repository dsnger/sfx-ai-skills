# Datenblatt `check-daten.json`

Einzige Quelle für den Bericht. Angelegt mit `scripts/datenblatt.py neu`, gefüllt während der Prüfung, geprüft mit `datenblatt.py pruefen`, gerendert mit `render-bericht.mjs`. Vollständiges Beispiel: `vorlagen/beispiel-malerbetrieb.json` (fiktiver Betrieb, neutraler Absender).

## Kopf

| Feld | Inhalt |
| --- | --- |
| `absender_profil` | `neutral` oder eigenes Profil aus `<daten-ordner>/absender/` (Schema: `absender/vorlage.json`) |
| `branchenprofil` | `allgemein` oder eigenes Profil aus `<daten-ordner>/profile/` |
| `meta.name` | Name des Kunden, wie er sich selbst nennt |
| `meta.website`, `meta.ort` | Startseite, Ort wie Kunden ihn suchen |
| `meta.angebote` | 2 bis 4 Hauptangebote laut Website |
| `meta.ziel_aktion` | buchen, kaufen, anfragen, anrufen |
| `meta.datum_check`, `meta.datum_bericht`, `meta.pruefer` | „04. und 05.12.2026“ bei zwei Messtagen |
| `meta.label_angebot`, `ihr_betrieb`, `zu_ihrem`, `phase_abschluss`, `weitergabe`, `programm`, `gespraech` | optional, sonst aus Branchen- und Absender-Profil |
| `meta.absender` | optional, überschreibt Felder des Absender-Profils |

## Individueller Teil

| Feld | Inhalt |
| --- | --- |
| `gesamtbild` | 2 bis 3 Sätze für Seite 1: was gut läuft, was zuerst zu tun ist |
| `sofort` | Optional, nur bei akutem Sicherheitsbefund (z. B. fremde Inhalte im Google-Index, Schadcode): `{"titel": …, "text": …}`. Erscheint auf Seite 1 über dem Gesamtbild als rot getönte Fläche, Titel fett vor dem Text, in Lang- und Kurzbericht. Befund und Sofort-Schritte in 2 bis 3 Sätzen, Ursache nur nennen, wenn belegt. |
| `sofort.bild` | Pflicht, sobald `sofort` gesetzt ist: Screenshot als Beleg, Pfad relativ zum Datenblatt (z. B. `belege/sofort-2026-12-14.jpg`). Erzeugt eine eigene Seite „Beleg zum Sofort-Hinweis“ direkt nach der Aufgabenliste (Seite 3 in Lang- und Kurzbericht, Seitenzahl +1; die Aufgabenliste bleibt Seite 2); der Hinweis auf Seite 1 verlinkt darauf. Das Bild geht auch als Anlage mit der Versand-Mail. |
| `sofort.bild_text` | Bildunterschrift: was zu sehen ist, Suche oder Adresse wörtlich, Land, Sprache, Gerät, Datum und Uhrzeit, Werkzeug. |
| `sofort.selbst_pruefen` | Optional: ein bis zwei Sätze, wie der Kunde den Befund selbst nachprüft (z. B. Google-Suche wörtlich). |
| `staerken` | mindestens 3 Sätze, jeder mit Messwert |
| `chancen` | mindestens 2 × `{titel, text}` |
| `umfeld` | wer bei den Standard-Suchen vorn steht |
| `aufgaben` | `{top, titel, warum, wer: selbst|hilfe, bereich}`; genau 3 mit `top: true`, `warum` nur dort nötig |
| `eindruck` | `{text, punkte[], forschung[{befund, studie}]}`, ohne Punkte |
| `modernisierung` | Wenn die Empfehlung „Neue Website“ greift: `reparieren`, `umziehen`, `neu` (je ein belegter Satz, was dieser Weg für genau diese Website bedeutet) und `fazit` (Einschätzung mit Grund). Optional und nur zur internen Einschätzung: Der Bericht zeigt den Vergleich nicht |
| `neue_website_gruende` | Optional, intern: 3 bis 5 belegte Gründe |
| `alter` | Optional: `{seit: "JJJJ-MM", was, quelle}`, erste Archivkopie einer Datei, die die Seite heute noch lädt (etwa der Ordner des Themes). Untergrenze, im Text immer „seit mindestens“. Ab 5 Jahren greift die Regel „Neue Website“, und die Einschätzung muss das Jahr nennen (sonst blockiert `--versand`). Das Alter ist nie das Hauptargument: Die Einschätzung folgt der Logik des Checks, nennt zuerst die gemessenen Mängel und dann das Alter als Zusatz („Hinzu kommt: … seit mindestens …“), mit der Folge für diese Website (Nachbessern aufwendiger als Neuaufbau). Nicht messbar = Feld weglassen |
| `system` | Pflicht, von `scripts/system.py --datenblatt` geschrieben: `{name, beschreibung, id, art: cms|baukasten|shop|framework|editor, version, sicher, vermutung, merkmale[], zusatz[], technik[], beleg, datum}`. `name` nur, wenn `sicher`; sonst `null` und der Bericht schreibt „nicht sicher erkennbar“. Erscheint als Fakt im Technik-Kapitel, ohne Punkte. Steuert das Angebot (siehe `angebot.systeme` im Absender) |
| `umfang` | optional: `voll` (Standard) oder `online`. `online` = Bericht nur über die Online-Präsenz (Google, Profil, Einträge, KI, Bewertungen, Social Media): Website-Bereiche dürfen nicht im Datenblatt stehen, `einschaetzung` und `system` entfallen. Seite 1 zeigt nur den Wert „Ihre Online-Präsenz“, der Kurzbericht nur die Online-Seite, die Angebotstexte kommen aus `angebot.online` im Absender. Programmzeile über `meta.programm` (z. B. „Online-Präsenz-Check“) |
| `einschaetzung` | Pflicht, sobald der Absender eine Angebotsseite hat: `{weg: reparieren|umziehen|neu, text}`. `text` ist ein belegter Satz, warum dieser Weg für genau diese Website naheliegt (Messwerte nennen). Die Angebotsseite zeigt ihn als „Unsere Einschätzung für Ihre Website“. Greift die Regel „Neue Website“, ist `weg` umziehen oder neu, sonst reparieren; wer abweicht, begründet es in `grund_abweichung`, sonst blockiert `--versand`. Stuft der Absender das System als `nicht` ein (`angebot.systeme`, auch über `sonst` oder `unbekannt`), ist jeder Weg zulässig, der Satz nennt das System, und die Angebotstexte kommen aus `angebot.nicht_betreut` |

## Bereiche

`bereiche[]` mit `id` (siehe Katalog), `name`, `phase` (`einstieg`, `finden`, `ueberzeugen`, `buchen`), `kurz` (Kernsatz für Seite 1), `bedeutung`, `empfehlung`, optional `vorschlag {vorher, nachher}` und `pruefpunkte[]`.

Prüfpunkt:

| Feld | Inhalt |
| --- | --- |
| `name` | Laienname aus dem Katalog |
| `stufe` | `gut`, `ausbaufaehig`, `dringend`, `nicht_pruefbar`, `entfaellt` |
| `punkte` | optional 0 bis 2 in halben Schritten; überschreibt die Stufe |
| `ergebnis` | beginnt mit Einordnungswort, enthält Messwert und Grenzwert |
| `beleg` | Quelle und Datum in Worten („Crawl von 100 Seiten, 04.12.2026“), keine Pfade |
| `detail` | optional, erscheint im Anhang |
| `fach` | Fachbegriff, setzt `datenblatt.py ergaenzen` |
| `ko`, `h` | K.-o.-Punkt, Hygienepunkt (aus der Vorlage) |
| `thema` | optional, gruppiert Prüfpunkte unter Zwischenüberschriften |

Prüfpunkte, die nicht gemessen wurden, weglassen und unter `nicht_geprueft` nennen, oder als `nicht_pruefbar` mit Grund. Prüfpunkte, die nicht zur Website passen: `entfaellt` mit Grund. Weitere Prüfpunkte sind erlaubt, wenn sie belegbar sind (etwa „Doppelte Inhalte“).

## KI

`ki {datum, laeufe, dienste[], fragen[{nr, frage, ergebnisse{Dienst: Wert}}], zitate[{id, dienst, frage, text, kommentar}], mitbewerber[], fazit, hinweis}`.

Werte: `genannt`, `richtig`, `teilweise`, `nicht_genannt`, `unbekannt` (weiß es nicht), `fehler` (falsch), `schwankend`. Ein Dienst, der am Prüftag nicht erreichbar war, wird aus `dienste` genommen und in `hinweis` und `nicht_geprueft` erwähnt.

## Einträge, Protokoll

- `eintraege[{verzeichnis, status: referenz|identisch|abweichend|fehlt, hinweis}]`; die erste Zeile ist das Impressum als Referenz.
- `protokoll[{id, art, abfrage, einstellung, werkzeug, zeit, ergebnis, datei}]`. `datei` wird nicht gedruckt, ist aber Pflicht für die Gegenprüfung. Ungenutzte Zeilen löschen.
- `nicht_geprueft[]`, `quellen_eindruck[]`.

## Ordner je Kunde

```
<kundenordner>/
  check-daten.json
  belege/            Rohdaten: Audit, Header, axe, W3C, Consent, Bewertungen, Screenshots
  ki/                lauf1.json … lauf<n>.json, auswertung, zitate
  serp-<datum>.json  maps-<datum>.json
  gegenpruefung-<datum>.md
  webseiten-check-<domain>.html / .pdf
```

Kundenordner liegen nie im Skill-Repo.
