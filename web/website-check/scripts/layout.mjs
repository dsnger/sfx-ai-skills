// Layout-Messung für "Erster Eindruck": node layout.mjs <url> <ausgabe-präfix>
// Misst Desktop (1440x900) und Handy (390x844), jeweils erster Bildschirm und ganze Startseite.
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const [url, out] = process.argv.slice(2)
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined })

const GERAETE = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  handy: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
}

function messen() {
  const W = innerWidth, H = innerHeight
  const sichtbar = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.width > 2 && r.height > 2 }
  const imErsten = (r) => r.top < H && r.bottom > 0 && r.left < W && r.right > 0
  // Textknoten
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let woerterErster = 0, woerterGesamt = 0
  const groessen = {}, familien = {}, farben = {}
  const blocks = new Map()
  for (let n; (n = tw.nextNode());) {
    const t = n.textContent.replace(/\s+/g, ' ').trim(); if (!t) continue
    const e = n.parentElement; if (!e || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(e.tagName) || !sichtbar(e)) continue
    const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); if (r.width < 1) continue
    const w = t.split(' ').length; woerterGesamt += w
    if (imErsten(r)) woerterErster += w
    const s = getComputedStyle(e)
    groessen[s.fontSize] = (groessen[s.fontSize] || 0) + t.length
    const f = s.fontFamily.split(',')[0].replace(/["']/g, '').trim(); familien[f] = (familien[f] || 0) + t.length
    farben[s.color] = (farben[s.color] || 0) + t.length
    // Absatzblock
    let blk = e; while (blk && getComputedStyle(blk).display.startsWith('inline')) blk = blk.parentElement
    if (blk) blocks.set(blk, (blocks.get(blk) || '') + ' ' + t)
  }
  // Fließtext-Absätze (>= 120 Zeichen)
  const absaetze = []
  for (const [blk, txt] of blocks) {
    const t = txt.replace(/\s+/g, ' ').trim(); if (t.length < 120) continue
    const s = getComputedStyle(blk); const fs = parseFloat(s.fontSize)
    const lh = s.lineHeight === 'normal' ? fs * 1.2 : parseFloat(s.lineHeight)
    const rg = document.createRange(); rg.selectNodeContents(blk)
    const zeilenTops = new Set([...rg.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 2)))
    const zeilen = Math.max(1, zeilenTops.size)
    absaetze.push({ tag: blk.tagName.toLowerCase(), cls: (blk.className || '').toString().slice(0, 40), zeichen: t.length, zeilen, zeichenProZeile: Math.round(t.length / zeilen), schrift: fs, zeilenabstand: +(lh / fs).toFixed(2), blocksatz: s.textAlign === 'justify', anfang: t.slice(0, 60) })
  }
  // Blickfänge im ersten Bildschirm: große Bilder/Videos/Slider, Überschriften, gefüllte Knöpfe
  const blick = []
  for (const e of document.querySelectorAll('img,video,picture,svg,iframe,[style*="background-image"],h1,h2,h3,a,button,[role=button],input[type=submit]')) {
    if (!sichtbar(e)) continue; const r = e.getBoundingClientRect(); if (!imErsten(r)) continue
    const s = getComputedStyle(e); const tag = e.tagName.toLowerCase()
    const flaeche = (Math.min(r.right, W) - Math.max(r.left, 0)) * (Math.min(r.bottom, H) - Math.max(r.top, 0)) / (W * H)
    let art = null
    if (['img', 'video', 'picture', 'iframe'].includes(tag) || (s.backgroundImage !== 'none' && s.backgroundImage.includes('url'))) { if (flaeche >= 0.03) art = 'bild' }
    else if (/^h[1-3]$/.test(tag)) { if (parseFloat(s.fontSize) >= 18) art = 'ueberschrift' }
    else if (tag === 'svg') { if (flaeche >= 0.03) art = 'bild' }
    else { const bg = s.backgroundColor; if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && r.height >= 30 && r.width < W * 0.6 && (e.innerText || '').trim()) art = 'knopf' }
    if (art) blick.push({ art, flaeche: +(flaeche * 100).toFixed(1), text: (e.innerText || e.alt || e.getAttribute('src') || '').toString().replace(/\s+/g, ' ').trim().slice(0, 50), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) })
  }
  // verschachtelte doppelte Bilder entfernen
  const bl = blick.filter((a, i) => !blick.some((c, j) => j !== i && c.art === a.art && c.x <= a.x && c.y <= a.y && c.x + c.w >= a.x + a.w && c.y + c.h >= a.y + a.h && (c.w * c.h > a.w * a.h || j < i)))
  // Spalten: schmale, hohe Blöcke neben Hauptinhalt (Seitenspalten)
  const spalten = []
  if (W >= 1000) for (const e of document.querySelectorAll('aside,div,section,nav,td')) {
    if (!sichtbar(e)) continue; const r = e.getBoundingClientRect()
    if (r.width < W * 0.12 || r.width > W * 0.34 || r.height < 600) continue
    const tx = (e.innerText || '').replace(/\s+/g, ' ').trim(); if (tx.length < 300) continue
    const p = e.parentElement; if (p && spalten.some((s) => s.el === p)) continue
    spalten.push({ el: e, x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height), woerter: tx.split(' ').length, themen: e.querySelectorAll('h1,h2,h3,h4,h5,h6,strong,b').length, links: e.querySelectorAll('a').length, bilder: e.querySelectorAll('img').length })
  }
  // nur äußerste Spalte je Position behalten
  const sp = spalten.filter((a) => !spalten.some((c) => c !== a && c.el.contains(a.el))).map(({ el, ...r }) => ({ tag: el.tagName.toLowerCase(), id: el.id, cls: (el.className || '').toString().slice(0, 40), ...r }))
  // Bilder größer dargestellt als Datei
  const unscharf = []
  for (const i of document.images) {
    if (!sichtbar(i) || !i.naturalWidth) continue; const r = i.getBoundingClientRect(); if (r.width < 150) continue
    const s = getComputedStyle(i); let faktor
    if (s.objectFit === 'cover') faktor = Math.max(r.width / i.naturalWidth, r.height / i.naturalHeight)
    else faktor = r.width / i.naturalWidth
    faktor *= devicePixelRatio
    if (faktor > 1.25) unscharf.push({ src: (i.currentSrc || i.src).slice(-80), dargestellt: `${Math.round(r.width)}x${Math.round(r.height)}`, datei: `${i.naturalWidth}x${i.naturalHeight}`, faktor: +faktor.toFixed(2) })
  }
  // bewegte Inhalte (Slider) erkennen
  const slider = [...document.querySelectorAll('[class*=slider],[class*=carousel],[class*=swiper],[class*=slick],[class*=owl],[class*=slideshow],[id*=slider]')].filter(sichtbar).filter((e) => e.getBoundingClientRect().height > 150).length
  const top = (o, n = 8) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n)
  const summe = (o) => Object.values(o).reduce((a, b) => a + b, 0)
  const anteil = (o, min) => { const g = summe(o); return Object.entries(o).filter(([, v]) => v / g >= min).length }
  return {
    viewport: `${W}x${H}`, seitenhoehe: document.documentElement.scrollHeight, seitlichScrollen: document.documentElement.scrollWidth > W + 2,
    woerterErster, woerterGesamt,
    blickfaenge: bl, blickfaengeAnzahl: bl.length,
    schriftgroessen: Object.keys(groessen).length, schriftgroessenAb2Prozent: anteil(groessen, 0.02), schriftgroessenTop: top(groessen),
    schriftfamilien: top(familien, 6), schriftfamilienAb2Prozent: anteil(familien, 0.02),
    textfarben: Object.keys(farben).length, textfarbenAb2Prozent: anteil(farben, 0.02), textfarbenTop: top(farben, 8),
    absaetze, spalten: sp, unscharf, slider,
  }
}

