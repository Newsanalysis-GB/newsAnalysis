// Free, deterministic pre-filter that runs BEFORE the paid Gemini political-detection call.
// Intentionally broad/generous — a false negative here permanently skips a video with no
// way to recover, while a false positive just costs one extra (cheap, flash-lite) Gemini
// call. When in doubt, add a keyword rather than relying on this list to be precise.
// Tune this list freely; it's not the political classifier, Gemini is (see filterPolitical.js).
const KEYWORDS = [
  // English — politics/government
  'bjp', 'congress', 'aap', 'modi', 'rahul gandhi', 'kejriwal', 'amit shah',
  'parliament', 'lok sabha', 'rajya sabha', 'election', 'vote', 'chief minister',
  'prime minister', 'president', 'governor', 'cabinet', 'minister', 'opposition',
  'government', 'party', 'politics', 'political', 'protest', 'strike', 'bandh',
  'supreme court', 'high court', 'cbi', 'ed raid', 'scam', 'corruption',
  // English — communal/religious politics
  'hindu', 'muslim', 'communal', 'riot', 'temple', 'mosque', 'caa', 'nrc',
  // Hindi/Hinglish (transliterated) — politics/government
  'sarkar', 'neta', 'rajniti', 'chunav', 'sansad', 'mantri', 'pradhanmantri',
  'mukhyamantri', 'vidhansabha', 'dharna', 'gathbandhan',
  // Show-format titles that may not name a party explicitly
  'bharat', 'mahabharat', 'khabar', 'breaking', 'debate', 'sangram', 'dangal', 'muqabla',
  'sawal', 'jawab', 'par', 'viram', 'special', 'live',
];

function matchesTitleKeywords(title) {
  if (!title) return false;
  const lower = title.toLowerCase();
  return KEYWORDS.some((keyword) => lower.includes(keyword));
}

module.exports = { matchesTitleKeywords, KEYWORDS };
