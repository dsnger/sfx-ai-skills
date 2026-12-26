---
name: website-audit
description: Use when auditing a live website (SEO, performance, content quality, Screaming-Frog-style checks) and/or producing a client-facing white-label report from the findings — e.g. "Website prüfen", "Website-Audit", "Bericht über die Seite eines Kunden", "Ausgangslage für Relaunch-Angebot", optionally with a keyword/competitor SEO annex. Not for the scored external check of the whole online presence (website-check), go-live checks (launch-check) or reports from existing results (website-report).
---

# Website audit with client report

Two artifacts, strictly separate: a technical raw report (complete, internal) and a client report (curated, white label). Never give the raw report to the client.

**Top rule: the source of truth is the live website.** Every statement that goes into the client report must have been measured there yourself — not in the raw report, not in agent results. Both can be wrong.

## Phase 1: Crawl

`site-audit.mjs` (in this skill folder) produces the raw report:

```bash
node site-audit.mjs https://example.com --limit 300 --lh 5 --out audit.md
```

Finds sitemaps via robots.txt → sitemap.xml → sitemap_index.xml → wp-sitemap.xml. Checks status codes, title/description (missing/duplicate/length), H1 (missing/multiple/duplicate), canonical, img alt, word count, lang, viewport, OG, response time; plus Lighthouse scores. Loads sequentially (parallel loading distorts response times), sorts flat URLs first, on-page checks only on 200s. Self-test: `node site-audit.mjs --selftest`.

## Phase 2: Verify findings on the live site

Before anything goes into the client report:

- **Slug ≠ content.** `/hallo-welt/` can be a real expert article, `/test/` a copy of a live page. Always open the page.
- **Group counts ≠ page counts.** "59 duplicate titles" means 59 title *values*; ~120 pages are affected. Count again.
- **Check the population.** Word count including navigation? Sample from which set? Lighthouse varies ±10 points → give ranges from at least 3 runs, never single values.
- **Measure sizes compressed.** 1.2 MB of inline CSS is ~185 KB with gzip. Name both, otherwise the provider counters with one sentence.
- **Test causality.** "CSS makes the page slow" is disproved when another page with identical CSS is fast. Separate causes: build system vs. configuration vs. hosting.
- **Dates from `article:published_time`,** never from `<lastmod>` (modification date).

## Phase 3: Review agents with roles

Start five agents in parallel via the Agent tool (each with a detailed role prompt covering the object under review, sources and output format), each instructed to provide evidence only from the live site: **fact checker** (every number), **SEO specialist** (priorities, outdated rules of thumb), **performance engineer** (measures again themselves, incl. headers/compression), **recipient as a layperson in role** (tone, clarity, exposure), **acquisition risk** (what does the current provider counter with one sentence? Which promise breaks after the relaunch?).

Never take agent findings unchecked — measure again yourself. (Example from practice: two agents reported "no hreflang", but it was fully present in the sitemap.)

## Optional: SEO audit as annex

On request (or when SEO is explicitly the goal) additionally run `/marketing:seo-audit` with the site URL and attach it to the client report as a separate annex. Interlocking:

- **Reuse the technical data from phases 1–2**, do not collect it again — the skill then only needs the keyword landscape and competitors (WebSearch; read competitor sitemaps via curl for a content volume comparison).
- **Keyword pattern for service providers:** specialist term + type of provider + location. Without a connected SEO tool (Ahrefs/Semrush), difficulty/volume are qualitative estimates — label them as such in the annex.
- **Annex in the same HTML style** as the main report (white label), as a separate section "Anhang: SEO-Analyse" after the footer disclaimer or as a separate document. Core: keyword opportunity table, competitor comparison (numbers read live!), action plan quick wins vs. strategic.
- Phase 2 applies here too: back every competitor number live (sitemap counts), never present estimated rankings as facts. Recommend Search Console as the first reality check.

## Phase 4: Client report

**Tone:** neither run down nor praise. Do not inflate trivia (missing H1 on a person profile ≠ missing H1 on a service page — context decides). Criticize nothing that comes back after the relaunch (editorial discipline, translations, hosting) — or label it honestly as such. Phrase findings as cause + consequence for the business, never as a technical term ("H1 fehlt" → "Google erkennt kein Thema, die Seite wird für ihre Leistungen nicht gefunden").

**Sales logic:** If the goal is a relaunch offer, no headings like "ohne Umbau behebbar" — structural points first ("lässt sich im Bestand nicht nachrüsten"), individual defects afterwards without effort estimates. But: name hosting problems that survive a relaunch honestly — otherwise a breakable promise is on paper.

**Structure (three reading levels):**
1. Summary at the top: 3–4 numbered key findings, grey background
2. At the end of each section an **impact** block (1–2 lines, grey, label); notes framed differently
3. Full text; section "Was wir bewusst nicht bewertet haben" (shows judgment); footer: methodology + miniature clause "Vorabbericht ohne Gewähr, nur aus öffentlich abrufbaren Daten, ohne interne Kenntnisse"

**White label:** no sender, no agency colors, neutral HTML (system font, black/grey).

**Language:** apply `copy-rules` completely (draft → check with its sentence checker → final version), not just individual rules. Stricter than there: no em or en dashes in the client report. Again after every later text change. Typical remaining hits: series of closing punchlines, passive without an actor, unsupported comparisons ("das haben viele nicht").

**PDF:**
```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf=bericht.pdf "file:///pfad/bericht.html"
```
Beforehand in the CSS: `@page { size:A4; margin:18mm 17mm 16mm; }` — Chrome's default is US Letter.

## Common mistakes

| Mistake | Reality |
|---|---|
| Raw report number taken over directly | Group vs. page count, wrong population — count again on the live site |
| Content inferred from the URL slug | The one refutable sentence costs the credibility of all the others |
| Praise generalized from a sample | "Lean images" only held for the home page; subpages had 868 KB images |
| "Editorially maintained" from lastmod | Check publication dates; an undeserved compliment makes everything else implausible |
| Uncompressed sizes named | Check gzip/brotli, name both values |
| "Goes away with the redesign" across the board | Hosting shares remain — the promise breaks measurably |
