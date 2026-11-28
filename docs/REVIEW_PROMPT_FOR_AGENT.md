> **Status:** Historical review brief. Moved to `docs/` on 2026-11-28. Do not implement from this file. It still describes Vercel cron, the old filter order, and a cost estimate that `REVIEW_FEEDBACK.md` rejected. Current status: [`../AGENTS.md`](../AGENTS.md).

# Project Review Prompt for Agent

## Context

You are reviewing a **News Analysis Website** project. The project is designed to:
- Scrape videos from Indian news channels (Republic Bharat, Aaj Tak, Zee News)
- Filter political content (30-60 min duration band; see REVIEW_FEEDBACK.md for why this
  band, not just a floor)
- Download transcripts
- Analyze using AI (Gemini Flash) for toxicity, bias, manipulation, misinformation, etc.
- Publish results on a public website (tabs by channel, analysis visible without leaving site)

**Status:** Design phase complete. Ready for implementation review.

---

## Project Structure

```
/Users/gauravbaranwal/Desktop/personal/newsAnalysis/
├── DESIGN.md                              # Original architectural design
├── FRONTEND_BACKEND_DESIGN.md             # Updated design with all fields
├── SQL_MIGRATIONS.sql                     # Database schema (already run in Supabase)
├── .env                                   # FILLED with: DATABASE_URL, YOUTUBE_API_KEY, GEMINI_API_KEY
├── .env.example                           # Template for reference
├── .gitignore                             # Configured (node_modules, .env, etc.)
│
├── frontend/                              # React/Next.js
│   ├── mockup_home.html                   # Homepage mockup (smaller thumbnails + analysis visible)
│   ├── mockup_video_detail.html           # Video detail page mockup
│   └── package.json                       # (TO BE CREATED)
│
├── backend/                               # Node.js Express API
│   ├── server.js                          # (TO BE CREATED)
│   ├── package.json                       # (TO BE CREATED)
│   ├── api/
│   │   ├── videos.js                      # GET /api/videos, GET /api/videos/:id/analysis
│   │   └── health.js                      # GET /api/health
│   ├── services/
│   │   ├── db.js                          # PostgreSQL connection
│   │   ├── aiProvider.js                  # Gemini/Claude abstraction (factory pattern)
│   │   ├── providers/
│   │   │   ├── gemini.js                  # Gemini-specific implementation
│   │   │   └── claude.js                  # Claude-specific (swappable)
│   │   ├── youtube.js                     # YouTube API wrapper
│   │   ├── transcript.js                  # Transcript fetching
│   │   └── analysis.js                    # Analysis logic
│   ├── lib/
│   │   └── config.js                      # Load env vars
│   └── prompts/
│       ├── political_detection_prompt.txt # Classifies if video is political (includes religious/communal)
│       └── analysis_prompt.txt            # Full analysis prompt (12 fields, JSON output)
│
└── scraper/                               # Daily cron job
    ├── index.js                           # Entry point
    ├── pipeline.js                        # Orchestrates steps
    ├── steps/
    │   ├── fetchVideos.js                 # YouTube API call
    │   ├── filterPolitical.js             # Gemini call
    │   ├── filterDuration.js              # Simple duration check
    │   ├── checkDuplicate.js              # DB lookup
    │   ├── fetchTranscript.js             # YouTube captions
    │   ├── analyzeContent.js              # Gemini analysis
    │   └── storeResults.js                # DB insert
    ├── db.js                              # Tracker table queries
    └── package.json                       # (TO BE CREATED)
```

---

## Environment Variables

**Location:** `/Users/gauravbaranwal/Desktop/personal/newsAnalysis/.env`

**Current values:** see `.env` in this directory (DATABASE_URL, YOUTUBE_API_KEY,
GEMINI_API_KEY, AI_PROVIDER, NODE_ENV are all filled in there). Do not copy actual
secret values into this or any other markdown file.

**Never commit .env file** (in .gitignore)

---

## Database Schema

**Location:** Supabase (PostgreSQL)  
**Migrations:** Already run (SQL_MIGRATIONS.sql)

**Tables:**
1. `channels` — 3 Indian news channels
2. `channel_runs` — Tracker (last_processed_date per channel)
3. `videos` — Video metadata + status tracking
4. `transcripts` — Full transcript text
5. `analyses` — AI analysis results

**Key status fields on `videos`:**
- `transcript_status` (pending → fetched → failed)
- `analysis_status` (pending → completed → failed)
- `is_political` (NULL → TRUE → FALSE)

---

