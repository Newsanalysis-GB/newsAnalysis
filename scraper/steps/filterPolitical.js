const aiProvider = require('../../backend/services/aiProvider');

async function filterPolitical(title, description) {
  return aiProvider.detectPolitical(title, description);
}

module.exports = { filterPolitical };
