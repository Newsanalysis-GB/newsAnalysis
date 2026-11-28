const { getUploadMonths } = require('../services/db');

// GET /api/upload-months?channel=republic-bharat
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const { channel } = req.query;
    const months = await getUploadMonths({ channelSlug: channel || undefined });
    res.status(200).json({ months });
  } catch (err) {
    console.error('GET /api/upload-months failed:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
