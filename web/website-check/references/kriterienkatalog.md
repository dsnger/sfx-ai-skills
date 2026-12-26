# Kriterienkatalog 360°

Der Katalog gilt für jede Branche. Was branchenabhängig ist, steht im Branchenprofil (`profile/<branche>.json`); im Katalog steht dann „laut Profil“.

## Grundregeln

1. **Nur Belegbares zählt.** Jeder Prüfpunkt hat eine Messung und feste Schwellen. Jedes Ergebnis lässt sich mit Screenshot, Messwert, Rohdaten oder Quelltext-Stelle nachweisen.
2. **Geschmack bekommt keine Punkte.** Ob eine Seite „altbacken“ wirkt, steht im Kasten „Unser Eindruck“. Er ist als Einschätzung gekennzeichnet und zählt nicht mit.
3. **Selbstverständliches gibt keine Pluspunkte.** HTTPS, Impressum, Datenschutz und intakte Links (Hygienepunkte, `"h": true`) ziehen nur ab, wenn sie fehlen.
4. **Was nicht passt, entfällt.** Ein Prüfpunkt, der für diese Art von Website keinen Sinn ergibt, steht als `entfaellt` im Bericht und zählt weder für noch gegen sie.
5. **Was negativ ist, ist nicht grün.** Jeder genannte Mangel kostet Punkte, notfalls einen halben (`"punkte": 1.5`). Die Stufe folgt immer den Punkten.

## Vor dem Check: Art der Website festlegen

| Angabe | Mögliche Werte | Was davon abhängt |
| --- | --- | --- |
| Ziel-Aktion | buchen, kaufen, anfragen (Formular), anrufen, Termin vereinbaren | Bereich „Weg zum Abschluss“, Buttons, Durchspielen auf dem Handy |
| Angebotsseiten | Leistungs-, Produkt- oder Buchungsseiten | Seitentitel, Preise, Inhalt, Haupt-Button |
| Standort | Kunden kommen vor Ort, Anbieter kommt zum Kunden, nur online | Google-Profil und Karte, lokale Suchen, Adresse in Einträgen |

Geprüft werden die Startseite (zählt doppelt) und bis zu 12 Hauptseiten aus Hauptmenü und Angebot, davon 1 bis 3 buchbare Detailseiten (`scripts/hauptseiten.mjs`). Ohne Rechtstexte, Blog, Archive, Einzeltermine. Immer auf dem Handy (390 px) und am Computer (1440 px), nachdem im Cookie-Hinweis „Ablehnen“ gewählt wurde.

## Bereiche und Gewichte

Die sechs Website-Bereiche (W) tragen zusammen 50 %. Entfällt ein ganzer Bereich, verteilt sich sein Gewicht anteilig auf die übrigen derselben Seite (Website oder Online-Präsenz). Die Gewichte stehen in `scripts/render-bericht.mjs` (`GEWICHTE`, `WEBSITE`).

| id | Bereich | Etappe | Gewicht |
| --- | --- | --- | --- |
| `eindruck` | Erster Eindruck der Website (W) | Erster Blick | 10 |
| `google` | Google-Suche | Gefunden werden | 10 |
| `onpage` | Ihre Seiten für Google (W) | Gefunden werden | 10 |
| `profil` | Google-Profil und Karte | Gefunden werden | 10 |
| `eintraege` | Einträge im Netz | Gefunden werden | 5 |
| `ki` | KI-Assistenten | Gefunden werden | 10 |
| `bewertungen` | Bewertungen und Vertrauen | Überzeugen | 10 |
| `social` | Social Media | Überzeugen | 5 |
| `inhalt` | Inhalt und Preise (W) | Überzeugen | 5 |
| `abschluss` | Weg zur Buchung / Anfrage / zum Kauf (W) | Abschließen | 10 |
| `barriere` | Barrierefreiheit (W) | Abschließen | 5 |
| `technik` | Technik und Sicherheit (W) | Abschließen | 10 |

