const db = require('../db');

// "Duplicate" means a `videos` row already exists for this youtube_id — NOT "fully
// processed." A row can exist with transcript_status/analysis_status = 'failed', which is
// a candidate for the separate retry pass (docs/DESIGN.md Section 6), not a fresh insert here.
async function checkDuplicate(youtubeId) {
  const existing = await db.findVideoByYoutubeId(youtubeId);
  return existing;
}

module.exports = { checkDuplicate };
