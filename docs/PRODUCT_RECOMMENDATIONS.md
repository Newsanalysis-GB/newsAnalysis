# Product recommendations

**Date:** 2026-11-28  
**Status:** Recommendation only. No application code was changed to produce this.  
**Trusted over stale checklists:** `AGENTS.md`, then the code in `scraper/index.js`, `scraper/pipeline.js`, `backend/api/videos.js`, and `getVideos` in `backend/services/db.js`. Design docs are used where they still match that code. Row counts below are the live database check supplied for this review (Supabase resumed the same day). They are not a new query.

This document says how the product should evolve. It separates what must be true before anyone can open a public URL from what is worth building after the site can actually be used.

---

## The product, in one paragraph

A public, read-only site that each day tries to take long political videos from three Hindi YouTube news channels — Republic Bharat, Aaj Tak, and Zee News — pull auto-captions with `yt-dlp`, and publish a single Gemini pass: toxicity, bias, manipulation, and misinformation bands, plus claims and a summary. There is no login, no admin panel, and no search. The list people see is only `analysis_status = 'completed'`, newest first, with an optional channel and month. A donate control sits in the header and again on the video page, next to those labels, and it does not go anywhere.

That is a media-criticism product about named news organizations. It is not a fact-checker, a complete archive, or a dashboard of “the news today.”

---

## Audience

**Primary reader.** Someone who already watches, or is about to spend an hour on, a prime-time Hindi political show from one of these three channels. They want a structured skim: what was argued, how charged the language was, and which way the model read the lean. They can go watch the video on YouTube and check the wording themselves. Hindi titles are the real content; the surrounding UI can stay English.

**Secondary reader.** Someone comparing how these channels handled politics across a month — a student, a journalist, a media-literacy reader. This job only becomes real once each channel has a thick, dated run of completed shows. It is not available on the current catalog.

**Who this is not for.** Anyone who needs a verified fact-check, a legal record, or a complete list of what a channel aired. The channels themselves are subjects of the labels, not customers. Advertisers and donors are not an audience until the publication question below is settled; the donate button is a placeholder (`frontend/components/DonationButton.js` renders a button with no destination).

The home page loads Republic Bharat first (`CHANNELS[0]`). Channel tabs exist for the other two. An empty channel is a normal outcome of this catalog, and the page should say so in plain language rather than looking broken.

---

## Job to be done

When a long political show is too long to watch cold, show the claims and a cautious model reading of tone and lean, and make it obvious that the reading is one model pass over Hindi auto-captions.

The job is done when a visitor can open a recent show on a channel they care about and answer three questions without being misled:

1. What did the show argue? (claims and summary)
2. How heated, manipulative, or one-sided did this model find it? (bands and labels)
3. What is this site not claiming? (not a fact-check, not every video, not a stable decimal score)

A second job — “how did these three channels compare this month?” — waits until the catalog is thick enough that a month filter is a sample of shows, not an accident of which ten rows survived.

**Done looks like a sample, described honestly.** The pipeline already refuses to be a full archive: duration is a 20–90 minute band (`scraper/steps/filterDuration.js`), titles must hit a keyword list, a flash-lite call must call the video political, and `MAX_VIDEOS_PER_CHANNEL_PER_DAY` (default 10) cuts the rest. The public story should be “a capped sample of long political videos,” which matches the code. The public story should not be “we score the day’s news.”

---

## What is true today

Checked 2026-11-28:

| Fact | Count |
|---|---|
| Channels | 3 |
| Videos stored | 205 |
| Analyses completed | 10 |
| Transcript rows | 10 |
| `failed` | 193 |
| `skipped_over_cap` | 1 |

10 + 193 + 1 = 204. One stored video is outside completed, failed, and skipped-over-cap. This recommendation does not assign that row a status.

What those counts mean:

