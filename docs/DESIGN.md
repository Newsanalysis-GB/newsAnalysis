> **Status:** Architecture reference. Moved to `docs/` on 2026-11-28. Current status and which doc to trust: [`../AGENTS.md`](../AGENTS.md). Section 13 (“Next steps”) is already implemented. Ignore any line that still says the scraper runs on Vercel.

# News Analysis Website - Design Document

**Date:** 2026-09-19  
**Version:** 1.0

---

## 1. Project Overview

A public website that analyzes Indian news channel videos for political content, toxicity, bias, and manipulation. Users browse videos by channel, see analysis results, and can donate.

**Stack:**
- Frontend: React/Next.js
- Backend: Node.js (API endpoints)
- Scraper: Node.js (daily cron)
- Database: PostgreSQL
- Hosting: Vercel (frontend + backend + cron)
- AI: Gemini Flash (swappable to Claude/others)

---

## 2. Architecture

```
┌─────────────────────────────────────────────┐
│         YouTube Channels (3)                │
│  - Republic Bharat                          │
│  - Aaj Tak                                  │
│  - Zee News                                 │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│    Daily Scraper (GitHub Actions cron —     │
│    NOT Vercel, see Section 9)               │
│  - Fetch videos (YouTube API)               │
│  - Filter: duration 25-75 min band (free)   │
│  - Filter: title-keyword allowlist (free)   │
│  - Check if already analyzed (DB, free)     │
│  - Filter: political? (Gemini flash-lite)   │
│  - Rank & cap to MAX_VIDEOS_PER_CHANNEL_    │
│    PER_DAY (free)                           │
│  - Fetch transcript (yt-dlp)                │
│  - Analyze (Gemini flash, thinking off)     │
│  - Store in DB                              │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│    PostgreSQL Database                      │
│  - videos                                   │
│  - transcripts                              │
│  - analyses                                 │
│  - channel_runs (tracker)                   │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│    Backend API (Vercel Functions)           │
│  GET /api/videos?channel=republic-bharat    │
│  GET /api/videos/:id/analysis               │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│    Frontend (React/Next.js on Vercel)       │
│  - Channel tabs                             │
│  - Video list + analysis display            │
│  - Donation link                            │
└─────────────────────────────────────────────┘
```

---

## 3. File Structure (Monorepo)

```
newsAnalysis/
├── frontend/                  # Next.js React app
│   ├── pages/
│   │   ├── index.js
│   │   ├── channel/[slug].js
│   │   └── video/[id].js
│   ├── components/
│   │   ├── ChannelTabs.js
│   │   ├── VideoCard.js
│   │   └── DonationButton.js
│   ├── styles/
│   ├── .env.local
│   └── package.json
│
├── backend/                   # Node.js API
│   ├── api/
│   │   ├── videos.js          # GET /api/videos
│   │   ├── analysis.js        # GET /api/analysis/:videoId
│   │   └── health.js          # GET /api/health
│   ├── services/
│   │   ├── db.js              # Postgres connection
│   │   ├── youtube.js         # YouTube API wrapper
│   │   ├── transcript.js      # Transcript fetching
│   │   ├── aiProvider.js      # Gemini/Claude abstraction
│   │   └── analysis.js        # Analysis logic
│   ├── lib/
│   │   └── config.js          # Load env vars
│   ├── .env
│   └── package.json
│
├── scraper/                   # Daily job
│   ├── index.js               # Entry point
│   ├── pipeline.js            # Orchestrates steps
│   ├── steps/
│   │   ├── fetchVideos.js
│   │   ├── filterDuration.js      # free: 25-75min band, skip livestreams
│   │   ├── filterTitleKeywords.js # free: deterministic allowlist
│   │   ├── checkDuplicate.js      # free: DB lookup
│   │   ├── filterPolitical.js     # paid: Gemini flash-lite
│   │   ├── fetchTranscript.js     # yt-dlp, only for videos under the daily cap
│   │   ├── analyzeContent.js      # paid: Gemini flagship flash, thinking off
│   │   └── storeResults.js
│   ├── db.js                  # Tracker table queries
│   └── package.json
│
├── vercel.json                # Deployment config
├── package.json               # Root package.json (optional)
├── AGENTS.md                  # Current status — read this first
└── docs/DESIGN.md             # This file
```

---

## 4. Database Schema

