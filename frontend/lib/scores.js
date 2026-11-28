// Map analysis fields to display classes (AA-safe on dark surface).

export function toxicityClass(label) {
  if (label === 'high') return 'tox-high';
  if (label === 'medium') return 'tox-med';
  if (label === 'low') return 'tox-low';
  return 'tox-none';
}

export function biasClass(biasType) {
  if (!biasType || biasType === 'neutral' || biasType === 'multi-perspective') return 'bias-neutral';
  return 'bias-partisan';
}

export function misinfoClass(level) {
  if (level === 'high') return 'misinfo-high';
  if (level === 'medium') return 'misinfo-med';
  if (level === 'low') return 'misinfo-low';
  return 'misinfo-none';
}

export function bandFromScore(score) {
  if (score == null || Number.isNaN(Number(score))) return null;
  const n = Number(score);
  if (n <= 3) return 'low';
  if (n <= 6) return 'medium';
  return 'high';
}

export function bandWord(label) {
  if (!label) return '—';
  const value = String(label).toLowerCase();
  if (value === 'low') return 'Low';
  if (value === 'medium') return 'Medium';
  if (value === 'high') return 'High';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const BIAS_PHRASES = {
  'pro-bjp': 'Pro-BJP',
  'pro-congress': 'Pro-Congress',
  'pro-aap': 'Pro-AAP',
  'pro-regional-party': 'Pro-regional party',
  'pro-left': 'Pro-left',
  'anti-establishment': 'Anti-establishment',
  neutral: 'Neutral',
  'multi-perspective': 'Multi-perspective',
};

export function biasPhrase(biasType) {
  if (!biasType) return '—';
  const key = String(biasType).toLowerCase();
  if (BIAS_PHRASES[key]) return BIAS_PHRASES[key];
  return key.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function hasDevanagari(text) {
  return /[\u0900-\u097F]/.test(text || '');
}

// Summary is stored as bullet lines ("• point"). Split into clean points;
// older one-paragraph summaries (no bullets) come back as a single point.
export function summaryBullets(summary) {
  if (!summary) return [];
  return String(summary)
    .split('\n')
    .map((line) => line.replace(/^\s*[•\-\*]\s*/, '').trim())
    .filter(Boolean);
}

export function relativeDate(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diff = Math.floor((now - d) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return `${diff} days ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
