# News Analysis — agent briefing

Read this first. Long design docs live in `docs/` and disagree with each other. This file is the current status.

## What this is

Public site that scores long political videos from three Hindi news YouTube channels — Republic Bharat, Aaj Tak, Zee News — for toxicity, bias, manipulation, and misinformation. No login. A donation button sits next to AI labels about named channels; whether that should be public is still an open decision (`docs/REVIEW_FEEDBACK.md`).

## Layout

| Path | Role |
|---|---|
| `scraper/` | Daily job. Free filters, then Gemini, then Postgres. |
| `backend/` | Read API. Locally `npm run dev` on port 3001. |
| `frontend/` | Next.js. Locally `npm run dev` on port 3000. |
| `SQL_MIGRATIONS.sql` | Schema source of truth (Supabase Postgres). |
| `.github/workflows/scraper.yml` | Daily cron, 2 AM UTC, today only. |
| `RUNNING.md` | How to run locally. |

Pipeline order (implemented in `scraper/pipeline.js`): duration band → title keywords → skip if a `videos` row exists → Gemini flash-lite political check → cap `MAX_VIDEOS_PER_CHANNEL_PER_DAY` (overflow is `skipped_over_cap`, not `failed`) → `yt-dlp` transcript → flagship Flash analysis with thinking off → store. List API returns only `analysis_status = 'completed'`.

## Which doc to open

| Question | Read |
|---|---|
| What to build next | `docs/IMPLEMENTATION_DECISION.md` — this wins over the three docs below it |
| Pipeline, models, schema, deploy split | `docs/DESIGN.md` |
| Why the design changed (channel IDs, volume, `yt-dlp`, thinking tokens, legal risk) | `docs/REVIEW_FEEDBACK.md` |
| Score fields and the API field contract | `docs/FRONTEND_BACKEND_DESIGN.md` (ignore its “still to build” checklist) |
| UI work still to do | `docs/IMPLEMENTATION_DECISION.md`, then `docs/UI_UX_RECOMMENDATIONS.md` for screen detail. `docs/UI_REVAMP_PLAN.md` is the older phase plan. |
| Original review brief | `docs/REVIEW_PROMPT_FOR_AGENT.md` — historical only. Do not follow its cron, filter order, or cost numbers. |

`docs/DESIGN.md` “Next steps” (section 13) and `docs/FRONTEND_BACKEND_DESIGN.md` “Next steps” are already done. The code is past both lists.

## What is built

- Scraper steps, per-day cap, `--days` / `--date` / `--month` / `--relaxed`, GitHub Actions workflow.
- List API joins `analyses` and returns toxicity, bias, manipulation, misinformation, and summary on each video. Detail API returns video, analysis, and transcript on request.
- Pages: `/`, `/channel/[slug]`, `/video/[id]`, `/about`. Home lists all completed videos. Scores on the page are words. No donate control. `separatist_angle` is not rendered. The next pass is still `docs/IMPLEMENTATION_DECISION.md` only for anything not checked off there.

## Still open

The local UI pass in `docs/IMPLEMENTATION_DECISION.md` is implemented: all-channels home, word scores, channel lead-video fix, video verdict page, `/about`, no donate button. Filters, score sort, and the retry pass are still not started.

After that pass, still not started:

1. **Retry.** 173 of the failed rows are Gemini 429 and 11 are 503. Transcript text was not stored for them. Do not bulk-retry until a spend limit exists. See the decision file.
2. **Public launch.** Needs a separate publication decision, a human read of the completed rows, a correction address, a project-level git repo, and credential rotation. Keep the site local. Secrets stay in `.env` only.

## Rules while changing code

- Do not copy API keys, `DATABASE_URL`, or passwords into markdown, commits, or chat.
- Public list endpoints stay limited to `analysis_status = 'completed'`.
- Paid Gemini calls stay after the free filters. Political detection uses the flash-lite model; full analysis uses the flagship Flash model with thinking off. Pin dated model names.
- Show scores as bands and labels. Do not add fake-precision percentages.
- Scraper runs as a long job (GitHub Actions), not as a Vercel function.
