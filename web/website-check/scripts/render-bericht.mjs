#!/usr/bin/env node
// render-bericht.mjs: Webseiten-Check-Bericht aus check-daten.json als HTML und PDF
//
//   node scripts/render-bericht.mjs <kundenordner>/check-daten.json [--out name] [--daten ordner] [--versand | --entwurf]   -> webseiten-check-<domain>.html + .pdf
//   --versand: Regelprüfung streng (auch Warnungen blockieren). --entwurf: Vorschau trotz Fehlern, nie versenden.
//
// Absender und Marke kommen aus absender/<d.absender_profil>.json (Standard: neutral), gesucht zuerst im Ordner
// --daten <ordner> bzw. WEBSITE_CHECK_DATEN, dann im Skill. Ein gleichnamiges <id>.local.json daneben überschreibt
// Felder, etwa Telefon und E-Mail. Aufbau: absender/vorlage.json.
// Vor dem Rendern: python3 scripts/datenblatt.py pruefen <datei> (bricht bei Fehlern ab).
//
// Seitenaufbau ist fest (ein Kapitel = eine Seite), siehe KAPITEL unten.
// Abhakbare Kästchen und Datumsfelder werden danach von formular.py als PDF-Formularfelder ergänzt.
//
// Bewertung (Kriterienkatalog 360°, references/kriterienkatalog.md):
// Prüfpunkt gut = 2, ausbaufähig = 1, dringend = 0 Punkte. „entfaellt“ und „nicht_pruefbar“ zählen nicht.
// Hygienepunkt (h: true) zählt nur, wenn er nicht gut ist; erfüllt steht er ohne Punkte im Bericht.
// Bereichswert = erreichte / mögliche Punkte * 100. Stufe: ab 75 gut, ab 45 ausbaufähig, darunter dringend.
// Monotonie: Ein offener Hygienepunkt senkt den Wert oder lässt ihn gleich, er hebt ihn nie (Minimum aus mit und ohne).
// Ein dringender Prüfpunkt begrenzt den Bereich auf höchstens 74: kein „gut“ mit dringendem Befund.
// Ein K.-o.-Prüfpunkt (ko: true) oder ein bestätigter Blocker (blocker: true, Aufgabe scheitert auf einem Hauptweg),
// der dringend ist, begrenzt den Bereich auf höchstens 44 (= dringend).
// Vorläufig: Ein Kernpunkt (kern: true) ist nicht prüfbar, oder weniger als 2 Prüfpunkte zählen.
// Website-Wert = gewichteter Mittelwert der Website-Bereiche (WEBSITE), Umfeld-Wert ebenso für die übrigen.
// Gesamtwert = je zur Hälfte Website und Umfeld; ist ein Bereich dringend, höchstens 74.
// Empfehlung „Neue Website“: Website-Wert unter 60 oder Erster Eindruck und Abschluss beide unter 75.
// Dann zeigt die Angebotsseite zuerst den Vergleich Reparieren, Umziehen, Neu bauen (Feld modernisierung).
//
// PDF über Playwright (Chromium), falls installiert. Sonst HTML mit Chrome drucken:
//   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --no-pdf-header-footer \
//     --print-to-pdf=bericht.pdf file:///pfad/bericht.html