## Wertung

- **Prüfpunkt:** gut 2, ausbaufähig 1, dringend 0. Halbe Punkte für anteilige Befunde (`punkte`: 0 bis 2 in 0,5er-Schritten); die Stufe folgt den Punkten (2 gut, 1 bis 1,5 ausbaufähig, 0 bis 0,5 dringend).
- **Hygienepunkt (H):** erfüllt zählt er nicht mit, fehlt er, zählt er mit 0 oder 1. Der Bereich nimmt den kleineren Wert aus „mit“ und „ohne“ offene Hygienepunkte: Ein neu gefundener Mangel senkt den Wert oder lässt ihn gleich, er hebt ihn nie.
- **Bereich (0 bis 100):** Anteil der erreichten an den möglichen Punkten. Ab 75 gut, ab 45 ausbaufähig, darunter dringend. `entfaellt` und `nicht_pruefbar` zählen nicht.
- **Kein „gut“ mit dringendem Befund:** Enthält ein Bereich einen dringenden Prüfpunkt, steht er auf höchstens 74. So passt die Legende („passt, nur pflegen“) zur Aufgabenliste.
- **K.-o.-Punkt (⛔, `"ko": true`):** ist er dringend, steht der Bereich auf höchstens 44.
- **Blocker (`"blocker": true`):** Eine Kundenaufgabe scheitert nachweislich auf einem Hauptweg, etwa „Kurs buchen“ führt auf eine Fehlerseite. Nur bei dringend, mit `aufgabe` (welche Aufgabe scheitert) und `betroffen` (welche Seiten oder Angebote, wie viele). Der Bereich steht dann auf höchstens 44, der Befund erscheint auf Seite 1 als „Unterbrochen“. Erschwert statt gescheitert = normaler Prüfpunkt ohne Blocker. Den Befund dort werten, wo die Aufgabe scheitert (Weg zum Abschluss), und denselben Defekt nicht zusätzlich unter Technik abziehen.
- **Abdeckung:** Jeder Prüfpunkt der Vorlage steht im Datenblatt, als geprüft, `nicht_pruefbar` (von außen nicht messbar oder nicht durchgeführt) oder `entfaellt` (passt nicht zur Website). Ist ein Kernpunkt (`"kern": true`, etwa der Durchlauf auf dem Handy) nicht geprüft oder zählen weniger als 2 Prüfpunkte, steht der Bereich als „vorläufig“ im Bericht, offene Kernpunkte zusätzlich auf Seite 1. Ein unbekannter Systemstand ist `nicht_pruefbar`.
- **Google-Platzierungen (Rangregel):** je Suche der schlechtere von zwei Messtagen. Top 5 = 2, Platz 6 bis 10 = 1, darunter 0. Der Prüfpunkt bekommt den Mittelwert, auf halbe Punkte gerundet (`"plaetze": [10, 6, 4]` ergibt 1,5). Gleiche Rangklassen ergeben immer dieselben Punkte.
- **KI:** Offene Fragen (ohne Namen) zeigen, ob die KI den Betrieb empfiehlt. Fragen mit Namen zeigen, ob sie richtig über ihn spricht. Der Bericht weist beide Quoten getrennt aus (`"art": "offen" | "name"` je Frage).
- **Website-Wert (Teilwert 1):** gewichteter Mittelwert der sechs W-Bereiche, also alles, was auf der Website selbst einstellbar ist.
- **Online-Präsenz (Teilwert 2):** gewichteter Mittelwert der übrigen sechs Bereiche (Google-Suche, Google-Profil und Karte, Einträge, KI-Assistenten, Bewertungen, Social Media).
- **Gesamtwert:** je zur Hälfte Website-Wert und Online-Präsenz. Steht ein Bereich auf „dringend“, höchstens 74 (Deckel).
- **Empfehlung „Neue Website“:** Website-Wert unter 60, oder „Erster Eindruck“ und „Weg zum Abschluss“ beide unter 75, oder die Technik ist nachweislich mindestens 5 Jahre alt (Feld `alter`). Die 5 Jahre sind eine Branchen-Faustregel (Relaunch-Takt meist 3 bis 5 Jahre, ausgewertete Kundenseiten im Schnitt gut 6 Jahre zwischen zwei Neugestaltungen), keine Studie; das Alter selbst kostet deshalb keine Punkte. Die Regel gibt die Richtung der Einschätzung auf der Angebotsseite vor (Feld `einschaetzung`): ein kompakter Kasten mit dem naheliegenden Weg (Reparieren, Umziehen oder Neu bauen) und einem belegten Satz. Den ausführlichen Vergleich (Feld `modernisierung`) zeigt der Bericht nicht. Was sofort Kunden kostet (etwa ein Blocker), steht in der Aufgabenliste oben.
- **Angebot nach System:** Der Absender ordnet Systeme nach Zugänglichkeit ein (`angebot.systeme`, je System-id oder Art): `betreut` (Reparieren möglich, etwa einfache CMS und Baukästen), `mit_zugang` (Reparieren nur mit Repository oder Rohdateien, etwa Build-Frameworks und Desktop-Editoren; Texte aus `angebot.mit_zugang`), `nicht` (wir setzen im System nicht selbst um: Texte aus `angebot.nicht_betreut`, etwa Beratung und Kontrolle der Arbeit des bisherigen Dienstleisters, Umzug nur als Möglichkeit; jeder Weg der Einschätzung ist dann zulässig, Titel über `nicht_betreut.einschaetzung_titel`). `sonst` gilt für alle übrigen Systeme, `unbekannt` für nicht sicher erkannte. Ohne `angebot.systeme` gilt keine Einschränkung.
- **Unser Eindruck:** Kasten im Kapitel „Erster Eindruck“, ohne Punkte. Jeder Satz darin braucht eine klare Wertung mit Grund; ein Satz ohne Wertung (etwa „großer Cookie-Hinweis, rechtlich üblich“) fällt weg.