- The public site can show **10 videos**. List and detail both require `analysis_status = 'completed'` (`getVideos`, `getVideoWithAnalysis`). The other 195 stored rows are invisible to readers, which is the right default.
- **The cap is not why the catalog is thin.** One row is `skipped_over_cap`. Almost every video the pipeline chose to keep then failed.
- **Those failures will not heal on the nightly run.** `scraper/index.js` only calls `runChannel`. It never runs the retry pass described in `docs/DESIGN.md` section 6. `checkDuplicate` skips any existing `videos` row, including `failed`. The default window is today only (`days` defaults to 1). Yesterday’s failures are outside that window, and a re-fetch of the same day would skip them anyway.
- **Ten transcript rows and ten analyses line up because the transcript is stored only after analysis succeeds.** `insertAndProcess` fetches the caption, marks `transcript_status` fetched, calls Gemini, then `storeResults` writes the transcript and the analysis together. A failure on either step leaves no transcript row. The 193 error strings were not read for this review. They are the only honest way to tell “no Hindi captions” from “yt-dlp timed out” from “Gemini returned junk.”
- **`channel_runs.last_processed_date` is not what strands failures.** `updateTracker` exists in `scraper/db.js` and is not called from `index.js` or `pipeline.js`. The daily job does not walk forward from the tracker. DESIGN’s story that the tracker moves past a failure is ahead of the code. The duplicate check plus the today-only window is the actual trap.
- **Within a day, “rank and cap” is playlist order.** `political.slice(0, MAX_VIDEOS_PER_CHANNEL_PER_DAY)` keeps the first political videos in fetch order. There is no view-count or show-name ranking. With a single over-cap row in the whole database, this barely matters yet. It will matter the day the cap starts binding.
- **Scores are stored on a 0–10 scale** (the analysis prompt). The UI prints them to one decimal (`formatScore`) and draws bars from the number. `docs/DESIGN.md` still says floats from 0 to 1. The prompt and the UI agree with each other; that DESIGN line does not. One decimal on a score that already drifted between runs (see below) is false precision.
- **The sharpest labels are on the detail page.** `separatist_angle` renders as “Detected” or “Not detected.” `misinformation_potential` renders as the raw band. The briefing strip counts “partisan lean” and “high misinformation” from whatever is on the current page. The video page asks for donations to “continue providing unbiased analysis.”
- **Gemini spend is unmeasured.** `usageMetadata` logging was deferred. `MAX_RETRIES` defaults to 3 in config and is never consulted. A blind retry of 193 rows can become up to three flagship analysis calls each, and analysis failures must call `yt-dlp` again because the caption text was never stored.
- **Git root is still `~/Desktop`, not this folder.** Pushing or `git add` from the parent tree can stage unrelated personal files. Stay local until this project is its own repository.
- **The keyword list is not a debate filter.** It includes broad tokens such as `par`, `live`, `special`, and `bharat` (`scraper/steps/filterTitleKeywords.js`). A miss never inserts a row, so those videos are absent from the 205 and will not appear in a retry. The list is a coarse free gate before the political call. Copy should not say the catalog is “debates only.”

Channel shape, last measured in the September 2026 review and not re-counted here: Republic Bharat and Aaj Tak produced many long videos in a sampled day; Zee News was mostly short clips plus occasional multi-hour livestreams, with almost nothing in a tidy long-form band. The duration window has since moved from the design’s 25–75 minutes to **20–90 minutes**, and livestreams are still skipped. There is no fresh per-channel split of the 205 rows in this review. Do not plan as if the three channels yield the same catalog.

Tested model behavior, from `docs/REVIEW_FEEDBACK.md` (same transcript, two runs, and a later lite-vs-flagship comparison):

- Flagship Flash on one Republic Bharat transcript returned `bias_score` 4 on one run and 5 on another, with different manipulation wording.
- Flash-lite on that same transcript returned `bias_type: "pro-BJP"` and `bias_score` 7, against flagship `bias_type: "neutral"`. The published label flipped.
- The political check on flash-lite got the small test set right. That call is allowed to be the cheap model. The analysis call is not.

---

## Where this disagrees with the existing docs

- **`docs/UI_REVAMP_PLAN.md` is aimed at the wrong bottleneck.** Phase 1a (briefing strip, lead story, scan strip, serif line) is already on the pages. Filters, SQL score-sort, a richer detail layout, and `/about` are not. Building bias, toxicity, and misinformation filters, or “highest toxicity” sort, on a public list of 10 videos does not make the product usable. The list API cannot filter or sort by those fields today (`videos.js` passes only `channel`, `limit`, `skip`, and `month`). That gap can wait.
- **DESIGN section 6 describes a retry pass the entry point does not run.** The comment in `checkDuplicate.js` says failures are left for that pass. The pass is not in `index.js`. Treat the comment as intent, the entry point as behavior.
- **DESIGN’s pipeline diagram still says 25–75 minutes and “rank.”** Code is 20–90 minutes, and the cut is array order.
- **The frontend field contract still shows examples like `toxicity_score: 7.8`.** Product rule, and `AGENTS.md`: show bands and labels. Keep the number in the database for a later sort. Stop leading the UI with a tenth.
- **“Unbiased analysis” on the video page is the wrong product sentence.** The product’s entire point is that the model is reading lean and manipulation. A reader who believes the donate line will trust the labels more than the disclaimer one screen above it.
- **A dispute mechanism is still an open design note, not a feature.** The legal warning in `docs/REVIEW_FEEDBACK.md` is the part of that priority list that is still open. The git-root item on that list is also still open. Key rotation was explicitly deferred there; it becomes in scope again only at the moment this leaves the laptop (below).

