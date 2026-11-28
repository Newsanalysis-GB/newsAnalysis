require('../scraper/loadEnv')();
const http = require('http');
const { URL } = require('url');

const videosHandler = require('./api/videos');
const analysisHandler = require('./api/videos/[videoId]/analysis');
const healthHandler = require('./api/health');
const uploadMonthsHandler = require('./api/upload-months');

// Minimal local stand-in for Vercel's routing (path-based dynamic segments + query parsing)
// so `backend/api/*.js` can be exercised the same way in dev as in production.
function withHelpers(res) {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  return res;
}

const PORT = process.env.PORT || 3001;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const query = Object.fromEntries(url.searchParams);
  withHelpers(res);

  try {
    if (url.pathname === '/api/health') {
      return await healthHandler({ query }, res);
    }
    if (url.pathname === '/api/upload-months') {
      return await uploadMonthsHandler({ query }, res);
    }
    if (url.pathname === '/api/videos') {
      return await videosHandler({ query }, res);
    }
    const analysisMatch = url.pathname.match(/^\/api\/videos\/(\d+)\/analysis$/);
    if (analysisMatch) {
      return await analysisHandler({ query: { ...query, videoId: analysisMatch[1] } }, res);
    }
    res.status(404).json({ error: 'Not found' });
  } catch (err) {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`Backend dev server on http://localhost:${PORT}`);
  // Preload common reads into memory (videos, analyses, months — not transcripts).
  require('./services/db').warmCache();
});
