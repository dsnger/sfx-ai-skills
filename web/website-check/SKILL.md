---
name: website-check
description: Use when running a standardized external website check for a business (Webseiten-Check, Website-Check, Sichtbarkeits-Check, "Check für einen Betrieb") without logins — Google search and map, Google profile, reviews, AI assistants, directories, social media and the website itself (360°, 12 areas, points 0–100) — and producing the interactive PDF report with task checklist, neutral or in the brand of any sender (own brand, agency, white label). Not for relaunch audits (website-audit) or go-live checks (launch-check).
---

# Website check (360°, external, with PDF report)

A standardized check of how a business is found and judged online, measured only from outside, scored on a fixed catalog and delivered as a 14–15 page PDF. Same procedure for every customer; branch-specific values come from a branch profile, the sender/brand from a sender profile. All customer-facing text is German.

**Top rule: every statement in the report is backed by a stored measurement with date and source.** Rankings and AI answers only from OpenSEO, never from your own browser, your own knowledge or an estimate. A single sentence the customer can refute destroys trust in the whole report. What could not be measured is `nicht_pruefbar` and listed under "Was wir nicht geprüft haben" — never guessed, never "gut".

## Every report looks and reads the same — only these vary

The report's quality, structure, layout and depth are fixed by this skill, not decided per customer. Per report only these change:

- **Content from the data sheet:** measurements, results, texts, tasks — always in the fixed fields of `check-daten.json`.
- **Sender/brand:** `absender_profil` (logo, colors, fonts, sender line, offer page). Nothing else is branded. Brand profiles never live in this skill: they sit in the sender's own data folder and are passed with `--daten <ordner>` (or `WEBSITE_CHECK_DATEN`). The skill ships only `absender/neutral.json` and the empty schema `absender/vorlage.json`.
- **Branch terms:** `branchenprofil` (search terms, AI questions, directories, wording like "Ihr Betrieb", "Angebote", "anfragen"). Shipped: `profile/allgemein.json`; own branch profiles also live in the data folder.
- **Scope:** `umfang` in the data sheet. Default is the full report; `"online"` leaves out all website areas, so the website steps, the page counts and the minimum of 3 before/after below do not apply (at least 2 instead). See `references/bericht.md`, "Nur Online-Präsenz".

Everything else has exactly one source and is never edited per report: chapter order and one-page-per-topic layout (`scripts/render-bericht.mjs`, chapters are hard-coded), styles (`scripts/bericht-stil.css`), the 12 areas and their checks (`vorlagen/check-daten.vorlage.json`, `references/kriterienkatalog.md`), scoring (renderer). Never hand-edit the generated HTML/PDF, never write a report from scratch, never add CSS/HTML to the data sheet (the renderer refuses `css`, `html`, `kapitel`). A layout or rule change is a change to this skill (PR), so it applies to every future report.

Enforced, not just written down:

- The renderer runs `datenblatt.py pruefen` first and produces **no report** if the data sheet breaks a rule (`--entwurf` = preview only, never send).
- `--versand` also blocks on warnings; only a `--versand` render may be sent.
- A chapter running over its page makes the render fail ("ACHTUNG"); shorten text, don't change the layout.

**Definition of done (before sending):** `render-bericht.mjs … --versand` passes; every area has a stage and evidence; ≥ 3 strengths, ≥ 2 chances, ≥ 3 before/after, exactly 3 top tasks; every ranking and AI statement has a protocol number with raw data; every urgent finding re-queried the day before sending; counter-check sentence by sentence done and logged in `gegenpruefung-<datum>.md`; long and short report rendered (`--kurz`) and both PDFs opened and looked at (long: 14 pages neutral, 15 with offer page; short: 4 neutral, 5 with offer page; +1 each with a `sofort` hint); every `sofort` hint has a screenshot as evidence (`sofort.bild`, taken automatically, see `references/belegregeln.md`), which also goes out as an attachment with the cover email.

Read before working: `references/kriterienkatalog.md` (what is scored and how), `references/belegregeln.md` (evidence and measurement rules), `references/ablauf.md` (steps, commands, OpenSEO calls, cost). When filling the data sheet: `references/datenblatt.md`. For the report: `references/bericht.md`.

## Step 0: Pre-flight — stop if anything is missing

Run all checks before any paid call. If one fails, **stop and tell the user exactly what to connect**; do not start a partial check and do not fill gaps with guesses. Continue without a check only if the user explicitly agrees; then the dependent points become `nicht_pruefbar` and are named in the report.

