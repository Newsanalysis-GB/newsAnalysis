# UI/UX recommendations — News Analysis

**Status:** 2026-11-28. Written against the pages as they render today, not against the unchecked items in `docs/UI_REVAMP_PLAN.md`.  
**Audience:** whoever implements the next UI pass.  
**Scope:** presentation and navigation only. Public lists stay `analysis_status = 'completed'`. No new scores, no percentages, no party color scale.

This document may disagree with `docs/UI_REVAMP_PLAN.md`. Where it does, follow this file. `AGENTS.md` remains the status of what is already built.

---

## 1. What the site must do in the first screen

A visitor who has never heard of the project should be able to answer four questions without opening a video:

1. **What was analyzed** — long political videos from Republic Bharat, Aaj Tak, and Zee News. Completed analyses only.
2. **How biased or toxic it is** — a word (Low, Medium, High, or a bias type such as Pro-BJP), never a decimal and never a percentage.
3. **What claims were made** — the model’s extraction of claims, clearly marked as unverified.
4. **How to browse** — by channel and by upload month, and later by band.

The catalog is about ten completed videos. The same layout has to look intentional at that size and still work when a channel has hundreds of rows. Do not design a dashboard that needs a full grid to feel finished.

---

## 2. What to keep

These are already doing the job. Do not restyle them for novelty.

| Keep | Where it lives today | Why |
|---|---|---|
| Warm near-black canvas | `globals.css` tokens `--bg: #14120e`, `--bg-elev`, `--surface`, `--accent: #d1bd91` | The plan’s token table still lists `#121212`. The implemented warm values are the ones to keep. |
| Inter for UI, Fraunces for Latin editorial lines | `_document.js`, `.logo`, `.date-heading`, `.card-summary` | Fraunces on a Hindi YouTube title does nothing useful (see §4). Keep Fraunces for the wordmark, English date headings, and Latin summary lines. |
| Channel tabs as real links | `ChannelTabs.js` | Three names, horizontal scroll, active underline. Right pattern for mobile. Add “All”; do not replace this with a menu. |
| Month filter with counts | `MonthFilter.js` | “September 2026 (4)” is the right control. Reuse `formatMonthLabel` anywhere a month is shown. |
| Briefing strip computed from the loaded rows | `BriefingStrip.js` | Honest, no new API. The scope label must stay (“This page”), and it must not be a party scoreboard. |
| Lead story on the newest-first first page | `LeadStory.js` | Correct hierarchy once the bug in §6 is fixed. |
| One serif summary line on each card | `VideoCard.js` `summaryLine` | This is how a card becomes a finding instead of a YouTube mirror. |
| Text pills beside any color | `.pill` | Required. Color is never the only signal. |
| One partisan hue, one neutral hue | `biasClass` in `scores.js` | Purple for every non-neutral type, gray for `neutral` and `multi-perspective`. Do not map Indian parties onto red and blue. |
| Thumbnail as a `<button>` | `VideoCard.js` | Keep. The detail-page transcript control should match this standard. |
| Date groups for date order | `dateGroups.js` | Keep when sort is newest or oldest. Drop the headings when sort is by a score band. |
| Claims as text, not verdicts | `ClaimsList.js` | The component deliberately hides kind, checkability, assessment, and confidence. That restraint is correct. The unused green/amber assessment classes in `globals.css` should not be wired up. |
| Skip link and reduced motion | Home skip link; the `prefers-reduced-motion` block | Extend the skip link to every page. Do not add motion that the reduced-motion block does not already cancel. |
| Exclusions from the revamp plan | Plan § “Explicitly excluded” | No neon, glass blur, fake precision, autoplay with sound, or a scrolling ticker. |

Also leave alone: inline card playback (click thumbnail, embed with `autoplay=1` only after the click), lazy thumbnails, and the list query’s `analysis_status = 'completed'` filter.

---

## 3. What is wrong today

Grounded in the current pages.

**Home is a hidden channel page.** `pages/index.js` always requests `CHANNELS[0]` (Republic Bharat), highlights that tab, and links the wordmark to `/`. Aaj Tak and Zee News exist only if the visitor notices the tabs. With about ten videos total, the front door hides most of the catalog. The list API already omits the channel filter when `channel` is absent (`backend/services/db.js`), so “All” does not need a new endpoint. The list payload does **not** include a channel name, so mixed-channel cards cannot be labeled until that column is selected.

