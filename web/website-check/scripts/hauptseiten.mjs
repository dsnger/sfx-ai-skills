// Hauptseiten auswählen und Lesbarkeit/Gliederung messen: node hauptseiten.mjs <start-url> <ausgabe.json> [--angebot wort1,wort2]
// --angebot: Angebotswörter aus dem Branchenprofil (Feld angebot_woerter), ergänzen die allgemeine Liste.
// Auswahl: Startseite (doppelt gewichtet) + erste Menüebene + Angebotsseiten aus zweiter Ebene, ergänzt um häufig verlinkte Seiten.
// Ohne Rechtstexte, Blogartikel, Archive, Einzeltermine. Höchstens 12 Seiten neben der Startseite.
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const [start, out] = process.argv.slice(2)
const extraIdx = process.argv.indexOf('--angebot')
const extra = extraIdx > -1 ? process.argv[extraIdx + 1].split(',').map((w) => w.trim().replace(/[^\p{L}0-9-]/gu, '')).filter(Boolean) : []
const MAX = 12
const AUSSCHLUSS = /datenschutz|impressum|agb|widerruf|privacy|cookie|kontakt|anfahrt|login|warenkorb|cart|checkout|mein-konto|account|\/blog\/|\/news\/|\/category\/|\/tag\/|\/author\/|\/page\/\d|\/feed|\.(pdf|jpe?g|png|zip)$|#|mailto:|tel:/i
const ANGEBOT = new RegExp(['leistung', 'angebot', 'produkt', 'service', 'preise', 'beratung', 'ausbildung', 'training', 'seminar', 'workshop', 'course', 'termine', ...extra].join('|'), 'i')
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined })
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const ablehnen = async () => { for (const re of [/Alle ablehnen/i, /^Ablehnen/i, /Nur (notwendige|essenzielle)/i, /Verweigern/i]) { const x = p.getByRole('button', { name: re }); if (await x.count().catch(() => 0)) { await x.first().click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(500); return } } }
const norm = (u) => { try { const x = new URL(u, start); x.hash = ''; x.search = ''; return x.href.replace(/\/$/, '') } catch { return null } }
const host = new URL(start).hostname.replace(/^www\./, '')
const eigen = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') === host } catch { return false } }