import { readFile, writeFile, access, copyFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const args = process.argv.slice(2)
if (!args[0]) { console.error('Aufruf: node render-bericht.mjs check-daten.json [--out name] [--daten ordner] [--versand | --entwurf]'); process.exit(1) }
const outIdx = args.indexOf('--out')
const d = JSON.parse(await readFile(args[0], 'utf8'))
// Gleichbleibende Qualität: Das Datenblatt muss die Regelprüfung bestehen, sonst entsteht kein Bericht.
// --entwurf erlaubt eine Vorschau trotz Fehlern (nie versenden). --versand prüft zusätzlich streng (Warnungen = Fehler).
{
  const { execFileSync } = await import('node:child_process')
  const modus = args.includes('--versand') ? ['--streng'] : []
  try { const out = execFileSync('python3', [resolve(dirname(fileURLToPath(import.meta.url)), 'datenblatt.py'), 'pruefen', args[0], ...modus, ...(args.includes('--daten') ? ['--daten', args[args.indexOf('--daten') + 1]] : [])]).toString(); console.log(out.trim().split('\n').pop()) }
  catch (e) {
    console.log((e.stdout || '').toString().trim())
    if (!args.includes('--entwurf')) { console.error('Kein Bericht erzeugt: Datenblatt erst beheben (oder --entwurf für eine Vorschau, nicht zum Versand).'); process.exit(1) }
    console.log('ENTWURF: Datenblatt hat offene Punkte. Diesen Bericht nicht versenden.')
  }
}
// Layout, Aufbau und Gestaltung kommen nur aus diesem Renderer und bericht-stil.css. Eigenes CSS oder HTML im Datenblatt wird nicht übernommen.
for (const k of ['css', 'stil', 'html', 'kapitel', 'kapitel_titel']) if (k in d) { console.error(`Feld „${k}“ im Datenblatt ist nicht erlaubt: Aufbau und Gestaltung sind fest.`); process.exit(1) }
// Standard-Dateiname aus der Domain, z. B. webseiten-check-beispiel-de.pdf
const domainSlug = (() => { try { return new URL(d.meta?.website || d.website).hostname.replace(/^www\./, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() } catch { return null } })()
// --kurz: Kurzbericht (Übersicht, Aufgaben, KI, Angebot) aus demselben Datenblatt, Datei mit Endung -kurz.
const KURZ = args.includes('--kurz')
const outBase = resolve(outIdx > -1 ? args[outIdx + 1] : resolve(dirname(args[0]), domainSlug ? `webseiten-check-${domainSlug}` : 'bericht')) + (KURZ && outIdx < 0 ? '-kurz' : '')
const css = await readFile(resolve(here, 'bericht-stil.css'), 'utf8')
const exists = (p) => access(p).then(() => true, () => false)
// Absender-Profil (Marke, Logo, Farben, Schriften, Kontakt, Anschlussangebot). Gleiches Datenblatt, anderer Schalter = andere Marke.
// Profile des Auftraggebers liegen außerhalb des Skills: --daten <ordner> oder WEBSITE_CHECK_DATEN (Unterordner absender/ und profile/).
// Erst dort suchen, dann im Skill (nur neutral.json und allgemein.json). Pfade im Profil (Logo, Schriften) gelten relativ zur Profildatei.
const datenIdx = args.indexOf('--daten')
const datenOrdner = datenIdx > -1 ? resolve(args[datenIdx + 1]) : process.env.WEBSITE_CHECK_DATEN ? resolve(process.env.WEBSITE_CHECK_DATEN) : null
const finde = async (art, id) => { for (const o of [datenOrdner, root].filter(Boolean)) { const f = resolve(o, art, id + '.json'); if (await exists(f)) return f } return null }
const profilId = d.absender_profil || 'neutral'
const profilDatei = await finde('absender', profilId)
if (!profilDatei) { console.error(`Absender-Profil „${profilId}“ fehlt (gesucht in ${[datenOrdner, root].filter(Boolean).map((o) => resolve(o, 'absender')).join(' und ')}). Ordner mit --daten angeben.`); process.exit(1) }
const profil = JSON.parse(await readFile(profilDatei, 'utf8'))
const lokal = profilDatei.replace(/\.json$/, '.local.json')
if (await exists(lokal)) { const l = JSON.parse(await readFile(lokal, 'utf8')); profil.absender = { ...profil.absender, ...(l.absender || {}) } }
d.meta.absender = { ...(profil.absender || {}), ...(d.meta.absender || {}) }
// Branchenbegriffe (Ihr Betrieb, Ort und Angebot …) aus profile/<d.branchenprofil>.json, Datenblatt hat Vorrang
const brancheDatei = d.branchenprofil ? await finde('profile', d.branchenprofil) : null
const branche = brancheDatei ? JSON.parse(await readFile(brancheDatei, 'utf8')) : {}
for (const [k, v] of Object.entries({ ...(branche.meta || {}), ...(profil.meta || {}) })) if (d.meta[k] == null || d.meta[k] === '') d.meta[k] = v
if (d.marke == null) d.marke = profil.marke !== false
const angebot = profil.angebot?.titel ? profil.angebot : null // leere Vorlage = keine Angebotsseite
if (!angebot) d.angebot_zeigen = false

/* ---------- Bewertung ---------- */
export const GEWICHTE = { google: 10, onpage: 10, profil: 10, ki: 10, eintraege: 5, bewertungen: 10, eindruck: 10, inhalt: 5, social: 5, abschluss: 10, barriere: 5, technik: 10 }
export const WEBSITE = ['onpage', 'eindruck', 'inhalt', 'abschluss', 'barriere', 'technik']
export const PUNKTE = { gut: 2, ausbaufaehig: 1, dringend: 0 }
export const stufeAus = (wert) => (wert == null ? 'nicht_pruefbar' : wert >= 75 ? 'gut' : wert >= 45 ? 'ausbaufaehig' : 'dringend')
// Halbe Punkte für anteilige Befunde: p.punkte (0 bis 2 in 0,5er-Schritten). Stufe folgt immer den Punkten, Negatives wird nie grün.
export const pw = (p) => (typeof p.punkte === 'number' ? p.punkte : PUNKTE[p.stufe])
export const stufeAusPunkten = (x) => (x >= 2 ? 'gut' : x >= 1 ? 'ausbaufaehig' : 'dringend')
export const zahl = (x) => String(x).replace('.', ',')
const zaehlt = (p) => p.stufe in PUNKTE && !(p.h && p.stufe === 'gut')
const anteil = (ps) => (ps.length ? (100 * ps.reduce((s, p) => s + pw(p), 0)) / (2 * ps.length) : null)
export function bewerteBereich(b) {
  const gezaehlt = b.pruefpunkte.filter(zaehlt)
  const vorlaeufig = [
    ...b.pruefpunkte.filter((p) => p.kern && p.stufe === 'nicht_pruefbar').map((p) => `${p.name} nicht geprüft`),
    ...(gezaehlt.length > 0 && gezaehlt.length < 2 ? [`nur ${gezaehlt.length} Prüfpunkt bewertet`] : []),
  ]
  if (!gezaehlt.length) return { wert: null, stufe: 'nicht_pruefbar', vorlaeufig }
  const ohneH = anteil(gezaehlt.filter((p) => !p.h)), mitH = anteil(gezaehlt)
  let wert = Math.round(ohneH == null ? mitH : Math.min(ohneH, mitH))
  if (gezaehlt.some((p) => p.stufe === 'dringend')) wert = Math.min(wert, 74)
  if (gezaehlt.some((p) => (p.ko || p.blocker) && p.stufe === 'dringend')) wert = Math.min(wert, 44)
  return { wert, stufe: stufeAus(wert), vorlaeufig }
}
for (const b of d.bereiche) for (const p of b.pruefpunkte) if (typeof p.punkte === 'number') p.stufe = stufeAusPunkten(p.punkte)
for (const b of d.bereiche) Object.assign(b, bewerteBereich(b))
const mittel = (bs) => { const g = bs.filter((b) => b.wert != null); const sum = g.reduce((s, b) => s + (GEWICHTE[b.id] ?? 5), 0); return sum ? g.reduce((s, b) => s + b.wert * (GEWICHTE[b.id] ?? 5), 0) / sum : null }
const istWeb = (b) => WEBSITE.includes(b.id)
const webRoh = mittel(d.bereiche.filter(istWeb)), umfeldRoh = mittel(d.bereiche.filter((b) => !istWeb(b)))
const websiteWert = webRoh == null ? null : Math.round(webRoh)
const gesamtRoh = webRoh == null ? umfeldRoh : umfeldRoh == null ? webRoh : (webRoh + umfeldRoh) / 2
const gedeckelt = d.bereiche.some((b) => b.stufe === 'dringend') && Math.round(gesamtRoh) > 74
const gesamt = gedeckelt ? 74 : Math.round(gesamtRoh)
const gesamtStufe = stufeAus(gesamt)
const wertVon = (id) => d.bereiche.find((b) => b.id === id)?.wert
export const neueWebsite = websiteWert != null && (websiteWert < 60 || ((wertVon('eindruck') ?? 100) < 75 && (wertVon('abschluss') ?? 100) < 75))

/* ---------- Helfer ---------- */
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const STUFE = { gut: 'Gut', ausbaufaehig: 'Ausbaufähig', dringend: 'Dringend', nicht_pruefbar: 'Nicht prüfbar', entfaellt: 'Entfällt' }
const badge = (s) => `<span class="status ${s}">${STUFE[s]}</span>`
const STATUSKLASSE = { ok: 'gut', warn: 'ausbaufaehig', bad: 'dringend', grau: 'neutral' }
const statusWort = ([t, c]) => `<span class="status ${STATUSKLASSE[c]}">${t}</span>`
const PHASEN = [['einstieg', 'Erster Blick'], ['finden', 'Gefunden werden'], ['ueberzeugen', 'Überzeugen'], ['buchen', d.meta?.phase_abschluss || 'Buchen']]
const phaseName = Object.fromEntries(PHASEN)
const KI = { genannt: ['genannt', 'ok'], richtig: ['richtig', 'ok'], teilweise: ['teilweise', 'warn'], nicht_genannt: ['nicht genannt', 'grau'], unbekannt: ['weiß es nicht', 'grau'], fehler: ['falsch', 'bad'], schwankend: ['schwankt', 'grau'] }
const EINTRAG = { referenz: ['Referenz', 'grau'], identisch: ['stimmt', 'ok'], abweichend: ['weicht ab', 'bad'], fehlt: ['fehlt', 'warn'] }
const m = d.meta, a = m.absender
const nrVon = Object.fromEntries(d.bereiche.map((b, i) => [b.id, i + 1]))

const ohneMarke = d.marke === false
const profilOrdner = dirname(profilDatei)
const logoDatei = !ohneMarke && profil.logo ? resolve(profilOrdner, profil.logo) : null
const logoName = logoDatei ? logoDatei.split('/').pop() : null
// Marke aus dem Profil: nur Farbwerte und Schriftdateien, kein freies CSS. Ohne Marke bleibt der neutrale Grundstil aus bericht-stil.css.
const FARBEN = ['primary', 'secondary', 'bg-body', 'text-muted', 'border']
const farbeOk = (v) => /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\))$/i.test(String(v).trim())
const familieOk = (v) => /^[\p{L}0-9 \-]+$/u.test(String(v))
const stil = ohneMarke ? {} : profil.stil || {}
const schriften = []
for (const sch of stil.schriften || []) {
  if (!sch.familie && !sch.datei) continue // leerer Eintrag aus der Vorlage
  if (!familieOk(sch.familie) || !sch.datei || !/^[0-9 ]+$/.test(String(sch.gewicht || '400'))) { console.error('Schrift im Absender-Profil ungültig: ' + JSON.stringify(sch)); process.exit(1) }
  const datei = resolve(profilOrdner, sch.datei)
  if (!(await exists(datei))) { console.error('Schriftdatei fehlt: ' + datei); process.exit(1) }
  schriften.push({ ...sch, datei, name: datei.split('/').pop() })
}
const vars = []
for (const [k, v] of Object.entries(stil.farben || {})) {
  if (v == null || v === '') continue // leer = neutraler Grundwert
  if (!FARBEN.includes(k) || !farbeOk(v)) { console.error(`Farbe „${k}: ${v}“ im Absender-Profil ungültig (erlaubt: ${FARBEN.join(', ')}; #hex, rgb(), hsl()).`); process.exit(1) }
  vars.push(`--${k}: ${v};`)
}
for (const [k, v] of [['font-head', stil.schrift_titel], ['font-body', stil.schrift_text]]) {
  if (!v) continue
  if (!familieOk(v)) { console.error('Schriftname ungültig: ' + v); process.exit(1) }
  vars.push(`--${k}: "${v}", system-ui, sans-serif;`)
}
const MARKE = [
  ...schriften.map((f) => `@font-face { font-family: "${f.familie}"; font-weight: ${f.gewicht || 400}; src: url("assets/fonts/${f.name}") format("woff2"); }`),
  vars.length ? `:root { ${vars.join(' ')} }` : '',
  // Ohne eigene Schriften gelten die Systemschrift-Feinheiten (Laufweite, Tabellengröße), damit jede Seite auf eine A4-Seite passt.
  stil.schrift_text ? '' : 'body { letter-spacing: -.01em; } .uebersicht td, .inhalt a { font-size: 8pt; } .legende, .legende .status { font-size: 6.6pt; }',
].join('\n')
const WORTMARKE = `.logo.wortmarke { font: 700 11pt/1 var(--font-head); color: var(--primary); letter-spacing: -.01em; }`
const logo = !logoDatei || !(await exists(logoDatei))
  ? `<span class="logo wortmarke">${esc(a.firma)}</span>`
  : `<img class="logo" src="assets/${logoName}" alt="${esc(a.firma)}">`