### `channels`
```sql
CREATE TABLE channels (
  id SERIAL PRIMARY KEY,
  channel_id VARCHAR(255) UNIQUE NOT NULL,  -- YouTube channel ID
  channel_name VARCHAR(255) NOT NULL,       -- "Republic Bharat"
  channel_url VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### `channel_runs` (Tracker)
```sql
CREATE TABLE channel_runs (
  id SERIAL PRIMARY KEY,
  channel_id VARCHAR(255) NOT NULL REFERENCES channels(channel_id),
  last_processed_date DATE,                 -- Up to this date, we fetched videos
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(channel_id)
);
```

### `videos`
```sql
CREATE TABLE videos (
  id SERIAL PRIMARY KEY,
  channel_id VARCHAR(255) NOT NULL REFERENCES channels(channel_id),
  youtube_id VARCHAR(255) UNIQUE NOT NULL, -- YouTube video ID
  title VARCHAR(255),
  description TEXT,
  duration_seconds INT,                    -- Video length
  upload_date TIMESTAMP,
  youtube_url VARCHAR(255),
  is_political BOOLEAN,                    -- Result of Gemini filter
  transcript_status transcript_status DEFAULT 'pending',
  transcript_error_message TEXT,
  transcript_retry_count INT DEFAULT 0,    -- capped retries, see Section 6
  analysis_status analysis_status DEFAULT 'pending',
  analysis_error_message TEXT,
  analysis_retry_count INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  INDEX(channel_id),
  INDEX(is_political),
  INDEX(upload_date),
  INDEX(channel_id, analysis_status, upload_date DESC)  -- matches the actual hot-path query
);
```

`analysis_status` enum: `pending | completed | failed | skipped_over_cap` — the last value
covers a video that cleared every filter but lost out to `MAX_VIDEOS_PER_CHANNEL_PER_DAY` on
a busy day (Section 6). Keeping it distinct from `failed` matters — otherwise there's no way
to tell "this broke" apart from "we just didn't get to it."

### `transcripts`
```sql
CREATE TABLE transcripts (
  id SERIAL PRIMARY KEY,
  video_id INT NOT NULL REFERENCES videos(id),
  transcript_text TEXT,                    -- Full transcript
  source VARCHAR(50),                      -- "youtube_captions" or "rev_ai"
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(video_id)
);
```

### `analyses`
```sql
CREATE TABLE analyses (
  id SERIAL PRIMARY KEY,
  video_id INT NOT NULL REFERENCES videos(id),
  claims JSONB,                            -- ["claim1", "claim2", ...]
  toxicity_score FLOAT,                    -- 0.0 to 1.0
  toxicity_label VARCHAR(50),              -- "low", "medium", "high"
  bias_score FLOAT,
  bias_type VARCHAR(100),                  -- "pro-bjp", "pro-congress", "neutral", etc.
  manipulation_score FLOAT,
  manipulation_indicators TEXT,            -- Free-text analysis
  separatist_angle BOOLEAN,
  inflammatory_language BOOLEAN,
  misinformation_potential VARCHAR(50),    -- "low", "medium", "high"
  sentiment VARCHAR(50),                   -- "positive", "negative", "neutral"
  summary TEXT,                            -- Short summary of analysis
  prompt_version VARCHAR(100),             -- e.g. "analysis_v2+gemini-3.6-flash" — lets you
                                            -- tell which prompt/model produced a given row
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(video_id)
);
```

---

## 5. AI Provider Abstraction

**Goal:** Swap Gemini ↔ Claude without changing scraper/API code.

**Two different model configs, not one** — `detectPolitical` and `analyzeContent` are
different risk/cost profiles and should not share a model setting:

- `detectPolitical` (binary classification, high volume, low stakes): use a `-flash-lite`
  tier model with no reasoning/thinking. Tested cheaper (~2-3x fewer tokens, no hidden
  "thinking" tokens) and got every real test case right.
- `analyzeContent` (12-field analysis, including `bias_type`/`misinformation_potential` — the
  fields most likely to misrepresent a named news channel if wrong): use the flagship Flash
  tier with `thinkingConfig.thinkingBudget` explicitly set to `0`. Tested `-lite` against
  flagship on identical input and got a different published verdict (`bias_type: "neutral"`
  vs `"pro-BJP"` on the same transcript) — not worth the savings on this specific call.
- Pin **dated** model names (e.g. `gemini-3.5-flash-lite`, `gemini-3.6-flash`), not `-latest`
  aliases — `-latest` changes under you silently, which fights `prompt_version` tracking and
  the "consistent scoring" goal directly.
- Deferred (do later, not blocking initial build): log real per-call token usage
  (`usageMetadata.promptTokenCount` / `.thoughtsTokenCount` / `.candidatesTokenCount` /
  `.totalTokenCount`) and computed cost alongside each stored analysis, so the cost estimate
  in Section 14 can eventually be replaced with real measured spend instead of a guess.

**File: `backend/services/aiProvider.js`**
```javascript
// aiProvider.js - Factory pattern

