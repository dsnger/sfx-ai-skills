#!/usr/bin/env node
// site-audit.mjs — crawl the sitemap, on-page checks (Screaming Frog style) + Lighthouse → Markdown report
//
//   node site-audit.mjs https://example.com [--limit 50] [--lh 5] [--desktop] [--out report.md]
//   node site-audit.mjs --selftest
//
// ponytail: HTML is parsed with regex, no cheerio/jsdom. Enough for title/meta/h1/img/link.
// Ceiling: tags inside comments or with exotic quoting are counted too. If that matters: cheerio.

import { parseArgs } from 'node:util'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert'

const run = promisify(execFile)

/* ---------- HTML extraction ---------- */

const RX = {
  title: /<title[^>]*>([\s\S]*?)<\/title>/i,
  h1: /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi,
  h2: /<h2\b[^>]*>/gi,
  img: /<img\b[^>]*>/gi,
  meta: /<meta\b[^>]*>/gi,
  link: /<link\b[^>]*>/gi,
  href: /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi,
  htmlTag: /<html\b[^>]*>/i,
  noise: /<(script|style|noscript)\b[\s\S]*?<\/\1>/gi,
}

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined
}

const plain = (s) =>
  s.replace(RX.noise, ' ').replace(/<[^>]*>/g, ' ').replace(/­|&shy;/g, '') // strip soft hyphens
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ').replace(/\s+/g, ' ').trim()

export function analyze(raw) {
  const html = raw.replace(RX.noise, ' ') // strip script/style, otherwise an <h1> inside a JS string counts too
  const metas = html.match(RX.meta) || []
  const links = html.match(RX.link) || []
  const imgs = html.match(RX.img) || []
  const byName = (n) => {
    const t = metas.find((m) => (attr(m, 'name') || '').toLowerCase() === n)
    return t ? (attr(t, 'content') || '').trim() : undefined
  }
  const byProp = (p) => {
    const t = metas.find((m) => (attr(m, 'property') || '').toLowerCase() === p)
    return t ? (attr(t, 'content') || '').trim() : undefined
  }
  const canonicalTag = links.find((l) => (attr(l, 'rel') || '').toLowerCase() === 'canonical')
  const titleMatch = html.match(RX.title)
  const htmlTag = html.match(RX.htmlTag)

  return {
    title: titleMatch ? plain(titleMatch[1]) : undefined,
    description: byName('description'),
    robots: (byName('robots') || '').toLowerCase(),
    viewport: byName('viewport'),
    canonical: canonicalTag ? attr(canonicalTag, 'href') : undefined,
    lang: htmlTag ? attr(htmlTag[0], 'lang') : undefined,
    h1s: [...html.matchAll(RX.h1)].map((m) => plain(m[1])),
    h2count: (html.match(RX.h2) || []).length,
    imgCount: imgs.length,
    imgNoAlt: imgs.filter((t) => attr(t, 'alt') === undefined).length,
    ogTitle: byProp('og:title'),
    ogImage: byProp('og:image'),
    words: plain(html.split(/<body\b[^>]*>/i).pop() || html).split(' ').filter(Boolean).length,
    hrefs: [...html.matchAll(RX.href)].map((m) => m[1]),
  }
}

/* ---------- Network ---------- */

async function get(url) {
  const t0 = Date.now()
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
      headers: { 'user-agent': 'site-audit/1.0 (+node)' },
    })
    const body = await res.text()
    return { ok: true, status: res.status, finalUrl: res.url, body, ms: Date.now() - t0, bytes: body.length }
  } catch (e) {
    return { ok: false, status: 0, finalUrl: url, body: '', ms: Date.now() - t0, bytes: 0, error: String(e.message || e) }
  }
}

const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1])

async function collectUrls(start, cap = 2000) {
  const origin = new URL(start).origin
  const candidates = start.endsWith('.xml') ? [start] : []
  if (!candidates.length) {
    const robots = await get(`${origin}/robots.txt`)
    if (robots.ok && robots.status === 200) {
      for (const m of robots.body.matchAll(/^\s*sitemap:\s*(\S+)/gim)) candidates.push(m[1])
    }
    candidates.push(`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`, `${origin}/wp-sitemap.xml`)
  }

  const seen = new Set()
  const out = []
  const queue = [...new Set(candidates)]
  let fetched = 0
  while (queue.length && out.length < cap && fetched < 25) {
    const sm = queue.shift()
    const res = await get(sm)
    fetched++
    if (!res.ok || res.status !== 200 || !res.body.includes('<loc')) continue
    const isIndex = /<sitemapindex/i.test(res.body)
    for (const loc of locs(res.body)) {
      if (isIndex) queue.push(loc)
      else if (!seen.has(loc)) { seen.add(loc); out.push(loc) }
    }
  }
  // Flat URLs first: the home page and main pages land within the limit, not 50 blog posts
  out.sort((a, b) => {
    const d = (u) => new URL(u).pathname.replace(/\/$/, '').split('/').length
    return d(a) - d(b) || a.length - b.length || a.localeCompare(b)
  })
  return out.length ? { urls: out, source: 'sitemap' } : { urls: [start], source: 'single' }
}

