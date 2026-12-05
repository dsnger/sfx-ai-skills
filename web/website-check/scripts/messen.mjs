// messen.mjs <name> <outdir> <url1> [url2 ...]  -> Screenshots, Kennzahlen, axe, Roh-HTML
// Handy 390 px und Computer 1440 px, Cookie-Hinweis abgelehnt. Fremde Hosts vor Zustimmung sind hier nur ein Hinweis:
// Consent-Messung zählt nur aus einem Browser mit deutscher IP (siehe references/belegregeln.md).
import { createRequire } from 'node:module'
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
// axe-core aus dem Arbeitsordner (npm i axe-core) oder über AXE_PATH
const AXE = readFileSync(process.env.AXE_PATH || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), import.meta.dirname || '.'] }), 'utf8')
const [name, out, ...urls] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined })
const GERAETE = { desktop: { viewport: { width: 1440, height: 900 } }, handy: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' } }
const res = { name, gemessen: new Date().toISOString(), seiten: [] }
const ablehnen = async (p) => { for (const re of [/^Ablehnen$/i, /Alle ablehnen/i, /Nur (notwendige|essenzielle)/i, /^Ablehnen/i, /Verweigern/i, /Nur notwendige Cookies/i]) { const btn = p.getByRole('button', { name: re }); if (await btn.count().catch(() => 0)) { await btn.first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(800); return re.source } } const l = p.getByRole('link', { name: /ablehnen|nur notwendige|nur essenzielle/i }); if (await l.count().catch(() => 0)) { await l.first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(800); return 'link' } const t = p.getByText(/^(Nur essenzielle|Nur notwendige|Alle ablehnen|Ablehnen)/i); if (await t.count().catch(() => 0)) { await t.first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(800); return 'text' }
  // Fallback für geschlossene Shadow-DOM-Banner: über den Barrierefreiheitsbaum suchen und per Koordinate klicken
  try { const cdp = await p.context().newCDPSession(p); const { nodes } = await cdp.send('Accessibility.getFullAXTree'); const n = nodes.find((x) => /^(Nur essenzielle|Nur notwendige|Alle ablehnen|Ablehnen)/i.test(x.name?.value || '') && x.backendDOMNodeId); if (n) { const { model } = await cdp.send('DOM.getBoxModel', { backendNodeId: n.backendDOMNodeId }); const q = model.content; await p.mouse.click((q[0] + q[4]) / 2, (q[1] + q[5]) / 2); await p.waitForTimeout(800); return 'ax:' + n.name.value } } catch {}
  return null }
let i = 0
for (const url of urls) {
  i++; const seite = { url, geraete: {} }
  for (const [g, opt] of Object.entries(GERAETE)) {
    const c = await b.newContext(opt); const p = await c.newPage()
    const eigen = new URL(url).hostname.replace(/^www\./, ''); const fremd = new Set(); let vorZustimmung = true
    p.on('request', (rq) => { try { const h = new URL(rq.url()).hostname; if (vorZustimmung && !h.endsWith(eigen) && /^https?:/.test(rq.url())) fremd.add(h) } catch {} })
    const r = await p.goto(url, { waitUntil: 'load', timeout: 60000 }).catch((e) => ({ err: e.message }))
    if (r?.err) { seite.geraete[g] = { fehler: r.err }; await c.close(); continue }
    if (g === 'handy') writeFileSync(`${out}/${name}-${i}-roh.html`, await r.text())
    await p.waitForTimeout(2000)
    await p.screenshot({ path: `${out}/${name}-${i}-${g}-mit-cookiehinweis.png` })
    vorZustimmung = false
    const cookie = await ablehnen(p)
    await p.waitForTimeout(1200)
    await p.screenshot({ path: `${out}/${name}-${i}-${g}-erster-bildschirm.png` })
    await p.screenshot({ path: `${out}/${name}-${i}-${g}-ganz.png`, fullPage: true }).catch(() => {})
    const m = await p.evaluate(() => {
      const vw = innerWidth, vh = innerHeight, de = document.documentElement
      const sichtbar = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0 }
      const rand = (e) => e.closest('header,nav,footer,[role=navigation],[role=banner],[role=contentinfo],#header,#footer,.footer,.header,.site-header,.site-footer')
      // Textwüste: Wörter zwischen zwei Überschriften im Inhaltsbereich
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
      let lauf = 0, laeufe = [], n
      while ((n = tw.nextNode())) {
        if (n.nodeType === 1) { if (/^H[1-6]$/.test(n.tagName) && !rand(n)) { laeufe.push(lauf); lauf = 0 } continue }
        const el = n.parentElement; if (!el || /SCRIPT|STYLE|NOSCRIPT|BUTTON|OPTION/.test(el.tagName) || rand(el) || !sichtbar(el)) continue
        lauf += (n.textContent.match(/\S+/g) || []).length
      }
      laeufe.push(lauf)
      // Textauszeichnung im Inhaltsbereich
      const farben = {}, ausr = {}, unterstr = { ohneLink: 0 }, groessen = {}
      for (const e of document.querySelectorAll('body *')) {
        if (rand(e) || !sichtbar(e) || /SCRIPT|STYLE|SVG|PATH/.test(e.tagName.toUpperCase())) continue
        const eigen = [...e.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join(' ').trim(); if (eigen.length < 3) continue
        const w = (eigen.match(/\S+/g) || []).length, s = getComputedStyle(e)
        farben[s.color] = (farben[s.color] || 0) + w
        groessen[Math.round(parseFloat(s.fontSize))] = (groessen[Math.round(parseFloat(s.fontSize))] || 0) + w
        const block = e.closest('p,li,h1,h2,h3,h4,h5,h6,div,td') || e; const a = getComputedStyle(block).textAlign.replace('start', 'left').replace('justify', 'left')
        ausr[a] = (ausr[a] || 0) + w
        if (s.textDecorationLine.includes('underline') && !e.closest('a')) unterstr.ohneLink += w
      }
      const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)
      const relevant = (o) => Object.entries(o).filter(([, w]) => w >= Math.max(15, sum(o) * 0.02)).sort((a, b) => b[1] - a[1])
      // Überlauf und Überlappung
      const ueberlauf = [...document.querySelectorAll('body *')].filter((e) => { if (!sichtbar(e)) return false; const r = e.getBoundingClientRect(); return r.right > vw + 2 && r.width < vw * 3 && getComputedStyle(e).position !== 'fixed' }).slice(0, 8).map((e) => e.tagName + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''))
      // Aktionen im ersten Bildschirm
      const aktionen = [...document.querySelectorAll('a,button,input[type=submit]')].filter((e) => { if (!sichtbar(e)) return false; const r = e.getBoundingClientRect(); return r.top < vh && r.bottom > 0 }).map((e) => { const s = getComputedStyle(e); const flaeche = s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent'; return { text: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 50), knopf: flaeche && parseFloat(s.paddingTop) + parseFloat(s.paddingBottom) >= 8, href: e.getAttribute('href') } }).filter((a) => a.text)
      const textErsterBildschirm = (() => { const t = []; const w2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let x; while ((x = w2.nextNode())) { const el = x.parentElement; if (!el || !sichtbar(el) || /SCRIPT|STYLE/.test(el.tagName)) continue; const r = el.getBoundingClientRect(); if (r.top < vh && r.bottom > 0 && x.textContent.trim()) t.push(x.textContent.trim()) } return t.join(' | ').slice(0, 600) })()
      const klein = [...document.querySelectorAll('a[href],button')].filter((e) => { if (!sichtbar(e)) return false; const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24 }).length
      const h = (t) => [...document.querySelectorAll(t)].map((e) => e.innerText.trim()).filter(Boolean)
      const vpMeta = document.querySelector('meta[name=viewport]')?.content || ''
      const lds = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { const j = JSON.parse(s.textContent); return (j['@graph'] || [].concat(j)).map((x) => [].concat(x['@type']).join('/')).join(',') } catch { return 'FEHLER' } })
      return {
        breite: vw, hoehe: de.scrollHeight, bildschirme: +(de.scrollHeight / vh).toFixed(1), horizontalScroll: de.scrollWidth > vw + 2, ueberlauf,
        woerter: sum(farben), laengsterTextblock: Math.max(...laeufe), bloeckeUeber150: laeufe.filter((x) => x > 150).length, ueberschriftenAnzahl: laeufe.length - 1,
        textfarben: relevant(farben), ausrichtungen: relevant(ausr), schriftgroessen: relevant(groessen), unterstrichenOhneLink: unterstr.ohneLink,
        aktionenErsterBildschirm: aktionen.slice(0, 25), knoepfeErsterBildschirm: aktionen.filter((a) => a.knopf).map((a) => a.text), textErsterBildschirm,
        kleineZiele: klein, zoomGesperrt: /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(vpMeta), viewport: vpMeta,
        title: document.title, titleLaenge: document.title.length, metaDesc: document.querySelector('meta[name=description]')?.content || null,
        h1: h('h1'), h2Anzahl: h('h2').length, ueberschriftenFolge: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((e) => +e.tagName[1]).join(''),
        canonical: document.querySelector('link[rel=canonical]')?.href || null, lang: de.lang, ogTitle: !!document.querySelector('meta[property="og:title"]'), jsonld: lds,
        bilder: document.images.length, bilderOhneAlt: [...document.images].filter((x) => !x.hasAttribute('alt')).length, bilderAltLeer: [...document.images].filter((x) => x.getAttribute('alt') === '').length,
      }
    })
    // Bewegung: erster Bildschirm nach 6 s unverändert?
    const s1 = await p.screenshot(); await p.waitForTimeout(6000); const s2 = await p.screenshot()
    const bewegt = !s1.equals(s2)
    const kontakt = await p.evaluate(() => ({ tel: document.querySelectorAll('a[href^="tel:"]').length, mailto: document.querySelectorAll('a[href^="mailto:"]').length }))
    // Tastatur: 30x Tab, sichtbarer Fokus?
    let tastatur = null
    if (g === 'desktop') {
      await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.click(5, 5).catch(() => {})
      const fokus = []
      for (let t = 0; t < 30; t++) {
        await p.keyboard.press('Tab')
        fokus.push(await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e); const sichtbar = (parseFloat(s.outlineWidth) > 0 && s.outlineStyle !== 'none') || (s.boxShadow && s.boxShadow !== 'none'); return { tag: e.tagName, text: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30), sichtbar } }))
      }
      const f = fokus.filter(Boolean)
      tastatur = { erreicht: f.length, mitSichtbaremFokus: f.filter((x) => x.sichtbar).length, beispiele: f.slice(0, 12) }
    }
    let axe = null
    if (g === 'handy') {
      await p.addScriptTag({ content: AXE })
      axe = await p.evaluate(async () => { const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] }); return r.violations.map((v) => ({ id: v.id, impact: v.impact, hilfe: v.help, tags: v.tags.filter((t) => /^wcag\d/.test(t)), knoten: v.nodes.length, beispiel: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(0, 2).join(' ')) })) })
    }
    seite.geraete[g] = { status: r.status(), cookieAbgelehnt: cookie, ...m, fremdeHostsVorZustimmung: [...fremd], bewegtOhneZutun: bewegt, ...kontakt, tastatur, axe }
    await c.close()
    await new Promise((r) => setTimeout(r, +(process.env.PAUSE || 4000)))
  }
  res.seiten.push(seite)
}
await b.close()
writeFileSync(`${out}/${name}-messung.json`, JSON.stringify(res, null, 1))
console.log('ok', name)