const ergebnis = { url, zeit: new Date().toISOString() }
for (const [name, opt] of Object.entries(GERAETE)) {
  const c = await b.newContext(opt); const p = await c.newPage()
  await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(3500)
  // Banner/Overlays wie im Besuch: Screenshot mit Banner, Messung ohne
  await p.screenshot({ path: `${out}-${name}-mit-banner.png` })
  const weg = await p.evaluate(() => { let n = 0; for (const e of document.querySelectorAll('body *')) { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); if ((s.position === 'fixed' || s.position === 'absolute' || s.position === 'sticky') && +s.zIndex > 100 && r.height > 60 && r.width > innerWidth * 0.3 && !/header|nav|menu/i.test(e.className + e.id)) { e.remove(); n++ } } document.documentElement.style.overflow = 'auto'; document.body.style.overflow = 'auto'; return n })
  await p.waitForTimeout(600)
  await p.screenshot({ path: `${out}-${name}-erster.png` })
  await p.screenshot({ path: `${out}-${name}-ganz.png`, fullPage: true })
  const m = await p.evaluate(messen); m.overlaysEntfernt = weg
  ergebnis[name] = m
  await c.close()
}
// Reflow bei 320 px
{ const c = await b.newContext({ viewport: { width: 320, height: 640 } }); const p = await c.newPage(); await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(2000)
  ergebnis.reflow320 = await p.evaluate(() => ({ scrollBreite: document.documentElement.scrollWidth, breite: innerWidth })); await c.close() }
fs.writeFileSync(`${out}.json`, JSON.stringify(ergebnis, null, 1))
await b.close()
console.log('ok', out)