Die Schwellen 75 und 45, die Gewichte und die Probe-Schwellen (P) prüfen wir nach den ersten zehn Checks.

## Anteilsregel für Website-Messungen

Gilt, wo ein Mangel auf einem Teil der Hauptseiten oder Absätze auftritt (Lesbarkeit, Gliederung, Kontrast, Kurzbeschreibungen …). Die Startseite zählt doppelt.

| Anteil betroffen | Punkte |
| --- | --- |
| 0 % | 2 (gut) |
| unter 25 % | 1,5 |
| ab 25 % oder die Startseite betroffen | 1 |
| ab 50 % | 0,5 |
| ab 75 % | 0 |

`scripts/eindruck_auswerten.py` rechnet das für Lesbarkeit und Gliederung aus der Messung von `hauptseiten.mjs`.

## Erster Eindruck (W)

Punkte nur für Messbares. Messung: `scripts/layout.mjs` und `scripts/hauptseiten.mjs` bei 390 und 1440 px, seitliches Scrollen zusätzlich bei 320 px (`layout.mjs`). Im Beleg nur Breiten nennen, die gemessen wurden.

| Prüfpunkt | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- |
| Darstellung auf allen Bildschirmen | nichts abgeschnitten, keine Überlappung, kein seitliches Scrollen | Überlappung oder Umbruch, alles erreichbar | Menü oder Inhalt bei einer Breite abgeschnitten |
| Lesbarkeit des Fließtexts (angelehnt an WCAG 2.2, 1.4.8, Stufe AAA) | Zeilenabstand ≥ 1,5, ≤ 80 Zeichen je Zeile, kein Blocksatz, Text ≥ 12 px | Anteilsregel | eine Regel im überwiegenden Teil des Fließtexts verfehlt |
| Bildschärfe | kein Bild mehr als 1,25-fach vergrößert | einzelne Bilder vergrößert | Titelbild im ersten Bildschirm vergrößert |
| Absender sofort erkennbar | Logo oder Name in der Kopfzeile, Computer und Handy | nur auf einem Gerät oder nur im wechselnden Bild | nirgends im ersten Bildschirm |
| Angebot im ersten Bildschirm | Überschrift nennt das Angebot | Angebot nur nebenbei erwähnt | kein Hinweis |
| Nächster Schritt im ersten Bildschirm (Handy) | Button zu Angebot, Termin oder Ziel-Aktion | nur Telefon- oder Textlink | kein Weg |
| Gliederung langer Texte | kein Abschnitt über 500 Wörter ohne Zwischenüberschrift | Anteilsregel (Seiten mit solchem Abschnitt) | Anteilsregel ab 50 % |