/* ---------- Themen (Kapitel-Kennzeichnung) ---------- */
const ICON = {
  seo: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>',
  lokal: '<path d="M8 15s5-4.6 5-8.5a5 5 0 0 0-10 0C3 10.4 8 15 8 15z"/><circle cx="8" cy="6.5" r="1.8"/>',
  ki: '<path d="M8 1.5l1.6 4.9L14.5 8l-4.9 1.6L8 14.5l-1.6-4.9L1.5 8l4.9-1.6z"/>',
  ruf: '<path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>',
  social: '<path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/>',
  ux: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 6h12M6 6v7.5"/>',
  inhalt: '<path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M6 8h4.5M6 10.5h4.5"/>',
  technik: '<path d="M9 1.5L3.5 9h4l-1 5.5L12.5 7h-4z"/>',
  sicherheit: '<path d="M8 1.5l5 2v4c0 3.3-2.2 5.7-5 7-2.8-1.3-5-3.7-5-7v-4z"/>',
  allgemein: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.5l2 1.5"/>',
}
const THEMEN = {
  seo: 'SEO', lokal: 'Lokale Sichtbarkeit', ki: 'KI & GEO', ruf: 'Bewertungen & Ruf', social: 'Social Media',
  ux: 'Design & Nutzerführung', inhalt: 'Inhalt', technik: 'Technik & Tempo', sicherheit: 'Sicherheit & Recht', allgemein: 'Allgemein',
}
const BEREICH_THEMA = { google: 'seo', onpage: 'seo', profil: 'lokal', eintraege: 'lokal', ki: 'ki', bewertungen: 'ruf', social: 'social', eindruck: 'ux', inhalt: 'inhalt', abschluss: 'ux', barriere: 'ux', technik: 'technik', website: 'ux' }
const icon = (t) => `<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${ICON[t] || ICON.allgemein}</svg>`
const chip = (t) => `<span class="chip">${icon(t)}${THEMEN[t] || t}</span>`
for (const b of d.bereiche) for (const p of b.pruefpunkte) p.thema ||= BEREICH_THEMA[b.id] || 'allgemein'
const themenVon = (b) => [...new Set(b.pruefpunkte.map((p) => p.thema))]