**The channel page drops a video.** `pages/channel/[slug].js` always splits `videos` into `lead` and `rest`, then renders `LeadStory` only when `page === 0` and `sort === 'desc'`. The lead row is not put back into the grid. Oldest-first and page 2 silently hide one video. If the page has a single video and the lead is shown, the empty `rest` list prints “More videos on next pages.”

**Scores are shown as false precision.** `formatScore` prints one decimal (`7.8`). `MetricCard` and `LeadStory` draw a bar at `score * 10` percent. Pills say `Tox 7.8` and the raw `bias_type` string (`pro-bjp`). `docs/DESIGN.md` §15 records that the same transcript can flip a published label between runs. The analysis prompt’s public bands are low 0–3, medium 4–6, high 7–10 for toxicity. The UI should show those words. A bar that encodes 7.8 versus 8.1 is a percentage in disguise.

**Toxicity and misinformation are the same colors.** Both use green / amber / red. The scan strip is three unlabeled, `aria-hidden` ticks, so the top and middle ticks cannot be told apart. Pills save the card, but the strip violates “color is never the only signal.”

**Trust copy is missing where the labels are.** The disclaimer renders only on `/`. Channel and video pages, which name a channel and publish bias and misinformation, have none. There is no `/about`. There is no footer.

**The video page is the old screen.** `pages/video/[id].js` still uses emoji meta (📅 ⏱️ 🎥), three stacked `MetricCard`s (manipulation alone on a second row), a sentiment chip, and a separatist line that says “⚠️ Detected” or “❌ Not detected.” “Not detected” reads as a clean bill of health. The transcript control is a clickable `div` with no `aria-expanded`. A failed fetch returns `notFound: true`, so a down API and an unknown id are the same Next.js 404. If `analysis` is null, the page shows a player, a transcript toggle, and a donate box, and never says the analysis is missing.

**Donate is a dead control next to a verdict.** `DonationButton` is a `<button>` with no destination. The detail CTA says “unbiased analysis,” which the product is not: it publishes bias labels. Whether a donation control should be public at all is still an open product decision (`AGENTS.md`). Until that decision and a real URL exist, the control should not sit in the header or under the scores.

**Sort lies.** Channel “Oldest first” sorts the current page in memory after the API has already returned newest-first (`ORDER BY v.upload_date DESC`). Page 2 oldest is not the oldest videos. Home has no sort and no pagination. Channel always shows “Page 1 of 1” even when every video fits.

**Empty copy ignores the filter.** Any zero result, including an active month, says “No analyzed videos yet for this channel.” The error banner is fine (“Analysis service is unavailable…”) but there is no retry, and the month `<select>` is empty because the error path returns `months: []`.

**Chrome is inconsistent and untitled.** Home wordmark is “News Analysis”; channel and video wordmarks are “📺 News Analysis.” No page sets a document title. No page has an `<h1>` that states the channel or “All channels.” Focus rings exist for the skip link only. Hindi titles are set in Fraunces on the lead and the detail title; Fraunces has no Devanagari, so those titles fall through to Georgia, which also has none.

**Card expand duplicates the detail page.** “View analysis” fetches the full analysis into the card and renders another stack of decimal metric cards. The list row already has the band fields and the summary. The extra panel is why `preloadLatestDateAnalyses` still runs.

**The revamp plan’s phase 1a backend work is already done.** `GET /api/videos` already joins `analyses` and returns toxicity, bias, manipulation, misinformation, and summary. Do not rebuild that join. What is still missing is SQL filter and sort parameters, the detail layout, `/about`, and the state matrix.

---

## 4. Design rules for the revamp

**Bands, not decimals.** Display Low, Medium, or High. Map a 0–10 score to a band only with the toxicity cut points already in the prompt: 0–3 low, 4–6 medium, 7–10 high. Use that same map for `bias_score` and `manipulation_score`, which have no stored label. Say so on `/about`. Do not show the underlying number, including in `title` tooltips.

**Bias is a phrase, one hue.** Display labels:

