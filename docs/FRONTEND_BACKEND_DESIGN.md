> **Status:** Field and API contract. Moved to `docs/` on 2026-11-28. Current status: [`../AGENTS.md`](../AGENTS.md). The “Next steps” checklist at the bottom is stale — backend, scraper, and frontend are already built. Schema source of truth is [`../SQL_MIGRATIONS.sql`](../SQL_MIGRATIONS.sql).

# Frontend & Backend Design Summary

## Frontend Design

### Pages & Layout

**1. Home Page (`/`)**
- Header with logo, donate button
- AI Disclaimer banner (yellow warning)
- Channel tabs (Republic Bharat, Aaj Tak, Zee News)
- Video grid (responsive, 4+ per row on desktop)
- **Smaller thumbnails** with **expanded analysis visible in cards**

**2. Video Card Display (Home)**
Each card shows:
- Small video thumbnail (100px height)
- Video title
- Upload date + duration
- **Analysis badges (inline):**
  - Toxicity score (7.8 → color-coded: high/medium/low)
  - Bias type (Pro-BJP, Neutral, etc.)
  - Manipulation score
  - Sentiment (Positive/Negative/Neutral)
  - 🚩 Inflammatory Language flag (if present)
  - ⚠️ Misinformation Potential (Low/Medium/High)
- "View Analysis →" link

**3. Video Detail Page (`/video/[id]`)**
- Full video player
- Complete analysis metrics (visual bars for scores)
- Key claims (expandable list)
- Full transcript (collapsible)
- Donation CTA
- AI Disclaimer

### Color Scheme
- Primary: #d32f2f (Red)
- Toxicity High: #ffebee (light red) / #c62828 (dark red)
- Toxicity Medium: #fff3e0 (light orange) / #e65100 (dark orange)
- Toxicity Low: #e8f5e9 (light green) / #2e7d32 (dark green)
- Bias: #e3f2fd (light blue) / #1565c0 (dark blue)
- Inflammatory: #fce4ec (light pink) / #c2185b (dark pink)
- Misinformation: #e0f2f1 (light teal) / #00695c (dark teal)
- Disclaimer: #fff3cd (light yellow) / #856404 (dark brown)

---

## Backend API Design

### Endpoints

#### `GET /api/videos`
Query params:
- `channel` (e.g., "republic-bharat", "aaj-tak", "zee-news")
- `limit` (default: 20)
- `skip` (default: 0)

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

#### `GET /api/videos/:videoId/analysis`
Returns full analysis for display on detail page.

Response:
```json
{
  "video": {
    "id": 1,
    "youtube_id": "...",
    "title": "...",
    "upload_date": "2026-09-18T10:00:00Z",
    "duration_seconds": 1800,
    "youtube_url": "https://..."
  },
  "transcript": {
    "text": "..."
  },
  "analysis": {
    "toxicity_score": 7.8,
    "toxicity_label": "high",
    "bias_score": 8.2,
    "bias_type": "pro-bjp",
    "manipulation_score": 7.1,
    "manipulation_indicators": "fear-mongering, selective reporting",
    "sentiment": "negative",
    "separatist_angle": false,
    "inflammatory_language": true,
    "misinformation_potential": "high",
    "claims": ["claim 1", "claim 2", ...],
    "summary": "..."
  }
}
```

---

## Analysis Fields (Gemini Output)

All scores are **0-10** unless specified otherwise.

| Field | Type | Values | Purpose |
|-------|------|--------|---------|
| `toxicity_score` | number | 0-10 | Inflammatory/abusive language level |
| `toxicity_label` | string | "low" \| "medium" \| "high" | Categorized toxicity |
| `bias_score` | number | 0-10 | Political/ideological bias level |
| `bias_type` | string | "pro-bjp" \| "pro-congress" \| "pro-aap" \| "pro-regional-party" \| "pro-left" \| "anti-establishment" \| "neutral" \| "multi-perspective" | Primary political alignment |
| `manipulation_score` | number | 0-10 | Use of manipulative techniques |
| `manipulation_indicators` | string | Comma-separated list | Specific tactics (e.g., "fear-mongering", "appeal to anger") |
| `sentiment` | string | "positive" \| "negative" \| "neutral" | Overall tone |
| `separatist_angle` | boolean | true \| false | Promotes regional separation/secessionism |
| `inflammatory_language` | boolean | true \| false | Uses slurs, extreme language, calls for violence |
| `misinformation_potential` | string | "low" \| "medium" \| "high" | Risk of false/misleading claims |
| `claims` | array | List of strings | 3-7 key claims made in video |
| `summary` | string | 1-2 sentences | Main message and tone |

---

## Prompts

### 1. Political Detection Prompt
**File:** `backend/prompts/political_detection_prompt.txt`

Classifies video by title + description.

**Includes:** 
- Government/politics
- Elections, parties
- Religious/communal issues ✅ (Hindu-Muslim, inter-faith tensions)
- Communal conflicts, riots
- Religion-based political mobilization

**Output:**
```json
{
  "is_political": true,
  "confidence": 0.95,
  "reason": "Brief explanation"
}
```

### 2. Analysis Prompt
**File:** `backend/prompts/analysis_prompt.txt`

Analyzes full transcript for all 12 fields.

**Output:** Structured JSON with all analysis fields (see table above).

---

## Database Schema

The full schema (including these fields) now lives directly in `SQL_MIGRATIONS.sql` and
`DESIGN.md` Section 4 — this section used to list them as a delta on top of an older base
schema; that base schema has since been merged, so treat `SQL_MIGRATIONS.sql` as the source
of truth instead of duplicating field lists here. Two things worth calling out for the
frontend/backend contract specifically:

- `analysis_status` has a 4th value, `skipped_over_cap` (not just pending/completed/failed) —
  a video that cleared every filter but lost out to `MAX_VIDEOS_PER_CHANNEL_PER_DAY` that day.
  The `GET /api/videos` endpoint should still only return `analysis_status = 'completed'` rows
  either way, so this mostly matters for future admin/debug views, not the public site.
- `analyses.prompt_version` (e.g. `"analysis_v2+gemini-3.6-flash"`) records which prompt+model
  produced a given row — not currently surfaced in the API responses below, but keep it in
  mind if you ever need to filter out/re-score older rows after a prompt change.

---

## Next Steps

1. ✅ Frontend design approved
2. ✅ Backend API designed
3. ✅ Analysis prompts created
4. ✅ Database schema confirmed
5. ⏳ Build Backend API (Express.js)
6. ⏳ Build Scraper (modular pipeline)
7. ⏳ Build Frontend (React/Next.js)
8. ⏳ Local testing
9. ⏳ Deploy to Vercel

