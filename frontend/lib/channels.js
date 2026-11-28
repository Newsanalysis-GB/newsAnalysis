// Hardcoded — matches the 3 channels seeded in the DB (docs/DESIGN.md Section 8). No public
// /api/channels endpoint exists yet since the channel list rarely changes.
const CHANNELS = [
  { name: 'Republic Bharat', slug: 'republic-bharat' },
  { name: 'Aaj Tak', slug: 'aaj-tak' },
  { name: 'Zee News', slug: 'zee-news' },
];

function slugForChannel(name) {
  const match = CHANNELS.find((c) => c.name === name);
  if (match) return match.slug;
  return String(name || '').toLowerCase().trim().replace(/\s+/g, '-');
}

module.exports = { CHANNELS, slugForChannel };
