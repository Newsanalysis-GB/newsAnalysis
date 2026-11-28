const { Pool } = require('pg');
const config = require('../lib/config');
const cache = require('../lib/cache');

// Same parsing approach as scraper/db.js — pg's `connectionString` option uses Node's
// WHATWG URL parser, which rejects an unencoded '#' in the Supabase-generated password.
function parseConnectionString(url) {
  const match = url.match(/^postgres(?:ql)?:\/\/([^:@]+):(.+)@([^@:/]+):(\d+)\/(.+)$/);
  if (!match) throw new Error('DATABASE_URL is not in postgresql://user:pass@host:port/db format');
  const [, user, password, host, port, database] = match;
  return { user, password, host, port: parseInt(port, 10), database };
}

const pool = new Pool({
  ...parseConnectionString(config.DATABASE_URL),
  ssl: { rejectUnauthorized: false },
});
// Supabase pooler may drop idle connections; swallow so the dev server does not crash.
pool.on('error', (err) => {
  console.error('Postgres pool error:', err.message);
});

function slugify(channelName) {
  return channelName.toLowerCase().trim().replace(/\s+/g, '-');
}

function parseUploadMonth(monthKey) {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return null;
  const [y, m] = monthKey.split('-').map(Number);
  if (m < 1 || m > 12) return null;
  const start = `${monthKey}-01`;
  const endMonth = m === 12 ? 1 : m + 1;
  const endYear = m === 12 ? y + 1 : y;
  const end = `${endYear}-${String(endMonth).padStart(2, '0')}-01`;
  return { start, end };
}

async function getVideos({ channelSlug, uploadMonth, limit = 20, skip = 0 } = {}) {
  const cacheKey = `videos:v2:${channelSlug || ''}:${uploadMonth || ''}:${limit}:${skip}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const conditions = [`v.analysis_status = 'completed'`];
  const params = [];

  if (channelSlug) {
    const { rows: channels } = await pool.query('SELECT channel_id, channel_name FROM channels');
    const match = channels.find((c) => slugify(c.channel_name) === channelSlug);
    if (!match) return { videos: [], total: 0 };
    params.push(match.channel_id);
    conditions.push(`v.channel_id = $${params.length}`);
  }

  const monthRange = parseUploadMonth(uploadMonth);
  if (monthRange) {
    params.push(monthRange.start, monthRange.end);
    conditions.push(`v.upload_date >= $${params.length - 1}::date AND v.upload_date < $${params.length}::date`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const countResult = await pool.query(`SELECT COUNT(*) FROM videos v ${whereClause}`, params);
  const total = parseInt(countResult.rows[0].count, 10);

  params.push(limit, skip);
  const { rows } = await pool.query(
    `SELECT v.id, v.youtube_id, v.title, v.upload_date, v.duration_seconds, v.youtube_url,
            v.is_political, v.analysis_status, c.channel_name,
            a.toxicity_score, a.toxicity_label, a.bias_score, a.bias_type,
            a.manipulation_score, a.misinformation_potential, a.summary
     FROM videos v
     JOIN channels c ON c.channel_id = v.channel_id
     LEFT JOIN analyses a ON a.video_id = v.id
     ${whereClause}
     ORDER BY v.upload_date DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  // Analysis fields come back as flat columns on each video row (components read
  // video.summary, video.toxicity_label, etc. directly).
  const result = { videos: rows, total };
  cache.set(cacheKey, result);
  return result;
}

async function getVideoWithAnalysis(videoId, { includeTranscript = false } = {}) {
  // Video + analysis are cached; transcripts are the only large payloads, so they
  // are only fetched when explicitly requested and never sit in memory.
  const cacheKey = `video-analysis:v2:${videoId}`;
  let cached = cache.get(cacheKey);

  if (!cached) {
    const { rows: videoRows } = await pool.query(
      `SELECT v.id, v.youtube_id, v.title, v.upload_date, v.duration_seconds, v.youtube_url,
              v.is_political, v.analysis_status, c.channel_name
       FROM videos v
       JOIN channels c ON c.channel_id = v.channel_id
       WHERE v.id = $1 AND v.analysis_status = 'completed'`,
      [videoId]
    );
    const video = videoRows[0];
    if (!video) return null;

    const { rows: analysisRows } = await pool.query(
      `SELECT claims, toxicity_score, toxicity_label, bias_score, bias_type, manipulation_score,
              manipulation_indicators, manipulation_tags, separatist_angle, inflammatory_language,
              misinformation_potential, headline_misleading, framing, topics, notable_quotes,
              sentiment, summary, prompt_version
       FROM analyses WHERE video_id = $1`,
      [videoId]
    );

    cached = { video, analysis: analysisRows[0] || null };
    cache.set(cacheKey, cached);
  }

  let transcript = null;
  if (includeTranscript) {
    const { rows: transcriptRows } = await pool.query(
      'SELECT transcript_text FROM transcripts WHERE video_id = $1',
      [videoId]
    );
    transcript = transcriptRows[0] ? { text: transcriptRows[0].transcript_text } : null;
  }

  return {
    video: cached.video,
    transcript,
    analysis: cached.analysis,
  };
}

async function getUploadMonths({ channelSlug } = {}) {
  const cacheKey = `months:${channelSlug || ''}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const params = [];
  let channelClause = '';
  if (channelSlug) {
    const { rows: channels } = await pool.query('SELECT channel_id, channel_name FROM channels');
    const match = channels.find((c) => slugify(c.channel_name) === channelSlug);
    if (!match) return [];
    params.push(match.channel_id);
    channelClause = `AND v.channel_id = $1`;
  }
  const { rows } = await pool.query(
    `SELECT to_char(date_trunc('month', v.upload_date AT TIME ZONE 'UTC'), 'YYYY-MM') AS month,
            COUNT(*)::int AS count
     FROM videos v
     WHERE v.analysis_status = 'completed' ${channelClause}
     GROUP BY 1
     ORDER BY 1 DESC`,
    params
  );
  cache.set(cacheKey, rows);
  return rows;
}

// Preload the common reads at startup so the first visitor never hits Postgres.
// Everything except transcripts is tiny (analysis rows only).
async function warmCache() {
  try {
    const { rows: channels } = await pool.query('SELECT channel_name FROM channels');
    // Keys must match what the frontend actually requests (limit 20, page 0).
    await getVideos({ limit: 20, skip: 0 });
    await getUploadMonths();
    for (const c of channels) {
      const slug = slugify(c.channel_name);
      await getVideos({ channelSlug: slug, limit: 20, skip: 0 });
      await getUploadMonths({ channelSlug: slug });
    }
    console.log(`Cache warmed (${cache.stats().entries} entries)`);
  } catch (err) {
    console.error('Cache warmup failed (non-fatal):', err.message);
  }
}

module.exports = { getVideos, getVideoWithAnalysis, getUploadMonths, slugify, warmCache };
