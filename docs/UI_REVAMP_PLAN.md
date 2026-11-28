# UI Revamp Plan — News Analysis (Dark Editorial)

**Status:** v3 — incorporates [design review](50a3d296-e88e-41cd-b160-e116d9da365a) + editorial brief. As of 2026-11-28, phase 1a visuals are partly in the pages (briefing strip, lead story, scan strip, serif summary). Filters, SQL sort, phase 1b detail layout, and `/about` are not. See [`../AGENTS.md`](../AGENTS.md).  
**Goal:** Replace the dated light UI with a modern, credible analysis product. Users should immediately understand: **what was analyzed**, **how biased/toxic it is**, **what claims were made**, and **how to browse by month/channel**.

---

## Editorial layer (what actually changes the feel)

These additions make the site feel like a **briefing**, not a dashboard. All are client-computed from data we already load.

### 1. Briefing strip (Phase 1a)

One line above the grid, computed **from the videos on the current page** (honest label: “This page”):

> “8 videos · 2 high toxicity · 5 partisan lean · 1 high misinformation”

No backend change; updates when month/filter changes.

### 2. Lead story (Phase 1a)

**Newest video** spans two columns: larger thumbnail, one-line **AI summary** (serif), three mini score bars. Rest of grid stays dense. This replaces “twenty equal cards” with newspaper hierarchy.

### 3. Analysis voice on cards (Phase 1a)

Under the YouTube title, show **one line of model output** in **serif italic** (summary or sharpest claim). Users browse **findings**, not only channel headlines.

### 4. Scan strip (Phase 1a)

**4px left edge** on each card: three stacked color ticks (toxicity, misinformation, bias) + existing text pills. Color **never alone** — pills remain.

### 5. Editorial typography (Phase 1a)

- **Inter** — UI
- **Fraunces or Newsreader** (`next/font`) — wordmark, date headings, pull quotes, card summary line
- Canvas: **warm near-black** `#14120E` (not pure `#121212`)

### 6. Motion with a job (Phase 1a–2)

- Score bars **fill once** on first view (~400ms)
- Thumbnail **subtle zoom** on hover
- Filter change: first 6 cards **stagger** 80ms
- **Skeletons** while loading; `prefers-reduced-motion` → static

### 7. Verdict banner (Phase 1b)

Detail page: **full-width player** → **three large meters** (toxicity, bias, manipulation) → summary → **pull quote** (serif) → **numbered claims** with real buttons. Flags as **small stamps**.

### 8. Filters that show their work (Phase 2)

- Dropdown options show **counts** (“High · 4”) — from **current page** or small aggregate API later
- Active filters as **removable chips** under the bar

### 9. Shareable verdict (Phase 2)

Detail: **“Copy link”** + one-line plain-text verdict (title, bias type, toxicity band).

### 10. Channel tabs (Phase 3)

Monogram + name; optional “N new since yesterday” when we have run metadata (defer).

---

## Explicitly excluded

Neon, glass blur, party red/blue mapping, fake precision (“87.4%”), autoplay sound, scrolling ticker.

---

---

## 1. Principles

- **Dark-first:** Near-black canvas; thumbnails and score colors read as “signal.”
- **Hierarchy:** Header → filter bar → video grid → detail.
- **Honesty:** AI scores are **bands and labels**, not truth; methodology is **Phase 1** trust infrastructure.
- **Performance:** No heavy chart lib; CSS bars + native HTML; `next/font` for Inter.

---

## 2. Design tokens (contrast-checked)

| Token | Value | Role | Notes |
|-------|-------|------|-------|
| `bg` | `#121212` | Page | |
| `bg-elev` | `#1a1a1a` | Header / sticky | |
| `surface` | `#262626` | Cards | |
| `surface-hover` | `#2e2e2e` | Hover | |
| `text` | `#EEEFE9` | Primary | AA on `surface` |
| `text-muted` | `#A6A6A1` | Secondary | |
| `accent` | `#D1BD91` | CTA, active | |
| `border` | `#393938` | Hairlines | |
| `toxicity-low` | `#66bb6a` | Fill / chip bg | **Not** `#2e7d32` on dark (fails AA) |
| `toxicity-med` | `#ffb74d` | Fill | |
| `toxicity-high` | `#e57373` | Fill | |
| `bias-neutral` | `#9e9e9e` | neutral / multi-perspective | |
| `bias-partisan` | `#b39ddb` | All other `bias_type` (single hue; **no** left/right mapping for Indian parties) | |
| `focus-ring` | `#D1BD91` | `:focus-visible` | |
| `radius` | `12px` | | |

**Rule:** Pills always show **text label + score**; never color alone.

**Type:** Inter via `next/font/google`. Hero 28/34, Section 20/26, Card title 16/22, Body 14/20, Meta 12/16.

---

## 3. Global layout