/* ---------- Kapitel ---------- */
const byId = Object.fromEntries(d.bereiche.map((b) => [b.id, b]))
// Ein Kapitel pro Eintrag. KI und Einträge bekommen eigene Seiten mit Antwort-Tabelle bzw. Verzeichnisliste.
const PAARE = [['eindruck'], ['google', 'onpage'], ['profil', 'eintraege'], ['ki'], ['bewertungen', 'social'], ['inhalt', 'abschluss'], ['barriere'], ['technik']] // fest, ein Kapitel = eine Seite
const TITEL = { ki: 'KI-Assistenten: Was die KI über Sie sagt' }
const KAPITEL = [
  { key: 'uebersicht', titel: 'Übersicht', themen: [] },
  { key: 'aufgaben', titel: 'Ihre Aufgabenliste', themen: [] },
  { key: 'staerken', titel: 'Stärken und Chancen', themen: [] },
  ...PAARE.map((ids) => { const bs = ids.map((id) => byId[id]).filter(Boolean); return bs.length && { key: 'b-' + ids.join('-'), titel: TITEL[ids.join('-')] || bs.map((b) => b.name).join(' · '), etappe: phaseName[bs[0].phase], themen: [...new Set(bs.flatMap(themenVon))], bs } }).filter(Boolean),
  { key: 'methode', titel: 'So haben wir geprüft', themen: [] },
  { key: 'anhang', titel: 'Anhang: Belege je Prüfpunkt', themen: [] },
  { key: 'protokoll', titel: 'Anhang: Abfrageprotokoll', themen: [] },
  { key: 'angebot', titel: 'Wenn Sie Unterstützung möchten', themen: [] },
].filter((k) => !(k.key === 'angebot' && d.angebot_zeigen === false)).filter((k) => !KURZ || ['uebersicht', 'aufgaben', 'b-ki', 'angebot'].includes(k.key))
KAPITEL.forEach((k, i) => (k.nr = i + 1))
const K = Object.fromEntries(KAPITEL.map((k) => [k.key, k]))
// Gliederung: Kapitel 04, Bereiche darin 04.1, 04.2. Kapitel mit nur einem Bereich nummerieren ihre Unterabschnitte.
const pad = (n) => String(n)
const GL = {}, KNR = {}
for (const k of KAPITEL) if (k.bs) k.bs.forEach((b, i) => { KNR[b.id] = pad(k.nr); GL[b.id] = `${pad(k.nr)}.${i + 1}` })
const kapNr = (key) => (K[key] ? `Kapitel ${K[key].nr}` : 'im ausführlichen Bericht')
const glNr = (nr) => `<span class="gl-nr">${nr}</span>`
const kapitelVon = (id) => { const k = KAPITEL.find((k) => k.bs && k.bs.some((b) => b.id === id)); return k ? '#k-' + k.key : null }

let seitenZaehler = 0
const seite = (key, inhalt, { band = true } = {}) => {
  const k = K[key]; if (!k) return ''; seitenZaehler++
  // Jede Abschnittsüberschrift (h3) eines Kapitels bekommt ihre Nummer: 04.1, 04.2 …
  if (band) { let n = 0; inhalt = inhalt.replace(/<h3(?![^>]*ohne-nr)([^>]*)>/g, (_, attr) => `<h3${attr}>${glNr(`${pad(k.nr)}.${++n}`)}`) }
  return `<section class="seite" id="k-${key}">
  <header class="kopf"><a href="#k-uebersicht" class="logo-link">${logo}</a><div class="kopf-meta">Website-Check ${esc(m.name)}<br><b>Kapitel ${k.nr}</b> · ${esc(k.titel)}</div></header>
  <div class="seiten-inhalt">${band ? `<div class="kapitel"><span class="k-nr">${k.nr}.</span><h2>${esc(k.titel)}</h2></div>` : ''}
  ${inhalt}</div>
  <footer class="fuss"><span>${[a.firma, a.web].filter(Boolean).map(esc).join(' · ')} · Stand ${esc(m.datum_bericht || m.datum_check)}</span><span>${key === 'uebersicht' ? '' : '<a class="zum-inhalt" href="#k-uebersicht">Zum Inhalt</a> · '}Seite ${seitenZaehler}</span></footer>
</section>`
}

let cbZaehler = 0
const kaestchen = () => { const id = 'QQCB' + String(++cbZaehler).padStart(2, '0') + 'QQ'; return `<span class="cb"><b class="marker">${id}</b></span>` }
const datumFeld = (n) => `<span class="datum"><b class="marker">QQDT${String(n).padStart(2, '0')}QQ</b></span>`

/* ---------- 1 Übersicht ---------- */
// Blocker und Prüflücken gehören auf Seite 1, damit niemand ein vorläufiges Urteil für ein fertiges hält.
const blockerListe = d.bereiche.flatMap((b) => b.pruefpunkte.filter((p) => p.blocker && p.stufe === 'dringend').map((p) => ({ b, p })))
const offenListe = d.bereiche.flatMap((b) => b.pruefpunkte.filter((p) => p.kern && p.stufe === 'nicht_pruefbar').map((p) => ({ b, p })))
const hinweiseUebersicht = () => (blockerListe.length || offenListe.length) ? `<p class="hinweise-uebersicht">${[...blockerListe.map(({ b, p }) => `<span><b>Unterbrochen:</b> ${esc(p.aufgabe || p.name)} (${esc(b.name)})</span>`), ...offenListe.map(({ b, p }) => `<span><b>Noch offen:</b> ${esc(p.name)} nicht bis zum Ende geprüft, ${esc(b.name)} daher vorläufig</span>`)].join('')}</p>` : ''
// Kurzer Weg zum Angebot direkt auf Seite 1: Preis per E-Mail statt Termin. Adresse = Absender des Berichts.
const angebotMail = () => {
  const an = a.email_angebot || a.email
  if (!an) return ''
  const betreff = `Angebot zum Website-Check ${m.name}`
  const text = [`Guten Tag${a.name ? ' ' + a.name : ''},`, '', `bitte schicken Sie mir ein Angebot zu meinem Website-Check (${m.website.replace(/^https?:\/\//, '')}, geprüft am ${m.datum_check}).`, '', 'Mich interessiert:', '[ ] Die Aufgaben aus dem Bericht erledigen lassen', '[ ] Eine neue Website', '', 'Viele Grüße', ''].join('\n')
  return `mailto:${an}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`
}
function angebotKurz() {
  if (d.angebot_zeigen === false || !angebot?.kurz) return ''
  const k = angebot.kurz, href = angebotMail()
  if (!href) { console.warn('WARNUNG: Angebotskasten ohne E-Mail-Adresse im Absender (absender.email oder absender.email_angebot).'); return '' }
  const wege = [...angebot.wege].sort((x, y) => ((x.art === 'neu') === neueWebsite ? -1 : 1) - ((y.art === 'neu') === neueWebsite ? -1 : 1))
  return `<div class="angebot-kurz box">
    <div class="ak-text"><h3 class="ohne-nr">${esc(k.titel)}</h3><p>${esc(k.text.replace('{anzahl}', String(d.aufgaben.length)))}</p></div>
    <ul class="ak-wege">${wege.map((w) => `<li><span>${esc(w.kurz || w.titel)}</span><b>${esc(w.preis_ab ? 'ab ' + w.preis_ab : (k.ohne_preis || 'auf Anfrage'))}</b></li>`).join('')}</ul>
    <div class="ak-aktion"><a class="ak-knopf" href="${esc(href)}">${esc(k.knopf || 'Angebot anfordern')} →</a>${a.telefon ? `<span>${esc(k.telefon_text || 'Lieber kurz sprechen?')} ${esc(a.telefon)}</span>` : ''}</div>
  </div>`
}
const s1 = seite('uebersicht', `
  <div class="titelzeile">
    <div>
      <div class="ueber">${esc(m.programm || 'Website-Check')}</div>
      <h1>${esc(m.name)}</h1>
      <dl class="eck">
        <dt>Website</dt><dd>${esc(m.website.replace(/^https?:\/\//, ''))}</dd>
        <dt>${esc(m.label_angebot || 'Ort und Angebot')}</dt><dd>${esc(m.ort)} · ${(m.angebote || []).map(esc).join(', ')}</dd>
        <dt>Geprüft am</dt><dd>${esc(m.datum_check)} von ${esc(m.pruefer)}</dd>
      </dl>
      <p class="lead">${esc(d.gesamtbild)}</p>
    </div>
    <div class="gesamt box"><span class="label">Ihr Gesamtwert</span><span class="zahl">${gesamt}</span><span class="von">von 100 Punkten</span>${badge(gesamtStufe)}</div>
  </div>
  <table class="uebersicht">
    <thead><tr><th>Bereich</th><th class="rechts">Wert</th><th>Stufe</th><th>Kurz gesagt</th></tr></thead>
    <tbody>${PHASEN.map(([key, label]) => {
      const rows = d.bereiche.filter((b) => b.phase === key)
      return rows.length ? `<tr class="phase"><td colspan="4"><span class="label">${label}</span></td></tr>` + rows.map((b) => `<tr><td class="name"><a href="${kapitelVon(b.id) || '#'}">${esc(b.name)}</a>${istWeb(b) ? '<span class="w-marke" title="zählt zum Website-Wert">Website</span>' : ''}${b.vorlaeufig?.length ? '<span class="w-marke">vorläufig</span>' : ''}</td><td class="zahl"><span class="wert">${b.wert ?? '–'}</span></td><td class="stufe">${badge(b.stufe)}</td><td class="text">${esc(b.kurz)}</td></tr>`).join('') : ''
    }).join('')}</tbody>
  </table>
  <div class="legende">${[['gut', '75 bis 100 Punkte: passt, nur pflegen'], ['ausbaufaehig', '45 bis 74 Punkte: kostet Anfragen oder Vertrauen'], ['dringend', 'unter 45 Punkte: Kunden finden Sie nicht oder bekommen falsche Angaben']].map(([st, tx]) => `<div class="leg-eintrag">${badge(st)}<span>${tx}</span></div>`).join('')}${websiteWert != null ? `<div class="leg-eintrag"><span><span class="w-marke">Website</span></span><span>Diese Bereiche ergeben den Wert Ihrer Website: <b>${websiteWert} von 100</b>, ${(STUFE[stufeAus(websiteWert)] || '').toLowerCase()}.</span></div>` : ''}${blockerListe.map(({ b, p }) => `<div class="leg-eintrag leg-hinweis"><b>Unterbrochen</b><span>${esc(p.aufgabe || p.name)} (${esc(b.name)})</span></div>`).join('')}${d.bereiche.some((b) => b.vorlaeufig?.length) ? `<div class="leg-eintrag"><span><span class="w-marke">vorläufig</span></span><span>${d.bereiche.filter((b) => b.vorlaeufig?.length).map((b) => `${esc(b.name)}: ${esc(b.vorlaeufig.join(', ').replace(/^nur (\d+) Prüfpunkt bewertet$/, 'nur $1 Prüfpunkt bewertbar'))}`).join('. ')}</span></div>` : ''}</div>
  ${angebotKurz()}
`, { band: false })

