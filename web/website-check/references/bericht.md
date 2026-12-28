# Bericht: Aufbau, Gestaltung, Inhalt

Der Bericht entsteht vollständig aus dem Datenblatt (`check-daten.json`) mit `scripts/render-bericht.mjs`. Nichts wird im HTML nachbearbeitet und kein Bericht frei geschrieben. Je Bericht ändern sich nur Inhalte im Datenblatt, das Absender-Profil (Marke) und das Branchenprofil (Begriffe). Aufbau, Layout und Gestaltung ändern sich nur über eine Änderung am Skill, dann für alle künftigen Berichte.

## Lesen in drei Ebenen

Wer nur Seite 1 liest, kennt den Stand. Wer Seite 2 liest, weiß, was zu tun ist. Alles danach ist Tiefe. Jeder Bereich hat dieselben drei Ebenen: Kopf mit Wert und Kernsatz, Prüfpunkte mit Punkt und Punkten, darunter Bedeutung, Empfehlung und Vorher/Nachher. Belege stehen im Anhang, verlinkt aus jedem Bereich.

## Fester Aufbau, eine Seite je Thema

| Kapitel | Thema |
| --- | --- |
| 1. | Übersicht: Teilwerte Website und Online-Präsenz, daraus der Gesamtwert, 12 Bereiche nach Etappen, Legende |
| 2. | Ihre Aufgabenliste: drei wichtigste Aufgaben, Checkliste mit „Selbst“/„Mit Hilfe“ und Datum |
| 3. | Stärken und Chancen, Ihr Umfeld bei Google |
| 4. | Erster Eindruck der Website, mit Kasten „Unser Eindruck“ |
| 5. | Google-Suche · Ihre Seiten für Google |
| 6. | Google-Profil und Karte · Einträge im Netz |
| 7. | KI-Assistenten: Was die KI über Sie sagt |
| 8. | Bewertungen und Vertrauen · Social Media |
| 9. | Inhalt und Preise · Weg zum Abschluss |
| 10. | Barrierefreiheit |
| 11. | Technik und Sicherheit |
| 12. | Anschlussangebot (nur mit Absender-Profil, das ein Angebot hat; sonst rücken die folgenden Kapitel um eins vor) |
| 13. | So haben wir geprüft (Wertung, Verlässlichkeit, nicht geprüft, Gespräch) |
| 14. | Anhang: Belege je Prüfpunkt |
| 15. | Anhang: Abfrageprotokoll, Studien |

Läuft ein Kapitel über eine Seite, meldet `formular.py` „ACHTUNG: N Seiten statt M“. Dann Text kürzen, nicht die Gestaltung ändern. Am engsten ist Kapitel 5 mit 13 Prüfkriterien: Ergebnisse dort einzeilig halten (etwa 85 Zeichen), „Was das für Sie bedeutet“ und Empfehlung kurz.

## Langbericht und Kurzbericht

Jeder Check wird als Lang- und als Kurzbericht ausgeliefert, beide aus demselben Datenblatt.

- Langbericht: alle Kapitel mit Prüfpunkt-Tabellen, Methode („So haben wir geprüft“), Belegen und Abfrageprotokoll.
- Kurzbericht (`--kurz`, Datei `…-kurz.pdf`): Übersicht, Aufgabenliste, „Ihre Website kurz gefasst“ und „Ihre Online-Präsenz kurz gefasst“ (je Bereich ein gleich gebauter Kasten mit Wert, Stufe, Bedeutung und Empfehlung), dann die Angebotsseite. Mit Angebot 5 Seiten, neutral 4. Methode, Belege und Protokoll fehlen; beide Kurzfassungsseiten verweisen auf den ausführlichen Bericht.

## Seite 1 und Weg zum Angebot