- **Sticky header:** Logo | channel tabs | Donate (ghost). Mobile: tabs become horizontal scroll row.
- **Filter bar (sticky on channel pages):**
  - **Upload month** (existing)
  - **Sort:** Newest / Oldest / Highest toxicity *(drop “highest bias”; optional later: highest manipulation)*
  - **Bias type:** All + **8 enum values** (pro-BJP, pro-Congress, pro-AAP, pro-regional-party, pro-left, anti-establishment, neutral, multi-perspective) — hardcoded in `lib/` (no new endpoint)
  - **Toxicity:** All / Low / Medium / High
  - **Misinformation:** All / Low / Medium / High
- **Mobile:** All filters collapse into **“Filters”** disclosure below `md`.

**URL-driven state:** Every filter in query string (`month`, `sort`, `bias_type`, `toxicity_label`, `misinformation_potential`); any change resets `page=0`.

---

## 4. Data prerequisite — Phase 1a (unblocks badges + sort)

**Backend `GET /api/videos`:** join `analyses` and select `toxicity_score`, `toxicity_label`, `bias_score`, `bias_type`, `manipulation_score`, `misinformation_potential` (same rows as `analysis_status='completed'`).

**Effects:**
- Card **badge row** can be **always visible** without per-card expand.
- **SQL sort** by toxicity (and pagination stays correct).
- **Remove `preloadLatestDateAnalyses`** N+1 workaround.
- New query params: `bias_type`, `toxicity_label`, `misinformation_potential`, `sort=toxicity_desc|newest|oldest`.

**Sort UX rule:** Date sorts → **grouped by day** headings; score sorts → **flat grid** (no date headers).

**Fix latent bug:** “Oldest first” currently sorts only the current page client-side — move **all sort to SQL**.

---

## 5. Video card

- **`<img loading="lazy" decoding="async" alt="">`** for thumbnails (not CSS background) + duration badge.
- Title 2 lines, **relative date** (“2 days ago” + absolute on hover).
- **Serif italic summary line** (one line from `analysis.summary` or first claim).
- **Scan strip:** left 4px edge, three stacked ticks (toxicity / misinformation / bias) using AA-safe fills.
- **Badge row (from list API):** Toxicity pill, Bias pill, Misinformation pill.
- **Expand analysis** (optional secondary panel): score bars, framing, topics, top 2 claims, link to detail.

---

## 6. Video detail

- **Verdict banner:** full-width player, then **three large meters** in a row (toxicity, bias, manipulation), then summary.
- **Pull quote:** sharpest `notable_quotes[0]` in serif.
- **Numbered claims** list with real `<button>` toggles (not buried accordion).
- **Flags:** inflammatory + separatist as small stamps.
- **Sidebar (desktop):** sentiment, manipulation tags, extra quotes, transcript disclosure.
- **Transcript:** accessible disclosure (button, not `div onClick`).
- **States:** `data.analysis == null` → designed empty panel; missing transcript → message.

---

## 7. States (explicit)

| State | Behavior |
|-------|----------|
| **Loading (route/filter change)** | Thin top progress bar on `router.events` + disable controls / `aria-busy` |
| **Error (SSR API fail)** | Try/catch in `getServerSideProps` → friendly “service unavailable, retry” |
| **Empty channel / month / filter combo** | `EmptyState` + **Clear filters** (reset query) |
| **No analysis yet** | Detail page panel “Analysis pending” |
| **No transcript** | “Transcript unavailable” |

---

## 8. Accessibility (requirements)

- Chips/toggles: `button` + `aria-pressed` or radiogroup.
- Accordions: button + `aria-expanded` / `aria-controls`.
- Thumbnail play: `<button>`, not `div role="button"`.
- Skip-to-content link; `:focus-visible` ring; `prefers-reduced-motion` disables zoom; emoji `aria-hidden` when decorative.

---

## 9. Methodology stub (Phase 1)

- `/about` or footer link: 3 short paragraphs — what scores mean, AI + prompt version, not fact-check. **Not Phase 4.**

---

## 10. Phases (solo-dev order)

| Phase | Contents |
|-------|----------|
| **1a** | Backend join + filter params; tokens + **warm canvas** + serif; header; **briefing strip**; **lead story**; grid + **scan strip** + serif card line + badges; skeletons; methodology stub |
| **1b** | Detail **verdict banner**, meters, pull quote, **numbered claims**, stamps, accessible transcript |
| **2** | Filter dropdowns with **counts** + **removable chips**; SQL sort; progress bar; error/empty matrix; **copy verdict** |
| **3** | Mobile QA; stagger motion; channel tab identity; optional compare (strictly last) |

**Deferred:** `/compare`, `VideoHero`, topic-as-filter API, animations beyond subtle transitions.

---

## 11. Deferred / rejected

- **“Highest bias” sort** — unclear semantics; use toxicity (or manipulation later).
- **Indian parties on red/blue spectrum** — avoided; single partisan hue + neutral gray.
- **Compare dashboard** — v2 after data volume.

---

## 12. Open questions

1. Default sort: **Newest** (recommended).
2. Home: keep **first channel only** for now; “All channels” later.
3. Topic chips: **display only** until a `topic` filter exists.
