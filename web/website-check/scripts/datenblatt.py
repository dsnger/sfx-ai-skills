#!/usr/bin/env python3
"""datenblatt.py: legt das Datenblatt eines Checks an, ergänzt Standardangaben und prüft es vor dem Rendern.

    python3 scripts/datenblatt.py neu <kundenordner> --profil allgemein [--absender neutral] [--daten <ordner>] \
        --name "Beispiel GmbH" --website https://www.example.com --ort Musterstadt \
        --angebote "Leistung A,Leistung B" [--kategorie Branchenwort] [--pruefer "Name"]
    python3 scripts/datenblatt.py ergaenzen <kundenordner>/check-daten.json
    python3 scripts/datenblatt.py pruefen <kundenordner>/check-daten.json [--streng] [--daten <ordner>]

--daten (oder WEBSITE_CHECK_DATEN): Ordner des Auftraggebers mit absender/ und profile/ außerhalb des Skills.
Gesucht wird erst dort, dann im Skill (absender/neutral.json, profile/allgemein.json).

neu        Kopiert die Vorlage, setzt Branchenbegriffe, Suchbegriffe, KI-Fragen, Verzeichnisse und Protokollzeilen ein.
ergaenzen  Setzt Fachbegriffe, Reihenfolge der Bereiche, Stufe aus halben Punkten und die Studienliste. Wiederholbar.
pruefen    Prüft das Datenblatt gegen die Regeln aus references/belegregeln.md. Fehler = Exit 1 (nicht rendern),
           Warnungen = von Hand ansehen. --streng behandelt Warnungen als Fehler (vor dem Versand).

Nur Standardbibliothek. Inhalte stehen im Datenblatt, Regeln hier.
"""
import argparse
import datetime
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

REIHE = ["eindruck", "google", "onpage", "profil", "eintraege", "ki", "bewertungen", "social", "inhalt", "abschluss", "barriere", "technik"]
WEBSITE = {"onpage", "eindruck", "inhalt", "abschluss", "barriere", "technik"}
STUFEN = {"gut", "ausbaufaehig", "dringend", "nicht_pruefbar", "entfaellt"}
KI_WERTE = {"genannt", "richtig", "teilweise", "nicht_genannt", "unbekannt", "fehler", "schwankend"}
EINTRAG_WERTE = {"referenz", "identisch", "abweichend", "fehlt"}

# Fachbegriff in zweiter Zeile unter dem Prüfpunkt: Laiensprache zuerst, Fachbegriff für Dienstleister.
FACH = {
    "Seitentitel Startseite": "Title-Tag", "Kurzbeschreibung für Google": "Meta-Description", "Hauptüberschrift": "H1",
    "Reihenfolge der Überschriften": "Überschriften-Hierarchie H1–H6", "Strukturierte Daten": "Schema.org, JSON-LD",
    "Indexierung": "robots.txt, Sitemap, Canonical", "Leere Seiten": "Thin Content", "Doppelte Inhalte": "Duplicate Content",
    "Kontrast": "Farbkontrast, WCAG 1.4.3", "Bildbeschreibungen": "Alt-Text", "Benannte Bedienelemente": "Accessible Name", "Seiten über das Menü erreichbar": "Navigation, verwaiste Seiten (Orphan Pages)", "Klickflächen eindeutig": "Card-Link, Pseudo-Button, Hover-Zustand des Logos",
    "Vergrößern erlaubt": "Viewport-Zoom", "Tippziele": "Target Size, WCAG 2.5.8", "Bedienung mit Tastatur": "Fokus-Indikator, WCAG 2.4.7",
    "Bewegte Inhalte": "Pause-Funktion, WCAG 2.2.2", "Ladezeit auf dem Handy": "Largest Contentful Paint (LCP)",
    "Verrutschen beim Laden": "Cumulative Layout Shift (CLS)", "Sauberer Code": "HTML-Validierung (W3C)", "System aktuell": "CMS-Version",
    "Benutzernamen öffentlich": "User Enumeration, WP-REST-API", "Sicherheits-Header": "HTTP Security Headers", "Formulare verschlüsselt": "Formular-Action über HTTP",
    "Dienste vor der Einwilligung": "Consent Management", "Zugang für KI-Suchdienste": "robots.txt",
    "Verschlüsselung (HTTPS)": "TLS-Zertifikat, Weiterleitung", "Lesbarkeit des Fließtexts": "Zeilenhöhe, Zeilenlänge, WCAG 1.4.8 (AAA)",
}
FACH_PREFIX = {"Titel der ": "Title-Tag"}

# Nur im Original gelesene Studien. Neue Quellen erst nach Lesen des Volltexts aufnehmen.
QUELLEN_EINDRUCK = [
    "Reinecke, K., Yeh, T., Miratrix, L. u. a. (2013): Predicting users' first impressions of website aesthetics with a quantification of perceived visual complexity and colorfulness. Proceedings CHI '13, ACM, S. 2049–2058.",
    "Tuch, A. N., Presslaber, E. E., Stöcklin, M., Opwis, K., Bargas-Avila, J. A. (2012): The role of visual complexity and prototypicality regarding first impression of websites. International Journal of Human-Computer Studies 70.",
    "Reber, R., Schwarz, N., Winkielman, P. (2004): Processing fluency and aesthetic pleasure. Personality and Social Psychology Review 8(4), S. 364–382.",
    "W3C: Web Content Accessibility Guidelines 2.2, Erfolgskriterien 1.4.8 (Darstellung von Text) und 1.4.10 (Umbruch).",
]