| Stored value (match case-insensitively) | Shown as |
|---|---|
| `pro-bjp` / `pro-BJP` | Pro-BJP |
| `pro-congress` | Pro-Congress |
| `pro-aap` | Pro-AAP |
| `pro-regional-party` | Pro-regional party |
| `pro-left` | Pro-left |
| `anti-establishment` | Anti-establishment |
| `neutral` | Neutral |
| `multi-perspective` | Multi-perspective |

Anything else: replace hyphens with spaces. Color is partisan purple unless the value is neutral or multi-perspective. Never a per-party color.

**Meters are three stops.** A track with three segments, one, two, or three filled, plus the word Low / Medium / High in text. Not `width: ${score * 10}%`.

**Type.** UI and all Hindi (titles, claims, quotes, transcripts): Inter, then a Devanagari face. Add `Noto Sans Devanagari` next to Inter in the existing font stylesheet. Fraunces only for the wordmark, date headings, and summary lines that are Latin text. If a summary contains Devanagari, render that line in the UI font.

**Words for flags.** Sentiment is a word in the same chip style as topics, not green-means-good / red-means-bad. `inflammatory_language` and `separatist_angle` appear only when true, as text: “Model flagged: inflammatory language.” Never “Not detected.”

**Copy tone.** “Model label,” not “we found.” “Misinformation potential: High,” not “this video is false.” The prompt forbids true/false claim labels; the UI must not invent them with the unused `.assessment-*` colors.

---

## 5. Global chrome

Apply on `/`, `/channel/[slug]`, `/video/[id]`, and `/about`.

**Header (sticky).** Left: wordmark “News Analysis,” Fraunces, no emoji, links to `/`. Right: nothing, until a donation URL is a real decision. A text button that does not navigate looks broken and, beside these labels, looks like the verdict is for sale.

**Masthead, first block in `<main>`.** One line, not a hero image:

> AI labels for long political videos from Republic Bharat, Aaj Tak, and Zee News.

Second line, the disclaimer, on every page including video detail (today it is home-only):

> These are model labels, not a fact-check and not a legal finding. They can be wrong. [How scoring works](/about).

Drop the warning emoji. Keep the warm accent border already on `.disclaimer`.

**Tabs, directly under the masthead on home and channel.** `All` → `/`. Then the three channel names → `/channel/[slug]`. Preserve `month` (and, once they exist, the other query params except `page`) when switching tabs. Active tab: accent text and a 2px underline, which already exists. Minimum hit height 44px. The row already scrolls horizontally; that is the mobile navigation. Do not add a hamburger or a bottom bar.

**Footer, every page.** Methodology link, then a line: “Completed analyses only. Transcripts are auto-generated captions.” Donation, if it is ever turned on, goes here as a text link after that sentence, with copy that does not say “unbiased.” It does not go in the analysis column.

**Document titles.** `News Analysis`, `Republic Bharat · News Analysis`, `{video title} · News Analysis`, `How scoring works · News Analysis`.

**Focus.** `:focus-visible` ring in `--accent` on tabs, the month control, cards’ title link, thumbnail button, transcript button, and pagination. Skip link on every page, pointing at `#main`.

**Route change.** A 2px accent bar at the top of the viewport while `next/router` is navigating. Set `aria-busy` on `<main>` for that interval. This replaces a skeleton grid; the pages are server-rendered and the wait is the navigation, not a client fetch.

---

## 6. Home (`/`)

**Job.** The whole catalog, newest first, across all three channels. This replaces “home equals Republic Bharat.”

**Data.** Call the list API with no `channel`, `limit=20`, optional `month`. Add `channel_name` (and the slug if it is cheap) to the list `SELECT`. Tag each card with that name. Do not fan out three requests and merge them in the page.

**Layout, top to bottom.**

1. Masthead and disclaimer (§5).
2. Tabs with **All** active.
3. Month filter. “All months” stays the default.
4. Briefing strip. Scope text is `This page`, or the formatted month (`September 2026`), never the raw `2026-09` key that `Month ${activeMonth}` produces today.
5. Lead story: the newest video. Thumbnail, channel name, Hindi title in the UI font, relative date, Latin summary in Fraunces (or UI font if the summary is Hindi), four **word** signals: Toxicity band, bias type, Misinformation band, Manipulation band. Three-stop meters, not decimals.
6. Date groups of the remaining videos. Each card shows channel name, because the list is mixed.

**Sparse catalog.** One video: lead story only, no empty grid, no “more videos” sentence. Two to four videos: lead plus a short grid. That is a finished page, not a placeholder. Do not add a second featured slot.