/* ---------- 2 Aufgabenliste ---------- */
const top = d.aufgaben.filter((t) => t.top).slice(0, 3)
const rest = d.aufgaben.filter((t) => !t.top)
const stufeRang = { dringend: 0, ausbaufaehig: 1, gut: 2, nicht_pruefbar: 3 }
rest.sort((x, y) => (stufeRang[byId[x.bereich]?.stufe] ?? 9) - (stufeRang[byId[y.bereich]?.stufe] ?? 9))
let dtZaehler = 0
const s2 = seite('aufgaben', `
  <p class="muted">Zum Abhaken auf Papier oder direkt im PDF. Kreuzen Sie bei jeder Aufgabe an, wer sie umsetzt.</p>
  <h3>Die drei wichtigsten Aufgaben</h3>
  <div class="aufgaben">
    ${top.map((t, i) => `<div class="aufgabe box"><div class="a-kopf"><span class="nr">${i + 1}</span>${kaestchen()}</div><h4>${esc(t.titel)}</h4><p>${esc(t.warum || '')}</p></div>`).join('')}
  </div>
  <h3>Alle Aufgaben aus dem Bericht</h3>
  <table class="checkliste">
    <thead><tr><th></th><th>Aufgabe</th><th>Bereich</th><th>Wer setzt um?</th><th>Erledigt am</th></tr></thead>
    <tbody>${[...top, ...rest].map((t) => { const b = byId[t.bereich]; return `<tr><td>${kaestchen()}</td><td>${t.top ? '<b>' + esc(t.titel) + '</b>' : esc(t.titel)}</td><td class="bereich-zelle">${b ? `<a href="${kapitelVon(b.id) || '#'}">${esc(b.name)}</a>` : ''}</td><td class="umsetzung-zelle"><span class="wahl">${kaestchen()}Selbst</span><span class="wahl">${kaestchen()}Mit Hilfe</span></td><td class="datum-zelle">${datumFeld(++dtZaehler)}</td></tr>` }).join('')}</tbody>
  </table>
  ${d.angebot_zeigen === false ? '' : (() => { const h = angebot?.hinweis_aufgaben || {}; return `<a class="cta" href="#k-angebot"><div><h3 class="ohne-nr">${esc(h.titel || 'Lieber mit Unterstützung?')}</h3><p>${esc((h.text || 'Kreuzen Sie an, was Sie lieber abgeben möchten. Wir übernehmen das gern für Sie, oder Sie starten gleich mit einer neuen Website.'))}</p></div><div class="rechts">${esc(h.link || 'Beide Wege ansehen')} →</div></a>` })()}
`)

/* ---------- 3 Stärken ---------- */
const s3 = seite('staerken', `
  <h3>Was schon gut läuft</h3>
  <ul class="liste">${(d.staerken || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
  <h3>Ihre Chancen</h3>
  <p class="muted">Beobachtungen zu ${esc(m.zu_ihrem || 'Ihrem Betrieb')}, die über die Prüfpunkte hinausgehen.</p>
  ${(d.chancen || []).map((c) => `<h4>${esc(c.titel)}</h4><p>${esc(c.text)}</p>`).join('')}
  ${d.umfeld ? `<h3>Ihr Umfeld bei Google</h3><p>${esc(d.umfeld)}</p>` : ''}
`)

