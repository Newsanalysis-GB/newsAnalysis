// Length band only. A livestream flag is not a skip: Aaj Tak publishes finished
// 8–15 minute debates that YouTube still marks with liveStreamingDetails, and the
// 90-minute ceiling already drops the 3–6 hour raw livestream VODs.
const MIN_SECONDS = 20 * 60;
const MAX_SECONDS = 90 * 60;

// Aaj Tak's political shows are often under 20 minutes. Other channels stay at 20.
const MIN_SECONDS_BY_CHANNEL = {
  'Aaj Tak': 8 * 60,
};

function minSecondsForChannel(channelName) {
  return MIN_SECONDS_BY_CHANNEL[channelName] ?? MIN_SECONDS;
}

function passesDurationFilter(video, { minSeconds = MIN_SECONDS } = {}) {
  if (video.durationSeconds == null) return false;
  return video.durationSeconds >= minSeconds && video.durationSeconds <= MAX_SECONDS;
}

module.exports = { passesDurationFilter, minSecondsForChannel, MIN_SECONDS, MAX_SECONDS };
