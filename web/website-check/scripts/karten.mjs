// karten.mjs <ausgabe.json> <url1> [url2 ...]: Klickflächen von Karten (Kacheln), Elemente, die wie ein Button aussehen, aber nichts tun, und Hover am Logo
//
// Regel: Entweder ist die ganze Karte der Link (Zeiger auf der ganzen Fläche), oder nur die Überschrift ist ein Link.
// Dann gibt es keinen Button („Details“, „Mehr“), der nichts tut.
//
// Je Seite (Computer, 1440 px):
// - Karten: mindestens 2 gleichartige Geschwister (gleicher Tag und gleiche Klassen) mit Link, je mindestens 120 × 80 px.
//   Auf 5 × 5 Punkten je Karte wird geprüft, ob dort ein Link liegt und ob der Zeiger eine Hand ist.
// - Schein-Buttons: Elemente in Karten, die wie ein Button aussehen (Button-Wort oder Fläche mit Hintergrund bzw. Rahmen,
//   Innenabstand und kurzem Text), aber weder Link noch Button sind. Jeder Verdacht wird angeklickt: Ändert sich weder
//   die Adresse noch die Seite, gilt er als „tut nichts“.
// Ergebnis je Kartengruppe: art = ganz | nur_teile | ohne_zeiger; tote_buttons mit Text. Screenshot der Karten bleibt Pflicht.
// Logo: Das Logo in der Kopfzeile verändert sich beim Darüberfahren nicht (keine Unterstreichung, Farbe, Deckkraft,
// Größe), auch wenn es aus Text besteht. Gemessen werden die berechneten Stile vor und nach dem Hover.
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const [out, ...urls] = process.argv.slice(2)
if (!out || !urls.length) { console.error('Aufruf: node karten.mjs <ausgabe.json> <url1> [url2 ...]'); process.exit(1) }
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined })
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const ablehnen = async () => { for (const re of [/Alle ablehnen/i, /^Ablehnen/i, /Nur (notwendige|essenzielle)/i, /Verweigern/i]) { const x = p.getByRole('button', { name: re }); if (await x.count().catch(() => 0)) { await x.first().click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(500); return } } }

function analysieren() {
  const BUTTONWORT = /^(details?|mehr|mehr erfahren|mehr lesen|weiterlesen|weiter|ansehen|anzeigen|zum angebot|zur seite|jetzt [a-zäöü]+|buchen|anfragen|entdecken|info(s|rmationen)?|read more|learn more|view|more|book|go)\b/i
  const klickbar = (el) => el && el.closest('a[href], button, [role=button], [role=link], [onclick], label, summary')
  const sichtbar = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
  const schluessel = (el) => el.tagName + '.' + [...el.classList].sort().join('.')
  const name = (el) => (el.innerText || '').trim().split('\n')[0].slice(0, 60)
  // Kartengruppen finden
  const gruppen = new Map()
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('header, nav, footer')) continue
    const r = el.getBoundingClientRect()
    if (r.width < 120 || r.height < 80 || r.width > innerWidth * 0.8) continue
    if (!el.parentElement || !(el.matches('a[href]') || el.querySelector('a[href]'))) continue
    const k = schluessel(el.parentElement) + ' > ' + schluessel(el)
    if (!gruppen.has(k)) gruppen.set(k, { eltern: el.parentElement, karten: [] })
    const g = gruppen.get(k)
    if (g.eltern === el.parentElement) g.karten.push(el)
  }
  const kandidaten = [...gruppen.values()].filter((g) => g.karten.length >= 2 && g.karten.every(sichtbar))
  // Nur äußerste Gruppen (keine Karten in Karten)
  const alle = new Set(kandidaten.flatMap((g) => g.karten))
  const aussen = kandidaten.filter((g) => !g.karten.some((k) => { let x = k.parentElement; while (x) { if (alle.has(x)) return true; x = x.parentElement } return false }))
  const ergebnis = []
  for (const g of aussen.slice(0, 12)) {
    const karten = []
    for (const k of g.karten.slice(0, 6)) {
      k.scrollIntoView({ block: 'center' })
      const r = k.getBoundingClientRect()
      let link = 0, hand = 0, n = 0, handOhneLink = 0
      for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) {
        const x = r.left + (r.width * i) / 6, y = r.top + (r.height * j) / 6
        const hit = document.elementFromPoint(x, y)
        if (!hit || !k.contains(hit) && hit !== k) continue
        n++
        const l = !!klickbar(hit) || k.matches('a[href]')
        const h = getComputedStyle(hit).cursor === 'pointer'
        if (l) link++
        if (h) hand++
        if (h && !l) handOhneLink++
      }
      const tote = []
      for (const el of k.querySelectorAll('*')) {
        if (!sichtbar(el) || klickbar(el) || k.matches('a[href]')) continue
        const t = (el.innerText || '').trim()
        if (!t || t.length > 30 || el.children.length > 2) continue
        const s = getComputedStyle(el)
        const flaeche = (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== getComputedStyle(k).backgroundColor) || parseFloat(s.borderTopWidth) > 0
        const wieButton = BUTTONWORT.test(t) && (flaeche || parseFloat(s.paddingLeft) >= 8 || /btn|button/i.test(el.className)) || (flaeche && parseFloat(s.paddingLeft) >= 8 && parseFloat(s.borderTopLeftRadius) > 0 && /btn|button|more|details?/i.test(el.className + ' ' + t))
        if (wieButton && ![...el.querySelectorAll('*')].some((c) => klickbar(c))) {
          const rr = el.getBoundingClientRect()
          tote.push({ text: t, x: Math.round(rr.left + rr.width / 2 + scrollX), y: Math.round(rr.top + rr.height / 2 + scrollY), zeiger: s.cursor })
        }
      }
      karten.push({ titel: name(k), punkte: n, anteil_link: n ? +(link / n).toFixed(2) : 0, anteil_hand: n ? +(hand / n).toFixed(2) : 0, hand_ohne_link: handOhneLink, verdacht: tote.filter((t, i, a) => a.findIndex((u) => u.text === t.text && u.x === t.x) === i) })
    }
    ergebnis.push({ gruppe: schluessel(g.karten[0]), anzahl: g.karten.length, karten })
  }
  return ergebnis
}