/* ---------- Lighthouse ---------- */

async function lighthouse(url, desktop) {
  const args = [
    '--yes', 'lighthouse', url,
    '--output=json', '--output-path=stdout', '--quiet',
    '--only-categories=performance,accessibility,best-practices,seo',
    '--chrome-flags=--headless=new --no-sandbox',
  ]
  if (desktop) args.push('--preset=desktop')
  try {
    const { stdout } = await run('npx', args, { maxBuffer: 64 * 1024 * 1024, timeout: 180000 })
    const r = JSON.parse(stdout.slice(stdout.indexOf('{')))
    const pct = (c) => (r.categories[c]?.score == null ? null : Math.round(r.categories[c].score * 100))
    return {
      perf: pct('performance'), a11y: pct('accessibility'),
      bp: pct('best-practices'), seo: pct('seo'),
      lcp: r.audits['largest-contentful-paint']?.displayValue ?? '–',
      cls: r.audits['cumulative-layout-shift']?.displayValue ?? '–',
      tbt: r.audits['total-blocking-time']?.displayValue ?? '–',
    }
  } catch (e) {
    return { error: String(e.message || e).split('\n')[0].slice(0, 120) }
  }
}

/* ---------- Report ---------- */

const norm = (u) => { try { const x = new URL(u); x.hash = ''; return x.href.replace(/\/$/, '') } catch { return u } }
const dupes = (pages, pick) => {
  const map = new Map()
  for (const p of pages) {
    const v = (pick(p) || '').trim().toLowerCase()
    if (!v) continue
    map.set(v, [...(map.get(v) || []), p.url])
  }
  return [...map].filter(([, urls]) => urls.length > 1)
}