Zeilenabstand ist schriftabhängig: Abzug erst unter 1,4 (empfohlen 1,5). Großtexte ab 24 px zählen nicht. Nicht zu streng werten: Gliederung und einheitliche Textauszeichnung sind Hinweise, keine K.-o.-Punkte.

**Forschung ohne Punkte** steht im Kasten „Unser Eindruck“ unter „Gemessen und eingeordnet“ (`eindruck.forschung`: `befund` mit gemessener Zahl, `studie` mit Beleg). Zitiert werden nur im Original gelesene Studien (Liste in `scripts/datenblatt.py`, `QUELLEN_EINDRUCK`):

- Reinecke u. a. 2013 (CHI): Je mehr getrennte Text- und Bildflächen, desto unruhiger; Besucher bewerten solche Seiten nach einer halben Sekunde als weniger ansprechend.
- Tuch u. a. 2012 (International Journal of Human-Computer Studies 70): Schlicht aufgebaute, typisch wirkende Seiten gefallen schon nach 50 ms besser.
- Reber, Schwarz und Winkielman 2004 (Personality and Social Psychology Review 8(4)): Was leicht zu erfassen ist, empfinden Menschen als angenehmer.

Lindgaard u. a. 2006 erst nach Lesen des Volltexts. Handwerksregeln ohne Studie (8-px-Raster, Radien, Fast-Berührungen, aus den Design-Skills `ui-principles`, `ui-refinement`, `layout-refinement`) nur als Eindruck. Dazu gehören auch: zusammengehörige Elemente mit unterschiedlicher Breite (etwa Akkordeon schmaler als der Container, der Link „Alle Fragen“ hängt daneben in der Luft; besser eine gemeinsame Breite), große, fette Überschriften mit zu enger Laufweite, deren Buchstaben ineinanderlaufen, haarfeine Unterstreichungen unter fetter Schrift (Strichstärke passend zum Schriftgewicht) und ein aktiver Menüpunkt, der genauso aussieht wie der Haupt-Button (eine Akzentfarbe nur für Haupt-Buttons und Signale, der aktive Menüpunkt zurückhaltend) und mehrere Primärelemente, die um den Blick konkurrieren, etwa Header- und Hero-Button gleichzeitig sichtbar in derselben Signalfarbe (Grundsatz: je Bildschirm ein Blickweg und eine Hauptentscheidung; der Header-Button bleibt zurückhaltend, bis der Hero-Button aus dem Bild gescrollt ist). Das Wort „Normen“ nicht als Überschrift verwenden.

## Google-Suche

| Prüfpunkt | Messung | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- | --- |
| Marken-Suche ⛔ | Abfrage R4 (Name) | eigene Website Platz 1, Profil daneben | Website Platz 1, Profil fehlt | Website nicht auf Platz 1 |
| Sichtbarkeit bei Angebots-Suchen | R1 bis R3 laut Profil, an zwei Tagen | Rangregel ergibt 2 (bei drei Suchen: alle unter den ersten 5) | Rangregel ergibt 1 oder 1,5 | Rangregel ergibt 0 oder 0,5 |