/* ---------- 4 KI ---------- */
const kiZahl = (fn) => d.ki.fragen.reduce((s, f) => s + d.ki.dienste.filter((x) => fn(f.ergebnisse[x], f)).length, 0)
// Offene Fragen (ohne Ihren Namen) zeigen, ob die KI Sie empfiehlt. Namensfragen zeigen, ob sie richtig über Sie spricht.
const kiOffen = (f, i) => (f.art ? f.art === 'offen' : i < 2)
const kiSumme = () => {
  const off = d.ki.fragen.filter(kiOffen), nam = d.ki.fragen.filter((f, i) => !kiOffen(f, i))
  const z = (fs, ok) => [fs.reduce((s, f) => s + d.ki.dienste.filter((x) => ok.includes(f.ergebnisse[x])).length, 0), fs.length * d.ki.dienste.length]
  const [og, on] = z(off, ['genannt', 'richtig']), [nr, nn] = z(nam, ['richtig'])
  return (on || nn) ? `${on ? `<b>Offene Fragen: ${og} von ${on} Antworten nennen Sie.</b> ` : ''}${nn ? `<b>Fragen mit Ihrem Namen: ${nr} von ${nn} richtig.</b> ` : ''}` : ''
}
const kiAntworten = () => `
  <h3>Die Antworten im Einzelnen</h3>
  <table class="ki">
    <thead><tr><th>Frage</th>${d.ki.dienste.map((s) => `<th>${esc(s)}</th>`).join('')}</tr></thead>
    <tbody>${d.ki.fragen.map((f) => `<tr><td><span class="nr">${esc(f.nr)}</span>${esc(f.frage)}</td>${d.ki.dienste.map((s) => { return `<td>${statusWort(KI[f.ergebnisse[s]] || ['–', 'grau'])}</td>` }).join('')}</tr>`).join('')}</tbody>
  </table>
  ${d.ki.zitate.slice(0, 2).map((z) => `<figure class="zitat box"><blockquote>${esc(z.text)}</blockquote><figcaption><b>${esc(z.dienst)}</b> auf Frage ${esc(z.frage)}. ${esc(z.kommentar)}</figcaption></figure>`).join('')}
  <p class="klein">${kiSumme()}${d.ki.mitbewerber?.length ? `Statt Ihnen genannt: ${d.ki.mitbewerber.map(esc).join(', ')}. ` : ''}Abgefragt am ${esc(d.ki.datum)} über OpenSEO, jede Frage ${d.ki.laeufe || 1}-mal je Dienst, ohne Verlauf, aus Deutschland. Wich ein Lauf ab, steht dort „schwankt“. ${d.ki.hinweis ? esc(d.ki.hinweis)+' ' : ''}Protokoll ${K['protokoll'] ? 'in ' : ''}${kapNr('protokoll')}.</p>`
const eintragListe = () => `
  <h3>Ihre Einträge im Überblick</h3>
  <table class="daten eintraege-liste"><thead><tr><th>Verzeichnis</th><th>Stand</th><th>Hinweis</th></tr></thead>
  <tbody>${d.eintraege.map((e) => { return `<tr><td>${esc(e.verzeichnis)}</td><td>${statusWort(EINTRAG[e.status] || ['–', 'grau'])}</td><td>${esc(e.hinweis)}</td></tr>` }).join('')}</tbody></table>`

/* ---------- 5-8 Bereiche ---------- */
const punktWert = (p) => p.stufe === 'entfaellt' ? 'entfällt' : p.h && p.stufe === 'gut' ? 'erfüllt' : p.stufe in PUNKTE ? zahl(pw(p)) + '/2' : '–'
// Fundstellen: betroffene Seiten oder Link-Ziele direkt klickbar unter dem Ergebnis (Feld links: [{url, text?}]).
const kurzUrl = (u) => { try { const x = new URL(u); return (x.pathname === '/' ? x.hostname.replace(/^www\./, '') : x.pathname + x.search) } catch { return u } }
const fundstellen = (p) => (p.links?.length ? `<span class="fundstellen">${p.links.filter((l) => /^https?:\/\//.test(l.url || '')).map((l) => `<a href="${esc(l.url)}">${esc(l.text ? `${l.text} (${kurzUrl(l.url)})` : kurzUrl(l.url))}</a>`).join(' · ')}</span>` : '')
const punktZeile = (p) => `<tr${p.stufe === 'entfaellt' ? ' class="entfaellt"' : ''}><td class="eng"><i class="punkt ${p.stufe}"></i></td><td>${esc(p.name)}${p.fach ? `<span class="fach${(p.name.length + p.fach.length) <= 36 ? ' inline' : ''}">${esc(p.fach)}</span>` : ''}${p.ko && p.stufe === 'dringend' ? '<span class="ko">K.-o.</span>' : ''}${p.blocker && p.stufe === 'dringend' ? '<span class="ko">Blockiert</span>' : ''}</td><td>${esc(p.ergebnis)}${fundstellen(p)}</td><td>${punktWert(p)}</td></tr>`
const punkteTabelle = (b) => {
  const themen = themenVon(b)
  const kopf = '<thead><tr><th class="eng"></th><th>Prüfkriterium</th><th>Ergebnis</th><th class="rechts">Punkte</th></tr></thead>'
  if (themen.length < 2) return `<table class="punkte">${kopf}<tbody>${b.pruefpunkte.map(punktZeile).join('')}</tbody></table>`
  const teil = (ps) => { const z = ps.filter(zaehlt); return z.length ? `${zahl(z.reduce((s, p) => s + pw(p), 0))} von ${2 * z.length} Punkten` : '' }
  return `<table class="punkte">${kopf}${themen.map((t, ti) => { const ps = b.pruefpunkte.filter((p) => p.thema === t); return `<tbody><tr class="gruppe"><td colspan="4"><h4><span>${THEMEN[t] || t}</span><span class="teil">${teil(ps)}</span></h4></td></tr>` + ps.map(punktZeile).join('') + '</tbody>' }).join('')}</table>`
}
const anhangVon = () => 'anhang'
const bereichKarte = (b) => `
  <article class="bereich" id="b-${b.id}">
    <div class="bereich-kopf"><h3>${byId[b.id] && KAPITEL.find((k) => k.bs && k.bs.length > 1 && k.bs.includes(b)) ? esc(b.name) : 'Bewertung'}</h3><div class="bewertung"><span class="wert">${b.wert ?? '–'}<span class="klein"> von 100</span></span>${badge(b.stufe)}${b.vorlaeufig?.length ? '<span class="vorlaeufig">vorläufig</span>' : ''}</div></div>
    <p class="kern">${esc(b.kurz)}</p>
    <section class="fazit">
      <div class="fazit-bedeutung"><span class="label">Was das für Sie bedeutet</span><p>${esc(b.bedeutung)}</p></div>
      <div class="fazit-empfehlung"><span class="label">Unsere Empfehlung</span><p>${esc(b.empfehlung)}</p></div>
      ${b.vorschlag ? `<div class="fazit-heute"><span class="label">Heute</span><p>${esc(b.vorschlag.vorher)}</p></div><div class="fazit-vorschlag"><span class="label">Unser Vorschlag</span><p>${esc(b.vorschlag.nachher)}</p></div>` : ''}
    </section>
    <span class="label tabelle-label">So sind wir zu der Bewertung gekommen</span>
    ${punkteTabelle(b)}
    ${K[anhangVon(b)] ? `<div class="tiefe">Belege und Details: <a href="#beleg-${b.id}">Kapitel ${pad(K[anhangVon(b)].nr)}, ${esc(b.name)}</a></div>` : ''}
  </article>`
