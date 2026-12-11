#!/usr/bin/env python3
"""system.py: erkennt das System (CMS, Baukasten, Shop, Framework) hinter einer Website, mit Beleg.

    python3 scripts/system.py https://www.example.com [--aus <ordner>] [--datenblatt check-daten.json]
    python3 scripts/system.py https://www.example.com --html startseite.html [--kopf kopfzeilen.txt] [...]

Live: lädt die Startseite (urllib, beachtet HTTPS_PROXY) und liest Quelltext, Server-Kopfzeilen (HTTP Response Header)
und Cookie-Namen. Nur die öffentliche Startseite, nichts ausprobieren, keine Login-Pfade.
Ist die Domain von hier nicht erreichbar (Proxy, Sperre), ohne Umgebung zu ändern einen dieser Wege nehmen:
  --browser auszug.json  Im Browser mit deutscher IP (ohnehin für die Consent-Messung offen) die Startseite öffnen und
                         BROWSER_JS (unten, auch mit `--js` ausgeben) ausführen. Es holt den Original-Quelltext und die
                         Kopfzeilen per fetch derselben Adresse und gibt nur die Zeilen mit Merkmalen zurück (klein).
                         Die Rückgabe unverändert als Datei speichern.
  --html startseite.html Quelltext aus Datei, etwa OpenSEO scrape_page mit includeHtml: true (gerenderter Quelltext,
                         ohne Kopfzeilen; dann --quelle "OpenSEO scrape_page" angeben).

Ausgabe: JSON nach stdout und, mit --aus, nach <ordner>/system-<JJJJ-MM-TT>.json (Rohbeleg). Mit --datenblatt
schreibt es das Feld `system` ins Datenblatt:
    {"name": "WordPress", "beschreibung": null, "id": "wordpress", "art": "cms|baukasten|shop|framework|editor", "version": "6.9" | null, "sicher": true,
     "merkmale": ["Generator-Tag „WordPress 6.9“", "Pfad /wp-content/ in 14 Dateiadressen"], "beleg": "…", "datum": "11.12.2026"}
Sicher heißt: mindestens zwei unabhängige Merkmale, davon eins stark (Generator-Tag, typischer Pfad, eindeutiger Header).
Sonst name = null und sicher = false: Der Bericht schreibt dann „nicht sicher erkennbar“, und ein Angebot „Reparieren“
setzt voraus, dass jemand das System vorher klärt. Mehrere Treffer (etwa WordPress mit WooCommerce und Elementor):
Hauptsystem = höchste Punktzahl unter art cms/baukasten/shop/framework, der Rest steht in `zusatz`.
Nur Standardbibliothek.
"""
import argparse, datetime, json, re, sys, urllib.request
from pathlib import Path