---

## Trust and dispute handling

Publishing `bias_type`, `misinformation_potential`, and `separatist_angle` about Republic Bharat, Aaj Tak, and Zee News, with no human read and a donate control beside the labels, is an accusation-shaped product. A one-line disclaimer is already on the home page (“AI-generated and may contain errors”). It does not carry this.

**Publication decision, before any public URL.** Someone has to decide, in writing, whether these labels may be published at all, and which fields may appear. A lawyer who knows Indian defamation and platform-speech practice is the right person for that decision. Until that note exists, the site stays local. “We added a disclaimer” is not the decision.

Recommended field policy if the decision is “publish, narrowly”:

| Field | Public treatment |
|---|---|
| Claims, summary | Lead with these. They are the job. |
| `toxicity_label`, `misinformation_potential` as low / medium / high | Allowed as “model band,” next to the methodology, never as a finding that a claim is false. |
| `bias_type` | Allowed only as “model reading,” with `prompt_version` visible on the detail page. This is the field that flipped between models in testing. |
| Numeric scores | Stored. Shown as band position (the bar), not as `7.8`. |
| `separatist_angle` | Off the public page. A boolean “Detected” is the sharpest line in the product and the least examined. Keep it in the row for a private review; do not render it. |
| `inflammatory_language` | Same restraint as separatist until a human has read the ten live rows. A stamp is enough later; a verdict is not. |

**Human read of the current ten.** Ten completed analyses is small enough to read. Before any of them is on a public URL, a person should open the video, the claims, and the labels, and unpublish any row they cannot stand behind. That is the human-in-the-loop for launch. It is not a permanent newsroom, and it does not scale to a healthy daily cap. Say that in the methodology: launch rows were read; later rows are a single model pass.

**Correction path.** A reader needs a way to say “this label is wrong” that reaches a person, and that person needs a way to remove the row from `completed` (or mark it so the list query hides it) without shipping an admin product. A named email address on the detail page is enough. The operator edits the row. Log the request. Do not build accounts, a queue UI, or a public argument thread. Until that address exists, do not present the site as accountable.

**Methodology page (`/about`) is launch material, not a later polish item.** Three short truths, in public language:

- Scores are one pass of a named model and prompt (`prompt_version`), over Hindi auto-captions, on a capped sample of long videos. They move if you run the same transcript again.
- Misinformation potential is the model’s risk band. Nobody checked the claims against documents.
- Videos that failed caption fetch or analysis are omitted. The site does not list everything these channels uploaded.

**Donate.** Remove the control from the header and the video page until three things are true: the publication decision allows a public site, the button pays someone, and the surrounding sentence does not say “unbiased.” Taking money beside unsettled labels is a worse fact pattern than showing the labels alone.

**Drift.** Do not promise consistency. Do not re-score the corpus onto a new model to “clean up” history until `prompt_version` is visible and cost is measured. Mixed versions in one list, labeled, are safer than a silent rewrite of old verdicts.

---

## Catalog quality

The pipeline is good at inserting political long videos and bad at finishing them. 193 of 205 stored rows are `failed`. The product people think they have — a daily read of three channels — does not exist until that changes. UI work will not change it.

**Classify, then retry.** Read `transcript_error_message` and `analysis_error_message` and group the 193. Expect at least two piles, and do not assume the ratio:

- **Permanent.** No Hindi auto-captions, video gone, empty caption file. Burn `MAX_RETRIES` and stop. Retrying these forever is the cost bug DESIGN already named.
- **Transient.** yt-dlp timeout, Gemini 429, malformed JSON, a machine that did not have yt-dlp or could not pass TLS. These are the rows a retry pass is for.

Only then implement the pass DESIGN already specified: a query for `transcript_status = 'failed'` or `analysis_status = 'failed'` with the matching retry count under `MAX_RETRIES`, run from `index.js`, independent of today’s date window and independent of `checkDuplicate`. Increment the counter. Leave the row failed once it hits the cap. Do not reset the counter to 1 the way the current `catch` block writes `transcript_retry_count: 1` on first failure; a retry that reuses that assignment will never advance.

