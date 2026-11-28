// Reads config from process.env. Assumes something upstream (scraper/loadEnv.js today,
// a future backend entry point later) has already populated process.env from .env —
// this module doesn't load the file itself, so it works the same whether it's required
// from the scraper or from a future backend/server.js.

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

module.exports = {
  get DATABASE_URL() {
    return required('DATABASE_URL');
  },
  get YOUTUBE_API_KEY() {
    return required('YOUTUBE_API_KEY');
  },
  get GEMINI_API_KEY() {
    return required('GEMINI_API_KEY');
  },
  AI_PROVIDER: process.env.AI_PROVIDER || 'gemini',
  // Pin dated model names, not -latest aliases — see docs/DESIGN.md Section 5.
  GEMINI_MODEL_FILTER: process.env.GEMINI_MODEL_FILTER || 'gemini-3.5-flash-lite',
  GEMINI_MODEL_ANALYSIS: process.env.GEMINI_MODEL_ANALYSIS || 'gemini-3.6-flash',
  MAX_VIDEOS_PER_CHANNEL_PER_DAY: parseInt(process.env.MAX_VIDEOS_PER_CHANNEL_PER_DAY || '10', 10),
  MAX_RETRIES: parseInt(process.env.MAX_RETRIES || '3', 10),
};