## Frontend Design

**Framework:** React/Next.js  
**Hosting:** Vercel  
**Mockups:** See `mockup_home.html`, `mockup_video_detail.html`

**Pages:**
1. **Home (`/`)** — Channel tabs + video grid
   - Smaller thumbnails (100px height)
   - All analysis visible in cards (not hidden)
   - AI Disclaimer banner
   - 8 analysis badges per card: toxicity, bias, manipulation, sentiment, inflammatory, misinformation

2. **Video Detail (`/video/[id]`)** — Full analysis
   - Video player
   - Toxicity/Bias/Manipulation bars
   - Key claims list
   - Collapsible transcript
   - Donation CTA

**Analysis Fields Displayed (Home + Detail):**
- Toxicity score (7.8) + label (high/medium/low)
- Bias type (pro-BJP, neutral, etc.)
- Manipulation score (7.1)
- Sentiment (positive/negative/neutral)
- 🚩 Inflammatory Language (true/false)
- ⚠️ Misinformation Potential (low/medium/high)
- Separatist Angle (true/false)
- Claims (expandable list)

---

## Backend API

**Framework:** Express.js  
**Hosting:** Vercel (serverless functions)

**Endpoints:**

1. `GET /api/videos?channel=republic-bharat&limit=20&skip=0`
   - Returns: List of videos with basic analysis
   - Status: Must return videos where `analysis_status = 'completed'`

2. `GET /api/videos/:videoId/analysis`
   - Returns: Full video + transcript + analysis
   - Used by detail page

3. `GET /api/health`
   - Returns: {status: "ok"}

---

## AI Provider Abstraction

**Goal:** Swap Gemini ↔ Claude without code changes

**Files:**
- `backend/services/aiProvider.js` — Factory pattern
- `backend/services/providers/gemini.js` — Gemini implementation
- `backend/services/providers/claude.js` — Claude implementation (stub)

**Usage:**
```javascript
const aiProvider = require('./aiProvider.js');
const isPolitical = await aiProvider.detectPolitical(title, desc);
const analysis = await aiProvider.analyzeContent(transcript);
```

**Switching:** Change `AI_PROVIDER=claude` in .env, no code changes.

---

## Scraper Pipeline (Daily Cron)

**Frequency:** Daily at 2 AM UTC (Vercel cron)  
**Parallelism:** Channels run in parallel (Promise.all)

**Flow per channel:**
```
1. Get last_processed_date from tracker
2. Fetch videos from YouTube (date range)
3. For each video:
   a. Check DB: already analyzed? → SKIP if yes
   b. Call Gemini: is_political? → SKIP if no
   c. Check: duration >= 20 mins? → SKIP if no
   d. Fetch transcript (YouTube captions)
   e. Call Gemini: analyze (12 fields)
   f. Store: video + transcript + analysis
4. Update tracker: last_processed_date = today
```

**Steps (modular, in `scraper/steps/`):**
- `fetchVideos.js` — YouTube API
- `filterPolitical.js` — Gemini classification
- `filterDuration.js` — Duration check (simple)
- `checkDuplicate.js` — DB lookup
- `fetchTranscript.js` — YouTube captions
- `analyzeContent.js` — Gemini analysis (full 12 fields)
- `storeResults.js` — DB insert

---

## Analysis Prompts

### 1. Political Detection
**File:** `backend/prompts/political_detection_prompt.txt`

**Input:** Video title + description  
**Output:** `{is_political: bool, confidence: 0-1, reason: string}`

**Includes:**
- Government/politics
- Elections, parties, legislation
- **Religious/communal issues** ✅ (Hindu-Muslim, inter-faith tensions)
- Communal conflicts, riots
- Religion-based political mobilization

### 2. Full Analysis
**File:** `backend/prompts/analysis_prompt.txt`

**Input:** Video transcript  
**Output:** Structured JSON with 12 fields

**Fields:**
1. `toxicity_score` (0-10)
2. `toxicity_label` (low/medium/high)
3. `bias_score` (0-10)
4. `bias_type` (pro-bjp, pro-congress, pro-aap, pro-regional-party, pro-left, anti-establishment, neutral, multi-perspective)
5. `manipulation_score` (0-10)
6. `manipulation_indicators` (fear-mongering, appeal to anger, etc.)
7. `sentiment` (positive/negative/neutral)
8. `separatist_angle` (true/false)
9. `inflammatory_language` (true/false)
10. `misinformation_potential` (low/medium/high)
11. `claims` (array of 3-7 claims)
12. `summary` (1-2 sentence summary)