**Resume from the failed step, and store the caption first.** An analysis failure today has no transcript row, so every retry repeats `yt-dlp` before it can repeat Gemini. Persist the transcript as soon as `yt-dlp` returns, then call the model. A second Gemini failure becomes a cheap retry. A “no captions” failure never spends a flagship call.

**Batch the paid work.** Do not fire 193 flagship analyses in one afternoon. Transcript-only retries first (no Gemini analysis). Then analysis in small batches under the existing daily cap, after a Gemini project spend limit is set and `usageMetadata` is being logged. The cap’s job is to bound a *successful* day. It does not currently bound a retry storm, because the retry pass does not exist and the cap only slices the political list before the first attempt.

**Do not raise `MAX_VIDEOS_PER_CHANNEL_PER_DAY`.** One over-cap row means the cap is not the constraint. Raising it before the success rate is known buys more failures and more unmeasured spend. When over-cap rows become common, rank by a real rule (a known show name, then recency). Playlist order is not an editorial choice.

**Per channel, after the retry, look again.** If Zee News still produces almost no 20–90 minute political videos, say that on the Zee page (“few shows fall in the length this site scores”) instead of tuning keywords until the empty state goes away. The September sample is stale; the post-retry counts are the ones to believe. Keyword misses still create no row, so a channel can look empty for two different reasons: nothing matched, or everything matched and then failed. The failed count distinguishes them. Put that count in an operator log, not on the public card grid.

**Coverage line, once there is something to cover.** On the month view, a sentence of the form “N completed shows in this month, capped at 10 per channel per day.” Do not print the 193 failures as a public error dump. Do not pretend a page of 10 is “the channel.”

**What “usable” means.** A visitor can open each channel that actually produces long political video and find a run of recent completed shows, with failures omitted and the cap explained. Ten completed rows across three channels, of unknown date spread (not counted here), is not that. Filters and sort are for the week after the retry has changed the completed count, not before.

---

## What must be true before a public launch

In order. Later items are wasted if earlier ones go the wrong way.

1. **A written publication decision.** Which fields may name these channels in public, whether `separatist_angle` stays off the page, and whether the site is public at all. Local-only is a valid outcome.
2. **The ten live analyses read by a person,** with a way to hide a row, the one-decimal scores removed from the lead UI, `prompt_version` on the detail page, and `/about` stating model drift, captions, the cap, and “not a fact-check.”
3. **The donate control and the “unbiased analysis” line removed** until payment and the publication decision both exist.
4. **A correction address** on the detail page, and a private way to take one video off the completed list.
5. **Failure groups for the 193,** then the capped retry pass actually called from `index.js`, with the transcript stored before the paid call.
6. **Gemini `usageMetadata` logged and a hard spend limit set** on the Google project before that retry spends real money. DESIGN section 14’s old per-video price is not a budget.
7. **This folder is its own git repository,** and nothing is pushed from `~/Desktop`. Secrets stay in `.env` and in the host’s secret store. The review that found live credentials in a markdown file deferred rotation; rotate the database password and the API keys before the first public deploy or the first push to a host, then keep them out of docs.
8. **The GitHub Actions scraper runs where `yt-dlp` exists,** on the schedule already chosen (daily, today only), and a failed job is visible. A green cron that only inserts failures is not a launch.

The list API should keep returning only `completed`. Launch does not require bias filters, score sort, search, or accounts.

---

## What is product improvement after the site is usable

Usable means the publication rules above are in force and a visitor can browse a real run of completed shows per channel that produces them. Everything in this section makes that site clearer or deeper. None of it creates the catalog.

