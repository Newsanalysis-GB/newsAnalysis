# Implementation decision

**Date:** 2026-11-28  
**Authority for the next code pass.** When this file disagrees with `docs/UI_REVAMP_PLAN.md`, `docs/UI_UX_RECOMMENDATIONS.md`, or `docs/PRODUCT_RECOMMENDATIONS.md`, follow this file. Those three stay as the reasoning. `AGENTS.md` stays the map of what is already built.

Screen-level detail that this file does not repeat lives in `docs/UI_UX_RECOMMENDATIONS.md` sections 5–10. Implement that layout, with the overrides below.

## What this pass builds

Local UI only. No deploy, no scraper run, no retry batch, no new Gemini spend.

1. **Chrome on every page** (`/`, `/channel/[slug]`, `/video/[id]`, `/about`). Wordmark “News Analysis”, no emoji, links home. Disclaimer and a link to `/about` on every page. Footer: methodology link, plus “Completed analyses only. Transcripts are auto-generated captions.” Skip link, document titles, `:focus-visible` accent ring. No donate button and no “unbiased analysis” sentence anywhere.
2. **`/about`.** Three short points: one model pass over Hindi auto-captions on a capped sample; bands can move if the same transcript is run again; misinformation potential is a risk band, not a fact-check; failed videos are omitted. Name the band cut points (0–3 low, 4–6 medium, 7–10 high) and say the same cuts are used for bias and manipulation scores, which have no stored label.
3. **Scores are words.** Low, Medium, High. Bias is a phrase (Pro-BJP, Neutral, and the rest of the table in the UI recommendations). Three-stop meters, not a bar at `score * 10` percent. Do not show the 0–10 number, including in tooltips.
4. **Home is all channels.** List API called with no `channel`. Add `channel_name` to the list query and print it on each card and on the lead story. Month filter stays. Briefing strip scope is “This page” or a formatted month, never `Month 2026-09`.
5. **Channel page bug.** Show the lead story only on page 0 of newest-first. Otherwise render every video in the date groups. Remove the client-side “Oldest first” control. Newest-only until a later pass. Hide pagination when `total` is 20 or less. One video is a lead story and nothing else.
6. **Cards.** Three pills: `Toxicity · High`, the bias phrase, `Misinfo · High`. Remove “View analysis”, the expanded metric stack, and `preloadLatestDateAnalyses`. Delete the scan strip. Pills are the signal.
7. **Video page**, following UI recommendations §9, with these overrides:
   - Do not render `separatist_angle` at all.
   - Render `inflammatory_language` only when it is true, as the sentence “Model flagged: inflammatory language.”
   - Show stored `prompt_version` when the detail API returns it.
   - No donate block.
   - Transcript control is a `<button>` with `aria-expanded`.
   - Unknown id and API failure are different screens. A 5xx is the list-page error banner plus try again, not a Next.js 404.
8. **Type.** Add Noto Sans Devanagari beside Inter for titles, claims, quotes, and transcripts. Fraunces only for the wordmark, Latin date headings, and Latin summary lines.
9. **List query.** Still `analysis_status = 'completed'` only. No bias, toxicity, or misinformation filters. No score sort. Add `channel_name` on the list, and channel name plus `prompt_version` on the detail payload.

## What this pass does not build

- SQL filters, filter chips, “highest toxicity” sort, compare, search, accounts, an admin panel, a share-verdict button.
- A donation URL. There is no payment destination.
- A correction email. There is no address to print. Do not invent one.
- The retry pass, token logging, or any call to Gemini or YouTube.
- A public deploy, a new git repository, or credential rotation. Those stay operator steps before the first push. The site stays local.
- A written legal opinion. This file is the local publishing rule, not a lawyer’s sign-off. Do not put the site on a public URL under this pass.

## Field rule for the local site

| Field | On the page |
|---|---|
| Claims, summary | Yes. Claims are “extracted by the model” and unchecked. |
| Toxicity, misinformation, manipulation | Band words and a three-stop meter. |
| `bias_type` | Phrase, one purple hue, gray for neutral and multi-perspective. |
| Numeric scores | Stay in the database. Not in the UI. |
| `inflammatory_language` | Only when true. |
| `separatist_angle` | Never. |
| `prompt_version` | Detail page, when the row has it. |
| Failed, pending, over-cap rows | Never on the public list. |

## Why the retry is not in this pass

Checked against the live database on 2026-11-28, after Supabase was resumed:

| Rows | State |
|---|---|
| 10 | Completed, transcript fetched |
| 193 | Analysis failed, transcript status fetched |
| 1 | Skipped over the daily cap, transcript still pending |
| 1 | Analysis pending, transcript failed |

Of the failures, 173 are Gemini 429 quota, 11 are Gemini 503, 8 are a duplicate `videos_youtube_id_key` error, 1 is a `notable_quotes` validation error, and 1 is `yt-dlp`. The `transcripts` table still has 10 rows: status was set to fetched, then the text was stored only when analysis succeeded. Of the 10 completed analyses, `separatist_angle` is true on 0 and `inflammatory_language` is true on 6.

A retry implemented now would call flagship Gemini again on about 184 rows and hit the same quota. The next pipeline pass, when it happens, is: persist the caption before the paid call, fix the duplicate-key failures, retry 429/503 under `MAX_RETRIES` in small batches, and only after a Gemini spend limit exists. That pass is not started here.

## Ready to implement

Yes. The files, the local API, the database, and the screen spec are enough. No open product choice blocks the list above.
