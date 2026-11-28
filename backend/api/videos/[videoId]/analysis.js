const { getVideoWithAnalysis } = require('../../../services/db');

// GET /api/videos/:videoId/analysis
module.exports = async (req, res) => {
  // Public read-only endpoint, called both server-side (SSR) and directly from the
  // browser (VideoCard's inline expand) — the latter is cross-origin in prod.
  res.setHeader('Access-Control-Allow-Origin', '*');
  const videoId = parseInt(req.query.videoId, 10);
  if (!Number.isInteger(videoId)) {
    res.status(400).json({ error: 'videoId must be an integer' });
    return;
  }

  try {
    // Transcript is the only large payload — fetched only when ?transcript=1.
    const result = await getVideoWithAnalysis(videoId, {
      includeTranscript: req.query.transcript === '1',
    });
    if (!result) {
      res.status(404).json({ error: 'Video not found or not yet analyzed' });
      return;
    }
    res.status(200).json(result);
  } catch (err) {
    console.error(`GET /api/videos/${videoId}/analysis failed:`, err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