1. **OpenSEO connected.** Load the OpenSEO tools (ToolSearch "OpenSEO") and call `whoami`. No tools or an auth error → stop: "Bitte den OpenSEO-Connector verbinden (claude.ai → Einstellungen → Connectors → OpenSEO) und den Check neu starten." Without OpenSEO there are no rankings, map results, AI answers or Lighthouse values.
2. **Credits.** `whoami.creditsRemaining` must cover the check: about 1,200 credits (searches on two days, map, profile, reviews, 3 AI runs at ~380, site audit). Below 1,300 → stop and report the balance. Planned batches over 2,000 credits need the user's go-ahead. Before each AI run call `estimate_ai_visibility_cost` (free) and pass its result as `maxCostUsd`.
3. **Browser with a German IP.** Consent/tracking and the CMS version check only count from a browser on the user's computer in Germany (Claude in Chrome, or the Claude app's built-in browser); cloud sandboxes are blocked by Google or have non-EU IPs and produce wrong results. Open `https://api.country.is/` (or another IP-country endpoint) in that browser and confirm `"country":"DE"`. No such browser or not DE → stop: "Für die Cookie- und Tracking-Messung brauche ich einen Browser mit deutscher IP: Claude in Chrome oder die Claude-App auf deinem Rechner verbinden."
4. **Local tools.** `node scripts/vorpruefung.mjs --absender <id> [--daten <ordner>]` (Node, Playwright + Chromium, axe-core, pymupdf, sender profile with contact, logo and font files). Exit 1 → fix as printed. `CHROME_PATH` can point to an installed Chrome, `NODE_PATH` to a folder with `playwright` and `axe-core`.
5. **Inputs.** Customer name, website, town as customers search it, 2–4 main offers, branch profile, sender profile, target action (buchen, kaufen, anfragen, anrufen). Ask once if unclear; read the website to propose them.

## Step 1: Create the data sheet

```bash
python3 scripts/datenblatt.py neu <kundenordner> --profil allgemein --absender neutral [--daten <ordner>] \
  --name "Beispiel GmbH" --website https://www.example.com --ort Musterstadt --angebote "Leistung A,Leistung B" --kategorie "Malerbetrieb"
```

Creates `check-daten.json` from `vorlagen/check-daten.vorlage.json` with the 12 areas, branch terms, search terms R1–R4, map query M1, AI questions K1–K5, directory list and protocol rows. Read the printed search terms and AI questions once — they go to Google and the AI services verbatim. Customer folders never go into this repository. `--kategorie` is the trade as customers search for it: mandatory with `allgemein`, because it goes into the search terms and the map query M1; a branch profile with its own `karte_suchbegriff` does not need it.

- **Data folder** (`--daten <ordner>` or `WEBSITE_CHECK_DATEN`): the sender's own folder outside this repository with `absender/` and `profile/`. Profiles are looked up there first, then in the skill. Customer and sender data never go into this repository.
- **Branch profiles** (`profile/`): the skill ships `allgemein`. New branch = copy `allgemein.json` into the data folder and fill searches, AI questions, directories, memberships, offer words for page selection (`angebot_woerter`), what "complete prices" and "core questions" mean. The catalog and procedure stay untouched.
- **Sender profiles** (`absender/`): the skill ships `neutral` (no brand, no offer page) and the empty schema `vorlage.json`. A branded sender = copy `vorlage.json` into the data folder and fill company, contact, logo, colors (`stil.farben`: only `primary`, `secondary`, `bg-body`, `text-muted`, `border`), fonts (`stil.schriften` with woff2 files) and the offer page (`angebot`). Paths are relative to the profile file. Phone and e-mail may sit in `<id>.local.json` next to it. Same data sheet, different switch.

## Step 2: Measure (two calendar days)

Follow `references/ablauf.md`. In short: detect the website's system first (`scripts/system.py`: CMS, site builder, shop, desktop editor, with evidence; via the German browser with `--js`/`--browser` if the domain is blocked here), OpenSEO project per customer (tracker paused right after saving), searches and map on day 1 and day 2, at least 3 AI runs ≥ 2 h apart with exported raw answers, site audit and Lighthouse via OpenSEO, the website scripts in `scripts/` (page selection, readability, layout at 390 and 1440 px plus sideways scrolling at 320 px, axe, keyboard, tel/mailto, motion), W3C validator, headers, robots.txt, sitemap, consent and CMS version via the German browser, profile, reviews, directories, social media. Look at every screenshot yourself, phone and desktop. Store every raw result under `<kundenordner>/belege/` or `ki/`.

## Step 3: Score and write

Fill the data sheet per `references/datenblatt.md` and score strictly per `references/kriterienkatalog.md`:

- Points per check 2/1/0, half points for partial findings (share rule). **Anything negative is never green**; every named flaw costs points.
- Every result starts with a judging word ("Zu langsam: …", "Korrekt: …") and states value **and** threshold ("58 Zeichen (höchstens 60)").
- Lay term first, technical term in `fach` (`datenblatt.py ergaenzen` sets the standard ones).
- Taste goes into "Unser Eindruck" without points; only studies read in full are cited.
- Individual part is mandatory: ≥ 3 evidenced strengths, ≥ 2 chances beyond the checklist, competitors at Google, ≥ 3 before/after proposals with the customer's real text, exactly 3 top tasks (chosen by effect on the target action, several from one area are allowed; phrased as actions).
- German copy per the `copy-rules` skill, but without em or en dashes; quoted text of the customer stays verbatim.

