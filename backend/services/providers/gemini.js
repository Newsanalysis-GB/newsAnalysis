const fs = require('fs');
const path = require('path');
const config = require('../../lib/config');

const PROMPTS_DIR = path.join(__dirname, '..', '..', 'prompts');
const POLITICAL_PROMPT = fs.readFileSync(
  path.join(PROMPTS_DIR, 'political_detection_prompt.txt'),
  'utf8'
);
const ANALYSIS_PROMPT = fs.readFileSync(
  path.join(PROMPTS_DIR, 'analysis_prompt.txt'),
  'utf8'
);

const BIAS_TYPES = new Set([
  'pro-BJP',
  'pro-Congress',
  'pro-AAP',
  'pro-regional-party',
  'pro-left',
  'anti-establishment',
  'neutral',
  'multi-perspective',
]);
const TOXICITY_LABELS = new Set(['low', 'medium', 'high']);
const SENTIMENTS = new Set(['positive', 'negative', 'neutral']);
const MISINFO_LEVELS = new Set(['low', 'medium', 'high']);
const HEADLINE_LEVELS = new Set(['low', 'medium', 'high']);
const CLAIM_KINDS = new Set(['factual', 'opinion', 'prediction', 'rhetoric']);
const CHECKABILITY = new Set(['high', 'medium', 'low']);
const CLAIM_ASSESSMENTS = new Set([
  'unverified',
  'consistent_with_common_knowledge',
  'potentially_misleading',
  'clearly_opinion',
]);
const CONFIDENCE = new Set(['low', 'medium', 'high']);
const MANIPULATION_TAGS = new Set([
  'fear-mongering',
  'appeal-to-anger',
  'selective-reporting',
  'false-urgency',
  'whataboutism',
  'strawman',
  'emotional-language',
  'us-vs-them',
  'conspiracy-framing',
  'loaded-language',
]);

function stripJsonFences(text) {
  return text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/, '')
    .replace(/```\s*$/, '')
    .trim();
}

async function callGemini(model, promptText, { thinkingBudget } = {}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.GEMINI_API_KEY}`;
  const generationConfig = {};
  if (thinkingBudget !== undefined) {
    generationConfig.thinkingConfig = { thinkingBudget };
  }

  const body = {
    contents: [{ parts: [{ text: promptText }] }],
    ...(Object.keys(generationConfig).length ? { generationConfig } : {}),
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${model}): ${res.status} ${errText}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error(`Gemini API returned no text (${model}): ${JSON.stringify(data)}`);
  }

  return { text, usage: data.usageMetadata || null };
}

function parseJsonResponse(text) {
  return JSON.parse(stripJsonFences(text));
}

async function detectPolitical(title, description) {
  const prompt = `${POLITICAL_PROMPT}${title || ''}\n${description || ''}`;
  const { text, usage } = await callGemini(config.GEMINI_MODEL_FILTER, prompt);

  let parsed;
  try {
    parsed = parseJsonResponse(text);
  } catch {
    // Political detection is a cheap, high-volume call — one retry is enough; a
    // persistently malformed response just means "treat as not political" upstream.
    const retry = await callGemini(config.GEMINI_MODEL_FILTER, prompt);
    parsed = parseJsonResponse(retry.text);
  }

  if (typeof parsed.is_political !== 'boolean') {
    throw new Error(`detectPolitical: malformed response: ${JSON.stringify(parsed)}`);
  }

  return {
    is_political: parsed.is_political,
    confidence: parsed.confidence,
    reason: parsed.reason,
    _usage: usage,
  };
}