const LOGO_STILE = ['textDecorationLine', 'color', 'opacity', 'transform', 'filter', 'backgroundColor', 'fontWeight', 'letterSpacing']
async function logoPruefen() {
  const sel = await p.evaluate(() => {
    const kopf = document.querySelector('header') || document.body
    const kand = [...kopf.querySelectorAll('a[href]')].filter((a) => { const r = a.getBoundingClientRect(); return r.width > 0 && r.top < 200 })
    const heim = (a) => { try { const u = new URL(a.href); return u.host === location.host && /^\/?(index\.\w+)?$/.test(u.pathname.replace(/^\/[a-z]{2}\/?$/, '/')) } catch { return false } }
    const klassen = (a) => [a, ...a.querySelectorAll('*')].map((e) => (e.getAttribute('class') || '') + ' ' + (e.id || '') + ' ' + (e.getAttribute('alt') || '')).join(' ')
    const logo = kand.find((a) => (/logo|brand|marke/i.test(klassen(a)) || a.querySelector('img, svg')) && heim(a)) || kand.find(heim)
    if (!logo) return null
    logo.setAttribute('data-karten-logo', '1')
    return { text: (logo.innerText || '').trim().slice(0, 40), bild: !!logo.querySelector('img, svg') }
  })
  if (!sel) return { gefunden: false }
  const stile = () => p.evaluate((keys) => [document.querySelector('[data-karten-logo]'), ...document.querySelectorAll('[data-karten-logo] *')].map((e) => { const s = getComputedStyle(e); return Object.fromEntries(keys.map((k) => [k, s[k]])) }), LOGO_STILE)
  await p.mouse.move(0, 0); await p.waitForTimeout(400)
  const vorher = await stile()
  await p.hover('[data-karten-logo]').catch(() => {}); await p.waitForTimeout(800)
  const nachher = await stile()
  const aenderungen = []
  vorher.forEach((v, i) => { for (const k of LOGO_STILE) if (nachher[i] && v[k] !== nachher[i][k]) aenderungen.push(`${k}: ${v[k]} → ${nachher[i][k]}`) })
  return { gefunden: true, ...sel, veraendert: aenderungen.length > 0, aenderungen: [...new Set(aenderungen)] }
}

const seiten = []
for (const url of urls) {
  try {
    await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(2500); await ablehnen()
    const logo = await logoPruefen()
    const gruppen = await p.evaluate(analysieren)
    // Verdacht anklicken: tut der Schein-Button etwas?
    for (const g of gruppen) for (const k of g.karten) for (const v of k.verdacht.slice(0, 2)) {
      try {
        await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(1500); await ablehnen()
        await p.evaluate(([x, y]) => window.scrollTo(0, y - innerHeight / 2), [v.x, v.y])
        const vorher = await p.evaluate(() => [location.href, document.body.innerHTML.length])
        const seitenVorher = ctx.pages().length
        const sy = await p.evaluate(() => scrollY)
        await p.mouse.click(v.x, v.y - sy)
        await p.waitForTimeout(1500)
        const nachher = await p.evaluate(() => [location.href, document.body.innerHTML.length])
        v.tut_nichts = vorher[0] === nachher[0] && Math.abs(vorher[1] - nachher[1]) < 50 && ctx.pages().length === seitenVorher
      } catch (e) { v.tut_nichts = null; v.fehler = e.message.split('\n')[0] }
      for (const extra of ctx.pages().slice(1)) await extra.close()
    }
    for (const g of gruppen) {
      const ks = g.karten
      const ganz = ks.every((k) => k.anteil_link >= 0.8)
      const zeiger = ks.every((k) => k.anteil_hand >= Math.min(k.anteil_link, 0.8))
      g.art = ganz ? (zeiger ? 'ganz' : 'ohne_zeiger') : 'nur_teile'
      g.tote_buttons = ks.flatMap((k) => k.verdacht.filter((v) => v.tut_nichts).map((v) => `${k.titel}: „${v.text}“`))
    }
    seiten.push({ url, logo, gruppen })
    console.log(url, logo.gefunden ? (logo.veraendert ? 'Logo ändert sich beim Hover: ' + logo.aenderungen.join(', ') : 'Logo unverändert') : 'Logo nicht gefunden', '|', gruppen.map((g) => `${g.gruppe} ×${g.anzahl}: ${g.art}${g.tote_buttons.length ? ', tote Buttons: ' + g.tote_buttons.length : ''}`).join(' | ') || 'keine Karten')
  } catch (e) { seiten.push({ url, fehler: e.message.split('\n')[0] }); console.log(url, 'FEHLER', e.message.split('\n')[0]) }
}
fs.writeFileSync(out, JSON.stringify({ gemessen: new Date().toISOString(), seiten }, null, 1))
await b.close()