const PROVIDER = process.env.AI_PROVIDER || 'gemini'; // 'gemini' or 'claude'

const providers = {
  gemini: require('./providers/gemini.js'),
  claude: require('./providers/claude.js'),
};

module.exports = {
  // Uses GEMINI_MODEL_FILTER (flash-lite tier, no thinking)
  detectPolitical: (title, description) =>
    providers[PROVIDER].detectPolitical(title, description),

  // Uses GEMINI_MODEL_ANALYSIS (flagship flash tier, thinkingBudget: 0)
  analyzeContent: (transcript) =>
    providers[PROVIDER].analyzeContent(transcript),
};
```

**File: `backend/services/providers/gemini.js`**
```javascript
// Gemini-specific implementation
// detectPolitical() -> process.env.GEMINI_MODEL_FILTER, no thinkingConfig needed (lite has none)
// analyzeContent() -> process.env.GEMINI_MODEL_ANALYSIS, generationConfig.thinkingConfig.thinkingBudget = 0
// Both: strip ```json fences defensively before JSON.parse; validate enum fields against the
// allowed list before returning; on malformed JSON, retry once then mark analysis_status='failed'.
```

**File: `backend/services/providers/claude.js`**
```javascript
// Claude-specific implementation
// detectPolitical(), analyzeContent()
```

**Usage in scraper:**
```javascript
const aiProvider = require('../backend/services/aiProvider.js');
const isPolitical = await aiProvider.detectPolitical(title, desc);
const analysis = await aiProvider.analyzeContent(transcript);
```

**Switch providers:** Just change `AI_PROVIDER=claude` in `.env` — no code changes.

---

## 6. Scraper Pipeline (Daily Cron)

**Entry: `scraper/index.js`**
```
1. For each channel in parallel:
   a. Get last_processed_date from tracker
   b. Call pipeline(channel, lastDate)
   c. Separately, run a reprocessing pass (see below) — independent of lastDate

2. pipeline() steps, in order (cheapest/free filters first, paid AI calls last):
   a. fetchVideos(channel, dateRange)
   b. For each video:
      i.    filterDuration(duration) → 25-75 min band; skip below/above and skip
            anything with liveStreamingDetails present (v1)
      ii.   filterTitleKeywords(title) → deterministic allowlist, free, skip if no match
      iii.  checkDuplicate(youtubeId) → skip if a videos row already exists
      iv.   filterPolitical(title, desc) → Gemini flash-lite call; skip if not political
   c. Rank remaining videos for the day per channel, cap to
      MAX_VIDEOS_PER_CHANNEL_PER_DAY; mark the overflow analysis_status='skipped_over_cap'
      (not 'failed' — see Section 4)
   d. For each of the capped videos:
      i.   fetchTranscript(videoId) via yt-dlp → set transcript_status
      ii.  analyzeContent(transcript) → Gemini flagship-flash call, thinkingBudget: 0
      iii. storeResults(video, transcript, analysis) → set analysis_status='completed'

3. updateTracker(channel, today) — only after step 2 fully completes for this channel's
   date range. Videos that ended up 'failed' or 'skipped_over_cap' are NOT re-fetched by
   pipeline() on the next run, because it only looks at dates after last_processed_date.
```

**Retry / reprocessing is a separate pass, not a re-run of pipeline():**
A transient failure (Gemini 429, YouTube quota hit, yt-dlp timeout) must not become
permanent just because the tracker moved on. `checkDuplicate` here means "does a `videos`
row already exist for this youtube_id" — it does **not** mean "is it fully processed."
So on a separate cadence (e.g. immediately after the main run, or as its own cron step):
```
SELECT * FROM videos
WHERE (transcript_status = 'failed' AND transcript_retry_count < MAX_RETRIES)
   OR (analysis_status = 'failed' AND analysis_retry_count < MAX_RETRIES)