**Do not put sort or score filters on the home masthead in the first pass.** Month plus channel tabs are the browse controls while the catalog is this small. Filters arrive in phase 2 on both home and channel, in the same bar, so the two pages do not diverge again.

**Pagination.** Home currently has no pager and silently caps at 20. When `total` exceeds 20, use the same pager as the channel page. Hide the pager when everything fits on one page.

---

## 7. Channel (`/channel/[slug]`)

**Job.** One channel’s completed videos. Same reading order as home, with the channel named in an `<h1>` (Fraunces if you want a Latin-only heading: the channel names are Latin). The `<h1>` can replace a redundant tab announcement; the active tab stays.

**Fix the lead split before any visual work.** Compute `showLead = page === 0 && sort is newest`. If `showLead`, render `videos[0]` as the lead and the date groups from `videos.slice(1)`. Otherwise render date groups from **all** `videos`. Delete the “More videos on next pages” branch.

**Sort control, phase 2, in the filter bar.** Options:

- Newest (default) — date headings.
- Oldest — date headings.
- Highest toxicity — flat grid, no date headings. Order by label rank (high, then medium, then low), then `upload_date` descending. Do not sort by the raw 0–10 number.

Do not offer “highest bias.” A higher bias score is not a clearer meaning than the bias type, and the plan’s rejection of that sort is right.

Until SQL sort ships, **remove the channel sort `<select>`**. It reorders one page and, together with the lead bug, hides a row. Newest-only is an honest interim.

**Pagination.** Keep Prev / Next. Hide the whole `.pagination` block when `total <= 20`. Label the buttons “Previous” and “Next” without arrow-only reliance; the text can include the arrow.

**Cards.** See §8. Channel name on the card is optional here (the page title already says it) and required on All.

---

## 8. Cards and the lead story

**Card contents, in order.** Scan treatment (§8.1), thumbnail, channel name (All view), Hindi title (2 lines, UI font, links to `/video/[id]`), relative date with the absolute date in a `<time datetime>`, one summary line, three pills:

- `Toxicity · High`
- `Pro-BJP` (the bias phrase, no separate “Bias” decimal)
- `Misinfo · High`

Manipulation stays off the card. Four pills wrap badly at 280px, and manipulation has no stored label. It belongs on the lead story and the detail page, where there is room to show the band and the indicator sentence.

**Remove “View analysis” and the expanded metric stack.** The detail page is that view. Removing it lets you delete `preloadLatestDateAnalyses` from both pages. Keep the thumbnail button and the title link.

**Lead story.** Same four signals as today (toxicity, bias, manipulation) plus misinformation, all as words and three-stop meters. Summary stays a short list of bullets when the stored summary has bullets; otherwise one italic line. The whole lead remains one link to the detail page, which it already is.

### 8.1 Scan strip

The 4px edge can stay only if it stops being a color-only widget.

- Order, top to bottom, fixed: toxicity, misinformation, bias. Publish that order in one legend under the briefing strip: “Edge, top to bottom: toxicity, misinformation, bias.”
- Give misinformation a different pattern from toxicity (for example a repeating diagonal stripe in the same hue). Same hue family is fine once shape differs and the legend exists.
- Add visually hidden text on the strip: “Toxicity high, misinformation low, bias Pro-BJP.” Remove `aria-hidden` from the strip once that text is present, or keep the strip `aria-hidden` if the pills already say the same words. Do not expose the same words twice to a screen reader. Prefer pills as the accessible name, strip as decoration **plus** the visible legend.

If the legend feels like clutter on a ten-video page, delete the strip and keep the pills. Pills are sufficient. A mysterious tricolor edge is not.

---

## 9. Video detail (`/video/[id]`)

**Job.** One sitting: what the model concluded, then the claims, then the transcript if the reader wants the source. This is the phase that changes the product. The list pages are already a dark editorial index.

**Data to show that the page does not show today.** Channel name, as a link back to `/channel/[slug]`. The detail API needs the channel name on `video` (it is not in the current detail header). `prompt_version` on the analysis, shown once near the disclaimer, so a reader can see which run produced the labels. Do not hardcode a model string in the component if the row does not carry it; the about page can describe the pipeline in prose, and the video page prints only the stored version when the API returns it.