DIENSTE = ["ChatGPT", "Google KI-Übersicht", "Google KI-Modus", "Gemini", "Perplexity"]


def lade(pfad):
    with open(pfad, encoding="utf-8") as f:
        return json.load(f)


def finde(art, id_, daten=None):
    """Profil suchen: erst im Daten-Ordner des Auftraggebers, dann im Skill. None, wenn es keins gibt."""
    for ordner in (daten or os.environ.get("WEBSITE_CHECK_DATEN"), ROOT):
        if ordner:
            pfad = os.path.join(ordner, art, id_ + ".json")
            if os.path.exists(pfad):
                return pfad
    return None


def speichere(pfad, d):
    with open(pfad, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write("\n")


def rangpunkte(plaetze):
    """Google-Platzierungen je Suche (schlechterer der zwei Messtage, None = nicht unter den ersten 20).
    Top 5 = 2, Platz 6 bis 10 (Seite 1) = 1, darunter 0. Prüfpunkt = Mittelwert, auf halbe Punkte gerundet.
    Gleiche Rangklassen ergeben so immer dieselben Punkte."""
    if not plaetze:
        return None
    w = [2 if (x or 99) <= 5 else 1 if (x or 99) <= 10 else 0 for x in plaetze]
    return round(sum(w) / len(w) * 2) / 2


def pflicht_muster():
    """Prüfpunkte der Vorlage je Bereich als Muster (Platzhalter {…} stehen für Branchenbegriffe)."""
    v = lade(os.path.join(ROOT, "vorlagen", "check-daten.vorlage.json"))
    return {b["id"]: [(p["name"], re.compile("^" + re.sub(r"\\\{[^}]+\\\}", ".+", re.escape(p["name"])) + "$")) for p in b["pruefpunkte"]]
            for b in v["bereiche"]}


def stufe_aus_punkten(x):
    return "gut" if x >= 2 else "ausbaufaehig" if x >= 1 else "dringend"


def platzhalter(text, werte):
    for k, v in werte.items():
        text = text.replace("{" + k + "}", v)
    return text


# ---------------------------------------------------------------- neu
def neu(a):
    pp, ap_ = finde("profile", a.profil, a.daten), finde("absender", a.absender, a.daten)
    if not pp or not ap_:
        sys.exit(f"Profil fehlt: {'profile/' + a.profil if not pp else 'absender/' + a.absender}.json (Daten-Ordner mit --daten angeben)")
    profil = lade(pp)
    d = lade(os.path.join(ROOT, "vorlagen", "check-daten.vorlage.json"))
    d.pop("_anleitung", None)
    angebote = [x.strip() for x in a.angebote.split(",") if x.strip()]
    werte = dict(profil["begriffe"])
    werte.update({"ort": a.ort, "name": a.name, "kategorie": a.kategorie or profil.get("karte_suchbegriff", ""),
                  "angebot1": angebote[0] if angebote else "", "angebot2": angebote[1] if len(angebote) > 1 else ""})
    werte["kategorie"] = platzhalter(werte["kategorie"], werte)
    if not werte["kategorie"] or "{" in werte["kategorie"]:
        sys.exit("Branchenwort fehlt: --kategorie angeben (z. B. „Malerbetrieb“), es geht in die Kartensuche und die Suchbegriffe.")
    text = platzhalter(json.dumps(d, ensure_ascii=False), {k: v.replace('"', '\\"') for k, v in werte.items()})
    d = json.loads(text)
    heute = datetime.date.today().strftime("%d.%m.%Y")
    d["absender_profil"], d["branchenprofil"] = a.absender, a.profil
    d["meta"].update({"name": a.name, "website": a.website, "ort": a.ort, "angebote": angebote,
                      "ziel_aktion": profil["ziel_aktion"], "datum_check": heute, "datum_bericht": heute})
    if a.pruefer:
        d["meta"]["pruefer"] = a.pruefer
    d["meta"].update(profil.get("meta", {}))
    for b in d["bereiche"]:
        if b["id"] == "eintraege":
            for p in b["pruefpunkte"]:
                if p["name"] == "Branchenverzeichnisse" and not profil.get("branchenverzeichnisse"):
                    p["stufe"], p["ergebnis"], p["beleg"] = "entfaellt", "Entfällt: Für diese Branche gibt es kein eigenes Verzeichnis.", "Branchenprofil"
        if b["id"] == "profil" and profil.get("standort") == "online":
            for p in b["pruefpunkte"]:
                p["stufe"], p["ergebnis"], p["beleg"] = "entfaellt", "Entfällt: kein Standort für Kunden vor Ort.", "Festlegung vor dem Check"
    suchen = [platzhalter(s, werte) for s in profil["suchen"]]
    d["protokoll"] = (
        [{"id": f"R{i}", "art": "Google-Suche", "abfrage": s, "einstellung": f"{a.ort}, Handy, Deutsch", "werkzeug": "OpenSEO SERP",
          "zeit": "", "ergebnis": "", "datei": ""} for i, s in enumerate(suchen, 1)]
        + [{"id": f"R{len(suchen) + 1}", "art": "Google-Suche", "abfrage": a.name, "einstellung": f"{a.ort}, Handy, Deutsch",
            "werkzeug": "OpenSEO SERP", "zeit": "", "ergebnis": "", "datei": ""},
           {"id": "M1", "art": "Karte", "abfrage": werte["kategorie"], "einstellung": f"Ortsmitte {a.ort}, Zoom 12, Handy",
            "werkzeug": "OpenSEO Local SERP", "zeit": "", "ergebnis": "", "datei": ""}]
        + [{"id": f"K{i}", "art": "KI-Frage", "abfrage": platzhalter(f, werte), "einstellung": "Deutschland, Deutsch, 3 Läufe",
            "werkzeug": "OpenSEO AI Visibility", "zeit": "", "ergebnis": "", "datei": ""} for i, f in enumerate(profil["ki_fragen"], 1)]
    )
    d["ki"]["dienste"] = list(DIENSTE)
    d["ki"]["fragen"] = [{"nr": f"K{i}", "frage": platzhalter(f, werte), "art": "name" if "{name}" in f else "offen",
                          "ergebnisse": {s: "" for s in DIENSTE}} for i, f in enumerate(profil["ki_fragen"], 1)]
    d["eintraege"] = [{"verzeichnis": "Impressum (Referenz)", "status": "referenz", "hinweis": ""}, {"verzeichnis": "Google-Profil", "status": "", "hinweis": ""}] + \
        [{"verzeichnis": v, "status": "", "hinweis": ""} for v in profil.get("branchenverzeichnisse", []) + profil.get("allgemeine_verzeichnisse", [])]
    d["nicht_geprueft"] = list(profil.get("nicht_geprueft", []))
    d["quellen_eindruck"] = list(QUELLEN_EINDRUCK)
    os.makedirs(os.path.join(a.ordner, "belege"), exist_ok=True)
    os.makedirs(os.path.join(a.ordner, "ki"), exist_ok=True)
    ziel = os.path.join(a.ordner, "check-daten.json")
    if os.path.exists(ziel) and not a.ueberschreiben:
        sys.exit(f"{ziel} existiert schon. Mit --ueberschreiben ersetzen.")
    speichere(ziel, d)
    print(f"Angelegt: {ziel}\nSuchen: {', '.join(suchen)}\nKI-Fragen (wörtlich so an die Dienste, vorher auf Grammatik lesen):")
    for f in d["ki"]["fragen"]:
        print(f"  {f['nr']}: {f['frage']}")


# ---------------------------------------------------------------- ergaenzen
def ergaenzen(a):
    d = lade(a.datei)
    for b in d["bereiche"]:
        for p in b["pruefpunkte"]:
            if p["name"] == "Sicherheits-Kopfzeilen":
                p["name"] = "Sicherheits-Header"
            if b["id"] == "technik" and p["name"] == "Formulare verschlüsselt":
                p["ko"] = True
            if "fach" not in p:
                f = FACH.get(p["name"]) or next((v for k, v in FACH_PREFIX.items() if p["name"].startswith(k)), None)
                if f:
                    p["fach"] = f
            if p.get("plaetze") and p.get("punkte") is None:
                p["punkte"] = rangpunkte(p["plaetze"])
            if isinstance(p.get("punkte"), (int, float)):
                p["stufe"] = stufe_aus_punkten(p["punkte"])
    d["bereiche"].sort(key=lambda b: REIHE.index(b["id"]) if b["id"] in REIHE else 99)
    if d.get("eindruck", {}).get("forschung") and not d.get("quellen_eindruck"):
        d["quellen_eindruck"] = list(QUELLEN_EINDRUCK)
    speichere(a.datei, d)
    print("Ergänzt:", a.datei)


# ---------------------------------------------------------------- pruefen
EINORDNUNG = re.compile(r"^[A-ZÄÖÜ„][^:.!?]{0,45}:\s")
MANGEL = re.compile(r"\b(fehlt|fehlen|fehlend|zu (lang|kurz|klein|langsam|eng|schwach|wenig)|abgeschnitten|kaputt|falsch|veraltet|aber|jedoch|teils|teilweise|lückenhaft|unvollständig)\b", re.I)
ZAHL_MIT_EINHEIT = re.compile(r"\d[\d.,]*\s?(px|s|Sekunden|Zeichen|Wörter|Wörtern|%|ms)\b")
GRENZE = re.compile(r"höchstens|mindestens|weniger als|mehr als|empfohlen|ab \d|bis \d|unter \d|über \d|Grenze|gut sind|gilt als|ausreichend|zulässig|erlaubt|scharf bis|Ziel", re.I)
VERBOTEN = re.compile(r"\b(Demo|Dummy|erfunden(e|en)?|TODO|Lorem)\b|\[(NEED|ANNAHME|OFFEN)\]|Beispieldaten", re.I)
MENGE_OHNE_BEZUG = re.compile(r"\b(\d+) (Titel|Seiten|Bilder|Links|Absätze)\b(?! von)")
PREIS_EMPFEHLUNG = re.compile(r"Preise? (nennen|angeben|veröffentlichen|zeigen)|(nennen|zeigen|veröffentlichen) Sie (Ihre |die )?Preise|Startpreis", re.I)
PLATZ = re.compile(r"\bPlatz \d+")


class Bericht:
    def __init__(self):
        self.fehler, self.warn = [], []

    def f(self, wo, text):
        self.fehler.append(f"{wo}: {text}")

    def w(self, wo, text):
        self.warn.append(f"{wo}: {text}")


def texte(d):
    """Alle Texte, die im Bericht erscheinen, mit Fundstelle."""
    yield "gesamtbild", d.get("gesamtbild", "")
    if d.get("sofort"):
        yield "sofort.titel", d["sofort"].get("titel", "")
        yield "sofort.text", d["sofort"].get("text", "")
    yield "umfeld", d.get("umfeld", "")
    for i, s in enumerate(d.get("staerken", [])):
        yield f"staerken[{i}]", s
    for c in d.get("chancen", []):
        yield f"chance „{c.get('titel', '')}“", c.get("text", "")
    for t in d.get("aufgaben", []):
        yield f"aufgabe „{t.get('titel', '')[:40]}“", t.get("titel", "") + " " + t.get("warum", "")
    for b in d.get("bereiche", []):
        for k in ("kurz", "bedeutung", "empfehlung"):
            yield f"{b['id']}.{k}", b.get(k, "")
        for p in b.get("pruefpunkte", []):
            yield f"{b['id']} / {p.get('name')}", " ".join(str(p.get(k, "")) for k in ("ergebnis", "detail", "beleg"))
    e = d.get("eindruck") or {}
    yield "eindruck", e.get("text", "") + " " + " ".join(e.get("punkte", []))
    for z in (d.get("ki") or {}).get("zitate", []):
        yield f"KI-Zitat {z.get('dienst')} {z.get('frage')}", z.get("kommentar", "")


def system_zugang(sy, cfg):
    """betreut | mit_zugang | nicht | None (Absender ohne angebot.systeme). Einträge: System-id oder Art; id vor Art."""
    if not cfg:
        return None
    if isinstance(cfg, list):
        cfg = {"betreut": cfg, "sonst": "nicht", "unbekannt": "nicht"}
    if not sy or not sy.get("sicher"):
        return cfg.get("unbekannt") or "nicht"
    for schluessel in (sy.get("id"), sy.get("art")):
        for k in ("betreut", "mit_zugang", "nicht"):
            if str(schluessel or "").lower() in [str(x).lower() for x in cfg.get(k) or []]:
                return k
    return cfg.get("sonst") or "nicht"


def pruefen(a):
    d = lade(a.datei)
    r = Bericht()
    # Grundgerüst
    for k in ("meta", "bereiche", "aufgaben", "protokoll"):
        if k not in d:
            r.f("Datenblatt", f"Feld „{k}“ fehlt")
    if r.fehler:
        return ausgabe(r, a)
    mo = d.get("modernisierung")
    if mo is not None:
        if not isinstance(mo, dict):
            r.f("modernisierung", "muss ein Objekt mit reparieren, umziehen, neu und fazit sein (oder null)")
        else:
            for k in ("reparieren", "umziehen", "neu", "fazit"):
                if not str(mo.get(k) or "").strip():
                    r.f("modernisierung", f"„{k}“ fehlt: jeder Weg braucht einen belegten Satz zu dieser Website")
    # Einschätzung auf der Angebotsseite: Pflicht, sobald der Absender ein Angebot zeigt.
    prof_datei = finde("absender", d.get("absender_profil") or "neutral", getattr(a, "daten", None))
    br_datei = finde("profile", d["branchenprofil"], getattr(a, "daten", None)) if d.get("branchenprofil") else None
    standort_online = bool(br_datei and lade(br_datei).get("standort") == "online")
    zeigt_angebot = d.get("angebot_zeigen") is not False and bool(prof_datei and (lade(prof_datei).get("angebot") or {}).get("titel"))
    # umfang „online“: Bericht nur über die Online-Präsenz, ohne Website-Bereiche, ohne Einschätzung und System.
    online = d.get("umfang") == "online"
    if d.get("umfang") not in (None, "voll", "online"):
        r.f("umfang", "muss voll oder online sein")
    if online:
        for b in d.get("bereiche", []):
            if b.get("id") in WEBSITE:
                r.f("bereiche", f"umfang online, aber Website-Bereich „{b['id']}“ steht im Datenblatt")
    ei = d.get("einschaetzung")
    if online:
        pass
    elif ei is not None and not isinstance(ei, dict):
        r.f("einschaetzung", "muss ein Objekt mit weg und text sein")
    elif ei:
        if ei.get("weg") not in ("reparieren", "umziehen", "neu"):
            r.f("einschaetzung", "„weg“ muss reparieren, umziehen oder neu sein")
        if not str(ei.get("text") or "").strip():
            r.f("einschaetzung", "„text“ fehlt: ein belegter Satz, warum dieser Weg für diese Website naheliegt")
    elif zeigt_angebot:
        r.f("einschaetzung", "fehlt: Die Angebotsseite braucht eine belegte Einschätzung (weg: reparieren, umziehen oder neu, dazu ein Satz mit Grund)")
    # System der Website (CMS, Baukasten, Shop …): Pflicht, automatisch mit scripts/system.py. Steuert das Angebot.
    sy = d.get("system")
    if online and sy is None:
        pass
    elif not isinstance(sy, dict):
        r.f("system", "fehlt: python3 scripts/system.py <url> --aus <kundenordner>/belege --datenblatt <datei> (bei Sperre --browser oder --html)")
    else:
        if sy.get("sicher") and not str(sy.get("name") or "").strip():
            r.f("system", "„sicher“ ohne „name“")
        if not sy.get("sicher") and sy.get("name"):
            r.f("system", "„name“ nur, wenn sicher erkannt (mindestens zwei Merkmale oder Generator-Tag eines Desktop-Editors); sonst null und „vermutung“")
        if sy.get("sicher") and not sy.get("merkmale"):
            r.f("system", "„merkmale“ fehlen: woran das System erkannt wurde")
        if not str(sy.get("beleg") or "").strip():
            r.f("system", "„beleg“ fehlt (Quelle und Datum)")
        if sy.get("id") and sy.get("id") != "wordpress":
            for b in d.get("bereiche", []):
                for p in b.get("pruefpunkte", []):
                    if p.get("name") == "Benutzernamen öffentlich" and p.get("stufe") not in ("entfaellt", "nicht_pruefbar"):
                        r.w(b["id"], f"„Benutzernamen öffentlich“ gilt nur für WordPress, System ist {sy['name']}: entfaellt")
        # Angebot nach System: Stufe „nicht“ ohne eigene Ersatztexte zeigt die Standardtexte (Absender pflegen).
        cfg = (lade(prof_datei).get("angebot") or {}) if prof_datei else {}
        zugang = system_zugang(sy, cfg.get("systeme"))
        ersatz = {"nicht": "nicht_betreut", "mit_zugang": "mit_zugang"}.get(zugang)
        if zeigt_angebot and ersatz and not ((cfg.get(ersatz) or {}).get("einleitung") or "").strip():
            r.w("system", f"Stufe „{zugang}“, aber angebot.{ersatz}.einleitung im Absender fehlt: Die Angebotstexte passen nicht zum System")
    so = d.get("sofort")
    if so and so.get("text"):
        bild = so.get("bild")
        if not bild:
            r.f("sofort", "Screenshot fehlt: Sofort-Hinweis braucht „bild“ (Beleg-Screenshot, siehe references/belegregeln.md)")
        else:
            pfad = bild if os.path.isabs(bild) else os.path.join(os.path.dirname(os.path.abspath(a.datei)), bild)
            if not os.path.isfile(pfad):
                r.f("sofort", f"Screenshot „{bild}“ nicht gefunden (Pfad relativ zum Datenblatt)")
            if not so.get("bild_text"):
                r.f("sofort", "„bild_text“ fehlt: Suche bzw. Seite, Land, Sprache, Gerät, Datum mit Uhrzeit und Werkzeug")
    al = d.get("alter")
    if al is not None:
        if not isinstance(al, dict) or not re.match(r"^\d{4}-\d{2}$", str(al.get("seit") or "")):
            r.f("alter", "braucht seit im Format JJJJ-MM (erste Archivkopie einer heute noch geladenen Datei)")
        else:
            for k in ("was", "quelle"):
                if not str(al.get(k) or "").strip():
                    r.f("alter", f"„{k}“ fehlt: was ist so alt (z. B. Theme, Bibliothek) und woher stammt das Datum")
    prof = d.get("absender_profil")
    if not prof:
        r.w("absender_profil", "nicht gesetzt, der Renderer nimmt „neutral“")
    elif not finde("absender", prof, getattr(a, "daten", None)):
        r.f("absender_profil", f"absender/{prof}.json gibt es weder im Daten-Ordner (--daten) noch im Skill")
    for k in ("name", "website", "ort", "datum_check"):
        if not d["meta"].get(k):
            r.f("meta", f"„{k}“ ist leer")
    ids = [b["id"] for b in d["bereiche"]]
    for i in ids:
        if i not in REIHE:
            r.f("bereiche", f"unbekannte id „{i}“ (erlaubt: {', '.join(REIHE)})")
    for i in REIHE:
        if i not in ids and not (online and i in WEBSITE):
            r.w("bereiche", f"Bereich „{i}“ fehlt. Nur weglassen, wenn er ganz entfällt, und das im Bericht begründen")

    # Pflicht-Prüfpunkte: Jeder Prüfpunkt der Vorlage steht im Datenblatt, notfalls als entfaellt oder nicht_pruefbar.
    muster = pflicht_muster()
    for b in d["bereiche"]:
        namen = [p.get("name", "") for p in b["pruefpunkte"]]
        for name, rx in muster.get(b["id"], []):
            if not any(rx.match(n) for n in namen):
                r.f(b["id"], f"Pflicht-Prüfpunkt „{name}“ fehlt. Nicht löschen, sondern als entfaellt oder nicht_pruefbar mit Grund führen")

    # Prüfpunkte
    vorschlaege = 0
    for b in d["bereiche"]:
        if b.get("vorschlag", {}).get("vorher") and b["vorschlag"].get("nachher"):
            vorschlaege += 1
        for k in ("kurz", "bedeutung", "empfehlung"):
            if not b.get(k):
                r.f(b["id"], f"„{k}“ ist leer")
        gezaehlt = 0
        for p in b["pruefpunkte"]:
            wo = f"{b['id']} / {p.get('name')}"
            st = p.get("stufe", "")
            if "{" in p.get("name", "") or "{" in b.get("name", ""):
                r.f(wo, "Platzhalter im Namen nicht ersetzt")
            if st not in STUFEN:
                r.f(wo, f"Stufe „{st}“ ungültig oder leer")
                continue
            pk = p.get("punkte")
            if pk is not None:
                if not isinstance(pk, (int, float)) or pk * 2 != int(pk * 2) or not 0 <= pk <= 2:
                    r.f(wo, f"punkte {pk}: nur 0 bis 2 in halben Schritten")
                elif stufe_aus_punkten(pk) != st:
                    r.f(wo, f"Stufe „{st}“ passt nicht zu {pk} Punkten (wäre „{stufe_aus_punkten(pk)}“). „ergaenzen“ setzt sie")
            # Gewichtung (Kriterienkatalog): Profil-Beiträge ohne Wertung, Bewertungsantworten und Bewertungen auf der Website höchstens ausbaufähig,
            # Formular an http:// ist ein K.-o.-Punkt.
            if b["id"] == "profil" and p.get("name") == "Beiträge" and st in ("gut", "ausbaufaehig", "dringend"):
                r.f(wo, "Beiträge im Profil werden nicht gewertet: Prüfpunkt entfernen oder als entfaellt führen")
            if b["id"] == "bewertungen" and p.get("name") in ("Antworten", "Bewertungen auf der Website") and (st == "dringend" or (pk is not None and pk < 1)):
                r.f(wo, f"„{p['name']}“ ist höchstens ausbaufähig (mindestens 1 Punkt)")
            if b["id"] == "technik" and p.get("name") == "Formulare verschlüsselt" and not p.get("ko"):
                r.f(wo, "Formulare verschlüsselt ist ein K.-o.-Punkt: \"ko\": true setzen")
            if p.get("blocker"):
                if st != "dringend":
                    r.f(wo, "blocker nur bei dringend: die Aufgabe scheitert. Erschwert = ohne blocker werten")
                if not (p.get("aufgabe") and p.get("betroffen")):
                    r.f(wo, "Blocker braucht „aufgabe“ (welche Kundenaufgabe scheitert) und „betroffen“ (welche Seiten oder Angebote, wie viele)")
            for l in p.get("links") or []:
                if not isinstance(l, dict) or not str(l.get("url", "")).startswith(("http://", "https://")):
                    r.f(wo, f"links: jeder Eintrag braucht eine vollständige url (http/https), gefunden {l!r}")
            if p.get("blocker") and not p.get("links"):
                r.w(wo, "Blocker ohne links: die betroffene Seite und die Link-Ziele klickbar angeben (Feld links)")
            if p.get("plaetze") is not None and pk is not None and rangpunkte(p["plaetze"]) != pk:
                r.f(wo, f"punkte {pk} passen nicht zu den Plätzen {p['plaetze']} (Rangregel ergibt {rangpunkte(p['plaetze'])})")
            if p.get("name") == "System aktuell" and st == "entfaellt":
                r.f(wo, "Unbekannter Systemstand ist nicht_pruefbar, nicht entfaellt")
            if st in ("entfaellt", "nicht_pruefbar"):
                if not p.get("ergebnis"):
                    r.w(wo, f"{st}: kurz begründen, warum")
                continue
            if not (p.get("h") and st == "gut"):
                gezaehlt += 1
            erg = p.get("ergebnis", "")
            if not erg:
                r.f(wo, "Ergebnis fehlt")
                continue
            if not p.get("beleg") or p.get("beleg") in ("–", "-"):
                r.f(wo, "Beleg fehlt (Quelle und Datum, Datei im Protokoll)")
            if not EINORDNUNG.match(erg):
                r.f(wo, f"Ergebnis beginnt nicht mit einem Einordnungswort („Zu lang: …“, „Korrekt: …“): „{erg[:50]}“")
            voll = pk if pk is not None else {"gut": 2, "ausbaufaehig": 1, "dringend": 0}[st]
            rest = EINORDNUNG.sub("", erg)
            treffer = [m for m in MANGEL.finditer(rest) if not re.search(r"(nichts|kein\w*|nicht|ohne)\s+(\w+\s+){0,2}$", rest[:m.start()], re.I)]
            if voll == 2 and treffer and not p.get("h"):
                r.w(wo, f"volle Punkte, aber der Text klingt nach einem Mangel („{treffer[0].group(0)}“). Jeder genannte Mangel kostet Punkte")
            for m in ZAHL_MIT_EINHEIT.finditer(erg + " " + p.get("detail", "")):
                if m.group(1) == "px" and float(re.sub(r"[^\d]", "", m.group(0)) or 0) >= 300:
                    continue  # Bildschirmbreite, kein Messwert
                if not GRENZE.search(erg + " " + p.get("detail", "")):
                    r.w(wo, f"Messwert „{m.group(0)}“ ohne Grenzwert. Immer mit Einordnung: „58 Zeichen (höchstens 60)“")
                break
            if p.get("name") == "Ladezeit auf dem Handy" and "simul" not in (erg + p.get("detail", "") + p.get("beleg", "")).lower():
                r.w(wo, "Lighthouse-Wert nur „mit simuliertem Mobilnetz“ nennen")
            if p.get("name") == "Dienste vor der Einwilligung":
                t = (erg + p.get("detail", "") + p.get("beleg", "")).lower()
                if "deutsch" not in t:
                    r.w(wo, "Consent nur aus einem Browser mit deutscher IP werten und das im Beleg nennen")
                if st != "gut" and "rechtsberatung" not in t:
                    r.w(wo, "Hinweis „Nur ein Hinweis, keine Rechtsberatung.“ fehlt")
            if p.get("name") == "Tippziele" and "axe" not in p.get("beleg", "").lower() and "2.5.8" not in (erg + p.get("fach", "")):
                r.w(wo, "Tippziele nur nach axe target-size (WCAG 2.5.8) zählen")
            if re.search(r"1\.4\.8", erg + p.get("detail", "")) and "angelehnt" not in (erg + p.get("detail", "")).lower():
                r.w(wo, "WCAG 1.4.8 ist Stufe AAA: „angelehnt an“ schreiben")
            if p.get("name") == "System aktuell" and st == "gut" and "wordpress.org" not in p.get("beleg", "").lower() and "hersteller" not in p.get("beleg", "").lower():
                r.w(wo, "„aktuell“ nur mit Abgleich beim Hersteller (z. B. api.wordpress.org) im Beleg")
        # Branchenprofil ohne Standort vor Ort (standort „online“): Google-Profil entfällt ganz, das ist gewollt.
        if gezaehlt == 0 and not (b["id"] == "profil" and standort_online
                                  and all(p.get("stufe") == "entfaellt" for p in b["pruefpunkte"])):
            r.w(b["id"], "kein zählender Prüfpunkt, der Bereich bekommt keinen Wert")

    # Individueller Teil (Definition of Done)
    st = [s for s in d.get("staerken", []) if s.strip()]
    if len(st) < 3:
        r.f("staerken", f"{len(st)} statt mindestens 3 belegter Stärken")
    ch = [c for c in d.get("chancen", []) if c.get("text", "").strip()]
    if len(ch) < 2:
        r.f("chancen", f"{len(ch)} statt mindestens 2 Chancen")
    if vorschlaege < (2 if online else 3):
        r.w("vorschlag", f"{vorschlaege} Vorher/Nachher-Vorschläge, Ziel sind mindestens {2 if online else 3} mit echtem Text des Kunden")
    if not d.get("gesamtbild"):
        r.f("gesamtbild", "leer")
    if not online and not (d.get("eindruck") or {}).get("text"):
        r.w("eindruck", "Kasten „Unser Eindruck“ ist leer")

    # Aufgaben
    top = [t for t in d["aufgaben"] if t.get("top")]
    if len(top) != 3:
        r.f("aufgaben", f"{len(top)} statt genau 3 wichtigsten Aufgaben")
    for t in d["aufgaben"]:
        if not t.get("titel"):
            r.f("aufgaben", "Aufgabe ohne Titel")
        if t.get("bereich") not in ids:
            r.f(f"aufgabe „{t.get('titel', '')[:40]}“", f"Bereich „{t.get('bereich')}“ gibt es nicht")
        if t.get("wer") not in ("selbst", "hilfe"):
            r.f(f"aufgabe „{t.get('titel', '')[:40]}“", "wer muss „selbst“ oder „hilfe“ sein")
        if t.get("top") and not t.get("warum"):
            r.f(f"aufgabe „{t.get('titel', '')[:40]}“", "wichtigste Aufgabe ohne Begründung (warum)")

    # KI
    ki = d.get("ki") or {}
    if any(b["id"] == "ki" for b in d["bereiche"]) or ki.get("fragen"):
        if (ki.get("laeufe") or 0) < 3:
            r.f("ki", f"{ki.get('laeufe')} Läufe, mindestens 3 (es zählt nur, was in allen Läufen gleich war)")
        for f in ki.get("fragen", []):
            for s in ki.get("dienste", []):
                v = f.get("ergebnisse", {}).get(s, "")
                if v not in KI_WERTE:
                    r.f("ki", f"{f.get('nr')} / {s}: Wert „{v}“ ungültig oder leer. Lücke als „schwankend“ oder Dienst weglassen und in ki.hinweis begründen")
        for z in ki.get("zitate", []):
            if not (z.get("id") or z.get("antwort_id")):
                r.w("ki", f"Zitat {z.get('dienst')} {z.get('frage')} ohne Antwort-ID (OpenSEO observationId)")
        if not ki.get("datum"):
            r.f("ki", "Datum der Abfrage fehlt")

    # Einträge
    for e in d.get("eintraege", []):
        if e.get("status") not in EINTRAG_WERTE:
            r.f("eintraege", f"{e.get('verzeichnis')}: Status „{e.get('status')}“ ungültig oder leer")

    # Protokoll
    nrn = set()
    ordner = os.path.dirname(os.path.abspath(a.datei))
    basis = [ordner, os.path.dirname(ordner)]
    for z in d["protokoll"]:
        nrn.add(z.get("id"))
        if not z.get("ergebnis") or not z.get("zeit"):
            r.f("protokoll", f"{z.get('id')}: Ergebnis oder Zeitpunkt fehlt. Ungenutzte Zeilen löschen")
        if not z.get("datei"):
            r.w("protokoll", f"{z.get('id')}: keine Rohdaten-Datei (Spalte datei)")
        else:
            for f in [x.strip() for x in re.split(r",\s*", z["datei"]) if x.strip()]:
                if not any(os.path.exists(os.path.join(o, f)) for o in basis):
                    (r.w if d.get("meta", {}).get("beispiel") else r.f)("protokoll", f"{z.get('id')}: Rohdatei „{f}“ nicht gefunden (gesucht neben dem Datenblatt und eine Ebene darüber)")
        if z.get("art") == "Google-Suche" and not re.search(r"\bund\b|/|,|bis", z.get("zeit", "")):
            r.w("protokoll", f"{z.get('id')}: nur ein Abfragetag. Platzierungen an zwei Tagen abfragen, bei Abweichung beide nennen und den schlechteren werten")

    # Texte im ganzen Bericht
    for wo, t in texte(d):
        if not t:
            continue
        m = VERBOTEN.search(t)
        if m:
            r.f(wo, f"„{m.group(0)}“ hat im Bericht nichts zu suchen")
        m = MENGE_OHNE_BEZUG.search(t)
        if m and not re.search(r"von (\d+|allen)", t):
            r.w(wo, f"„{m.group(0)}“ ohne Bezugsgröße. Besser „{m.group(1)} von N {m.group(2)}“")
        if wo.startswith(("aufgabe", "chance")) or wo.endswith(".empfehlung"):
            if PREIS_EMPFEHLUNG.search(t) and not re.search(r"übereinstimm|gleich lauten|einheitlich|widersprech", t):
                r.w(wo, "Empfehlung, Preise zu nennen: nie pauschal. Nur werten, ob genannte Preise übereinstimmen")
        if False and PREIS_EMPFEHLUNG.search(t) and not re.search(r"übereinstimm|gleich lauten|einheitlich|widersprech", t):
            r.w(wo, "Empfehlung, Preise zu nennen: nie pauschal. Nur werten, ob genannte Preise übereinstimmen")
        if PLATZ.search(t) and not re.search(r"\d{2}\.\d{2}\.|Abfrage|R\d|M\d|bis|beiden Tagen|an beiden", t) and not wo.startswith(("staerken", "gesamtbild", "aufgabe", "chance", "umfeld")) and not wo.endswith(".kurz"):
            r.w(wo, "Platzierung ohne Datum oder Protokollnummer")
        if "Webseiten-Check" in t or "Website-Check" in t:
            pass
    return ausgabe(r, a)


def ausgabe(r, a):
    for x in r.fehler:
        print("FEHLER   " + x)
    for x in r.warn:
        print("WARNUNG  " + x)
    print(f"\n{len(r.fehler)} Fehler, {len(r.warn)} Warnungen")
    if r.fehler or (a.streng and r.warn):
        print("Nicht rendern oder versenden, bevor das behoben ist." if r.fehler else "--streng: Warnungen vor dem Versand klären.")
        return 1
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    n = sub.add_parser("neu")
    n.add_argument("ordner")
    n.add_argument("--profil", required=True)
    n.add_argument("--absender", default="neutral")
    n.add_argument("--name", required=True)
    n.add_argument("--website", required=True)
    n.add_argument("--ort", required=True)
    n.add_argument("--angebote", required=True, help="Hauptangebote, durch Komma getrennt")
    n.add_argument("--kategorie", help="Branchenwort für Karte und Empfehlungsfrage, falls nicht im Profil")
    n.add_argument("--pruefer")
    n.add_argument("--ueberschreiben", action="store_true")
    n.add_argument("--daten", help="Daten-Ordner des Auftraggebers (absender/, profile/)")
    e = sub.add_parser("ergaenzen")
    e.add_argument("datei")
    p = sub.add_parser("pruefen")
    p.add_argument("datei")
    p.add_argument("--streng", action="store_true")
    p.add_argument("--daten", help="Daten-Ordner des Auftraggebers (absender/, profile/)")
    a = ap.parse_args()
    if a.cmd == "neu":
        neu(a)
    elif a.cmd == "ergaenzen":
        ergaenzen(a)
    else:
        sys.exit(pruefen(a))


if __name__ == "__main__":
    main()
