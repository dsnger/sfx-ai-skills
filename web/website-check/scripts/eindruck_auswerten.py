# eindruck_auswerten.py <hauptseiten.json>: Anteile für Lesbarkeit und Gliederung
# Seiten-Anteil gewichtet (Startseite doppelt). Absatz-Anteil über alle Hauptseiten, Computer und Handy zusammen.
# Punkte nach Anteil (Startseite zählt doppelt): 0 % = 2 (gut), unter 25 % = 1,5, ab 25 % oder Startseite betroffen = 1, ab 50 % = 0,5, ab 75 % = 0.
# Zeilenabstand: empfohlen 1,5, Toleranz bis 1,4 (schriftabhängig); Großtexte ab 24 px zählen nicht.
# Stufe folgt den Punkten: 2 gut, 1 bis 1,5 ausbaufähig, 0 bis 0,5 dringend. Jeder genannte Mangel kostet also Punkte.
import json, sys
d = json.load(open(sys.argv[1])); S = [x for x in d['seiten'] if 'laengsterAbschnitt' in x]
g = lambda x: 2 if x.get('start') else 1
tot = sum(g(x) for x in S)
def punkte(anteil, start=False): return 0 if anteil >= .75 else .5 if anteil >= .5 else 1 if anteil >= .25 or start else 1.5 if anteil > 0 else 2
def stufe(anteil, start=False): x = punkte(anteil, start); return {'p': x, 's': 'gut' if x >= 2 else 'ausbaufaehig' if x >= 1 else 'dringend'}
bet = [x for x in S if x['laengsterAbschnitt'] > 500]
a = sum(g(x) for x in bet) / tot
r = {'seiten': len(S), 'gliederung': {'anteil': round(a * 100), 'stufe': stufe(a, any(x.get('start') for x in bet)), 'betroffen': [(x['url'], x['laengsterAbschnitt']) for x in bet]}}
# Absätze am Computer und auf dem Handy. Die Zeilenlänge zählt nur am Computer (auf dem Handy ist sie durch die Breite begrenzt).
A = [a for x in S for a in x.get('absaetze', [])]
AH = [a for x in S for a in x.get('handy', {}).get('absaetze', [])]
startseite = next((x for x in S if x.get('start')), None)
for k, f in [('zeilenabstand', lambda a: a['zeilenabstand'] < 1.4 and a.get('schrift', 16) < 24), ('zeilenlaenge', lambda a: a['zeichenProZeile'] > 80), ('blocksatz', lambda a: a['blocksatz'])]:
    menge = A if k == 'zeilenlaenge' else A + AH; n = len(menge) or 1
    m = [a for a in menge if f(a)]
    start_absaetze = (startseite or {}).get('absaetze', []) + ([] if k == 'zeilenlaenge' else (startseite or {}).get('handy', {}).get('absaetze', []))
    startb = any(f(a) for a in start_absaetze)
    r[k] = {'absaetze': len(menge), 'betroffen': len(m), 'anteil': round(len(m) / n * 100), 'startseite_betroffen': startb, 'stufe': stufe(len(m) / n, startb), 'werte': sorted({a['zeilenabstand'] if k == 'zeilenabstand' else a['zeichenProZeile'] for a in m})[:3] + (['…'] if len(m) > 3 else [])}
kl = [x for x in S if x.get('klein') or x.get('handy', {}).get('klein') or x.get('kleinText') or x.get('handy', {}).get('kleinText')]
ak = sum(g(x) for x in kl) / tot
r['klein'] = {'anteil': round(ak * 100), 'stufe': stufe(ak, any(x.get('start') for x in kl)), 'seiten': [(x['url'], sorted({k['px'] for k in x.get('klein', []) + x.get('handy', {}).get('klein', []) + x.get('kleinText', []) + x.get('handy', {}).get('kleinText', [])}), [k['text'] for k in (x.get('klein', []) + x.get('kleinText', []) + x.get('handy', {}).get('kleinText', []))][:4]) for x in kl]}
print(json.dumps(r, ensure_ascii=False, indent=1))