await p.goto(start, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(2500); await ablehnen()
// Menü: Links in nav/header, Ebene = Anzahl umschließender ul/ol innerhalb des Menüs
const menue = await p.evaluate(() => {
  const roots = [...document.querySelectorAll('nav, header, [role=navigation], [class*=menu], [id*=menu]')].filter((e) => !e.closest('footer'))
  const seen = new Map()
  for (const r of roots) for (const a of r.querySelectorAll('a[href]')) {
    let lvl = 0; for (let e = a.parentElement; e && e !== r; e = e.parentElement) if (e.tagName === 'UL' || e.tagName === 'OL') lvl++
    const t = (a.innerText || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60)
    const prev = seen.get(a.href); if (!prev || lvl < prev.ebene) seen.set(a.href, { href: a.href, text: t, ebene: Math.max(1, lvl) })
  }
  return [...seen.values()]
})
// Alle Links der Startseite (für Häufigkeit)
const zaehlen = async () => p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href))
const haeufig = new Map()
const addLinks = (arr) => { for (const h of arr) { const n = h && h.startsWith('http') ? h.replace(/[#?].*$/, '').replace(/\/$/, '') : null; if (n) haeufig.set(n, (haeufig.get(n) || 0) + 1) } }
addLinks(await zaehlen())

const startN = norm(start)
const kandidaten = []
for (const m of menue) {
  const n = norm(m.href); if (!n || !eigen(n) || n === startN || AUSSCHLUSS.test(n)) continue
  if (kandidaten.some((k) => k.url === n)) continue
  kandidaten.push({ url: n, text: m.text, ebene: m.ebene, angebot: ANGEBOT.test(n + ' ' + m.text) })
}
// Häufigkeit über die Menüseiten der ersten Ebene ergänzen
for (const k of kandidaten.filter((k) => k.ebene === 1).slice(0, 10)) { try { await p.goto(k.url, { waitUntil: 'domcontentloaded', timeout: 30000 }); addLinks(await zaehlen()) } catch {} }
for (const k of kandidaten) k.links = haeufig.get(k.url) || 0

const ebene1 = kandidaten.filter((k) => k.ebene === 1)
const angebot2 = kandidaten.filter((k) => k.ebene > 1 && k.angebot).sort((a, b) => b.links - a.links)
// Menüseiten der ersten Ebene (nach Verlinkung), dann Angebotsübersichten der zweiten Ebene; Detailseiten höchstens 3
const istDetail = (u) => /\/(produkt|product)\/|buchung|booking/i.test(u) || (extra.length > 0 && new RegExp(`/(${extra.join('|')})[^/]*/[^/]+`, 'i').test(u))
let auswahl = ebene1.filter((k) => !istDetail(k.url)).sort((a, b) => b.links - a.links).slice(0, MAX - 3)
const ueb = angebot2.filter((k) => !istDetail(k.url))
const dets = kandidaten.filter((k) => istDetail(k.url)).sort((a, b) => b.links - a.links || a.ebene - b.ebene)
for (const k of ueb) { if (auswahl.length >= MAX - 3) break; auswahl.push(k) }
for (const k of dets.slice(0, 3)) { if (auswahl.length >= MAX) break; k.detail = true; auswahl.push(k) }
// Conversion: mindestens eine Detailseite eines buchbaren Angebots (Link aus Angebotsübersicht mit Buchen/Details oder Produkt-URL)
const DETAIL = new RegExp(`/(${['produkt', 'product', 'course', 'angebot', 'leistung', 'seminar', ...extra].join('|')})[^/]*/[^/]+|buchen|booking|buchung`, 'i')
if (!auswahl.some((k) => k.detail)) {
  const quellen = [startN, ...auswahl.filter((k) => k.angebot).map((k) => k.url)].slice(0, 6)
  const det = new Map()
  for (const q of quellen) { try { await p.goto(q, { waitUntil: 'domcontentloaded', timeout: 30000 }); for (const h of await p.evaluate(() => [...document.querySelectorAll('main a[href], article a[href], .content a[href], #main a[href], a[href]')].filter((a) => !a.closest('header,nav,footer')).map((a) => a.href))) { const n = norm(h); if (n && eigen(n) && n !== startN && !AUSSCHLUSS.test(n) && DETAIL.test(n) && !kandidaten.some((k) => k.url === n && k.ebene === 1)) det.set(n, (det.get(n) || 0) + 1) } } catch {} }
  const vorhanden = auswahl.filter((k) => istDetail(k.url))
  if (vorhanden.length) vorhanden.forEach((k) => (k.detail = true))
  else { const best = [...det].sort((a, b) => b[1] - a[1])[0]; if (best) { if (auswahl.length >= MAX) auswahl.pop(); auswahl.push({ url: best[0], text: '', ebene: 2, angebot: true, detail: true, links: best[1] }) } }
}
for (const k of auswahl) k.typ = k.detail || istDetail(k.url) ? 'Angebotsdetail' : k.angebot ? 'Angebot' : 'Menüseite'
// falls Menü leer oder klein: häufig verlinkte eigene Seiten ergänzen
if (auswahl.length < 5) for (const [u, c] of [...haeufig].sort((a, b) => b[1] - a[1])) { if (auswahl.length >= MAX) break; if (!eigen(u) || u === startN || AUSSCHLUSS.test(u) || auswahl.some((k) => k.url === u)) continue; auswahl.push({ url: u, text: '', ebene: 0, angebot: ANGEBOT.test(u), links: c }) }

function messen() {
  const sichtbar = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.width > 2 && r.height > 2 }
  const rand = (e) => { if (e.closest('header, nav, footer, [role=navigation]')) return true; for (let x = e; x && x !== document.body; x = x.parentElement) { if (/cookie|borlabs|consent/i.test((x.id || '') + ' ' + (x.className || ''))) return true } return false }
  const istUeberschrift = (e) => /^H[1-6]$/.test(e.tagName) || e.getAttribute('role') === 'heading'
  // Abschnitte: sichtbarer Fließtext zwischen sichtbaren Überschriften
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const abschnitte = [0]; let letzteU = null; let woerter = 0
  for (let n; (n = tw.nextNode());) {
    const e = n.parentElement; if (!e || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(e.tagName) || rand(e) || !sichtbar(e)) continue
    const t = n.textContent.replace(/\s+/g, ' ').trim(); if (!t) continue
    const u = e.closest('h1,h2,h3,h4,h5,h6,[role=heading]')
    if (u) { if (u !== letzteU) { abschnitte.push(0); letzteU = u } continue }
    const w = t.split(' ').length; abschnitte[abschnitte.length - 1] += w; woerter += w
  }
  // Absätze (>= 120 Zeichen) für Lesbarkeit
  const blocks = new Map(); const tw2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n; (n = tw2.nextNode());) {
    const e = n.parentElement; if (!e || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(e.tagName) || rand(e) || !sichtbar(e) || e.closest('h1,h2,h3,h4,h5,h6')) continue
    const t = n.textContent.replace(/\s+/g, ' ').trim(); if (!t) continue
    let blk = e; while (blk && getComputedStyle(blk).display.startsWith('inline')) blk = blk.parentElement
    if (blk) blocks.set(blk, (blocks.get(blk) || '') + ' ' + t)
  }
  const absaetze = []
  for (const [blk, txt] of blocks) {
    const t = txt.replace(/\s+/g, ' ').trim(); if (t.length < 120) continue
    const s = getComputedStyle(blk); const fs = parseFloat(s.fontSize); const lh = s.lineHeight === 'normal' ? fs * 1.2 : parseFloat(s.lineHeight)
    const rg = document.createRange(); rg.selectNodeContents(blk)
    const zeilen = Math.max(1, new Set([...rg.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 2))).size)
    absaetze.push({ zeichenProZeile: Math.round(t.length / zeilen), schrift: fs, zeilenabstand: +(lh / fs).toFixed(2), blocksatz: s.textAlign === 'justify', anfang: t.slice(0, 50) })
  }
  // kleine Beschriftungen von Knöpfen und Links im Inhalt
  const klein = []
  for (const e of document.querySelectorAll('button, a, [role=button], input[type=submit]')) {
    if (rand(e) || !sichtbar(e)) continue; const t = (e.innerText || e.value || '').replace(/\s+/g, ' ').trim(); if (!t) continue
    const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 12) klein.push({ text: t.slice(0, 40), px: fs })
  }
  const kleinText = []
  const tw3 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n; (n = tw3.nextNode());) { const e = n.parentElement; if (!e || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(e.tagName) || rand(e) || !sichtbar(e)) continue; const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t.length < 15) continue; const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 12) kleinText.push({ text: t.slice(0, 50), px: fs }) }
  return { kleinText, woerter, laengsterAbschnitt: Math.max(...abschnitte), absaetze, klein }
}

const seiten = []
for (const s of [{ url: startN, text: 'Startseite', ebene: 0, start: true, typ: 'Startseite' }, ...auswahl]) {
  const r = { ...s }
  try {
    await p.goto(s.url, { waitUntil: 'load', timeout: 45000 }); await p.waitForTimeout(1500)
    Object.assign(r, await p.evaluate(messen))
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p2 = await c2.newPage()
    await p2.goto(s.url, { waitUntil: 'load', timeout: 45000 }); await p2.waitForTimeout(1200)
    const h = await p2.evaluate(messen); r.handy = { absaetze: h.absaetze, klein: h.klein, kleinText: h.kleinText }; await c2.close()
  } catch (e) { r.fehler = String(e).slice(0, 100) }
  seiten.push(r)
}
fs.writeFileSync(out, JSON.stringify({ start: startN, gemessen: new Date().toISOString(), menueLinks: kandidaten.length, kandidaten, seiten }, null, 1))
console.log('ok', seiten.length, 'Seiten;', seiten.map((s) => `${s.laengsterAbschnitt ?? 'x'} ${s.url.replace(/^https?:\/\/[^/]+/, '') || '/'}`).join(' | '))
await b.close()