-- re-run fetchTranscript/analyzeContent for these, incrementing the retry counter each time
```
Once `*_retry_count` hits `MAX_RETRIES`, leave it `failed` permanently — this caps runaway
retry cost on a video that will never succeed (e.g. captions genuinely don't exist).

**Parallelism:**
- Channels run in parallel (Promise.all)
- Videos within a channel run sequentially (or batch in groups of 3-5) for the free filter
  steps; the paid AI calls (filterPolitical, analyzeContent) should be rate-limited
  separately since they're the actual cost/quota bottleneck

**Error handling:**
- Catch per-video failures, log, continue
- Don't fail the entire scrape on one bad video
- Distinguish `failed` (something broke, eligible for retry) from `skipped_over_cap`
  (nothing broke, just lost the daily ranking) — conflating them makes debugging real
  failures impossible once volume is high (see FIX #2 in REVIEW_FEEDBACK.md)

---

## 7. Backend API

### `GET /api/videos`
Query: `?channel=republic-bharat&limit=20&skip=0`

Response:
```json
{
  "videos": [
    {
      "id": 1,
      "youtube_id": "...",
      "title": "...",
      "upload_date": "2026-09-18T10:00:00Z",
      "duration_seconds": 1800,
      "youtube_url": "https://...",
      "is_political": true,
      "analysis_status": "completed"
    }
  ],
  "total": 45
}
```
Filter `WHERE analysis_status = 'completed'` server-side — don't ship `pending`/`failed`/
`skipped_over_cap` rows to the frontend (see Section 15, "N+1 / status leakage" risk).

### `GET /api/videos/:videoId/analysis`
Response:
```json
{
  "video": { ... },
  "transcript": { "text": "..." },
  "analysis": {
    "claims": ["claim1", "claim2"],
    "toxicity_score": 0.7,
    "toxicity_label": "high",
    "bias_type": "pro-bjp",
    "manipulation_indicators": "...",
    "separatist_angle": false,
    "sentiment": "negative",
    "summary": "..."
  }
}
```

---

## 8. Frontend Pages

### Page 1: Home (`/`)
- Channel tabs (Republic Bharat, Aaj Tak, Zee News)
- Video grid (latest 20)
- Donation button (top-right)

### Page 2: Channel (`/channel/[slug]`)
- All videos for that channel
- Pagination
- Sort by date, toxicity, etc.

### Page 3: Video Detail (`/video/[id]`)
- Video player or link
- Full transcript (collapsible)
- Full analysis (formatted)
- "Donate" CTA

---

## 9. Deployment Strategy

### Development
```bash
cd frontend && npm run dev     # http://localhost:3000
cd backend && npm run dev      # http://localhost:3001
```

### Production

**Frontend + read API → Vercel.** The scraper does NOT run as a Vercel cron/function.

Why: the pipeline does several sequential network round-trips per video (YouTube API →
Gemini political-detection → yt-dlp transcript fetch → Gemini analysis → DB write), across
however many videos clear the filters per channel per day. Real volume (FIX #2 in
REVIEW_FEEDBACK.md) is several times the original "60/month" assumption. That's a
multi-minute job, and Vercel serverless functions have hard execution limits (Hobby: 10s;
Pro: up to 300s/800s depending on config) — a strong candidate to time out as soon as real
volume shows up, not a hypothetical edge case.

**Vercel Config: `vercel.json`** (frontend + read-only API only)
```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "frontend/.next",
  "env": [
    "DATABASE_URL",
    "GEMINI_API_KEY"
  ]
}
```
(`YOUTUBE_API_KEY` and the scraper-only Gemini model vars live with the scraper's own
deployment, not Vercel — the read API never calls YouTube or Gemini directly.)

**Scraper: GitHub Actions scheduled workflow**, not Vercel cron:
```yaml
# .github/workflows/scraper.yml
on:
  schedule:
    - cron: '0 2 * * *'  # Daily at 2 AM UTC
jobs:
  scrape:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: pip install yt-dlp   # or apt-get, see fetchTranscript.js note in Section 11
      - run: cd scraper && npm ci && node index.js
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
          YOUTUBE_API_KEY: ${{ secrets.YOUTUBE_API_KEY }}
          GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
          MAX_VIDEOS_PER_CHANNEL_PER_DAY: '10'