### 9.1 Desktop

Narrow reading column (the existing `.container.narrow` is 960px; use it).

1. Back link: “Republic Bharat” (the channel), not “Back.”
2. Disclaimer line (§5), one sentence plus the methodology link.
3. `<h1>` — the Hindi title, UI font, no emoji.
4. Meta line, text only: `12 Sep 2026 · 34:12 · Republic Bharat`. A “Watch on YouTube” text link, accent, `target="_blank"`, `rel="noreferrer"`.
5. Player, full width of the column, existing 16:9 iframe. Do not autoplay.
6. **Verdict row**, four cells, equal width, stacking to two then one:

   | Cell | Primary text | Secondary |
   |---|---|---|
   | Toxicity | High | Three-stop meter. Caption: “Inflammatory or abusive language.” |
   | Bias | Pro-BJP | Intensity band from `bias_score` (“Intensity: High”) and a second three-stop meter. The type is the finding; the band is how strong the model thought that lean was. |
   | Manipulation | High | Caption is `manipulation_indicators`, one or two lines. Tags from `manipulation_tags` as plain chips under the caption. |
   | Misinformation | High | Caption: “Whole-video risk. Not a fact-check of each claim.” |

   Each cell is a definition, not a gauge without a label. The word is 22px; the caption is 13px muted.

7. Summary as the existing bullet list (`summaryBullets`). Section heading “Summary.”
8. Pull quote: `notable_quotes[0]` only, Fraunces if Latin, UI font if Devanagari, with the quote’s `context` as the citation. Further quotes sit in a “Lines” list below the claims, not a second competing pull quote.
9. **Claims.** Heading “Claims extracted by the model.” One-line note: “These are claims the model heard in the video. They are not checked against a source.” Numbered `<ol>`. Each item is the claim text only. No assessment chip, no confidence, no green “consistent with common knowledge.”
10. Secondary facts, a simple stack, not a sidebar that pushes claims below the fold on a laptop:
    - Title risk: the `headline_misleading` band, words only.
    - Sentiment: the word, neutral chip (retire `.sentiment-negative` / `.sentiment-positive` color split).
    - Topics: the existing chips, display only. Not filters.
    - Framing: the paragraph, if present.
    - Flags: only if `inflammatory_language` or `separatist_angle` is true.
11. Transcript disclosure (§9.3).
12. No donate block. Delete `.cta-section` from this page.

### 9.2 Mobile

Same order. Verdict cells are one column. Transcript button is full width, 44px tall. Player stays 16:9. Do not pin a bar over the claims.

### 9.3 Transcript

Replace the clickable `div` with:

```html
<button type="button" aria-expanded={open} aria-controls="transcript-panel">
  Full transcript
</button>
```

The panel has `id="transcript-panel"` and `role="region"` `aria-label="Full transcript"`. Loading and failure are sentences inside the panel: “Loading transcript…” and “Transcript could not be loaded.” If the API returns no text: “No transcript is stored for this video.” Keep the lazy fetch on first open, and the `?transcript=1` deep link that opens and scrolls to the region. The panel’s `max-height: 480px` clip is fine; leave it scrollable.

### 9.4 Missing analysis and missing video

- `analysis == null` while the video exists: player, title, meta, and a panel titled “No completed analysis for this video.” No empty metric cards, no transcript-as-substitute verdict.
- Unknown id: a short page, “This video is not in the catalog,” link to `/`.
- API failure (5xx or network): do not send `notFound`. Render the same error banner as the list pages, plus “Try again” (reload). This requires the page to tell a missing row from a failed request; if the client currently throws for both, branch on status code.

---

## 10. Empty, error, and loading

Use one `StateMessage` component. Three variants.

| Situation | Heading | Body | Action |
|---|---|---|---|
| Channel or All has zero completed videos and no score filters | No completed analyses yet | Videos appear here after a daily run finishes an analysis. | Link to All, if this is a channel page |
| Month or (later) score filters match nothing | Nothing matches | No analyzed videos for this month or these labels. | “Clear filters” resets the query string to the current channel (or `/`) |
| List or detail request failed | Analysis service is unavailable | The catalog could not be loaded. | “Try again” reloads the current URL |

Do not use the first row’s copy for the second. Today both are “No analyzed videos yet for this channel,” including on a month that is simply empty.