## Step 4: Check, render, counter-check

```bash
python3 scripts/datenblatt.py ergaenzen <kundenordner>/check-daten.json
python3 scripts/datenblatt.py pruefen  <kundenordner>/check-daten.json [--daten <ordner>]  # errors block rendering
node scripts/render-bericht.mjs        <kundenordner>/check-daten.json [--daten <ordner>]  # HTML + PDF, scores, page check (refuses on errors)
node scripts/render-bericht.mjs        <kundenordner>/check-daten.json [--daten <ordner>] --versand   # final: warnings block too
node scripts/render-bericht.mjs        <kundenordner>/check-daten.json [--daten <ordner>] --versand --kurz  # always also the short report (no method, evidence or protocol)
```

`pruefen` enforces the evidence rules (missing judging word or evidence, stage not matching points, flaws under green, values without thresholds, single-day rankings, AI cells without results, quotes without answer ID, consent without German IP, Lighthouse without "simulated", AAA criteria, quantities without base, blanket price advice, demo wording). The renderer prints total score, website score, cap, "new website" recommendation and per-area values; `formular.py` makes boxes clickable and warns when a chapter overflows a page — then shorten text.

Before sending: counter-check sentence by sentence against the evidence (ideally an independent reviewer who re-measures live), re-query every urgent finding the day before sending, then the `--versand` render must pass. See `references/belegregeln.md`, section 7.

## Step 5: Deliver

PDF by e-mail to the requester only. The report belongs to the customer; an offer only on request. A call on request; the report names no duration (`references/bericht.md`, "Versand").

## Design rules (renderer already follows them; keep it that way)

Drastically reduced; same content always looks the same; one status element (dot + word); no colored edge stripes (`border-left/top/bottom`) anywhere; numbering 1., 1.1, 1.2 without leading zero and without a second scheme; icons centered on the first text line; no "Beispiel/Demo" notes; one light surface for highlights, dark only for call-to-action.

## Files

| Path | Purpose |
| --- | --- |
| `scripts/datenblatt.py` | `neu`, `ergaenzen`, `pruefen` (stdlib only) |
| `scripts/render-bericht.mjs`, `bericht-stil.css`, `formular.py` | report HTML/PDF, styles, PDF form fields and page check |
| `scripts/vorpruefung.mjs` | local pre-flight |
| `scripts/system.py` | detects the website's system (CMS, builder, shop, editor) with evidence, writes `system` into the data sheet |
| `scripts/hauptseiten.mjs`, `eindruck_auswerten.py`, `layout.mjs`, `messen.mjs`, `fokus.mjs`, `ohne-banner.mjs`, `karten.mjs`, `navigation.mjs`, `gliederung.py` | website measurements |
| `profile/allgemein.json`, `absender/neutral.json` | neutral branch and sender profile |
| `absender/vorlage.json` | empty schema for a branded sender (copy into the data folder) |
| `vorlagen/check-daten.vorlage.json` | empty 12-area template |
| `vorlagen/beispiel-malerbetrieb.json` | complete fictional example that passes `pruefen` |
| `evals/` | test cases |

## Common mistakes

| Mistake | Reality |
| --- | --- |
| Ranking from one day | Rankings move; two days, both values, score the worse |
| "Keine Daten an Dritte" measured in the cloud | Cloud IPs see different consent behavior; only a German browser counts |
| "Kein Google-Profil" after a name lookup | `get_business_profile` can miss; search near the address first |
| Green check with "aber" in the text | A named flaw costs points, at least half a point |
| "1,25 Zeilenabstand" | Needs judgment and threshold: "Zu eng: 1,25 (ausreichend ab 1,4)" |
| "Nennen Sie Ihre Preise" | Never blanket advice; only check that stated prices agree everywhere |
| Widget behind consent marked as missing | Legally required; name the text alternative, deduct only if nothing shows without consent |
| Card with linked headline and a "Details" button that does nothing | Either the whole card is the link (pointer everywhere) or only the headline, then no button; a dead button is urgent |
| Sub-page (e.g. team, knowledge articles) only in the sitemap | Every structural page needs a way in from the menu, sub-pages via a dropdown of their parent |
| Logo underlines or changes color on hover | The logo never changes on hover, even when it is text |
| Offering "Reparieren" for any website | The sender rates systems by accessibility (`angebot.systeme`: `betreut`, `mit_zugang` = needs repository or raw files, `nicht`); for `nicht` the offer texts come from `angebot.nicht_betreut` (e.g. advising the current provider; a move only as an option) |
| "Fanden wir nicht" after a glance | Full-text search on all linked pages first |