Schwanken die Plätze, nennen wir beide mit Datum und werten den schlechteren.

## Ihre Seiten für Google (Onpage-SEO, W)

| Prüfpunkt | Messung | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- | --- |
| Seitentitel Startseite ⛔ | Title-Tag | Angebot und (bei lokalem Anbieter) Ort, höchstens 60 Zeichen | eins fehlt oder zu lang | nur Name oder „Startseite“/„Home“ |
| Titel der Angebotsseiten | Title-Tag | Angebot und Ort bzw. Merkmal | Angebot ohne Ort | gleicher Titel überall |
| Eigene Seite je Hauptangebot | Navigation, Sitemap | jedes Hauptangebot | teilweise | alles auf einer Seite |
| Seiten über das Menü erreichbar | `navigation.mjs`: Sitemap gegen Menü und Links auf Start- und Menüseiten | jede Strukturseite im Menü, Unterseiten im Untermenü (Dropdown) der Elternseite | einzelne Seiten nur über Links im Text erreichbar, oder 1 bis 2 Seiten ohne Weg | 3 oder mehr Seiten ohne Weg von Start- oder Menüseiten, oder ein Hauptangebot ohne Weg |
| Kurzbeschreibung für Google | Meta-Description der Kernseiten | überall | Anteilsregel | fehlt auf der Startseite |
| Hauptüberschrift | H1 | genau eine, mit Angebot | doppelt oder ohne Angebot | keine |
| Reihenfolge der Überschriften (P) | H1 bis H6 | lückenlos oder kleine Sprünge | viele Sprünge | keine echten Überschriften |
| Preise als Text ⛔ | Angebotsseiten | HTML-Text | teilweise PDF oder Bild | nur PDF, Bild oder gar nicht. Entfällt bei reiner Einzelkalkulation |
| Indexierung ⛔ | robots.txt, noindex, Sitemap, Canonical | alles Wichtige indexierbar | einzelne Seiten fehlen | wichtige Seiten gesperrt |
| Strukturierte Daten | JSON-LD | passender Typ (LocalBusiness, Product, Course, Event …) mit Kerndaten | unvollständig | keine oder Syntaxfehler |
| Leere Seiten | Crawl bis 100 Seiten | unter 10 % mit weniger als 50 Wörtern | 10 bis 30 % | über 30 % |

„Titel“ heißt Title-Tag, nicht H1. Seiten ohne Weg (etwa „Team“ unter „Über uns“ oder Unterseiten eines Wissensbereichs) von Hand bestätigen; Empfehlung: Untermenü der Elternseite, dünne Unterseiten in die Elternseite aufnehmen. Rechtstexte, Archive und Sammlungen (einzelne Produkte, Termine, Beiträge) zählen nicht.

## Google-Profil und Karte

Entfällt, wenn der Anbieter nur online arbeitet.

| Prüfpunkt | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- |
| Profil vorhanden und eindeutig ⛔ | ein Profil, bestätigt | doppelte Profile | kein Profil gefunden (erst nach `search_local_businesses` nahe der Adresse) |
| Sichtbarkeit in der Karte (P) | unter den ersten 5 bei M1 | weiter hinten oder nicht unter den ersten 20 | – (die Karte gewichtet die Nähe zum Suchort stark) |
| Name und Kategorie | echter Name, passende Kategorie | Zusatzwörter oder allgemeine Kategorie | falsche Kategorie |
| Öffnungszeiten | gepflegt, mit Sonderzeiten | vorhanden, aber unplausibel | fehlen |
| Kontaktdaten und Website-Link ⛔ | identisch mit Impressum, Link auf Startseite | Formatabweichung, Link auf Unterseite | abweichende Nummer/Adresse, kaputter Link |
| Fotos | eigene Fotos jünger als 12 Monate | nur alte oder wenige | keine eigenen |
| Leistungen im Profil | Hauptangebote eingetragen | teilweise | keine |

