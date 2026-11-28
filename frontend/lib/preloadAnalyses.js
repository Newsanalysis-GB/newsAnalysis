const { getVideoAnalysis } = require('./api');
const { formatDateLabel } = require('./dateGroups');

// GET /api/videos returns videos newest-first, so videos[0]'s date is always the most
// recent batch. Fetching those analyses here (server-side, during SSR) means the "View
// Analysis" click on the newest cards is instant — no extra client round trip — while
// older dates still lazy-load on click, so a 20-card page load doesn't fire 20 analysis
// requests up front.
async function preloadLatestDateAnalyses(videosNewestFirst) {
  if (videosNewestFirst.length === 0) return {};

  const latestLabel = formatDateLabel(videosNewestFirst[0].upload_date);
  const latestVideos = videosNewestFirst.filter((v) => formatDateLabel(v.upload_date) === latestLabel);

  const entries = await Promise.all(
    latestVideos.map(async (v) => {
      try {
        const data = await getVideoAnalysis(v.id);
        return [v.id, data.analysis];
      } catch (err) {
        return [v.id, null]; // falls back to VideoCard's normal fetch-on-click
      }
    })
  );

  return Object.fromEntries(entries.filter(([, analysis]) => analysis));
}

module.exports = { preloadLatestDateAnalyses };