---

## Cost Estimate

| Service | Cost |
|---------|------|
| Vercel (frontend + API + cron) | Free |
| Supabase (Postgres) | ~$5-10/month |
| YouTube API | Free (limited quota) |
| Gemini API (~0.01-0.015/video × 60/month) | ~$60-90/month |
| Domain (optional) | ~$10/year |
| **Total** | **~$75-110/month** |

---

## Channels & Channel IDs

```
1. Republic Bharat: UC7wXt18f2iA3EDXeqAVuKng
2. Aaj Tak: UCt4t-jeY85JegMlZ-E5UWtA
3. Zee News: UCIvaYmXn910QMdemBG3v1pQ
```
(Corrected 2026-09-20 — the original IDs listed here were wrong; see REVIEW_FEEDBACK.md
"FIX #1" for how that was found and verified.)

---

## Deployment Strategy

### Development
```bash
cd frontend && npm run dev     # http://localhost:3000
cd backend && npm run dev      # http://localhost:3001
cd scraper && node index.js    # Run once for testing
```

### Production
1. Push to GitHub
2. Vercel auto-deploys
3. Cron fires daily at 2 AM UTC

---

## Known Decisions & Tradeoffs

| Decision | Why | Tradeoff |
|----------|-----|----------|
| **Gemini Flash** for AI | Cheapest option (~$0.01-0.015/video) | Less sophisticated than Opus |
| **Simple Pipeline (Approach B)** | Fast to build, channels parallel | Hard to retry individual steps |
| **Monorepo** | Simpler CI/CD, shared .env | All deployments coupled |
| **Smaller thumbnails + inline analysis** | Users see scores without click-through | Card might look crowded |
| **12 analysis fields** | Comprehensive but lean | Overwhelming for some users |
| **Supabase/Railway** | Easiest setup | Vendor lock-in |

---

## Implementation Notes

1. **Provider abstraction matters** — Abstract Gemini calls early so switching is easy
2. **Prompt consistency is critical** — Tests should verify Gemini returns valid JSON
3. **Error handling** — One bad video shouldn't fail entire scrape; log and continue
4. **Rate limiting** — YouTube API quota is limited; batch requests carefully
5. **Transcript fallback** — Some videos may have no captions; handle gracefully
6. **Status tracking** — transcript_status & analysis_status help debug failures

---

## Review Questions for Agent

Please review and provide feedback on:

1. **Architecture & Modularity**
   - Is the pipeline modular enough for independent step execution?
   - Should we use a job queue (Bull/Redis) instead of simple pipeline?
   - Any issues with the AI provider abstraction?

2. **Frontend Design**
   - Do you think smaller thumbnails + inline analysis is better than detail page click-through?
   - Any UX concerns with 8 analysis badges per card?
   - Responsive design adequate?

3. **Analysis Fields**
   - Are 12 fields too many or too few?
   - Is the scoring guidance clear enough for consistent Gemini output?
   - Any missing fields that should be added?

4. **Prompts & AI**
   - Is the political detection prompt clear enough to catch religious/communal angles?
   - Will Gemini consistently return valid JSON per the analysis prompt?
   - Any potential prompt injection risks?

5. **Database & Scaling**
   - Is the schema normalized enough?
   - Any N+1 query issues in the API?
   - Indexes adequate for the queries?

6. **Cost & Sustainability**
   - Is $75-110/month sustainable for this project?
   - Any cost optimizations missed?
   - Should we cap daily scrapes or set spending limits?

7. **Implementation Feasibility**
   - Can this be built in 2-3 days?
   - Any major gotchas or blockers foreseen?
   - Anything missing that would be critical before launch?

8. **Deployment & DevOps**
   - Vercel cron + Railway DB + GitHub — good fit?
   - Any security concerns with .env handling?
   - Monitoring/alerting needed before launch?

---

## What's NOT Included (Out of Scope)

- User authentication (public read-only)
- Admin panel (manual channel management)
- Real-time updates (daily batch only)
- Advanced filtering/search
- Video comments analysis
- Multi-language support
- Export/download features

---

## Next Steps (After Review)

1. **Review feedback incorporated** → Updated design
2. **Implementation** → Build backend, scraper, frontend (parallel)
3. **Local testing** → All components working end-to-end
4. **Deploy to Vercel** → Push to GitHub, auto-deploy
5. **Go live** → Domain setup, monitoring

---

**Prompt ends here. Agent should review the above comprehensively and provide constructive roasting/feedback before implementation begins.**
