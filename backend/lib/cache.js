// Tiny in-process TTL cache. Data volume is small (hundreds of videos at most,
// analysis rows only — transcripts are never cached), so unbounded Map is fine.
// The scraper writes from another process and cannot clear this map.
// Two hours is long enough to keep repeat page loads off Postgres, and short
// enough that a finished scrape shows up without restarting the API.
const DEFAULT_TTL_MS = 2 * 60 * 60 * 1000;

const store = new Map();

function get(key) {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt < Date.now()) {
    store.delete(key);
    return undefined;
  }
  return entry.value;
}

function set(key, value, ttlMs = DEFAULT_TTL_MS) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function clear() {
  store.clear();
}

function stats() {
  return { entries: store.size };
}

module.exports = { get, set, clear, stats };