# (id, name, art, [(muster, wo, gewicht, merkmal)]) - wo: html, kopf (Header-Zeilen), cookie (Cookie-Namen), generator
# gewicht 2 = stark (eindeutig), 1 = schwach (nur zusammen mit einem weiteren Merkmal sicher)
SIGNATUREN = [
    ("wordpress", "WordPress", "cms", [
        (r"wordpress", "generator", 2, "Generator-Tag"),
        (r"/wp-content/", "html", 2, "Pfad /wp-content/"),
        (r"/wp-includes/", "html", 2, "Pfad /wp-includes/"),
        (r"api\.w\.org", "kopf", 2, "Header Link zur WordPress-REST-API (api.w.org)"),
        (r"api\.w\.org", "html", 1, "Verweis auf die WordPress-REST-API (api.w.org)"),
        (r"/wp-json/", "html", 1, "Pfad /wp-json/"),
        (r"^(wordpress_|wp-settings)", "cookie", 1, "Cookie wordpress_/wp-settings"),
    ]),
    ("typo3", "TYPO3", "cms", [
        (r"typo3", "generator", 2, "Generator-Tag"),
        (r"/typo3conf/", "html", 2, "Pfad /typo3conf/"),
        (r"/typo3temp/", "html", 2, "Pfad /typo3temp/"),
        (r"/_assets/[0-9a-f]{32}/", "html", 1, "Pfad /_assets/<Prüfsumme>/ (TYPO3 ab Version 12)"),
        (r"/fileadmin/", "html", 1, "Pfad /fileadmin/"),
        (r"this website is powered by typo3", "html", 2, "Quelltext-Kommentar „This website is powered by TYPO3“"),
        (r"^(fe_typo_user|be_typo_user)$", "cookie", 2, "Cookie fe_typo_user"),
    ]),
    ("joomla", "Joomla", "cms", [
        (r"joomla", "generator", 2, "Generator-Tag"),
        (r"/media/(jui|system)/js/", "html", 2, "Pfad /media/jui/ oder /media/system/js/"),
        (r"/components/com_", "html", 1, "Pfad /components/com_"),
        (r"/templates/[^/\"']+/", "html", 0.5, "Pfad /templates/"),
    ]),
    ("drupal", "Drupal", "cms", [
        (r"drupal", "generator", 2, "Generator-Tag"),
        (r"^x-(drupal-cache|drupal-dynamic-cache|generator: drupal)", "kopf", 2, "Header X-Drupal-Cache"),
        (r"data-drupal-", "html", 2, "Attribut data-drupal-"),
        (r"/sites/(default|all)/(files|themes|modules)/", "html", 1, "Pfad /sites/default/"),
        (r"^s?sess[0-9a-f]{32}", "cookie", 1, "Cookie SESS<Prüfsumme>"),
    ]),
    ("contao", "Contao", "cms", [
        (r"contao", "generator", 2, "Generator-Tag"),
        (r"/(assets|bundles)/contao", "html", 2, "Pfad /assets/contao oder /bundles/contao"),
        (r"this website is powered by contao", "html", 2, "Quelltext-Kommentar „powered by Contao“"),
    ]),
    ("neos", "Neos", "cms", [
        (r"neos", "generator", 2, "Generator-Tag"),
        (r"/_Resources/(Static|Persistent)/", "html", 2, "Pfad /_Resources/"),
        (r"^x-flow-powered", "kopf", 2, "Header X-Flow-Powered"),
    ]),
    ("craft", "Craft CMS", "cms", [
        (r"^x-powered-by: craft", "kopf", 2, "Header X-Powered-By: Craft CMS"),
        (r"^craftsessionid", "cookie", 2, "Cookie CraftSessionId"),
    ]),
    ("processwire", "ProcessWire", "cms", [
        (r"processwire", "generator", 2, "Generator-Tag"),
        (r"/site/(templates|assets)/", "html", 1, "Pfad /site/templates/"),
        (r"^x-powered-by: processwire", "kopf", 2, "Header X-Powered-By: ProcessWire"),
    ]),
    ("ghost", "Ghost", "cms", [(r"ghost", "generator", 2, "Generator-Tag"), (r"/ghost/api/", "html", 1, "Pfad /ghost/api/")]),
    ("kirby", "Kirby", "cms", [(r"kirby", "generator", 2, "Generator-Tag"), (r"/media/pages/", "html", 1, "Pfad /media/pages/")]),
    ("wix", "Wix", "baukasten", [
        (r"wix\.com", "generator", 2, "Generator-Tag"),
        (r"static\.(wixstatic|parastorage)\.com", "html", 2, "Dateien von wixstatic.com"),
        (r"^x-wix-", "kopf", 2, "Header X-Wix-"),
    ]),
    ("jimdo", "Jimdo", "baukasten", [
        (r"jimdo", "generator", 2, "Generator-Tag"),
        (r"(jimstatic\.com|jimcdn\.com|jimdo(site)?\.com)", "html", 2, "Dateien von jimstatic.com/jimcdn.com"),
    ]),
    ("squarespace", "Squarespace", "baukasten", [
        (r"squarespace", "generator", 2, "Generator-Tag"),
        (r"static1\.squarespace\.com", "html", 2, "Dateien von squarespace.com"),
    ]),
    ("webflow", "Webflow", "baukasten", [
        (r"webflow", "generator", 2, "Generator-Tag"),
        (r"data-wf-(site|page)", "html", 2, "Attribut data-wf-site"),
    ]),
    ("ionos", "IONOS MyWebsite", "baukasten", [
        (r"(ionos|1&1|mywebsite|website ?builder)", "generator", 2, "Generator-Tag"),
        (r"(mywebsite-editor\.com|website-editor\.net|ionos\.(de|com)/[^\"']*websitebuilder)", "html", 2, "Dateien des IONOS-Baukastens"),
    ]),
    ("strato", "STRATO Homepage-Baukasten", "baukasten", [
        (r"strato", "generator", 2, "Generator-Tag"),
        (r"(strato-editor\.com|sitebuilder\.strato)", "html", 2, "Dateien des STRATO-Baukastens"),
    ]),
    ("weebly", "Weebly", "baukasten", [(r"weebly", "generator", 2, "Generator-Tag"), (r"editmysite\.com", "html", 2, "Dateien von editmysite.com")]),
    ("webnode", "Webnode", "baukasten", [(r"webnode", "generator", 2, "Generator-Tag"), (r"webnode\.(com|page)", "html", 1, "Dateien von webnode")]),
    ("site123", "SITE123", "baukasten", [(r"site123", "html", 2, "Dateien von SITE123")]),
    ("hostinger", "Hostinger Website Builder", "baukasten", [(r"(hostinger|zyro)", "generator", 2, "Generator-Tag"), (r"(zyrosite\.com|userapp\.zyrosite)", "html", 2, "Dateien von zyrosite.com")]),
    ("shopify", "Shopify", "shop", [
        (r"cdn\.shopify\.com", "html", 2, "Dateien von cdn.shopify.com"),
        (r"^x-shopify-", "kopf", 2, "Header X-Shopify-"),
        (r"^_shopify_", "cookie", 2, "Cookie _shopify_"),
    ]),
    ("shopware", "Shopware", "shop", [
        (r"shopware", "generator", 2, "Generator-Tag"),
        (r"/bundles/storefront/", "html", 2, "Pfad /bundles/storefront/"),
        (r"^sw-", "kopf", 1, "Header sw-"),
    ]),
    ("magento", "Magento / Adobe Commerce", "shop", [
        (r"(mage/cookies|/static/version\d+/frontend/)", "html", 2, "Pfad /static/version…/frontend/"),
        (r"^x-magento-", "kopf", 2, "Header X-Magento-"),
    ]),
    ("prestashop", "PrestaShop", "shop", [(r"prestashop", "generator", 2, "Generator-Tag"), (r"prestashop", "html", 1, "Verweis auf PrestaShop")]),
    ("nextjs", "Next.js", "framework", [(r"next\.js", "generator", 2, "Generator-Tag"), (r"/_next/static/", "html", 2, "Pfad /_next/static/"), (r"^x-powered-by: next\.js", "kopf", 2, "Header X-Powered-By: Next.js")]),
    ("nuxt", "Nuxt", "framework", [(r"/_nuxt/", "html", 2, "Pfad /_nuxt/"), (r"window\.__nuxt__", "html", 2, "Skript window.__NUXT__")]),
    ("gatsby", "Gatsby", "framework", [(r"gatsby", "generator", 2, "Generator-Tag"), (r"id=\"___gatsby\"", "html", 2, "Element ___gatsby")]),
    ("astro", "Astro", "framework", [(r"astro", "generator", 2, "Generator-Tag"), (r"astro-island", "html", 2, "Element astro-island")]),
    ("hugo", "Hugo (statisch)", "framework", [(r"hugo", "generator", 2, "Generator-Tag")]),
    ("jekyll", "Jekyll (statisch)", "framework", [(r"jekyll", "generator", 2, "Generator-Tag")]),
    ("eleventy", "Eleventy (statisch)", "framework", [(r"eleventy", "generator", 2, "Generator-Tag")]),
    # Desktop-Editoren und Generatoren: erzeugen statische Seiten, das Generator-Tag ist meist das einzige Merkmal (allein sicher)
    ("freeway", "Freeway (Desktop-Editor, statische Seiten)", "editor", [(r"freeway", "generator", 3, "Generator-Tag")]),
    ("muse", "Adobe Muse (Desktop-Editor, eingestellt)", "editor", [(r"adobe muse", "generator", 3, "Generator-Tag"), (r"museutils|muse_", "html", 1, "Skript museutils")]),
    ("rapidweaver", "RapidWeaver (Desktop-Editor)", "editor", [(r"rapidweaver", "generator", 3, "Generator-Tag")]),
    ("sparkle", "Sparkle (Desktop-Editor)", "editor", [(r"^sparkle", "generator", 3, "Generator-Tag")]),
    ("blocs", "Blocs (Desktop-Editor)", "editor", [(r"^blocs", "generator", 3, "Generator-Tag")]),
    ("websitex5", "WebSite X5 (Desktop-Editor)", "editor", [(r"website x5|incomedia", "generator", 3, "Generator-Tag")]),
    ("zeta", "Zeta Producer (Desktop-Editor)", "editor", [(r"zeta producer", "generator", 3, "Generator-Tag")]),
    ("netobjects", "NetObjects Fusion (Desktop-Editor)", "editor", [(r"netobjects", "generator", 3, "Generator-Tag")]),
    ("frontpage", "Microsoft FrontPage (eingestellt)", "editor", [(r"frontpage", "generator", 3, "Generator-Tag")]),
    ("iweb", "Apple iWeb (eingestellt)", "editor", [(r"iweb", "generator", 3, "Generator-Tag")]),
    ("dreamweaver", "Adobe Dreamweaver", "editor", [(r"dreamweaver", "generator", 3, "Generator-Tag"), (r"mm_swapimage|mm_preloadimages", "html", 1, "Dreamweaver-Skript MM_")]),
    # Zusätze: nie Hauptsystem, nur in `zusatz`
    ("woocommerce", "WooCommerce", "zusatz", [(r"woocommerce", "generator", 2, "Generator-Tag"), (r"/plugins/woocommerce/", "html", 2, "Pfad /plugins/woocommerce/")]),
    ("elementor", "Elementor", "zusatz", [(r"elementor", "generator", 2, "Generator-Tag"), (r"/plugins/elementor/", "html", 2, "Pfad /plugins/elementor/")]),
    ("divi", "Divi", "zusatz", [(r"/themes/divi/", "html", 2, "Pfad /themes/Divi/")]),
    ("wpbakery", "WPBakery", "zusatz", [(r"wpbakery|js_composer", "html", 2, "Pfad js_composer")]),
]
HAUPT = ("cms", "baukasten", "shop", "framework", "editor")

