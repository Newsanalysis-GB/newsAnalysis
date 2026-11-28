const { Pool } = require('pg');
const config = require('../backend/lib/config');

// Not passed as `connectionString` — pg parses that with Node's WHATWG URL parser, which
// rejects a raw (unencoded) '#' or similar reserved character in the password. Supabase's
// generated passwords can contain these, so parse into discrete fields instead.
function parseConnectionString(url) {
  const match = url.match(/^postgres(?:ql)?:\/\/([^:@]+):(.+)@([^@:/]+):(\d+)\/(.+)$/);
  if (!match) throw new Error('DATABASE_URL is not in postgresql://user:pass@host:port/db format');
  const [, user, password, host, port, database] = match;
  return { user, password, host, port: parseInt(port, 10), database };
}

const pool = new Pool({
  ...parseConnectionString(config.DATABASE_URL),
  ssl: { rejectUnauthorized: false }, // Supabase requires SSL; no local CA bundle to verify against.
});

async function getChannels() {
  const { rows } = await pool.query('SELECT * FROM channels ORDER BY channel_name');
  return rows;
}

async function getChannelByYoutubeId(channelId) {
  const { rows } = await pool.query('SELECT * FROM channels WHERE channel_id = $1', [channelId]);
  return rows[0] || null;
}

async function getLastProcessedDate(channelId) {
  const { rows } = await pool.query(
    'SELECT last_processed_date FROM channel_runs WHERE channel_id = $1',
    [channelId]
  );
  return rows[0]?.last_processed_date || null;
}

async function updateTracker(channelId, date) {
  await pool.query(
    `UPDATE channel_runs SET last_processed_date = $2, updated_at = NOW() WHERE channel_id = $1`,
    [channelId, date]
  );
}

async function findVideoByYoutubeId(youtubeId) {
  const { rows } = await pool.query('SELECT * FROM videos WHERE youtube_id = $1', [youtubeId]);
  return rows[0] || null;
}

async function insertVideo(video) {
  const { rows } = await pool.query(
    `INSERT INTO videos
       (channel_id, youtube_id, title, description, duration_seconds, upload_date, youtube_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      video.channelId,
      video.youtubeId,
      video.title,
      video.description,
      video.durationSeconds,
      video.uploadDate,
      video.youtubeUrl,
    ]
  );
  return rows[0];
}

async function updateVideoFields(videoId, fields) {
  const keys = Object.keys(fields);
  if (keys.length === 0) return;

  const setClauses = keys.map((key, i) => `${key} = $${i + 2}`);
  const values = keys.map((key) => fields[key]);

  await pool.query(
    `UPDATE videos SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $1`,
    [videoId, ...values]
  );
}

async function insertTranscript(videoId, transcriptText, source) {
  await pool.query(
    `INSERT INTO transcripts (video_id, transcript_text, source)
     VALUES ($1, $2, $3)
     ON CONFLICT (video_id) DO UPDATE SET transcript_text = EXCLUDED.transcript_text, source = EXCLUDED.source`,
    [videoId, transcriptText, source]
  );
}

async function insertAnalysis(videoId, analysis) {
  await pool.query(
    `INSERT INTO analyses
       (video_id, claims, toxicity_score, toxicity_label, bias_score, bias_type,
        manipulation_score, manipulation_indicators, manipulation_tags, separatist_angle,
        inflammatory_language, misinformation_potential, headline_misleading, framing, topics,
        notable_quotes, sentiment, summary, prompt_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     ON CONFLICT (video_id) DO UPDATE SET
       claims = EXCLUDED.claims,
       toxicity_score = EXCLUDED.toxicity_score,
       toxicity_label = EXCLUDED.toxicity_label,
       bias_score = EXCLUDED.bias_score,
       bias_type = EXCLUDED.bias_type,
       manipulation_score = EXCLUDED.manipulation_score,
       manipulation_indicators = EXCLUDED.manipulation_indicators,
       manipulation_tags = EXCLUDED.manipulation_tags,
       separatist_angle = EXCLUDED.separatist_angle,
       inflammatory_language = EXCLUDED.inflammatory_language,
       misinformation_potential = EXCLUDED.misinformation_potential,
       headline_misleading = EXCLUDED.headline_misleading,
       framing = EXCLUDED.framing,
       topics = EXCLUDED.topics,
       notable_quotes = EXCLUDED.notable_quotes,
       sentiment = EXCLUDED.sentiment,
       summary = EXCLUDED.summary,
       prompt_version = EXCLUDED.prompt_version,
       updated_at = NOW()`,
    [
      videoId,
      JSON.stringify(analysis.claims || []),
      analysis.toxicity_score,
      analysis.toxicity_label,
      analysis.bias_score,
      analysis.bias_type,
      analysis.manipulation_score,
      analysis.manipulation_indicators,
      JSON.stringify(analysis.manipulation_tags || []),
      analysis.separatist_angle,
      analysis.inflammatory_language,
      analysis.misinformation_potential,
      analysis.headline_misleading || null,
      analysis.framing || null,
      JSON.stringify(analysis.topics || []),
      JSON.stringify(analysis.notable_quotes || []),
      analysis.sentiment,
      analysis.summary,
      analysis.prompt_version,
    ]
  );
}

async function listVideosToRetry(maxRetries) {
  const { rows } = await pool.query(
    `SELECT id, youtube_id, title, analysis_status, transcript_status,
            COALESCE(analysis_retry_count, 0) AS analysis_retry_count,
            COALESCE(transcript_retry_count, 0) AS transcript_retry_count
     FROM videos
     WHERE (
       analysis_status = 'failed'
       AND COALESCE(analysis_retry_count, 0) < $1
     ) OR (
       transcript_status = 'failed'
       AND analysis_status IS DISTINCT FROM 'completed'
       AND COALESCE(transcript_retry_count, 0) < $1
     )
     ORDER BY id`,
    [maxRetries]
  );
  return rows;
}

async function listVideosNeedingV2Reanalysis() {
  const { rows } = await pool.query(
    `SELECT v.id, v.youtube_id, v.title, t.transcript_text
     FROM videos v
     JOIN transcripts t ON t.video_id = v.id
     JOIN analyses a ON a.video_id = v.id
     WHERE v.analysis_status = 'completed'
       AND t.transcript_text IS NOT NULL
       AND (a.prompt_version IS NULL OR a.prompt_version LIKE 'analysis_v1%')`
  );
  return rows;
}

async function close() {
  await pool.end();
}

module.exports = {
  getChannels,
  getChannelByYoutubeId,
  getLastProcessedDate,
  updateTracker,
  findVideoByYoutubeId,
  insertVideo,
  updateVideoFields,
  insertTranscript,
  insertAnalysis,
  listVideosToRetry,
  listVideosNeedingV2Reanalysis,
  close,
};
