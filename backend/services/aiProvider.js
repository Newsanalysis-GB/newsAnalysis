const config = require('../lib/config');

const providers = {
  gemini: require('./providers/gemini.js'),
  claude: require('./providers/claude.js'),
};

const provider = providers[config.AI_PROVIDER];
if (!provider) {
  throw new Error(`Unknown AI_PROVIDER "${config.AI_PROVIDER}"`);
}

module.exports = {
  detectPolitical: (title, description) => provider.detectPolitical(title, description),
  analyzeContent: (transcript) => provider.analyzeContent(transcript),
};