- **Detail page as a verdict, not a form.** Full-width link to the video, three meters for toxicity, bias, and manipulation using labels, summary, claims as a numbered list, flags as small stamps. This is phase 1b of the UI plan, and it is the first UI work that serves the job. Do it when there are shows worth opening.
- **Honest empty and thin states.** Zee, or any channel, may stay sparse. Copy should name the length band and the daily cap. “No analyzed videos yet” is already on the home page; extend that voice to “nothing in this month cleared the length and keyword gates” versus “this month was attempted and failed,” using operator data, without listing failed titles to the public.
- **Date sort stays newest-first.** When score sort is added, do it in SQL for the whole result, not inside the current page. The UI plan is right that client-side “oldest” on one page is a bug. It is also right to skip “highest bias” as a sort: the number is unstable and the direction is unclear.
- **Filters for toxicity band, misinformation band, and `bias_type`.** Add them when a single month has enough completed rows that a filter can return more than a couple of videos. Counts on the dropdown (“High · 4”) must come from the filtered set, not from one page of 20, or the briefing strip will keep lying by scope. The briefing strip’s “This page” label is the honest pattern; keep it until an aggregate exists.
- **Shareable plain-text verdict** (title, bias label, toxicity band, link) after the wording has been legally accepted. Sharing a `separatist_angle` line should be impossible because that line should not be on the page.
- **Daily cap ranking,** only after `skipped_over_cap` is a routine outcome. Prefer a configured show-name list over view count if the goal is “the debate,” and say which rule was used.
- **A later re-score pass** keyed by `prompt_version`, run on purpose, cost-logged, and labeled in the UI. Never a silent overwrite.
- **Per-channel duration or keyword tweaks** only after post-retry counts show a channel is structurally missed. Widening keywords further will mostly buy more political-classification calls; the list is already broad.

---

## Roadmap

### Now — before a public URL

The site is a local tool with 10 publishable rows and 193 stranded failures. Act in this order:

1. Write the publication decision. Default until that page exists: stay off the public internet; hide `separatist_angle`; delete the “unbiased” donate pitch.
2. Read the ten completed analyses against the videos. Fix the lead display to bands. Add `/about` and a correction email. Show `prompt_version`.
3. Group the 193 by stored error text. Separate permanent caption gaps from transient failures.
4. Implement the retry pass under `MAX_RETRIES`, store transcripts before analysis, and turn on token logging plus a Gemini spend cap before the paid batches.
5. Give this project its own git root. Rotate credentials as part of the first real deploy, not as a drive-by.

Stop UI feature work here, except the copy and the score display in steps 1–2. Those are trust, not decoration.

### Next — the site is usable, still a small audience

6. Run the daily job for a few real days and record completed-per-channel, failed-per-channel, and over-cap. That is the first catalog metric worth having. It does not exist in this review.
7. Put the coverage sentence on the month view. Write the thin-channel empty state from those counts.
8. Rebuild the detail page around claims, summary, and three labeled meters.
9. Only if a month is actually dense: SQL sort by toxicity, then band filters, with counts that match the query.

### Later — depth, once the sample is real

10. Shareable verdict text.
11. Editorial ranking inside the daily cap, when the cap is what drops videos.
12. Deliberate re-score when the prompt changes.
13. Anything in the non-goals list only with a new decision. Compare-across-channels is the first of those that might earn a place, and only after each channel has a month of completed shows.

---

## Explicit non-goals

Do not build these in the name of finishing the product:

- **Accounts, an admin panel, comments, or a public dispute forum.** One inbound email and a database status change cover correction.
- **Search.**
- **A compare dashboard, topic filters, or more channels.** The UI plan already defers compare. Adding channels multiplies the legal surface and the failure pile.
- **Bias / toxicity / misinformation filters and score sort as the next coding task.** The list endpoint and the UI plan both describe them. The catalog does not support them yet.
- **Raising the daily cap,** or removing it.
- **A job queue, parallel channel workers, or moving the scraper onto Vercel.** Three channels in a GitHub Actions job is the right shape. `index.js` already runs channels one after another; that is fine.
- **Swapping in Claude, or switching analysis to flash-lite to save money.** The tested lite pass changed `bias_type` on the same transcript. Cost control is the cap, thinking off, the cheap model on the political gate only, and a measured spend limit.
- **Fake-precision percentages, party red/blue colors, or a “highest bias” sort.**
- **Re-scoring all history** to make old and new rows look consistent.
- **Showing failed, pending, or over-cap rows on the public list.**
- **A working donation flow** tied to these labels before the publication decision.
- **Marketing the keyword list as “debates only.”**
- **Treating DESIGN’s old Gemini price, the “60 videos a month” guess, or the September Zee sample as current metrics.**

---

## Recommendation in short

The product earns its place as a cautious, capped skim of long Hindi political shows: claims first, bands second, a named model, a way to pull a bad label down. It does not earn a public launch as an automated indictment of three newsrooms with a donate button and ten surviving rows.

The work that changes that is a publication decision, a human read of the ten, a retry pass that can see the 193, and a measured spend limit. The work that does not is another pass of filters on an empty catalog.