# Im Browser ausführen (javascript_tool o. ä.) auf der Startseite. Gibt JSON als Text zurück: Adresse, Kopfzeilen,
# Cookie-Namen und nur die Quelltextzeilen mit einem Merkmal (je höchstens 240 Zeichen, höchstens 60 Zeilen).
BROWSER_JS = r"""(async () => {
  const r = await fetch(location.href, { cache: 'no-store', credentials: 'include' }); const t = await r.text();
  const re = /generator|wp-content|wp-includes|wp-json|api\.w\.org|typo3|fileadmin|\/_assets\/|joomla|\/media\/(jui|system)|com_|drupal|\/sites\/(default|all)|contao|_Resources|craft|processwire|wixstatic|parastorage|jimdo|jimstatic|jimcdn|squarespace|data-wf-|webflow|mywebsite|website-editor|strato|editmysite|webnode|site123|zyro|shopify|shopware|bundles\/|mage\/|static\/version|prestashop|_next\/|_nuxt|__nuxt__|gatsby|astro|powered by|elementor|woocommerce|\/themes\/|js_composer|\/site\/templates|\/media\/pages|ghost/i;
  const zeilen = t.split(/>\s*</).filter((z) => re.test(z)).map((z) => '<' + z.slice(0, 240) + '>').slice(0, 60);
  return JSON.stringify({ url: location.href, status: r.status, kopfzeilen: [...r.headers].map(([k, v]) => k + ': ' + v),
    cookies: document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter(Boolean), zeilen });
})()"""