Was das Werkzeug nicht liefert (Alter der Fotos), steht unter „nicht geprüft“, nicht als „gut“. Beiträge im Profil werden nicht geprüft und nicht gewertet: Sie spielen für Platzierung und Kunden kaum eine Rolle.

## Einträge im Netz

Referenz ist das Impressum. Verzeichnisse: Google-Profil, die Branchenverzeichnisse laut Profil, dann Das Örtliche, Gelbe Seiten, 11880, Apple Karten, Bing Maps. Zusätzlich die Google-Treffer zu den Verzeichnissen auswerten und nach Inhaber- und Firmenname suchen (Einträge stehen oft unter abweichendem Namen).

| Gut | Ausbaufähig | Dringend ⛔ |
| --- | --- | --- |
| alle gefundenen Einträge identisch | Formatabweichungen, alte Zusätze, 1 bis 2 Einträge fehlen | abweichende Telefonnummer, alte Adresse oder falsche Website in mindestens einem Eintrag |

## KI-Assistenten

Fünf Fragen laut Profil (K1 bis K5), fünf Dienste (ChatGPT, Google KI-Übersicht, Google KI-Modus, Gemini, Perplexity), mindestens drei Läufe über OpenSEO AI Visibility. Es zählt nur, was in allen Läufen gleich war, sonst „schwankt“ (ohne Einfluss auf die Punkte).

| Prüfpunkt | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- |
| Genannt bei der Angebotsfrage (K1) | in mind. 3 von 5 Diensten genannt | in mind. 1 Dienst | in keinem Dienst |
| Genannt bei der Empfehlungsfrage (K2) | wie oben | wie oben | wie oben |
| Kontaktdaten korrekt ⛔ (K4) | überall richtig | kleinere Fehler | falsche Kontaktdaten |
| Angebote korrekt (K5) | richtig | teilweise | erfundene Angaben |
| Preise korrekt (K3) | richtig oder ehrlich „weiß ich nicht“ | widersprüchlich | falsch. Nur werten, ob genannte Preise stimmen; nicht empfehlen, Preise zu nennen |
| Zugang für KI-Suchdienste | robots.txt sperrt keinen (GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Google-Extended, ClaudeBot, Bingbot) | einzelne gesperrt | OAI-SearchBot oder PerplexityBot gesperrt |

`llms.txt` nur erwähnen, nicht werten.

## Bewertungen und Vertrauen

| Prüfpunkt | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- |
| Anzahl (Google) | ab 20 | 10 bis 19 | unter 10 |
| Durchschnitt | ab 4,5 | 4,0 bis 4,4 | unter 4,0 |
| Aktualität | neueste jünger als 3 Monate | 3 bis 12 Monate | älter |
| Antworten | 8 von 10 letzten beantwortet | 0 bis 7 | – (höchstens ausbaufähig) |
| Umgang mit Kritik ⛔ | sachlich beantwortet | teilweise | unbeantwortet oder unsachlich |
| Andere Plattformen | vorhanden und gepflegt | ungepflegt | (kein Abzug, wenn keine) |
| Menschen sichtbar | Inhaber oder Team mit Name und Foto | nur Namen | anonym |
| Mitgliedschaften, Siegel, Zulassungen (laut Profil) | gut sichtbar | nur im Impressum | nicht erwähnt. Entfällt, wenn es keine gibt |
| Bewertungen auf der Website | Zitate oder Sterne mit Quelle | nur ein Link | keine (Vorschlag in Prüfung: höchstens ausbaufähig) |

Inhalte hinter der Cookie-Zustimmung in beiden Zuständen messen. Ein Widget, das zu Recht auf die Zustimmung wartet, nicht ankreiden: Lösung nennen (Sterne als Text mit Link). Abzug nur, wenn ohne Zustimmung gar nichts zu sehen ist.

## Social Media

