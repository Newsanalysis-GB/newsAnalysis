const config = require('../../backend/lib/config');

// Handles the null/missing-duration case seen on in-progress livestreams — a video with
// no contentDetails.duration used to crash the whole run (see docs/REVIEW_FEEDBACK.md).
function parseISODuration(duration) {
  if (!duration) return null;
  const match = duration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  const [, h, m, s] = match;
  return (parseInt(h || 0, 10) * 3600) + (parseInt(m || 0, 10) * 60) + parseInt(s || 0, 10);
}

async function ytFetch(endpoint, params) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set('key', config.YOUTUBE_API_KEY);

  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`YouTube API error (${endpoint}): ${res.status} ${body}`);
  }
  return res.json();
}

async function getUploadsPlaylistId(channelYoutubeId) {
  const data = await ytFetch('channels', { part: 'contentDetails', id: channelYoutubeId });
  const item = data.items?.[0];
  if (!item) throw new Error(`Channel not found: ${channelYoutubeId}`);
  return item.contentDetails.relatedPlaylists.uploads;
}

async function listPlaylistVideoIds(uploadsPlaylistId, { maxResults = 50, pageToken } = {}) {
  const data = await ytFetch('playlistItems', {
    part: 'contentDetails',
    playlistId: uploadsPlaylistId,
    maxResults: Math.min(maxResults, 50),
    ...(pageToken ? { pageToken } : {}),
  });
  return {
    videoIds: (data.items || []).map((item) => item.contentDetails.videoId),
    nextPageToken: data.nextPageToken || null,
  };
}

async function getVideoDetails(videoIds) {
  if (videoIds.length === 0) return [];
  const data = await ytFetch('videos', {
    part: 'snippet,contentDetails,liveStreamingDetails',
    id: videoIds.join(','),
  });

  return (data.items || []).map((item) => ({
    youtubeId: item.id,
    title: item.snippet.title,
    description: item.snippet.description,
    durationSeconds: parseISODuration(item.contentDetails.duration),
    uploadDate: item.snippet.publishedAt,
    youtubeUrl: `https://www.youtube.com/watch?v=${item.id}`,
    isLive: Boolean(item.liveStreamingDetails),
  }));
}

function monthBounds(monthKey) {
  // monthKey: YYYY-MM (UTC calendar month)
  const [y, m] = monthKey.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1));
  return { start, end };
}

// Paginates the uploads playlist until `publishedAfter` is passed, `maxTotal` is reached,
// or `maxPages` is exhausted (whichever comes first).
const fs = require('fs');
const path = require('path');

function cacheDir() {
  return path.join(__dirname, '..', 'cache', 'youtube-search');
}

async function searchListVideos(channelYoutubeId, { publishedAfter, publishedBefore, videoDuration = 'long', maxPages = 20 }) {
  const cacheFile = path.join(
    cacheDir(),
    `${channelYoutubeId}_${publishedAfter.slice(0, 10)}_${publishedBefore.slice(0, 10)}_${videoDuration}.json`
  );
  try {
    const raw = fs.readFileSync(cacheFile, 'utf8');
    return JSON.parse(raw);
  } catch (_) {
    // no cache
  }

  const ids = [];
  let pageToken = null;
  for (let page = 0; page < maxPages; page++) {
    const data = await ytFetch('search', {
      part: 'id',
      channelId: channelYoutubeId,
      type: 'video',
      publishedAfter,
      publishedBefore,
      videoDuration,
      maxResults: 50,
      ...(pageToken ? { pageToken } : {}),
    });
    const items = data.items || [];
    for (const it of items) {
      if (it.id?.videoId) ids.push(it.id.videoId);
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  try {
    fs.mkdirSync(cacheDir(), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(ids));
  } catch (e) {
    console.warn('search cache write failed:', e.message);
  }
  return ids;
}

async function fetchVideos(channelYoutubeId, options = {}) {
  const maxTotal = options.maxResults ?? 50;
  const maxPages = options.maxPages ?? 30;
  const publishedAfter = options.publishedAfter ? new Date(options.publishedAfter) : null;
  const publishedBefore = options.publishedBefore ? new Date(options.publishedBefore) : null;

  const uploadsPlaylistId = await getUploadsPlaylistId(channelYoutubeId);
  const collected = [];
  let pageToken = null;

  for (let page = 0; page < maxPages && collected.length < maxTotal; page++) {
    const remaining = maxTotal - collected.length;
    const { videoIds, nextPageToken } = await listPlaylistVideoIds(uploadsPlaylistId, {
      maxResults: Math.min(50, remaining),
      pageToken,
    });
    if (videoIds.length === 0) break;

    const details = await getVideoDetails(videoIds);
    collected.push(...details);

    const oldest = details.reduce((min, v) => {
      const t = new Date(v.uploadDate).getTime();
      return t < min ? t : min;
    }, Infinity);

    if (publishedAfter && oldest < publishedAfter.getTime()) break;
    if (!nextPageToken) break;
    pageToken = nextPageToken;
  }

  if (!publishedAfter && !publishedBefore) return collected;

  return collected.filter((v) => {
    const t = new Date(v.uploadDate).getTime();
    if (publishedAfter && t < publishedAfter.getTime()) return false;
    if (publishedBefore && t >= publishedBefore.getTime()) return false;
    return true;
  });
}

async function fetchVideosByMonthSearch(channelYoutubeId, monthKey, { videoDuration = 'long', maxPages = 20 } = {}) {
  const { start, end } = monthBounds(monthKey);
  const publishedAfter = start.toISOString();
  const publishedBefore = end.toISOString();

  const ids = await searchListVideos(channelYoutubeId, {
    publishedAfter,
    publishedBefore,
    videoDuration,
    maxPages,
  });

  const details = [];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const chunk = await getVideoDetails(batch);
    details.push(...chunk);
  }

  return details.filter((v) => {
    const t = new Date(v.uploadDate).getTime();
    if (t < start.getTime() || t >= end.getTime()) return false;
    return true;
  });
}

module.exports = { fetchVideos, fetchVideosByMonthSearch, parseISODuration, monthBounds };
