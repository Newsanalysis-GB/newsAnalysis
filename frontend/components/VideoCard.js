import Link from 'next/link';
import { useState } from 'react';
import { toxicityClass, biasClass, misinfoClass, bandWord, biasPhrase, relativeDate, summaryBullets, hasDevanagari } from '../lib/scores';

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function VideoCard({ video, showChannel = false }) {
  const [playing, setPlaying] = useState(false);
  const summaryLine = summaryBullets(video.summary)[0] || '';
  const thumbUrl = `https://img.youtube.com/vi/${video.youtube_id}/hqdefault.jpg`;

  return (
    <article className="video-card">
      {playing ? (
        <div className="video-thumb playing">
          <iframe
            width="100%"
            height="100%"
            src={`https://www.youtube.com/embed/${video.youtube_id}?autoplay=1`}
            title={video.title}
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : (
        <button type="button" className="video-thumb" onClick={() => setPlaying(true)}>
          <img src={thumbUrl} alt="" loading="lazy" decoding="async" />
          <span className="play-badge" aria-hidden="true">▶</span>
          <span className="duration-badge">{formatDuration(video.duration_seconds)}</span>
        </button>
      )}

      <div className="video-info">
        {showChannel && video.channel_name && <div className="channel-name">{video.channel_name}</div>}
        <Link href={`/video/${video.id}`} className="video-title">
          {video.title}
        </Link>
        <div className="video-meta">
          <time dateTime={video.upload_date}>{relativeDate(video.upload_date)}</time>
        </div>
        {summaryLine && (
          <p className={`card-summary${hasDevanagari(summaryLine) ? ' is-devanagari' : ''}`}>{summaryLine}</p>
        )}
        <div className="badge-row">
          <span className={`pill ${toxicityClass(video.toxicity_label)}`}>
            Toxicity · {bandWord(video.toxicity_label)}
          </span>
          <span className={`pill ${biasClass(video.bias_type)}`}>{biasPhrase(video.bias_type)}</span>
          <span className={`pill ${misinfoClass(video.misinformation_potential)}`}>
            Misinfo · {bandWord(video.misinformation_potential)}
          </span>
        </div>
      </div>
    </article>
  );
}