function buildReport(site, pages, lh, opts) {
  const F = [] // Findings: [severity, label, items]
  const add = (sev, label, items) => items.length && F.push({ sev, label, items })
  const list = (sel) => pages.filter(sel).map((p) => p.url)

  add('🔴', 'Not reachable / error status', pages.filter((p) => p.status !== 200)
    .map((p) => `${p.url} — Status ${p.status || 'Error'}${p.error ? ` (${p.error})` : ''}`))
  add('🔴', 'Redirect from the sitemap', pages.filter((p) => norm(p.finalUrl) !== norm(p.url))
    .map((p) => `${p.url} → ${p.finalUrl}`))
  add('🔴', 'noindex set', list((p) => p.a?.robots.includes('noindex')))
  add('🔴', 'H1 missing', list((p) => p.a && p.a.h1s.length === 0))
  add('🔴', 'Multiple H1 on one page', pages.filter((p) => p.a && p.a.h1s.length > 1)
    .map((p) => `${p.url} — ${p.a.h1s.length}×: ${p.a.h1s.map((h) => `"${h.slice(0, 40)}"`).join(', ')}`))
  add('🔴', 'Title missing', list((p) => p.a && !p.a.title))
  add('🔴', 'Title duplicate', dupes(pages.filter((p) => p.a), (p) => p.a.title)
    .map(([v, urls]) => `"${v.slice(0, 60)}" — ${urls.join(', ')}`))
  add('🔴', 'H1 duplicate (across pages)', dupes(pages.filter((p) => p.a), (p) => p.a.h1s[0])
    .map(([v, urls]) => `"${v.slice(0, 60)}" — ${urls.join(', ')}`))
  add('🔴', 'Meta description missing', list((p) => p.a && !p.a.description))
  add('🔴', 'Meta description duplicate', dupes(pages.filter((p) => p.a), (p) => p.a.description)
    .map(([v, urls]) => `"${v.slice(0, 60)}…" — ${urls.join(', ')}`))

  add('🟡', 'Title too long (> 60 characters)', pages.filter((p) => p.a?.title && p.a.title.length > 60)
    .map((p) => `${p.url} — ${p.a.title.length} characters`))
  add('🟡', 'Title too short (< 30 characters)', pages.filter((p) => p.a?.title && p.a.title.length < 30)
    .map((p) => `${p.url} — ${p.a.title.length} characters`))
  add('🟡', 'Meta description too long (> 155 characters)', pages.filter((p) => p.a?.description && p.a.description.length > 155)
    .map((p) => `${p.url} — ${p.a.description.length} characters`))
  add('🟡', 'Meta description too short (< 70 characters)', pages.filter((p) => p.a?.description && p.a.description.length < 70)
    .map((p) => `${p.url} — ${p.a.description.length} characters`))
  add('🟡', 'H1 too long (> 70 characters)', pages.filter((p) => p.a?.h1s[0] && p.a.h1s[0].length > 70)
    .map((p) => `${p.url} — ${p.a.h1s[0].length} characters`))
  add('🟡', 'No H2 present', list((p) => p.a && p.a.h2count === 0))
  add('🟡', 'Canonical missing', list((p) => p.a && !p.a.canonical))
  add('🟡', 'Canonical points to another URL', pages.filter((p) => p.a?.canonical && norm(p.a.canonical) !== norm(p.finalUrl))
    .map((p) => `${p.url} → ${p.a.canonical}`))
  add('🟡', 'Images without alt attribute', pages.filter((p) => p.a?.imgNoAlt > 0)
    .map((p) => `${p.url} — ${p.a.imgNoAlt} of ${p.a.imgCount}`))
  add('🟡', 'Little content (< 200 words)', pages.filter((p) => p.a && p.a.words < 200)
    .map((p) => `${p.url} — ${p.a.words} words`))
  add('🟡', 'lang attribute missing', list((p) => p.a && !p.a.lang))
  add('🟡', 'viewport meta missing', list((p) => p.a && !p.a.viewport))
  add('🟡', 'Open Graph incomplete (og:title/og:image)', list((p) => p.a && (!p.a.ogTitle || !p.a.ogImage)))
  add('🟡', 'Slow response (> 1000 ms)', pages.filter((p) => p.ms > 1000).map((p) => `${p.url} — ${p.ms} ms`))

  const linked = new Set()
  for (const p of pages) for (const h of p.a?.hrefs || []) {
    try { const u = new URL(h, p.finalUrl); if (u.origin === new URL(site).origin) linked.add(norm(u.href)) } catch {}
  }
  if (opts.source === 'sitemap' && pages.length > 2) { // with 1 URL, "linked from" says nothing
    add('🟡', 'Orphaned (in sitemap, linked from no crawled page)',
      pages.filter((p) => p.status === 200 && !linked.has(norm(p.finalUrl))).map((p) => p.url))
  }

  const md = []
  md.push(`# Website audit — ${new URL(site).hostname}`)
  md.push(`\n_${new Date().toLocaleString('en-GB')} · ${pages.length} of ${opts.total} URLs checked (source: ${opts.source}) · Lighthouse: ${lh.length ? (opts.desktop ? 'desktop' : 'mobile') : 'skipped'}_\n`)

  const red = F.filter((f) => f.sev === '🔴').reduce((n, f) => n + f.items.length, 0)
  const yellow = F.filter((f) => f.sev === '🟡').reduce((n, f) => n + f.items.length, 0)
  md.push(`**${red} critical**, **${yellow} minor** findings.\n`)

  if (lh.length) {
    md.push('## Lighthouse\n')
    md.push('| URL | Perf | A11y | Best Practices | SEO | LCP | CLS | TBT |')
    md.push('|---|---:|---:|---:|---:|---:|---:|---:|')
    for (const { url, r } of lh) {
      md.push(r.error
        ? `| ${url} | \`Error: ${r.error}\` |||||||`
        : `| ${url} | ${r.perf ?? '–'} | ${r.a11y ?? '–'} | ${r.bp ?? '–'} | ${r.seo ?? '–'} | ${r.lcp} | ${r.cls} | ${r.tbt} |`)
    }
    md.push('')
  }

  md.push('## Findings\n')
  md.push('| | Check | Affected |')
  md.push('|---|---|---:|')
  for (const f of F) md.push(`| ${f.sev} | ${f.label} | ${f.items.length} |`)
  if (!F.length) md.push('| ✅ | No findings | 0 |')
  md.push('')

  for (const f of F) {
    md.push(`### ${f.sev} ${f.label} (${f.items.length})\n`)
    for (const i of f.items.slice(0, 50)) md.push(`- ${i}`)
    if (f.items.length > 50) md.push(`- … and ${f.items.length - 50} more`)
    md.push('')
  }

  md.push('## Page overview\n')
  md.push('| URL | Status | ms | Words | Title | H1 | Images w/o alt |')
  md.push('|---|---:|---:|---:|---:|---:|---:|')
  for (const p of pages) {
    md.push(`| ${p.url} | ${p.status || 'ERR'} | ${p.ms} | ${p.a?.words ?? '–'} | ${p.a?.title?.length ?? '–'} | ${p.a?.h1s.length ?? '–'} | ${p.a?.imgNoAlt ?? '–'} |`)
  }
  md.push('\n---\n_Not checked: external/internal broken links, hreflang, structured data, image weight._')
  return md.join('\n')
}

