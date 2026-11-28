# Running locally

Project context for agents: [`AGENTS.md`](AGENTS.md). Architecture: [`docs/DESIGN.md`](docs/DESIGN.md).

Two terminals, in order. `.env` / `.env.local` already have working values — no setup needed.

## Terminal 1 — backend read API (port 3001)
```bash
cd backend
npm run dev
```
Should print `Backend dev server on http://localhost:3001`.

## Terminal 2 — frontend (port 3000)
```bash
cd frontend
npm run dev
```
Open http://localhost:3000.

## Re-running the scraper against a channel (optional)
```bash
cd scraper
node index.js --channel="Republic Bharat" --limit=50
# node index.js            -> runs all 3 channels (what the daily cron does)
# node index.js --channel="Aaj Tak" --limit=50
# node index.js --channel="Zee News" --limit=50
# node index.js --month=2026-09 --relaxed   -> paginate playlist for that month, skip title keywords
```