- Seite 1 zeigt zwei Teilwerte nebeneinander, „Teilwert 1 · Ihre Website“ (alles, was auf der Website selbst änderbar ist) und „Teilwert 2 · Ihre Online-Präsenz“ (Google-Suche, Google-Profil, Bewertungen, KI, Einträge, Social Media), dann einen Pfeil und den Gesamtwert auf eigener weißer Fläche („Ergibt Ihren Gesamtwert“). So ist erkennbar, dass der Gesamtwert aus beiden Teilen entsteht und kein dritter Bereich ist. Die Erklärung gehört nicht nur ins Methodenkapitel.
- Hat der Absender ein Angebot, endet die Übersicht mit einem dunklen Kasten (`angebot.kurz`): ein Satz, dass wir auf Wunsch ein Angebot erstellen (Umsetzung der Aufgaben oder neue Website), rechts Name, Telefon und E-Mail (E-Mail öffnet eine vorbereitete Nachricht an `absender.email_angebot`, sonst `absender.email`). Keine Entscheidungswege, keine Preise, keine Knöpfe mit Sprung innerhalb des PDFs als Hauptweg.
- Auch der Kasten unter der Aufgabenliste (`angebot.hinweis_aufgaben`) nennt den Kontakt direkt.
- Die Angebotsseite steht vor „So haben wir geprüft“. Sie bleibt schlicht: Einleitung, ein bis zwei Absätze (`angebot.absaetze`), Kontaktkasten (`cta_titel`, `cta_text`). Keine Wege-Karten, kein Vergleich, keine Zeitangaben zum Gespräch und keine Selbstverständlichkeiten (etwa dass der Bericht dem Kunden gehört). Optional schließt ein Satz zur Weiterempfehlung die Seite ab (`angebot.weiterempfehlung`), mit Abstand nach oben und auf Wunsch mit Link zur Seite des Checks (`weiterempfehlung_link`, Linktext `weiterempfehlung_link_text`, sonst die Adresse ohne https://).
- **Nur Online-Präsenz:** Mit `umfang: "online"` im Datenblatt entsteht ein Bericht ohne Website-Teil: nur die Bereiche außerhalb der Website, ein Wert „Ihre Online-Präsenz“ auf Seite 1, keine Einschätzung Reparieren/Neu, Angebotstexte aus `angebot.online`. Aufgaben und Stärken nur aus diesen Bereichen.
- **System und Angebot:** Je nach Einstufung des Systems (`angebot.systeme`, Feld `system`) nehmen Angebotskasten, Aufgaben-Hinweis und Angebotsseite die Texte aus `angebot.mit_zugang` (Reparieren nur mit Repository oder Rohdateien) oder `angebot.nicht_betreut` (wir setzen nicht selbst um, sondern begleiten den bisherigen Dienstleister oder ziehen auf Wunsch um). Platzhalter `{system}` (erkanntes System, sonst „einem System, das von außen nicht sicher erkennbar ist“; Text so bauen, dass beides passt, etwa „läuft mit {system}“) und `{systeme}` (`angebot.systeme_name`, sonst die Liste).
- Seite 1 hat drei klar getrennte Segmente: Kopf mit Werten, Tabelle mit Fußnoten (Skala, Website-Bereiche, „vorläufig“, „Unterbrochen“), Angebotskasten. Kein Inhaltsverzeichnis auf Seite 1: Die Bereichsnamen in der Tabelle springen zum Kapitel, das PDF hat Lesezeichen.

## Bereichsseiten

- Oben eine freie Urteilszeile (Wert, Stufe, Kernsatz), darunter zwei getrennte Karten „Was das für Sie bedeutet“ und „Unsere Empfehlung“.
- Danach direkt die Prüfpunkt-Tabelle, ohne eigene Überschrift. Der Verweis auf die Belege steht klein als Fußnote unter der Tabelle.
- Im Technik-Kapitel steht unter der Tabelle eine Zeile „System Ihrer Website“: Name, Version (falls öffentlich), Art mit Fachbegriff (etwa „Content-Management-System (CMS)“) und die zwei wichtigsten Merkmale, ohne Punkte.

## Fundstellen

Betrifft ein Befund eine konkrete Stelle (kaputter Button, Fehlerseite, Seite ohne Überschrift), stehen die Links im Feld `links` des Prüfpunkts (`[{"url": …, "text": "Preisseite"}]`). Der Bericht zeigt sie klein und klickbar unter dem Ergebnis, ohne `https://www.`. Zuerst die Seite, auf der der Fehler sitzt, dann die Ziele. Bei Blockern Pflicht (Validator warnt).

## Absender als Schalter

Ein Datenblatt, mehrere Absender. `absender_profil` im Datenblatt wählt `absender/<id>.json`, gesucht zuerst im Daten-Ordner des Absenders (`--daten <ordner>` oder `WEBSITE_CHECK_DATEN`), dann im Skill. Der Skill enthält keine Marke:

- `neutral` (im Skill): Wortmarke statt Logo, neutrale Farben und Systemschrift, keine Angebotsseite.
- `vorlage.json` (im Skill): leeres Schema für einen Absender mit Marke. In den Daten-Ordner kopieren und füllen: `absender` (Firma, Team, Name, E-Mail, Telefon, Adresse, Web), `logo`, `stil.farben` (nur `primary`, `secondary`, `bg-body`, `text-muted`, `border`), `stil.schriften` (Familie, Gewicht, woff2-Datei), `stil.schrift_titel`, `stil.schrift_text`, `meta` (Programmzeile, Weitergabe-Satz, Prüfer) und `angebot` (Angebotsseite, dazu `systeme`: Einstufung nach Zugänglichkeit `{betreut, mit_zugang, nicht, sonst, unbekannt}` mit System-ids oder Arten, `systeme_name` für den Text und die Ersatztexte `mit_zugang` und `nicht_betreut`). Pfade gelten relativ zur Profildatei. Telefon und E-Mail können in `<id>.local.json` daneben stehen.

Mehr lässt sich nicht branden: kein eigenes CSS, keine anderen Kapitel, keine anderen Texte außerhalb von `meta` und `angebot`. Texte der Angebotsseite nur mit dem Absender abstimmen.

Branchenbegriffe auf Seite 1 und in den Texten („Ort und Angebot“, „Ihr Betrieb“, „Anfragen“) kommen aus `profile/<branche>.json` → `meta`. Das Datenblatt hat Vorrang.

## Gestaltung (Grundsatz: Gleiches wird gleich dargestellt)

- Drastisch reduziert, nicht bunt. Farbe: dunkler Text, Akzentfarbe nur für Nummern und Links, Ampelfarben nur für Bewertungen.
- Ein Status-Baustein für jede Bewertung und jeden Status (Stufe, KI-Antwort, Eintrag): farbiger Punkt plus Wort. Prüfpunkte nur mit dem Punkt. Keine Chips, Balken oder Badges als Schmuck.
- **Nie farbige Randstreifen** (border-left, border-top, border-bottom, auch nicht als Pseudo-Element), in keinem Layout. Erlaubt: feine graue Trennlinien in Tabellen, Kopf- und Fußzeile. Akzente über Flächen, Symbole, Zahlen.
- Eine helle Fläche für Hervorgehobenes (drei Aufgaben, Vorher/Nachher, Zitate). Eine dunkle Fläche nur für Gesprächs- und Angebotshinweise.
- Gliederung klassisch ohne führende Null: Kapitel 4., Abschnitte 4.1, 4.2. Keine zweite Nummerierung, keine Symbole vor Überschriften. Prüfkriterien-Gruppen als echte Zwischenüberschriften.
- Symbole und Punkte vor Text sitzen mittig auf der ersten Textzeile, auch bei Umbruch (`align-items: flex-start` und `margin-top: calc((1lh - Symbolhöhe) / 2)`).
- Keine doppelten Themen-Kapitel.
- Schriften: ohne Marke Systemschrift (Inter, falls installiert), mit Marke die Schriften aus dem Absender-Profil. Grundwerte in `bericht-stil.css`.

## PDF

Interaktiv: Bereichsnamen und Aufgaben springen zum Kapitel, Logo und „Zum Inhalt“ in jeder Fußzeile zurück zu Seite 1, Lesezeichen je Kapitel, ausfüllbare Kästchen und Datumsfelder (`formular.py`, braucht pymupdf).

## Inhalt: standardisiert, aber individuell

Standardisiert sind Prüfpunkte, Suchbegriffe, KI-Fragen, Schwellen, Skala und Aufbau. Pflicht in jedem Bericht, individuell für den Kunden:

1. **Was schon gut läuft:** mindestens drei echte Stärken, jede mit Beleg. Kein Lob ohne Messung.
2. **Ihre Chancen:** mindestens zwei Beobachtungen, die nicht aus der Checkliste kommen (Revier, Alleinstellung, wiederkehrendes Lob in Bewertungen, Lücken zwischen Können und Website).
3. **Ihr Umfeld bei Google:** wer bei den Standard-Suchen vorn steht und was von außen sichtbar anders ist. Keine Wertung der Mitbewerber.
4. **Vorher/Nachher:** in mindestens drei Bereichen ein konkreter Vorschlag mit dem echten Text des Kunden (`vorschlag.vorher`/`nachher`).
5. **Empfehlungen in der Sprache des Kunden:** mit seinen Angeboten, seinem Ort, seinen Zahlen. Eine Empfehlung, die in jeden Bericht passt, ist zu allgemein.

Nichts vorgeben, was der Kunde entscheidet: Wer eine Aufgabe umsetzt, kreuzt er selbst an.

## Die drei wichtigsten Aufgaben

1. Kandidaten: alle dringenden, dann ausbaufähigen Prüfpunkte.
2. Nach Wirkung auf die Zielaktion vor Aufwand: unterbrochene Wege zur Buchung oder Anfrage (Blocker) und falsche Kontaktdaten zuerst, dann fehlende Auffindbarkeit, dann schwer auffindbare Preise, Termine oder Voraussetzungen, dann Vertrauen, dann Pflege. Formale Mängel (etwa Gliederung) nur, wenn sie eine dieser Aufgaben erschweren.
3. Mehrere Aufgaben aus demselben Bereich sind erlaubt, wenn sie die größte Wirkung haben.
4. Als Handlung, die der Kunde versteht: „Telefonnummer bei Das Örtliche auf 0251 … ändern“, nicht „NAP-Konsistenz herstellen“.
5. `wer`: `selbst` oder `hilfe`. Die `hilfe`-Aufgaben erscheinen auf der Angebotsseite.

## Sprache

Deutsche Kundentexte nach dem Skill `copy-rules`: Wirkung für den Kunden zuerst, kein Fachwort ohne Erklärung, nicht schlechtreden, nicht loben ohne Beleg, keine Superlative. Strenger als dort: keine Gedankenstriche, wörtliche Zitate bleiben unverändert. Siehe auch `belegregeln.md`, Abschnitt 6.

## Versand

- Per E-Mail an die Adresse aus der Anfrage, als PDF. Kein Versand an Dritte, kein Absender- oder Partnerbezug im Dateinamen.
- Der Bericht gehört dem Kunden. Ein Angebot gibt es nur auf Wunsch; die Angebotsseite ist zurückhaltend und als freiwillig gekennzeichnet.
- Gespräch auf Wunsch: Gesamtbild, drei Aufgaben, KI-Antworten gemeinsam ansehen, was der Kunde selbst macht und wo Hilfe sinnvoll ist, Angebot nur auf Nachfrage. Im Bericht keine Dauer und kein „kostenlos“ nennen.