/* ---------- Selftest ---------- */

function selftest() {
  const a = analyze(`<html lang="de"><head><title>Ein Titel</title>
    <meta name="description" content="Beschreibung"><meta name="viewport" content="width=device-width">
    <meta name="robots" content="noindex, follow"><link rel="canonical" href="https://x.de/a">
    <meta property="og:title" content="OG"></head>
    <body><h1>Erste</h1><h1>Zweite</h1><h2>Sub</h2>
    <img src="a.jpg" alt="da"><img src='b.jpg'><a href="/intern">Link</a>
    <p>Hallo Welt</p><script>var t='<h1>fake</h1>'</script></body></html>`)
  assert.equal(a.title, 'Ein Titel')
  assert.equal(a.description, 'Beschreibung')
  assert.equal(a.lang, 'de')
  assert.equal(a.canonical, 'https://x.de/a')
  assert.ok(a.robots.includes('noindex'))
  assert.deepEqual(a.h1s, ['Erste', 'Zweite'])
  assert.equal(a.h2count, 1)
  assert.equal(a.imgCount, 2)
  assert.equal(a.imgNoAlt, 1)
  assert.equal(a.ogTitle, 'OG')
  assert.equal(a.ogImage, undefined)
  assert.deepEqual(a.hrefs, ['/intern'])
  assert.ok(!/fake/.test(plain('<script>var t="<h1>fake</h1>"</script>')), 'Script content does not count as text')

  const empty = analyze('<html><head></head><body></body></html>')
  assert.equal(empty.title, undefined)
  assert.deepEqual(empty.h1s, [])
  assert.deepEqual(locs('<urlset><url><loc>https://x.de/a</loc></url></urlset>'), ['https://x.de/a'])
  assert.equal(norm('https://x.de/a/#top'), 'https://x.de/a')
  console.log('selftest ok')
}

/* ---------- main ---------- */

const { values, positionals } = parseArgs({
  options: {
    limit: { type: 'string', default: '50' },
    lh: { type: 'string', default: '5' },
    out: { type: 'string' },
    desktop: { type: 'boolean', default: false },
    selftest: { type: 'boolean', default: false },
  },
  allowPositionals: true,
})

if (values.selftest) { selftest(); process.exit(0) }

const site = positionals[0]
if (!site) {
  console.error('Usage: node site-audit.mjs https://example.com [--limit 50] [--lh 5] [--desktop] [--out report.md]')
  process.exit(1)
}

const limit = Number(values.limit)
const lhCount = Number(values.lh)

console.error(`Looking for sitemap of ${site} …`)
const all = await collectUrls(site)
const urls = all.urls.slice(0, limit)
console.error(`${all.urls.length} URLs found (${all.source}), ${urls.length} will be checked. Loading pages …`)

// ponytail: strictly sequential. Parallel would be faster but distorts the response time measurement.
const pages = []
for (const url of urls) {
  const r = await get(url)
  // On-page checks only for 200s — otherwise 404 pages also report "H1 missing", "noindex" etc.
  pages.push({ url, ...r, a: r.status === 200 && r.body ? analyze(r.body) : undefined })
  if (pages.length % 5 === 0 || pages.length === urls.length) console.error(`  ${pages.length}/${urls.length}`)
}

const lh = []
for (const url of pages.filter((p) => p.status === 200).slice(0, lhCount).map((p) => p.url)) {
  console.error(`Lighthouse: ${url} …`)
  lh.push({ url, r: await lighthouse(url, values.desktop) })
}

const out = values.out || `audit-${new URL(site).hostname}-${new Date().toISOString().slice(0, 10)}.md`
await writeFile(out, buildReport(site, pages, lh, { source: all.source, total: all.urls.length, desktop: values.desktop }))
console.error(`\nReport: ${out}`)
