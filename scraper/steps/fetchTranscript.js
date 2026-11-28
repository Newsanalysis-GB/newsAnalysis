// Shells out to yt-dlp rather than a raw HTTP fetch — a direct fetch of the signed
// timedtext baseUrl returned HTTP 200 with an empty body from this environment (likely
// anti-scraping on non-residential IPs). yt-dlp survives by impersonating an internal
// YouTube client and absorbs the maintenance burden of YouTube's anti-bot changes.
// See docs/REVIEW_FEEDBACK.md FIX #3.
const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const os = require('os');
const path = require('path');

const execFileAsync = promisify(execFile);

// Only needed behind TLS-intercepting corporate proxies (confirmed present in the original
// dev sandbox this was built in — Zscaler). Never enable this by default in a real
// deployment; it disables certificate verification. Opt in explicitly via env var if your
// network needs it.
const SKIP_CERT_CHECK = process.env.YTDLP_NO_CHECK_CERTIFICATES === 'true';

// YouTube's auto-generated captions are "rolling" cues: each cue re-sends part of the
// previous line plus new words, with per-word <c> timing tags. Naive concatenation
// duplicates most of the transcript. Taking only the last non-empty line of each cue block
// and then dropping consecutive exact duplicates removes the overlap.
function dedupVtt(vttContent) {
  const blocks = vttContent.split(/\r?\n\r?\n/);
  const lines = [];

  for (const block of blocks) {
    const blockLines = block
      .split(/\r?\n/)
      .filter((line) => line && !line.includes('-->') && line !== 'WEBVTT');

    if (blockLines.length === 0) continue;

    const lastLine = blockLines[blockLines.length - 1]
      .replace(/<[^>]+>/g, '') // strip <c>, <00:00:00.320>, etc.
      .trim();

    if (lastLine) lines.push(lastLine);
  }

  const deduped = [];
  for (const line of lines) {
    if (line !== deduped[deduped.length - 1]) {
      deduped.push(line);
    }
  }

  return deduped.join(' ').replace(/\s+/g, ' ').trim();
}

async function fetchTranscript(youtubeId, { lang = 'hi' } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-transcript-'));
  const outputTemplate = path.join(tmpDir, '%(id)s');
  const url = `https://www.youtube.com/watch?v=${youtubeId}`;

  const args = [
    '--write-auto-sub',
    '--sub-lang', lang,
    '--skip-download',
    '--sub-format', 'vtt',
    '-o', outputTemplate,
  ];
  if (SKIP_CERT_CHECK) args.push('--no-check-certificates');
  args.push(url);

  try {
    await execFileAsync('yt-dlp', args, { timeout: 60_000 });

    const vttFile = fs
      .readdirSync(tmpDir)
      .find((name) => name.endsWith('.vtt'));

    if (!vttFile) {
      throw new Error(`No captions found for video ${youtubeId} (lang=${lang})`);
    }

    const raw = fs.readFileSync(path.join(tmpDir, vttFile), 'utf8');
    const text = dedupVtt(raw);

    if (!text) {
      throw new Error(`Captions found but transcript was empty after dedup: ${youtubeId}`);
    }

    return { text, source: `youtube_auto_captions_${lang}` };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = { fetchTranscript, dedupVtt };