async function analyzeContent(transcript) {
  const prompt = `${ANALYSIS_PROMPT}${transcript}`;

  let text;
  let usage;
  let parsed;
  let lastError;

  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await callGemini(config.GEMINI_MODEL_ANALYSIS, prompt, { thinkingBudget: 0 });
    text = result.text;
    usage = result.usage;
    try {
      parsed = parseJsonResponse(text);
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (lastError) {
    throw new Error(`analyzeContent: malformed JSON after retry: ${lastError.message}`);
  }

  const required = [
    'toxicity_score',
    'toxicity_label',
    'bias_score',
    'bias_type',
    'manipulation_score',
    'manipulation_indicators',
    'sentiment',
    'separatist_angle',
    'inflammatory_language',
    'misinformation_potential',
    'claims',
    'summary',
  ];
  for (const field of required) {
    if (!(field in parsed)) {
      throw new Error(`analyzeContent: missing field "${field}" in response`);
    }
  }
  if (!TOXICITY_LABELS.has(parsed.toxicity_label)) {
    throw new Error(`analyzeContent: invalid toxicity_label "${parsed.toxicity_label}"`);
  }
  if (!BIAS_TYPES.has(parsed.bias_type)) {
    throw new Error(`analyzeContent: invalid bias_type "${parsed.bias_type}"`);
  }
  if (!SENTIMENTS.has(parsed.sentiment)) {
    throw new Error(`analyzeContent: invalid sentiment "${parsed.sentiment}"`);
  }
  if (!MISINFO_LEVELS.has(parsed.misinformation_potential)) {
    throw new Error(
      `analyzeContent: invalid misinformation_potential "${parsed.misinformation_potential}"`
    );
  }

  validateV2Fields(parsed);

  return { ...parsed, _usage: usage };
}

function validateV2Fields(parsed) {
  const v2Required = [
    'manipulation_tags',
    'headline_misleading',
    'framing',
    'topics',
    'notable_quotes',
  ];
  for (const field of v2Required) {
    if (!(field in parsed)) {
      throw new Error(`analyzeContent: missing field "${field}" in response`);
    }
  }
  if (!HEADLINE_LEVELS.has(parsed.headline_misleading)) {
    throw new Error(`analyzeContent: invalid headline_misleading "${parsed.headline_misleading}"`);
  }
  if (!Array.isArray(parsed.topics) || parsed.topics.length < 1) {
    throw new Error('analyzeContent: topics must be a non-empty array');
  }
  if (!Array.isArray(parsed.manipulation_tags)) {
    throw new Error('analyzeContent: manipulation_tags must be an array');
  }
  for (const tag of parsed.manipulation_tags) {
    if (!MANIPULATION_TAGS.has(tag)) {
      throw new Error(`analyzeContent: invalid manipulation_tag "${tag}"`);
    }
  }
  if (!Array.isArray(parsed.notable_quotes)) {
    throw new Error('analyzeContent: notable_quotes must be an array');
  }
  for (const q of parsed.notable_quotes) {
    if (typeof q?.text !== 'string' || !q.text.trim()) {
      throw new Error('analyzeContent: notable_quotes entries need non-empty text');
    }
  }
  if (typeof parsed.framing !== 'string' || !parsed.framing.trim()) {
    throw new Error('analyzeContent: framing must be a non-empty string');
  }
  if (!Array.isArray(parsed.claims) || parsed.claims.length < 1) {
    throw new Error('analyzeContent: claims must be a non-empty array');
  }
  for (const [i, claim] of parsed.claims.entries()) {
    if (typeof claim === 'string') {
      throw new Error(`analyzeContent: claim ${i} must be an object, not a string`);
    }
    for (const key of ['text', 'kind', 'checkability', 'assessment', 'confidence', 'note']) {
      if (!(key in claim)) {
        throw new Error(`analyzeContent: claim ${i} missing "${key}"`);
      }
    }
    if (!claim.text.trim()) {
      throw new Error(`analyzeContent: claim ${i} has empty text`);
    }
    if (!CLAIM_KINDS.has(claim.kind)) {
      throw new Error(`analyzeContent: claim ${i} invalid kind "${claim.kind}"`);
    }
    if (!CHECKABILITY.has(claim.checkability)) {
      throw new Error(`analyzeContent: claim ${i} invalid checkability "${claim.checkability}"`);
    }
    if (!CLAIM_ASSESSMENTS.has(claim.assessment)) {
      throw new Error(`analyzeContent: claim ${i} invalid assessment "${claim.assessment}"`);
    }
    if (!CONFIDENCE.has(claim.confidence)) {
      throw new Error(`analyzeContent: claim ${i} invalid confidence "${claim.confidence}"`);
    }
  }
}

module.exports = { detectPolitical, analyzeContent };
