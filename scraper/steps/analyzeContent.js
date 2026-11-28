const aiProvider = require('../../backend/services/aiProvider');
const config = require('../../backend/lib/config');

async function analyzeContent(transcript) {
  const result = await aiProvider.analyzeContent(transcript);
  return {
    ...result,
    prompt_version: `analysis_v2+${config.GEMINI_MODEL_ANALYSIS}`,
  };
}

module.exports = { analyzeContent };