def laden(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (website-check)", "Accept-Language": "de"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        kopf = [f"{k}: {v}" for k, v in r.headers.items()]
        return r.geturl(), r.status, kopf, r.read(3_000_000).decode("utf-8", "replace")


def generatoren(html):
    out = []
    for m in re.finditer(r"<meta\b[^>]*>", html, re.I):
        tag = m.group(0)
        if re.search(r"name\s*=\s*[\"']?generator", tag, re.I):
            c = re.search(r"content\s*=\s*([\"'])(.*?)\1", tag, re.I | re.S)
            if c:
                out.append(c.group(2).strip())
    return out


def version_aus(generator, name):
    # Nur eine Zahl direkt hinter dem Namen: „WordPress 6.9“ -> 6.9, „TYPO3 CMS“ -> keine, „Drupal 10 (…)“ -> 10
    wort = re.escape(name.split()[0].rstrip("!"))
    m = re.search(wort + r"!?(?:\s+[a-z]+)?\s*v?(\d+(?:\.\d+){0,2})\b", generator or "", re.I)
    return m.group(1) if m else None


def erkennen(html, kopf=(), cookies=()):
    kopf_l = [k.lower() for k in kopf]
    gens = generatoren(html)
    gen_l = [g.lower() for g in gens]
    html_l = html.lower()
    treffer = []
    for sid, name, art, regeln in SIGNATUREN:
        merk, punkte, version, staerke = [], 0.0, None, False
        for muster, wo, gew, text in regeln:
            if wo == "generator":
                g = next((x for x, xl in zip(gens, gen_l) if re.search(muster, xl)), None)
                if g:
                    merk.append(f"{text} „{g}“"); punkte += gew; staerke = True
                    version = version or version_aus(g, name)
            elif wo == "html":
                n = len(re.findall(muster, html_l))
                if n:
                    merk.append(f"{text} ({n}× im Quelltext)"); punkte += gew; staerke = staerke or gew >= 2
            elif wo == "kopf":
                z = next((k for k, kl in zip(kopf, kopf_l) if re.search(muster, kl)), None)
                if z:
                    merk.append(f"{text} ({z[:80]})"); punkte += gew; staerke = staerke or gew >= 2
            elif wo == "cookie":
                c = next((c for c in cookies if re.search(muster, c.lower())), None)
                if c:
                    merk.append(f"{text} ({c})"); punkte += gew; staerke = staerke or gew >= 2
        if merk:
            treffer.append({"id": sid, "name": name, "art": art, "punkte": punkte, "version": version,
                            "merkmale": merk, "sicher": staerke and punkte >= 3 and (len(merk) >= 2 or art == "editor")})
    haupt = sorted([t for t in treffer if t["art"] in HAUPT], key=lambda t: -t["punkte"])
    zusatz = [t["name"] for t in treffer if t["art"] == "zusatz"]
    # Technik nebenbei (kein System): Server und Sprache aus den Kopfzeilen
    technik = [k for k in kopf if re.match(r"^(server|x-powered-by):", k.lower())]
    technik += [f"Cookie {c} (PHP)" for c in cookies if c.upper() == "PHPSESSID"]
    if haupt and haupt[0]["sicher"] and not (len(haupt) > 1 and haupt[1]["sicher"] and haupt[1]["art"] == haupt[0]["art"]):
        h = haupt[0]
        name, _, beschr = h["name"].partition(" (")
        return {"name": name, "beschreibung": beschr.rstrip(")") or None, "id": h["id"], "art": h["art"], "version": h["version"], "sicher": True,
                "merkmale": h["merkmale"], "zusatz": zusatz, "technik": technik, "kandidaten": haupt}
    # Unbekanntes Generator-Tag: nur als Vermutung nennen
    vermutung = haupt[0]["name"] if haupt else (f"Generator-Tag „{gens[0]}“" if gens else None)
    return {"name": None, "beschreibung": None, "id": None, "art": None, "version": None, "sicher": False,
            "vermutung": vermutung, "merkmale": haupt[0]["merkmale"] if haupt else [],
            "zusatz": zusatz, "technik": technik, "kandidaten": haupt}


def main():
    p = argparse.ArgumentParser(description="System hinter einer Website erkennen (mit Beleg)")
    p.add_argument("url", nargs="?")
    p.add_argument("--html", help="Quelltext der Startseite aus Datei (z. B. OpenSEO scrape_page includeHtml)")
    p.add_argument("--browser", help="Rückgabe von BROWSER_JS aus dem Browser mit deutscher IP (JSON-Datei)")
    p.add_argument("--js", action="store_true", help="nur BROWSER_JS ausgeben")
    p.add_argument("--kopf", help="Kopfzeilen aus Datei (Ausgabe von curl -sI oder Browser-Mitschnitt)")
    p.add_argument("--quelle", help="Wie der Quelltext geholt wurde, für den Beleg (Standard: Abruf durch system.py bzw. Datei)")
    p.add_argument("--aus", help="Ordner für den Rohbeleg system-<datum>.json (z. B. <kundenordner>/belege)")
    p.add_argument("--datenblatt", help="check-daten.json: Feld system schreiben")
    a = p.parse_args()
    if a.js:
        print(BROWSER_JS); return
    if not a.url:
        p.error("url fehlt")
    heute = datetime.date.today()
    kopf, status, url_end, br_cookies = [], None, a.url, []
    if a.browser:
        b = json.loads(Path(a.browser).read_text(encoding="utf-8"))
        b = json.loads(b) if isinstance(b, str) else b
        html, kopf, status, url_end, br_cookies = "\n".join(b.get("zeilen", [])), list(b.get("kopfzeilen", [])), b.get("status"), b.get("url", a.url), b.get("cookies", [])
        quelle = a.quelle or "Quelltext und Kopfzeilen der Startseite im Browser"
    elif a.html:
        html = Path(a.html).read_text(encoding="utf-8", errors="replace")
        quelle = a.quelle or "gespeicherter Quelltext der Startseite"
    else:
        try:
            url_end, status, kopf, html = laden(a.url)
        except Exception as e:
            sys.exit(f"Startseite nicht abrufbar ({e}). Quelltext über OpenSEO scrape_page (includeHtml: true) holen und mit --html übergeben.")
        quelle = a.quelle or "Abruf der Startseite mit Server-Kopfzeilen"
    if a.kopf:
        kopf += [z.strip() for z in Path(a.kopf).read_text(encoding="utf-8", errors="replace").splitlines() if ":" in z]
    cookies = [re.split(r"[=;]", k.split(":", 1)[1].strip())[0] for k in kopf if k.lower().startswith("set-cookie:")] + br_cookies
    e = erkennen(html, kopf, cookies)
    datum = heute.strftime("%d.%m.%Y")
    if e["sicher"]:
        e["beleg"] = f"{quelle} ({url_end}), {datum}: " + "; ".join(e["merkmale"][:3])
    else:
        e["beleg"] = f"{quelle} ({url_end}), {datum}: kein eindeutiges Merkmal" + (f" (Hinweise auf {e['vermutung']}: {'; '.join(e['merkmale'][:2])})" if e.get("vermutung") else "")
    e["datum"] = datum
    roh = {"url": a.url, "url_end": url_end, "status": status, "abgerufen": datetime.datetime.now().isoformat(timespec="seconds"),
           "quelle": quelle, "kopfzeilen": kopf, "generator": generatoren(html), "ergebnis": e}
    if a.aus:
        Path(a.aus).mkdir(parents=True, exist_ok=True)
        ziel = Path(a.aus) / f"system-{heute.isoformat()}.json"
        ziel.write_text(json.dumps(roh, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"Beleg: {ziel}", file=sys.stderr)
    if a.datenblatt:
        d = json.loads(Path(a.datenblatt).read_text(encoding="utf-8"))
        d["system"] = {k: e.get(k) for k in ("name", "beschreibung", "id", "art", "version", "sicher", "vermutung", "merkmale", "zusatz", "technik", "beleg", "datum")}
        Path(a.datenblatt).write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"Datenblatt: system = {e['name'] or 'nicht sicher erkennbar'}", file=sys.stderr)
    print(json.dumps({k: v for k, v in e.items() if k != "kandidaten"}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