Loading: the top route bar in §5. Card-level “Loading analysis…” goes away with the expand panel. Transcript loading stays local to the panel. No full-page skeleton until a client filter is slow enough to need one; it is not slow at this catalog size.

---

## 11. Mobile navigation

- **Header** stays one row: wordmark. It is already `justify-content: space-between` with 16px padding under 900px.
- **Tabs** are the navigation. Four items (All + three channels) scroll; they do not wrap into a second wrapping row that pushes the list down on every visit. Fade the right edge if you need a scroll hint; do not add chevron buttons.
- **Month** stays visible. It is the one filter people need while the catalog is small. The `<select>` is already full-width-capable; under 720px make it `width: 100%` so the label “Upload month” sits above it, not beside a 220px box that overflows.
- **Phase 2 filters** (sort, toxicity, misinformation, bias) collapse into a `<details>` labeled “Filters” under 720px. When any are non-default, the summary reads “Filters · 2” and the chosen values appear as removable chips under the disclosure (chip text “Toxicity: High”, button “Remove”). Desktop shows the same controls in one wrapping row under the month, not in the sticky header.
- **Lead story** already stacks at 900px. Keep that. Stack the four meters in a 2×2 grid, not one long column of bars, so the fold still shows the bands.
- **Detail** follows §9.2. The back link is the way out; the wordmark remains the way to All.
- Touch targets: tabs, month, filter summary, pagination, transcript, and “Clear filters” are at least 44px tall.

---

## 12. Trust and methodology

### 12.1 Disclaimer

One component, used on home, channel, video, and about. Copy in §5. It is a permanent line, not a dismissible toast. Do not soften published labels by hiding them; do not shout with a red banner. The existing warm hairline box is the right weight.

### 12.2 `/about`

A single column, the same header, masthead, disclaimer, and footer. No charts. Five short sections:

1. **What this covers.** Long political videos from three named channels. The daily job keeps only completed analyses. Failed, pending, and over-cap videos are not listed.
2. **What a band means.** Toxicity, manipulation, and bias intensity use Low / Medium / High. Toxicity’s cut points, which the page should quote, are 0–3, 4–6, and 7–10. Bias intensity and manipulation use those same cut points for display because those fields are stored only as 0–10 scores. Misinformation potential and title risk are stored directly as low, medium, or high. The page shows the word, not the score, because repeat runs on the same transcript do not always produce the same number.
3. **What bias type means.** One primary label from a fixed list (§4). Neutral and multi-perspective are not “the other team.” The site does not place Indian parties on a left–right color scale.
4. **What claims are.** Lines the model extracted. Assessment fields exist in storage and are intentionally not shown. Nothing on a claim is a true or false mark. “Misinformation potential” is a whole-video risk label.
5. **How a video gets here.** In prose, matching `AGENTS.md`: duration and title filters, a cheap political check, a per-channel daily cap, a transcript, then a full analysis. Name `prompt_version` as the per-row record. When the detail API returns it, the video page prints it; the about page should not invent a version string.

Link “How scoring works” from the disclaimer, the footer, and the bias cell’s caption.

### 12.3 Donation

Leave it out of the interface until two things exist: a real destination, and an explicit decision that a public donate control is acceptable beside automated labels of named channels. The current buttons fail the first test. The detail copy (“unbiased analysis”) would fail the second even after a URL exists.

### 12.4 Share text (later, phase 3)

“Copy summary” on the detail page writes plain text: title, channel, bias type, toxicity band, misinformation band, and the page URL. No scores, no separatist line, no emoji. Low priority relative to the verdict layout.

---

## 13. What to reject or postpone from the revamp plan

