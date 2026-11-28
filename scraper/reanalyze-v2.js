require('./loadEnv')();

const db = require('./db');
const { analyzeContent } = require('./steps/analyzeContent');
const { storeResults } = require('./steps/storeResults');

async function main() {
  const rows = await db.listVideosNeedingV2Reanalysis();
  if (rows.length === 0) {
    console.log('No v1 analyses to upgrade.');
    return;
  }

  console.log(`Re-analyzing ${rows.length} video(s) with analysis_v2 prompt...`);
  for (const row of rows) {
    try {
      console.log(`  video ${row.id} (${row.youtube_id}): ${row.title?.slice(0, 60)}...`);
      const analysis = await analyzeContent(row.transcript_text);
      await storeResults(
        row.id,
        { text: row.transcript_text, source: 'youtube_captions' },
        analysis
      );
      console.log(`  done.`);
    } catch (err) {
      console.error(`  FAILED video ${row.id}:`, err.message);
    }
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.close());
