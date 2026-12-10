// navigation.mjs <start-url> <ausgabe.json>: Welche Seiten sind über das Menü erreichbar, welche nur über Links im Text, welche gar nicht?
//
// Regel: Jede Strukturseite (Über uns, Team, Leistungen, Wissen …) hat einen Einstieg im Menü, bei Unterseiten über ein
// Untermenü (Dropdown) der Elternseite. Dünne Unterseiten besser in die Elternseite aufnehmen.
//
// 1. Menü: alle Links in header, nav und [role=navigation] der Startseite, auch eingeklappte Untermenüs (DOM).
//    Links in der Fußzeile (footer) zählen getrennt: Wer eine Seite nur unten findet, sucht sie oben vergeblich.
// 2. Seiten: aus der Sitemap (robots.txt, /sitemap.xml, /sitemap_index.xml, /wp-sitemap.xml). Bei WordPress nur die
//    Seiten-Sitemaps (page), nicht Beiträge, Produkte, Kategorien oder Autoren.
// 3. Für Seiten, die nicht im Menü stehen: Links im Inhalt der Startseite und aller Menüseiten suchen.
// Ergebnis je Seite: menue | nur_fusszeile | nur_inhalt | ohne_weg. Ausgenommen sind Rechtstexte, Archive und Sammlungen
// (Elternpfad mit mehr als 8 Unterseiten, etwa einzelne Produkte oder Termine). Funde von Hand bestätigen.
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const [start, out] = process.argv.slice(2)
if (!start || !out) { console.error('Aufruf: node navigation.mjs <start-url> <ausgabe.json>'); process.exit(1) }
const MAX = 150
const AUSSCHLUSS = /datenschutz|impressum|agb|widerruf|privacy|cookie|barrierefreiheitserkl|login|warenkorb|cart|checkout|mein-konto|account|danke|thank|\/(blog|news|category|kategorie|tag|author|page|feed|wp-content)\//i
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined })
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const norm = (u, basis = start) => { try { const x = new URL(u, basis); x.hash = ''; x.search = ''; return (x.origin + x.pathname).replace(/\/$/, '') } catch { return null } }
const host = new URL(start).hostname.replace(/^www\./, '')
const eigen = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') === host } catch { return false } }
const startN = norm(start)

// Sitemap lesen
async function holen(url) { try { const r = await ctx.request.get(url, { timeout: 30000 }); return r.ok() ? await r.text() : '' } catch { return '' } }
const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, '&'))
const quellen = new Set()
for (const z of (await holen(new URL('/robots.txt', start).href)).matchAll(/^sitemap:\s*(\S+)/gim)) quellen.add(z[1])
for (const s of ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml']) quellen.add(new URL(s, start).href)
const seitenSet = new Set(), gelesen = new Set()
const offen = [...quellen]
while (offen.length && gelesen.size < 40) {
  const s = offen.shift(); if (gelesen.has(s)) continue; gelesen.add(s)
  const xml = await holen(s); if (!xml) continue
  if (/<sitemapindex/i.test(xml)) {
    const unter = locs(xml)
    const nurSeiten = unter.filter((u) => /page/i.test(u.split('/').pop()) && !/post|product|produkt|categor|tag|author|user|event|termin/i.test(u.split('/').pop()))
    offen.push(...(nurSeiten.length ? nurSeiten : unter.filter((u) => !/post|product|produkt|categor|tag|author|user/i.test(u.split('/').pop()))))
  } else for (const u of locs(xml)) { const n = norm(u); if (n && eigen(n)) seitenSet.add(n) }
}
let seiten = [...seitenSet].filter((u) => u !== startN && !AUSSCHLUSS.test(u + '/'))
// Sammlungen ausnehmen: Elternpfad mit mehr als 8 Unterseiten
const eltern = (u) => u.replace(/\/[^/]+$/, '')
const kinder = {}; for (const u of seiten) kinder[eltern(u)] = (kinder[eltern(u)] || 0) + 1
const sammlungen = Object.entries(kinder).filter(([e, n]) => n > 8 && e !== startN.replace(/\/$/, '')).map(([e]) => e)
seiten = seiten.filter((u) => !sammlungen.includes(eltern(u))).slice(0, MAX)

// Menü und Inhaltslinks
const linksAuf = async (url) => {
  await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(1500)
  return p.evaluate(() => {
    const fuss = (a) => a.closest('footer, [role=contentinfo]')
    const nav = (a) => !fuss(a) && a.closest('header, nav, [role=navigation]')
    const alle = [...document.querySelectorAll('a[href]')]
    return { menue: alle.filter(nav).map((a) => a.href), fusszeile: alle.filter(fuss).map((a) => a.href), inhalt: alle.filter((a) => !nav(a) && !fuss(a)).map((a) => a.href) }
  })
}
const s0 = await linksAuf(start)
const menue = new Set(s0.menue.map((u) => norm(u)).filter((u) => u && eigen(u)))
const fusszeile = new Set(s0.fusszeile.map((u) => norm(u)).filter((u) => u && eigen(u)))
const inhalt = new Set(s0.inhalt.map((u) => norm(u)).filter(Boolean))
for (const m of [...menue].filter((u) => !AUSSCHLUSS.test(u + '/')).slice(0, 25)) {
  try { const l = await linksAuf(m); for (const u of l.inhalt) inhalt.add(norm(u, m)) } catch {}
}
const ergebnis = seiten.map((u) => ({ url: u, weg: menue.has(u) ? 'menue' : fusszeile.has(u) ? 'nur_fusszeile' : inhalt.has(u) ? 'nur_inhalt' : 'ohne_weg', eltern: eltern(u) }))
const zahl = (w) => ergebnis.filter((e) => e.weg === w).length
fs.writeFileSync(out, JSON.stringify({ start: startN, gemessen: new Date().toISOString(), sitemaps: [...gelesen], sammlungen, menue_links: menue.size, seiten: ergebnis }, null, 1))
console.log(`${ergebnis.length} Seiten aus der Sitemap: ${zahl('menue')} im Menü, ${zahl('nur_fusszeile')} nur in der Fußzeile, ${zahl('nur_inhalt')} nur über Links im Text, ${zahl('ohne_weg')} ohne Weg von Start- oder Menüseiten`)
for (const e of ergebnis.filter((e) => e.weg !== 'menue')) console.log(`  ${e.weg.padEnd(10)} ${e.url}`)
if (!seitenSet.size) console.log('Keine Sitemap gefunden: Seiten über Crawl (OpenSEO-Audit) abgleichen.')
await b.close()
