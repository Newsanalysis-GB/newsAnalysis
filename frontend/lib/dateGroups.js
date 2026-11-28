function formatDateLabel(isoString) {
  return new Date(isoString).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
}

// Buckets videos (expected newest-first, matching GET /api/videos) into per-day groups,
// keyed by the same label shown as the heading — so the heading and the grouping can never
// disagree with each other.
function groupVideosByDate(videos) {
  const groups = [];
  const byLabel = new Map();
  for (const video of videos) {
    const label = formatDateLabel(video.upload_date);
    let group = byLabel.get(label);
    if (!group) {
      group = { label, videos: [] };
      byLabel.set(label, group);
      groups.push(group);
    }
    group.videos.push(video);
  }
  return groups;
}

module.exports = { formatDateLabel, groupVideosByDate };