| Prüfpunkt | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- |
| Profile auffindbar | vorhanden | keins (bewusst betreiben oder verzichten) | – |
| Verlinkung von der Website | verlinkt | nur eine Richtung | keine |
| Letzter Beitrag ⛔ | jünger als 1 Monat (Saison) bzw. 2 Monate | 1 bis 6 Monate | älter als 6 Monate, Profil wirkt verlassen |
| Kontaktdaten im Profil | wie Impressum | fehlen | abweichend |

Messung automatisch (Ablauf, Schritt 3): Instagram und TikTok über die OpenSEO-Parser, YouTube über den RSS-Feed. Gewertet wird der aktivste Kanal; ruht ein verlinkter Kanal länger als 6 Monate, höchstens 1,5 Punkte beim letzten Beitrag.

## Inhalt und Preise (W)

| Prüfpunkt | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- |
| Was Sie besonders macht | konkreter Vorteil in den ersten zwei Bildschirmen | nur weiter unten | nicht erkennbar |
| Preise vollständig (laut Profil) | alle Kosten bis zum Ergebnis oder Preisrahmen | nur Grundpreis | kein Preis. Entfällt, wo Preise bewusst nicht genannt werden (bei Agenturen üblich) |
| Antworten auf Kernfragen (vier laut Profil) | alle 4 | 2 bis 3 | 0 bis 1 |
| Aktualität | aktuell oder ohne Datum | Einzelnes veraltet | Hauptangebot mit Daten von vor über einem Jahr |

„Fanden wir nicht“ erst nach Volltextsuche auf allen verlinkten Seiten.

## Weg zum Abschluss (W)

| Prüfpunkt | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- |
| Klicks bis zum Preis | 1 bis 2 | 3 | 4 oder mehr. Entfällt bei Einzelkalkulation |
| Klicks bis zur Ziel-Aktion ⛔ | 1 bis 3 | 4 | kein Weg |
| Ziel-Aktion auf dem Handy ⛔ | bis vor dem Absenden ohne Zoomen bedienbar | kleine Hürden | nicht nutzbar |
| Haupt-Button auf der Angebotsseite | im ersten Bildschirm (Handy) | erst nach Scrollen | keiner |
| Telefon und E-Mail antippbar | beides (`tel:`, `mailto:`) | eins | keins |
| Klickflächen eindeutig | Karten (Kacheln) sind entweder ganz der Link, mit Zeiger-Hand auf der ganzen Fläche, oder nur die Überschrift ist ein Link und es gibt keinen Button daneben; das Logo bleibt beim Darüberfahren unverändert | Karte ganz verlinkt, aber ohne Zeiger-Hand, oder Logo verändert sich beim Darüberfahren (Unterstreichung, Farbe, Deckkraft, Größe), auch wenn es aus Text besteht | Element, das wie ein Button aussieht („Details“, „Mehr“), tut beim Klick nichts, auf Start- oder Angebotsseiten |

Nie absenden. Klickzahlen an echten Link-Zielen zählen. Interne Links auf Soft-404 prüfen (302 auf eine Fehlerseite mit Status 200).

Klickflächen mit `scripts/karten.mjs` auf Startseite und Angebotsseiten messen (Karten, Schein-Buttons, Logo-Hover). Jeden Fund „tut nichts“ von Hand nachklicken und als Screenshot belegen; ein Button, den ein Skript erst später belebt, zählt nicht als tot. Im Ergebnis den Button-Text wörtlich nennen („„Details“ unter 3 von 6 Leistungskarten tut beim Klick nichts“).

## Barrierefreiheit (W)

axe-core (WCAG 2.2 AA) auf Start- und Angebotsseiten, mit geschlossenem Cookie-Dialog oder ohne dessen Treffer, plus Tab-Durchgang.