```
No hard timeout comparable to Vercel's (GitHub Actions default job timeout is 6 hours),
and secrets stay in GitHub's encrypted secrets store rather than a `.env` file.

**Deployment steps:**
1. Push to Git (main branch)
2. Vercel auto-deploys frontend + read API
3. GitHub Actions runs the scraper on its own schedule, independent of Vercel deploys

---

## 10. Environment Variables

### `.env` (Backend — read API only, deployed on Vercel)
```
DATABASE_URL=postgresql://user:pass@host:5432/newsanalysis
GEMINI_API_KEY=...          # only if the read API itself calls AI; usually not needed
AI_PROVIDER=gemini  (or 'claude')
```

### `.env` (Scraper — GitHub Actions secrets, not deployed on Vercel; see Section 9)
```
DATABASE_URL=postgresql://user:pass@host:5432/newsanalysis
YOUTUBE_API_KEY=...
GEMINI_API_KEY=...
CLAUDE_API_KEY=...                    # optional, for switching
AI_PROVIDER=gemini                    # or 'claude'
GEMINI_MODEL_FILTER=gemini-3.5-flash-lite   # detectPolitical — pin a dated model, not -latest
GEMINI_MODEL_ANALYSIS=gemini-3.6-flash      # analyzeContent — pin a dated model, not -latest
MAX_VIDEOS_PER_CHANNEL_PER_DAY=10     # configurable cap, see Section 6
MAX_RETRIES=3                         # transcript/analysis retry cap, see Section 6
```

### `.env.local` (Frontend)
```
NEXT_PUBLIC_API_URL=http://localhost:3001  (dev) or https://example.com (prod)
```

Actual current values for all of the above live in `.env` in the project root — never
copy real key values into this or any other markdown file.

---

## 11. Modular Components (Swappable)

| Module | Purpose | Swappable |
|--------|---------|-----------|
| `aiProvider.js` | Gemini/Claude abstraction | Yes |
| `youtube.js` | YouTube API client | Yes (use different API) |
| `transcript.js` | Shells out to `yt-dlp` (not a raw HTTP fetch — direct timedtext fetch returns empty from this network, see REVIEW_FEEDBACK.md FIX #3), then dedups rolling VTT cues | Yes (swap for Rev.ai, 3Play, etc.) |
| `db.js` | Postgres client | Yes (use MySQL, MongoDB) |
| `filterPolitical.js` | Political detection (Gemini flash-lite) | Yes (add more rules, different AI) |
| `filterDuration.js` | 25-75 min band + skip livestreams | No (simple, fixed rule) |
| `filterTitleKeywords.js` | Title-keyword allowlist (free, deterministic) | Yes (edit the keyword list per channel) |

---

## 12. Flow Diagram (Detailed)

```
┌─ Scraper Cron Fires (daily, GitHub Actions — see Section 9) ────────┐
│                                                                       │
│  1. For each channel (parallel):                                    │
│     ├─ Get tracker: last_processed_date                            │
│     ├─ Fetch videos from YouTube [date range]                      │
│     │                                                                │
│     └─ For each video (free filters first, cheapest to most costly):│
│        ├─ Duration in 25-75 min band, not a livestream? ─No─> Skip │
│        │                    ┌─Yes─┐                                 │
│        ├─ Title matches keyword allowlist? ──────────No──> Skip    │
│        │                    ┌─Yes─┐                                 │
│        ├─ Check DB: videos row already exists? ────Yes──> Skip     │
│        │                    ┌─No─┐                                  │
│        ├─ Call Gemini flash-lite: isPolitical()? ───No──> Skip     │
│        │                    ┌─Yes─┐                                 │
│        └─ Add to today's candidate list for this channel            │
│                                                                       │
│     ├─ Rank candidates, keep top MAX_VIDEOS_PER_CHANNEL_PER_DAY;    │
│     │  mark the rest analysis_status='skipped_over_cap'            │
│     │                                                                │
│     └─ For each kept video:                                        │
│        ├─ Fetch transcript via yt-dlp, dedup rolling VTT cues       │
│        │     └─ fails → transcript_status='failed', retry later    │
│        ├─ Call Gemini flagship-flash (thinkingBudget: 0):           │
│        │  analyzeContent() → 12 fields incl. bias_type,             │
│        │  misinformation_potential, prompt_version                 │
│        │     └─ fails/malformed JSON → retry once, else 'failed'    │
│        └─ Store in DB (videos, transcripts, analyses)               │
│                                                                       │
│  2. Update tracker: last_processed_date = today                     │
│                                                                       │
│  3. Separate reprocessing pass: retry any 'failed' row under        │
│     MAX_RETRIES, independent of tracker date (see Section 6)        │
│                                                                       │
└───────────────────────────────────────────────────────────────────────┘
```

---

## 13. Next Steps

1. **Set up Postgres** (Railway/Supabase) + run migrations
2. **Create `.env` files** with API keys
3. **Build `backend/` API** (Node.js + Express)
4. **Build `scraper/`** with modular steps
5. **Build `frontend/`** (React/Next.js with tabs)
6. **Local testing** (all components working)
7. **Deploy to Vercel** (frontend + backend + cron)

---

## 14. Cost Estimate

**The Gemini line below is stale — do not treat it as a real budget.** It assumed
`gemini-2.0-flash` (deprecated) at $0.01-0.015/video and ~60 videos/month total across all 3
channels. Both assumptions were tested and found wrong (REVIEW_FEEDBACK.md FIX #2/#4):

- Real filtered daily volume is several times higher than 60/month once the duration+political
  filters run for real, though `MAX_VIDEOS_PER_CHANNEL_PER_DAY` now bounds the worst case.
- The current model (`gemini-3.6-flash`) bills significant hidden "thinking" tokens by default
  — the tested analysis call spent more thinking tokens than its entire visible output.
  `flash-lite` (used for `detectPolitical`, Section 5) avoids this; `thinkingBudget: 0` on the
  analysis call should too, but that combination hasn't been cost-measured yet, only the
  default-thinking-on case has.
- No real number should replace the table below until `usageMetadata`-based cost logging
  (Section 5, deferred) is in and has run for a few real days — extrapolating from a single
  test transcript isn't reliable enough to budget against.

| Service | Cost |
|---------|------|
| Vercel (frontend + read API only, see Section 9) | Free |
| Railway/Supabase (Postgres) | ~$5-10/month |
| YouTube API | Free (limited quota) |
| GitHub Actions (scraper cron) | Free (public repo) / free tier minutes (private repo) |
| Gemini API | **Unverified — see note above. Do not budget against this until real usage is logged.** |
| Domain (optional) | ~$10/year |
| **Total** | **$5-10/month confirmed + unmeasured Gemini spend** |

---

## 15. Risk & Mitigations

| Risk | Mitigation |
|------|-----------|
| YouTube API quota exceeded | Cache videos locally, batch requests |
| Gemini API cost overruns | `MAX_VIDEOS_PER_CHANNEL_PER_DAY` cap (Section 6) bounds worst case; log real per-call `usageMetadata`/cost (Section 5, deferred) instead of trusting the stale estimate (Section 14); set a spending limit on the Gemini project as a hard backstop |
| Duplicate analyses | Check DB before fetching transcript |
| Transcript unavailable | Skip video, log error, capped retries via `transcript_retry_count` (Section 6) — don't retry forever on captions that will never exist |
| Cron fails silently | Add health check endpoint, monitoring; GitHub Actions run history + failure notifications double as basic alerting (Section 9) |
| Wrong/stale hardcoded IDs (channel IDs, deprecated model names) silently break a whole channel or inflate cost | Verify IDs via API lookup before hardcoding (this bit us once — see REVIEW_FEEDBACK.md FIX #1); pin dated model names, not `-latest` (Section 5), so a silent Google-side model swap can't retroactively change behavior |
| LLM score drift (`bias_score`, `bias_type` etc. vary run-to-run or model-to-model on identical input — tested, not hypothetical) | Publish scores as bands/labels, not false-precision decimals; keep `prompt_version` on every row so a re-scoring pass is possible later; don't claim the output is deterministic in the UI or disclaimer copy |
| Published `bias_type`/`misinformation_potential` mislabels a named news channel (legal/reputational exposure, not just a UX bug) | AI disclaimer banner is necessary but not sufficient; use the flagship model (not `-lite`) for this specific call (Section 5); consider a "flag as disputed" mechanism before broader launch |
| Naive transcript scraping breaks when YouTube changes anti-scraping behavior | Shell out to `yt-dlp` (maintained upstream) rather than hand-rolled HTTP fetch (Section 11) — offloads that maintenance burden |
| Long-running scraper job exceeds a serverless timeout | Scraper runs on GitHub Actions, not Vercel cron (Section 9) — no comparable hard timeout |
| Retry logic re-processes a video forever, or never retries a transient failure | Explicit retry pass decoupled from `last_processed_date`, capped by `*_retry_count`/`MAX_RETRIES` (Section 6) |