const eindruckKasten = () => d.eindruck ? `<aside class="eindruck box"><div class="eindruck-kopf"><h3>Unser Eindruck</h3><span class="hinweis">Einschätzung eines geübten Nutzers, ohne Punkte</span></div><p>${esc(d.eindruck.text)}</p>${d.eindruck.punkte?.length ? `<ul class="liste">${d.eindruck.punkte.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${d.eindruck.forschung?.length ? `<h4 class="forschung-kopf">Gemessen und eingeordnet</h4><ul class="liste forschung">${d.eindruck.forschung.map((x) => `<li><span>${esc(x.befund)}</span> <span class="studie">${esc(x.studie)}</span></li>`).join('')}</ul>` : ''}</aside>` : ''
const extra = { ki: kiAntworten, eintraege: eintragListe, eindruck: eindruckKasten }
const sBereiche = KAPITEL.filter((k) => k.bs).map((k) => seite(k.key, k.bs.map((b) => bereichKarte(b) + (extra[b.id] ? extra[b.id]() : '')).join(''))).join('')

/* ---------- 9 Methode ---------- */
const sMethode = seite('methode', `
  <p>Wir haben ${esc(m.ihr_betrieb || 'Ihren Betrieb')} so angesehen, wie Kunden und Suchmaschinen sie sehen: ohne Zugangsdaten, nur mit öffentlich abrufbaren Informationen. Google-Suchen mit Standort ${esc(m.ort)}, KI-Fragen für Deutschland. Alle Werte stammen vom ${esc(m.datum_check)}. Suchergebnisse und KI-Antworten können sich danach ändern.</p>
  <h3>So entsteht Ihr Wert</h3>
  <table>
    <tr><td><b>Jeder Prüfpunkt</b></td><td>2 / 1 / 0 Punkte</td><td>${badge('gut')} ${badge('ausbaufaehig')} ${badge('dringend')}. Was nicht zu Ihrer Website passt oder von außen nicht prüfbar war, zählt nicht mit. Selbstverständliches wie HTTPS oder ein Impressum zählt nur, wenn es fehlt.</td></tr>
    <tr><td><b>Jeder Bereich</b></td><td>0 bis 100</td><td>Anteil der Punkte. Ab 75 gut, ab 45 ausbaufähig, sonst dringend. Mit dringendem Prüfpunkt höchstens 74. K.-o.-Punkt oder unterbrochener Weg zum Abschluss: dringend.</td></tr>
    <tr><td><b>Website-Wert</b></td><td>0 bis 100</td><td>Mittelwert der sechs Website-Bereiche: ${d.bereiche.filter(istWeb).map((b) => `${esc(b.name)} ${GEWICHTE[b.id] ?? 5} %`).join(', ')}.</td></tr>
    <tr><td><b>Gesamtwert</b></td><td>0 bis 100</td><td>Zur Hälfte Ihre Website, zur Hälfte Ihr Auftritt im Netz: ${d.bereiche.filter((b) => !istWeb(b)).map((b) => `${esc(b.name)} ${GEWICHTE[b.id] ?? 5} %`).join(', ')}. Ist ein Bereich dringend, liegt der Gesamtwert bei höchstens 74.</td></tr>
  </table>
  <h3>Wie verlässlich die Such- und KI-Ergebnisse sind</h3>
  <ul class="liste">
    <li>Google-Platzierungen: zwei Abfragen an zwei Tagen, Standort ${esc(m.ort)}, Handy, Deutsch. Bei Abweichung nennen wir beide Plätze und werten den schlechteren. Ihre eigene Suche kann abweichen.</li>
    <li>KI-Antworten haben wir automatisch und mehrfach abgefragt, Perplexity über die Schnittstelle, die anderen Dienste so, wie Endkunden sie sehen. Es zählt nur, was in allen Läufen gleich war. Antworten ändern sich laufend.</li>
    <li>Auf Ihrer Website prüfen wir die Startseite, die doppelt zählt, und bis zu 12 Hauptseiten aus Menü und Angebot. Jeder Mangel kostet Punkte, je nach Anteil der betroffenen Seiten in halben Punkten.</li>
    <li>Jede Aussage verweist auf eine Abfrage im Protokoll (${kapNr('protokoll')}). Rohdaten senden wir Ihnen auf Wunsch.</li>
  </ul>
  <h3>Was wir nicht geprüft haben</h3>
  <ul class="liste">${d.nicht_geprueft.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
  <div class="cta">
    <div><h3 class="ohne-nr">Gespräch auf Wunsch</h3><p>${esc(m.gespraech || 'Wir gehen den Bericht gern in 30 Minuten mit Ihnen durch, am Telefon oder per Video. Antworten Sie einfach auf die E-Mail oder rufen Sie an.')}</p></div>
    <div class="rechts">${[`<b>${esc(a.name)}</b>`, esc(a.telefon || ''), esc(a.email || '')].filter(Boolean).join('<br>')}</div>
  </div>
  <p class="klein" style="margin-top:3mm">Der Bericht gehört Ihnen, auch wenn Sie nichts weiter beauftragen. ${esc(m.weitergabe || 'Wir geben ihn an niemanden weiter.')} Vorabeinschätzung ohne Gewähr, nur aus öffentlich abrufbaren Daten.</p>
`)

/* ---------- 10-11 Anhang ---------- */
const belegBlock = (b) => `<div class="beleg-block" id="beleg-${b.id}"><h4><a href="${kapitelVon(b.id) || '#'}">${glNr(GL[b.id] || KNR[b.id])}${esc(b.name)}</a></h4><ul>${b.pruefpunkte.map((p) => `<li><i class="punkt ${p.stufe}"></i><div><b>${esc(p.name)}.</b> ${esc(p.beleg)}${p.detail ? ` <span>${esc(p.detail)}</span>` : ''}</div></li>`).join('')}</ul></div>`
const belegeHtml = `<div class="belege">${d.bereiche.map(belegBlock).join('')}</div>`
const sAnhang = seite('anhang', `
  <h3 style="margin-top:0">Belege je Prüfpunkt</h3>
  ${belegeHtml}`)
const sProtokoll = seite('protokoll', `
  <h3 id="protokoll" style="margin-top:0">Abfrageprotokoll</h3><p class="klein">Jede Aussage zu Platzierungen und KI-Antworten stammt aus einer dieser Abfragen. Rohdaten auf Wunsch.</p>
  <table class="daten"><thead><tr><th>Nr.</th><th>Abfrage</th><th>Einstellung</th><th>Werkzeug</th><th>Zeitpunkt</th><th>Ergebnis</th></tr></thead>
  <tbody>${(d.protokoll || []).map((r) => `<tr><td><b>${esc(r.id)}</b></td><td>${esc(r.art)}: ${esc(r.abfrage)}</td><td>${esc(r.einstellung)}</td><td>${esc(r.werkzeug)}</td><td>${esc(r.zeit)}</td><td>${esc(r.ergebnis)}</td></tr>`).join('')}</tbody></table>
  ${d.quellen_eindruck?.length ? `<h4 class="quellen-kopf">Studien und Regeln zum ersten Eindruck</h4><ol class="quellen">${d.quellen_eindruck.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>` : ''}`)

/* ---------- 12 Anschlussangebot ---------- */
const hilfePunkte = !angebot ? [] : d.aufgaben.filter((t) => t.wer === 'hilfe').map((t) => t.titel)
const wegeSortiert = [...(angebot?.wege || [])].sort((x, y) => ((x.art === 'neu') === neueWebsite ? -1 : 1) - ((y.art === 'neu') === neueWebsite ? -1 : 1))
// Neue Website erst nach Vergleich: Reparieren, Umziehen, Neu bauen, je mit Einschätzung für diese Website (d.modernisierung).
function vergleichHtml() {
  const v = angebot.vergleich || {}, mo = d.modernisierung
  const wege = [['reparieren', 'Reparieren', 'Website behalten, Mängel einzeln beheben'], ['umziehen', 'Umziehen', 'Inhalte behalten, neues Design oder System'], ['neu', 'Neu bauen', 'Aufbau, Texte und Technik neu planen']]
  return `<h3>${esc(v.titel || 'Reparieren, umziehen oder neu bauen?')}</h3>
  <table class="daten vergleich"><thead><tr><th>Weg</th><th>Für Ihre Website</th></tr></thead><tbody>
  ${wege.filter(([k]) => mo[k]).map(([k, t, e]) => `<tr><td><b>${esc(v[k]?.titel || t)}</b><br><span class="klein">${esc(v[k]?.text || e)}</span></td><td>${esc(mo[k])}</td></tr>`).join('')}
  </tbody></table>${mo.fazit ? `<p><b>${esc(v.fazit_label || 'Unsere Einschätzung:')}</b> ${esc(mo.fazit)}</p>` : ''}`
}
if (neueWebsite && !d.modernisierung && d.angebot_zeigen !== false) console.warn('WARNUNG: Neue Website angezeigt ohne Vergleich (Feld modernisierung mit reparieren, umziehen, neu, fazit).')
const sAngebot = d.angebot_zeigen === false || !angebot ? '' : seite('angebot', `
  <h2 class="angebot-titel">${esc(angebot.titel)}</h2>
  <p class="angebot-lead">${esc(angebot.einleitung)}</p>
  ${angebot.absender_zeile ? `<p class="angebot-absender">${esc(angebot.absender_zeile)}</p>` : ''}
  ${neueWebsite && d.modernisierung ? vergleichHtml() : ''}
  <div class="wege">
    ${wegeSortiert.map((w, i) => `<div class="weg box${i === 0 ? ' zuerst' : ''}">
      <span class="label">${i === 0 ? esc(neueWebsite ? (angebot.label_empfohlen_neu || 'Unsere Empfehlung für Sie') : (angebot.label_empfohlen_punkte || 'Unsere Empfehlung für Sie')) : 'Oder'}</span><h3>${esc(w.titel)}</h3><p>${esc(w.text)}</p>
      <ul class="liste">${w.punkte.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      ${w.preis ? `<div class="preis">${esc(w.preis)}</div>` : ''}
    </div>`).join('')}
  </div>
  ${neueWebsite && !d.modernisierung && d.neue_website_gruende?.length ? `<h3>${esc(angebot.gruende_titel || 'Warum wir Ihnen eine neue Website empfehlen')}</h3><ul class="liste">${d.neue_website_gruende.slice(0, 5).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
  ${!neueWebsite && hilfePunkte.length ? `<h3>${esc(angebot.hilfe_titel || 'Diese Aufgaben aus Ihrem Bericht übernehmen wir gern')}</h3><ul class="liste">${hilfePunkte.slice(0, 6).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
  <div class="cta"><div><h3>${esc(angebot.cta_titel)}</h3><p>${esc(angebot.cta_text)}</p></div><div class="rechts">${[`<b>${esc(a.name)}</b>`, esc(a.telefon || ''), a.email ? `<a href="${esc(angebotMail())}">${esc(a.email)}</a>` : ''].filter(Boolean).join('<br>')}</div></div>
  <p class="angebot-schluss">${esc(angebot.kleingedrucktes)}</p>
  ${angebot.weiterempfehlung ? `<p class="angebot-empfehlung">${esc(angebot.weiterempfehlung)}</p>` : ''}
`, { band: false })

const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8">
<title>Website-Check ${esc(m.name)}</title>
<style>${css}${WORTMARKE}${MARKE}</style></head>
<body>
${s1}${s2}${s3}${sBereiche}${sMethode}${sAnhang}${sProtokoll}${d.angebot_zeigen === false ? '' : sAngebot}
</body></html>`

await writeFile(outBase + '.html', html)
// Schriften und Logo neben das HTML legen, falls es woanders gespeichert wird
{
  await mkdir(resolve(dirname(outBase), 'assets/fonts'), { recursive: true })
  for (const f of schriften) await copyFile(f.datei, resolve(dirname(outBase), 'assets/fonts', f.name))
  if (logoDatei && (await exists(logoDatei))) await copyFile(logoDatei, resolve(dirname(outBase), 'assets', logoName))
}
console.log(`HTML: ${outBase}.html  (Gesamtwert ${gesamt}${gedeckelt ? ' gedeckelt' : ''}, Website ${websiteWert}, neue Website ${neueWebsite}, ${d.bereiche.map((b) => `${b.id} ${b.wert}`).join(', ')})`)

try {
  const require = createRequire(import.meta.url)
  const { chromium } = require('playwright')
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  const page = await browser.newPage()
  await page.goto(pathToFileURL(outBase + '.html').href, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.pdf({ path: outBase + '.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true })
  await browser.close()
  console.log('PDF:  ' + outBase + '.pdf')
  // Formularfelder (Kästchen, Datum) ergänzen und Seitenzahl prüfen
  const { execFileSync } = await import('node:child_process')
  try {
    const f = execFileSync('python3', [resolve(here, 'formular.py'), outBase + '.pdf', String(KAPITEL.length), a.firma || '']).toString().trim(); console.log(f)
    if (f.includes('ACHTUNG')) { console.error('Seitenzahl stimmt nicht: Text im Datenblatt kürzen, bis jedes Kapitel auf eine Seite passt. So nicht versenden.'); process.exitCode = 1 }
  }
  catch (e) { console.log('Formularfelder nicht ergänzt (python3 mit pymupdf nötig): ' + e.message.split('\n')[0]) }
} catch (e) {
  console.log('Kein PDF erzeugt (' + e.message.split('\n')[0] + '). HTML mit Chrome drucken, siehe Kopfkommentar.')
}