| Plan item | Decision |
|---|---|
| Phase 1a join of `analyses` onto the list | Already shipped. Do not redo it. |
| Token table starting at `#121212` | Reject. Keep `#14120e` and the rest of the implemented `:root`. |
| Badge text that includes the numeric score | Reject. Bands and bias phrases only. |
| Continuous meter at `score * 10` | Reject. Three stops. |
| “Highest bias” sort | Reject, as the plan already does. |
| Client-side date sort | Reject. Remove the control until `ORDER BY` matches the control. |
| Filter counts such as “High · 4” taken from the current page | Postpone until the filter is applied in SQL. A page-local count becomes a lie as soon as pagination matters. At today’s size, skip counts entirely. |
| Home locked to the first channel | Reject. The open question in the plan is settled by the size of the catalog: `/` is All. |
| In-card “View analysis” | Remove. It repeats the detail page and shows decimals. |
| Assessment-colored claim chips | Reject. CSS for them can be deleted when the detail page is rebuilt. |
| Separatist / inflammatory as warning and cross emoji, including the negative case | Reject. Positive-only text stamps. |
| Channel monograms and “N new since yesterday” | Postpone. Three text tabs are clearer, and run metadata is not on the page. |
| Staggered card entrance, compare view, topic filters | Postpone. Topic chips stay display-only. Compare stays out until one channel has more videos than a single screen. |
| Copy-link verdict | Phase 3, after the detail page’s words are stable. |
| Skeletons for the first six cards | Unnecessary while navigation is a full document load and the list is short. The route bar is enough. |

---

## 14. Phased order

Each phase is shippable on its own. Do not start phase 2 by rebuilding phase 1.

### Phase 1 — Say the right thing on the pages that exist

1. Shared chrome: wordmark, masthead, disclaimer on every page, footer, skip link, focus ring, document titles, Devanagari font stack, Hindi titles off Fraunces. Remove both donate buttons.
2. Band display in `scores.js` and every consumer (`VideoCard` pills, `LeadStory` meters, `MetricCard`). Human bias labels. Three-stop meter component. Stop calling `formatScore` from UI.
3. Scan strip: legend plus pattern, or delete the strip.
4. Home: no channel argument, `channel_name` on the list payload, “All” tab, channel name on cards and the lead.
5. Channel: fix the lead/rest bug; remove the client sort control; hide pagination when `total` fits one page; empty copy that mentions the active month and offers “Clear filters.”
6. Detail page layout in §9, including the transcript `<button>`, null-analysis panel, and a real split between unknown id and service failure.
7. `/about` as in §12.2. Pass `prompt_version` through the detail API if the column is already on `analyses`.

No new list query parameters in this phase.

### Phase 2 — Browse without lying

1. SQL `sort`: `newest` (default), `oldest`, `toxicity` (label rank, then date). Date sorts keep day headings; toxicity sort is a flat grid.
2. SQL filters: `toxicity_label`, `misinformation_potential`, `bias_type`. Exact match, still `analysis_status = 'completed'`. Changing any filter sets `page` back to 0. Params live in the query string on `/` and `/channel/[slug]`.
3. Filter bar UI from §11, including the mobile disclosure and removable chips. Options for bias are the eight labels in §4, not raw enums.
4. Empty-state split from §10, including “Nothing matches” versus “No completed analyses yet.”
5. Briefing strip still describes **the rows on the page**, and the scope label says so when a filter is active (“This page · filtered”). Do not present page counts as catalog totals.

### Phase 3 — After the catalog is readable

1. “Copy summary” (§12.4).
2. Optional hover zoom already partly exists on thumbnails; leave it behind `prefers-reduced-motion`. No stagger animation.
3. Donation link in the footer only if the product decision and the URL both exist.
4. Compare, topic filters, and per-channel “new since yesterday” stay unbuilt.

---

## 15. File-level map for the implementer

| Change | Files |
|---|---|
| Bands, bias phrases, three-stop meter | `frontend/lib/scores.js`, `MetricCard.js`, `LeadStory.js`, `VideoCard.js` |
| Strip legend or removal | `VideoCard.js`, `globals.css` |
| All-channels home, All tab | `pages/index.js`, `ChannelTabs.js`; list `SELECT` in `backend/services/db.js` (`channel_name`) |
| Lead bug, pager, empty copy, drop client sort | `pages/channel/[slug].js` |
| Disclaimer, footer, titles, focus | `pages/_app.js` or a small `Layout` used by all four pages; `globals.css` |
| Detail verdict, transcript button, states | `pages/video/[id].js`; detail query if channel name and `prompt_version` are added |
| About | `pages/about.js` (new) |
| Filters and SQL sort | `backend/services/db.js`, `backend/api/videos.js`, then the filter bar component used by home and channel |
| Delete dead expand path | `VideoCard.js` expand state; `preloadAnalyses.js` once nothing calls it |

Do not put API keys, database URLs, or secrets in the about page or any new component.
