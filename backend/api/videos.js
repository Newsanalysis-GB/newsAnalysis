const { getVideos } = require('../services/db');

// GET /api/videos?channel=republic-bharat&limit=20&skip=0
module.exports = async (req, res) => {
  // Public read-only endpoint, called both server-side (SSR) and directly from the
  // browser (VideoCard's inline expand) — the latter is cross-origin in prod.
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const { channel, limit, skip, month } = req.query;
    const result = await getVideos({
      channelSlug: channel || undefined,
      uploadMonth: month || undefined,
      limit: limit ? parseInt(limit, 10) : 20,
      skip: skip ? parseInt(skip, 10) : 0,
    });
    res.status(200).json(result);
  } catch (err) {
    console.error('GET /api/videos failed:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
