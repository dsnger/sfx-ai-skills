#!/usr/bin/env node
// vorpruefung.mjs: prüft die lokale Arbeitsumgebung, bevor ein Check startet.
//
//   node scripts/vorpruefung.mjs [--absender <id>] [--daten <ordner>]
//
// Prüft: Node 18+, Playwright mit startbarem Chromium (CHROME_PATH möglich), axe-core, Python 3 mit pymupdf,
// Absender-Profil (Kontakt, Logo und Schriftdateien vorhanden), optional Java + vnu.jar (W3C-Prüfer, Pfad in VNU_JAR).
// OpenSEO, Credits und der Browser mit deutscher IP sind Werkzeuge des Agenten und werden in SKILL.md, Schritt 0, geprüft.
// Exit 1, wenn etwas Pflichtiges fehlt. Dann nicht mit dem Check beginnen.

import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const absender = args.includes('--absender') ? args[args.indexOf('--absender') + 1] : null
// Daten-Ordner des Auftraggebers (absender/, profile/) außerhalb des Skills
const daten = args.includes('--daten') ? resolve(args[args.indexOf('--daten') + 1]) : process.env.WEBSITE_CHECK_DATEN ? resolve(process.env.WEBSITE_CHECK_DATEN) : null
const require = createRequire(resolve(process.cwd(), 'noop.js'))
const ergebnisse = []
const ok = (name, text) => ergebnisse.push(['OK    ', name, text])
const fehlt = (name, text) => ergebnisse.push(['FEHLT ', name, text])
const hinweis = (name, text) => ergebnisse.push(['HINWEIS', name, text])

// Node
const major = +process.versions.node.split('.')[0]
major >= 18 ? ok('Node', process.version) : fehlt('Node', `${process.version}, nötig ist 18 oder neuer`)

// Playwright + Chromium
let chromium = null
try { ({ chromium } = require('playwright')); ok('Playwright', 'gefunden') } catch { fehlt('Playwright', 'npm i playwright (im Arbeitsordner oder über NODE_PATH)') }
if (chromium) {
  try {
    const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
    ok('Chromium', (await b.version()) + (process.env.CHROME_PATH ? ` (CHROME_PATH=${process.env.CHROME_PATH})` : ''))
    await b.close()
  } catch (e) { fehlt('Chromium', `startet nicht: ${e.message.split('\n')[0]}. npx playwright install chromium oder CHROME_PATH auf ein installiertes Chrome setzen`) }
}

// axe-core
try { require.resolve('axe-core/axe.min.js'); ok('axe-core', 'gefunden') } catch {
  process.env.AXE_PATH && existsSync(process.env.AXE_PATH) ? ok('axe-core', process.env.AXE_PATH) : fehlt('axe-core', 'npm i axe-core oder AXE_PATH setzen (Barrierefreiheit)')
}

// Python + pymupdf
try { execFileSync('python3', ['-c', 'import pymupdf'], { stdio: 'pipe' }); ok('pymupdf', 'gefunden') } catch {
  fehlt('pymupdf', 'pip install pymupdf (klickbare Kästchen, Sprunglinks, Seitenzahl-Prüfung)')
}

// W3C-Prüfer (optional, sonst Online-Prüfer validator.w3.org/nu)
if (process.env.VNU_JAR && existsSync(process.env.VNU_JAR)) {
  try { execFileSync('java', ['-version'], { stdio: 'pipe' }); ok('W3C vnu.jar', process.env.VNU_JAR) } catch { hinweis('W3C vnu.jar', 'Java fehlt, Online-Prüfer nutzen') }
} else hinweis('W3C vnu.jar', 'VNU_JAR nicht gesetzt, Online-Prüfer validator.w3.org/nu nutzen und Antwort als JSON speichern')

// Absender
if (absender) {
  const datei = [daten, root].filter(Boolean).map((o) => resolve(o, 'absender', absender + '.json')).find((f) => existsSync(f))
  if (!datei) fehlt('Absender', `absender/${absender}.json gibt es weder im Daten-Ordner (--daten) noch im Skill`)
  else {
    const p = JSON.parse(readFileSync(datei, 'utf8'))
    const lokal = datei.replace(/\.json$/, '.local.json')
    const a = { ...p.absender, ...(existsSync(lokal) ? JSON.parse(readFileSync(lokal, 'utf8')).absender || {} : {}) }
    if (p.marke !== false && (!a.email || !a.telefon)) fehlt('Absender', `E-Mail oder Telefon leer. In ${lokal} eintragen`)
    else ok('Absender', `${a.firma}${a.name ? ', ' + a.name : ''}`)
    if (p.marke !== false) {
      const ordner = dirname(datei)
      if (p.logo && !existsSync(resolve(ordner, p.logo))) fehlt('Logo', resolve(ordner, p.logo))
      const ohne = (p.stil?.schriften || []).filter((s) => s.datei && !existsSync(resolve(ordner, s.datei)))
      ohne.length ? fehlt('Schriften', ohne.map((s) => resolve(ordner, s.datei)).join(', ') + ' fehlt') : ok('Schriften', (p.stil?.schriften || []).filter((s) => s.datei).length ? 'vollständig' : 'Systemschrift')
    }
  }
}

for (const [s, n, t] of ergebnisse) console.log(`${s} ${n.padEnd(12)} ${t}`)
const fehler = ergebnisse.filter((e) => e[0].startsWith('FEHLT')).length
console.log(fehler ? `\n${fehler} Voraussetzung(en) fehlen. Erst beheben, dann den Check beginnen.` : '\nLokale Umgebung bereit. Weiter mit OpenSEO, Credits und Browser (SKILL.md, Schritt 0).')
process.exit(fehler ? 1 : 0)
