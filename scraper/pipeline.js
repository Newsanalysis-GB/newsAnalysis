const config = require('../backend/lib/config');
const db = require('./db');
const { fetchVideos, fetchVideosByMonthSearch } = require('./steps/fetchVideos');
const { passesDurationFilter, minSecondsForChannel } = require('./steps/filterDuration');
const { matchesTitleKeywords } = require('./steps/filterTitleKeywords');
const { checkDuplicate } = require('./steps/checkDuplicate');
const { filterPolitical } = require('./steps/filterPolitical');
const { fetchTranscript } = require('./steps/fetchTranscript');
const { analyzeContent } = require('./steps/analyzeContent');
const { storeResults } = require('./steps/storeResults');

function dayKey(isoDate) {
  return isoDate.slice(0, 10); // YYYY-MM-DD, UTC — matches GitHub Actions runner clock
}

// Buckets fetched videos by calendar day, dropping anything outside the target window.
// `date` (exact 'YYYY-MM-DD') targets one specific day; otherwise `days` counts back from
// today (days=1 -> today only, days=3 -> today + the previous 2 days). The cap in
// runChannelForDay is applied per bucket, so a 3-day backfill still keeps up to
// MAX_VIDEOS_PER_CHANNEL_PER_DAY *per day*, not 10 total across all 3 days.
function groupByDayWithinWindow(videos, { days = 1, date, month } = {}) {
  const targetKeys = new Set();
  let monthStart = null;
  let monthEnd = null;
  if (month) {
    const [y, m] = month.split('-').map(Number);
    monthStart = Date.UTC(y, m - 1, 1);
    monthEnd = Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1);
    const cursor = new Date(monthStart);
    while (cursor.getTime() < monthEnd) {
      targetKeys.add(dayKey(cursor.toISOString()));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  } else if (date) {
    targetKeys.add(date);
  } else {
    const today = new Date();
    for (let i = 0; i < days; i++) {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() - i);
      targetKeys.add(dayKey(d.toISOString()));
    }
  }

  const byDay = new Map();
  for (const video of videos) {
    const key = dayKey(video.uploadDate);
    if (monthStart != null) {
      const t = new Date(video.uploadDate).getTime();
      if (t < monthStart || t >= monthEnd) continue;
    }
    if (!targetKeys.has(key)) continue;
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(video);
  }
  return byDay;
}

async function insertAndProcess(channel, video, { overCap }) {
  const row = await db.insertVideo({
    channelId: channel.channel_id,
    youtubeId: video.youtubeId,
    title: video.title,
    description: video.description,
    durationSeconds: video.durationSeconds,
    uploadDate: video.uploadDate,
    youtubeUrl: video.youtubeUrl,
  });

  if (overCap) {
    await db.updateVideoFields(row.id, { is_political: true, analysis_status: 'skipped_over_cap' });
    return;
  }

  await db.updateVideoFields(row.id, { is_political: true });
  const transcript = await fetchTranscript(video.youtubeId);
  await db.updateVideoFields(row.id, { transcript_status: 'fetched' });
  const analysis = await analyzeContent(transcript.text);
  await storeResults(row.id, transcript, analysis);
}

// Runs the free filters, the political classifier, and the per-day cap for one channel's
// videos on one calendar day, then transcribes + analyzes whatever made the cut.
async function runChannelForDay(channel, dayVideos, dayLabel, log, { relaxed = false } = {}) {
  const minSeconds = minSecondsForChannel(channel.channel_name);
  let completedThisDay = 0;
  const candidates = [];
  for (const video of dayVideos) {
    if (!passesDurationFilter(video, { minSeconds })) continue;
    if (!relaxed && !matchesTitleKeywords(video.title)) continue;

    const existing = await checkDuplicate(video.youtubeId);
    if (existing) continue; // already have a row — leave retries to the reprocessing pass

    candidates.push(video);
  }

  const political = [];
  for (const video of candidates) {
    try {
      const verdict = await filterPolitical(video.title, video.description);
      if (verdict.is_political) political.push(video);
    } catch (err) {
      log(`[${dayLabel}] political-detection call failed for ${video.youtubeId}: ${err.message}`);
    }
  }

  const kept = political.slice(0, config.MAX_VIDEOS_PER_CHANNEL_PER_DAY);
  const overCap = political.slice(config.MAX_VIDEOS_PER_CHANNEL_PER_DAY);
  log(`[${dayLabel}] ${candidates.length} passed filters, ${political.length} political, keeping ${kept.length} (cap=${config.MAX_VIDEOS_PER_CHANNEL_PER_DAY}), ${overCap.length} over cap`);

  for (const video of overCap) {
    await insertAndProcess(channel, video, { overCap: true });
  }

  for (const video of kept) {
    try {
      log(`[${dayLabel}] fetching transcript for ${video.youtubeId}`);
      await insertAndProcess(channel, video, { overCap: false });
      log(`[${dayLabel}] stored analysis for ${video.youtubeId}`);
      completedThisDay++;
    } catch (err) {
      log(`[${dayLabel}] FAILED on ${video.youtubeId}: ${err.message}`);
      const existing = await db.findVideoByYoutubeId(video.youtubeId);
      if (!existing) continue;
      const isTranscriptStep = /transcript|caption/i.test(err.message);
      if (isTranscriptStep) {
        await db.updateVideoFields(existing.id, {
          transcript_status: 'failed',
          transcript_error_message: err.message,
          transcript_retry_count: 1,
        });
      } else {
        await db.updateVideoFields(existing.id, {
          analysis_status: 'failed',
          analysis_error_message: err.message,
          analysis_retry_count: 1,
        });
      }
    }
  }
  return completedThisDay;
}

// Free filters first, paid AI calls last — see docs/DESIGN.md Section 6 for the reasoning.
// `days`/`date` control the backfill window (see groupByDayWithinWindow); the nightly cron
// calls this with no options, i.e. days=1 -> just today's uploads.
async function runChannel(channel, { fetchLimit = 50, days = 1, date, month, relaxed = false } = {}) {
  const log = (...args) => console.log(`[${channel.channel_name}]`, ...args);
  const minMinutes = minSecondsForChannel(channel.channel_name) / 60;
  log(`duration band ${minMinutes}-90 min, livestream flag ignored`);

  let videos;
  if (month) {
    videos = await fetchVideosByMonthSearch(channel.channel_id, month, { maxPages: 20 });
    log(`fetched ${videos.length} upload(s) via search.list for ${month}`);
  } else {
    videos = await fetchVideos(channel.channel_id, {
      maxResults: fetchLimit,
      maxPages: Math.max(3, Math.ceil(fetchLimit / 50)),
    });
    log(`fetched ${videos.length} upload(s) after playlist pagination`);
  }
  const monthCap = month ? parseInt(process.env.SCRAPER_MONTH_MAX_PER_CHANNEL || '80', 10) : 0;

  const byDay = groupByDayWithinWindow(videos, { days, date, month });
  const dayLabels = [...byDay.keys()].sort().reverse();
  log(`${dayLabels.length} day(s) within the target window: ${dayLabels.join(', ') || '(none — nothing fetched fell in range)'}`);
  if (relaxed) log('relaxed mode: title keyword filter disabled');

  let processedInMonth = 0;
  for (const dayLabel of dayLabels) {
    if (month && monthCap && processedInMonth >= monthCap) {
      log(`month cap ${monthCap} analyses reached for ${channel.channel_name}, stopping`);
      break;
    }
    processedInMonth += await runChannelForDay(channel, byDay.get(dayLabel), dayLabel, log, { relaxed });
  }
}

module.exports = { runChannel };
