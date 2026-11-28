const API_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchJson(path) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, { cache: 'no-store' });
  } catch (err) {
    const error = new Error(err.message);
    error.status = 0;
    throw error;
  }
  if (!res.ok) {
    const error = new Error(`Request to ${path} failed: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

function getVideos({ channel, limit = 20, skip = 0, month } = {}) {
  const params = new URLSearchParams({ limit, skip });
  if (channel) params.set('channel', channel);
  if (month) params.set('month', month);
  return fetchJson(`/api/videos?${params}`);
}

function getUploadMonths({ channel } = {}) {
  const params = new URLSearchParams();
  if (channel) params.set('channel', channel);
  const q = params.toString();
  return fetchJson(`/api/upload-months${q ? `?${q}` : ''}`);
}

function getVideoAnalysis(videoId, { transcript = false } = {}) {
  return fetchJson(`/api/videos/${videoId}/analysis${transcript ? '?transcript=1' : ''}`);
}

module.exports = { getVideos, getVideoAnalysis, getUploadMonths };
