# gliederung.py <ordner mit sitemap.xml, meist kundenordner/belege> <ausgabe.json>: alle Seiten aus den Sitemaps, längster Textabschnitt ohne Zwischenüberschrift je Seite
import sys, re, glob, json, requests
from bs4 import BeautifulSoup, NavigableString
ordner, aus = sys.argv[1], sys.argv[2]
urls = []
for f in glob.glob(ordner + '/*sitemap*.xml'):
    for u in re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', open(f, encoding='utf-8', errors='ignore').read()):
        if 'sitemap' in u or re.search(r'\.(jpe?g|png|webp|gif|svg|pdf)$', u, re.I): continue
        if u not in urls: urls.append(u)
if not urls:  # Index nachladen
    for f in glob.glob(ordner + '/*sitemap*.xml'):
        for sm in re.findall(r'<loc>\s*([^<\s]+sitemap[^<\s]*)\s*</loc>', open(f).read()):
            try: t = requests.get(sm, timeout=30).text
            except Exception: continue
            for u in re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', t):
                if 'sitemap' in u or re.search(r'\.(jpe?g|png|webp|gif|svg|pdf)$', u, re.I): continue
                if u not in urls: urls.append(u)
if not urls and glob.glob(ordner + '/crawl.json'):  # ohne Sitemap: gecrawlte Seiten
    urls = [p['url'] for p in json.load(open(ordner + '/crawl.json'))['pages'] if p.get('status') == 200]
RECHT = re.compile(r'datenschutz|impressum|agb|widerruf|privacy|cookie', re.I)
urls = [u for u in urls if not RECHT.search(u)]
H = re.compile(r'^h[1-6]$')
erg = []
for u in urls:
    try:
        r = requests.get(u, timeout=30, headers={'User-Agent': 'Mozilla/5.0 (Webseiten-Check)'})
    except Exception as e:
        erg.append({'url': u, 'fehler': str(e)[:80]}); continue
    if r.status_code != 200 or 'html' not in r.headers.get('content-type', ''):
        erg.append({'url': u, 'status': r.status_code}); continue
    s = BeautifulSoup(r.text, 'html.parser')
    for t in s(['script', 'style', 'noscript', 'header', 'footer', 'nav', 'form', 'svg', 'template']): t.decompose()
    for t in s.select('[class*=cookie],[id*=cookie],[class*=borlabs],[id*=borlabs]'):
        if t.name not in ('html', 'body') and not t.decomposed and len(t.get_text(' ').split()) < 400: t.decompose()
    body = s.body or s
    abschnitte, akt = [], 0
    for el in body.descendants:
        if getattr(el, 'name', None) and H.match(el.name):
            abschnitte.append(akt); akt = 0
        elif isinstance(el, NavigableString) and not any(H.match(p.name or '') for p in el.parents if p is not None and p.name):
            akt += len(el.split())
    abschnitte.append(akt)
    erg.append({'url': u, 'woerter': sum(abschnitte), 'laengster_abschnitt': max(abschnitte)})
json.dump({'seiten': erg}, open(aus, 'w'), indent=1, ensure_ascii=False)
ok = [e for e in erg if 'laengster_abschnitt' in e]
print(len(urls), 'URLs,', len(ok), 'gemessen; >500:', sum(e['laengster_abschnitt'] > 500 for e in ok), '>1000:', sum(e['laengster_abschnitt'] > 1000 for e in ok))
