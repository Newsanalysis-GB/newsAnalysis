const db = require('../db');

async function storeResults(videoId, transcript, analysis) {
  await db.insertTranscript(videoId, transcript.text, transcript.source);
  await db.insertAnalysis(videoId, analysis);
  await db.updateVideoFields(videoId, { analysis_status: 'completed' });
}

module.exports = { storeResults };
