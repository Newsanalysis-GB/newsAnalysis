require('./loadEnv')();

const db = require('./db');
const { runChannel } = require('./pipeline');

// Entry point for both manual testing and the GitHub Actions daily cron (Section 9).
//   node index.js                        -> all channels, today's uploads only (the nightly cron)
//   node index.js --days=3               -> all channels, backfill the last 3 calendar days
//                                            (still capped at MAX_VIDEOS_PER_CHANNEL_PER_DAY *per day*)
//   node index.js --date=2026-09-18       -> all channels, that one specific day only
//   node index.js --channel="Aaj Tak"     -> match by name (case-insensitive substring), for testing one channel
//   node index.js --limit=10              -> cap playlist scan depth per channel
//   node index.js --month=2026-09         -> paginate playlist until that UTC month is covered
//   node index.js --relaxed               -> skip title-keyword filter (Gemini political still runs)
async function main() {
  const args = process.argv.slice(2);
  const channelArg = args.find((a) => a.startsWith('--channel='))?.split('=')[1];
  const limitArg = args.find((a) => a.startsWith('--limit='))?.split('=')[1];
  const daysArg = args.find((a) => a.startsWith('--days='))?.split('=')[1];
  const dateArg = args.find((a) => a.startsWith('--date='))?.split('=')[1];
  const monthArg = args.find((a) => a.startsWith('--month='))?.split('=')[1];
  const relaxed = args.includes('--relaxed');
  const fetchLimit = limitArg ? parseInt(limitArg, 10) : 50;
  const days = monthArg ? 0 : daysArg ? parseInt(daysArg, 10) : 1;

  const channels = await db.getChannels();
  const targets = channelArg
    ? channels.filter((c) => c.channel_name.toLowerCase().includes(channelArg.toLowerCase()))
    : channels; // default: every channel, for the daily cron run

  if (targets.length === 0) {
    console.error(`No channel matched "${channelArg}". Known channels:`, channels.map((c) => c.channel_name));
    process.exitCode = 1;
    return;
  }

  for (const channel of targets) {
    await runChannel(channel, { fetchLimit, days, date: dateArg, month: monthArg, relaxed });
  }
}

main()
  .catch((err) => {
    console.error('Scraper run failed:', err);
    process.exitCode = 1;
  })
  .finally(() => db.close());
