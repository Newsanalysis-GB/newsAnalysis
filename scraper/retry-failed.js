require('./loadEnv')();

const config = require('../backend/lib/config');
const db = require('./db');
const { fetchTranscript } = require('./steps/fetchTranscript');
const { analyzeContent } = require('./steps/analyzeContent');
const { storeResults } = require('./steps/storeResults');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isQuota(err) {
  return /429|RESOURCE_EXHAUSTED|quota/i.test(err.message);
}

function isTransient(err) {
  return isQuota(err) || /503|UNAVAILABLE|high demand/i.test(err.message);
}

async function withBackoff(label, fn) {
  let delay = 8000;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isTransient(err) || attempt === 4) throw err;
      console.log(`  ${label} attempt ${attempt} hit a temporary Gemini error, waiting ${delay / 1000}s`);
      await sleep(delay);
      delay = Math.min(delay * 2, 60000);
    }
  }
}

async function main() {
  const rows = await db.listVideosToRetry(config.MAX_RETRIES);
  console.log(`Retrying ${rows.length} videos (max retries ${config.MAX_RETRIES})`);

  let completed = 0;
  let failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const label = `[${i + 1}/${rows.length}] ${row.youtube_id}`;
    console.log(`${label} ${row.title}`);
    try {
      const transcript = await fetchTranscript(row.youtube_id);
      await db.insertTranscript(row.id, transcript.text, transcript.source);
      await db.updateVideoFields(row.id, {
        transcript_status: 'fetched',
        transcript_error_message: null,
      });

      const analysis = await withBackoff(label, () => analyzeContent(transcript.text));
      await storeResults(row.id, transcript, analysis);
      await db.updateVideoFields(row.id, { analysis_error_message: null });
      completed++;
      console.log(`${label} stored`);
      await sleep(2000);
    } catch (err) {
      failed++;
      const transcriptStep = /transcript|caption|yt-dlp/i.test(err.message);
      if (transcriptStep) {
        await db.updateVideoFields(row.id, {
          transcript_status: 'failed',
          transcript_error_message: err.message.slice(0, 2000),
          transcript_retry_count: row.transcript_retry_count + 1,
        });
      } else {
        await db.updateVideoFields(row.id, {
          analysis_status: 'failed',
          analysis_error_message: err.message.slice(0, 2000),
          analysis_retry_count: row.analysis_retry_count + 1,
        });
      }
      console.log(`${label} FAILED ${err.message.slice(0, 180)}`);
      if (isQuota(err)) {
        console.log('Quota reached. Stopping so the remaining rows can be retried after the limit resets.');
        break;
      }
    }
  }

  console.log(`Done. completed=${completed} failed=${failed} remaining_unattempted=${rows.length - completed - failed}`);
}

main()
  .catch((err) => {
    console.error('Retry run failed:', err);
    process.exitCode = 1;
  })
  .finally(() => db.close());