| Prüfpunkt | Messung | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- | --- |
| Kontrast | axe color-contrast | 0 Stellen | 1 bis 10 | über 10 |
| Bildbeschreibungen | axe image-alt | 0 | 1 bis 5 | über 5 |
| Benannte Bedienelemente | axe link-name, button-name, frame-title | 0 | 1 bis 3 | über 3 |
| Vergrößern erlaubt | viewport-Angabe | ja | – | gesperrt (Chrome Android hält die Sperre ein, Safari iPhone nicht) |
| Tippziele | nur axe target-size (WCAG 2.5.8, 24 px) | 0 | 1 bis 5 | über 5 |
| Bedienung mit Tastatur | Tab-Durchgang (`fokus.mjs`) | alles erreichbar, Fokus sichtbar | Fokus kaum sichtbar | Menü oder Ziel-Aktion nicht erreichbar |
| Bewegte Inhalte | Bildwechsel, Laufschrift, Video | keine oder anhaltbar | – | läuft ohne Stopp länger als 5 s |

Hinweis im Bericht, wo Online-Buchung oder Shop: „Seit 28.06.2025 gilt das Barrierefreiheitsstärkungsgesetz für viele Online-Buchungen und Online-Shops. Kleinstunternehmen sind ausgenommen. Ob es für Sie gilt, ist eine Rechtsfrage, die wir nicht beantworten.“

## Technik und Sicherheit (W)

| Prüfpunkt | Messung | Gut | Ausbaufähig | Dringend |
| --- | --- | --- | --- | --- |
| Ladezeit auf dem Handy (LCP) | Lighthouse über OpenSEO, „mit simuliertem Mobilnetz“ nennen | bis 2,5 s | 2,5 bis 4 s | über 4 s |
| Verrutschen beim Laden (CLS) | wie oben | bis 0,1 | 0,1 bis 0,25 | über 0,25 |
| Sauberer Code | W3C-Prüfer, nur Strukturfehler, Zahl ohne Filter | bis 5 je Seite | 6 bis 30 | über 30 |
| System aktuell | Version aus Quelltext gegen Hersteller (api.wordpress.org über Browser mit deutscher IP) | aktuell (nicht erkennbar = `nicht_pruefbar`) | eine Version zurück | Version mit bekannter Lücke |
| Benutzernamen öffentlich | WordPress `/wp-json/wp/v2/users`, sonst entfällt | nicht abrufbar | abrufbar | abrufbar und Name „admin“ |
| Sicherheits-Header | Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options | alle 3 | 1 bis 2 | keine (höchstens ausbaufähig) |
| Dienste vor der Einwilligung | Browser mit deutscher IP, 8 s ohne Klick, Netzwerk und Cookies | nichts an Dritte | Skript geladen, sendet nichts | Daten an Dritte vor Zustimmung (auch cookielose Pings, Consent Mode v2 Advanced, YouTube-/Kalender-iFrames). Immer „Nur ein Hinweis, keine Rechtsberatung.“ |
| Verschlüsselung (HTTPS) (H) | http:// und ohne www | erfüllt | doppelt erreichbar | Zertifikatsfehler ⛔ |
| Formulare verschlüsselt ⛔ | `action` aller Formulare im Quelltext, auch eingebettete Newsletter- und Kontaktformulare | alle an https:// | – | ein Formular mit Personendaten sendet an http:// ⛔. Entfällt ohne Formular |
| Impressum und Datenschutz (H) | Fußzeile | erfüllt | – | fehlen |
| Kaputte Links (H) | Crawl | erfüllt | einzelne | viele oder in der Navigation |

System und Sicherheit nur von außen: öffentliche Adressen aufrufen, nichts ausprobieren.

**System der Website (ohne Punkte):** `scripts/system.py` erkennt CMS, Baukasten, Shop, Framework oder Desktop-Editor mit Beleg (Feld `system`). Das System selbst kostet keine Punkte, es ist ein Fakt unter der Technik-Tabelle. Es entscheidet, welche Prüfpunkte gelten (etwa „Benutzernamen öffentlich“ nur bei WordPress) und ob „System aktuell“ prüfbar ist. Nicht sicher erkannt = „nicht sicher erkennbar“, nie geraten.
