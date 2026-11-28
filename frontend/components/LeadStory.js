import Link from 'next/link';
import BandMeter from './BandMeter';
import { bandFromScore, bandWord, biasPhrase, relativeDate, summaryBullets, hasDevanagari } from '../lib/scores';

function Signal({ label, word, level }) {
  return (
    <div className="lead-meter">
      <span className="lead-meter-label">{label}</span>
      <span className="lead-meter-value">{word}</span>
      <BandMeter level={level} />
    </div>
  );
}

export default function LeadStory({ video }) {
  if (!video) return null;
  const points = summaryBullets(video.summary);
  const summaryText = points.join(' ');
  const manipulationLevel = bandFromScore(video.manipulation_score);

  return (
    <Link href={`/video/${video.id}`} className="lead-story">
      <div className="lead-media">
        <img
          src={`https://img.youtube.com/vi/${video.youtube_id}/maxresdefault.jpg`}
          alt=""
          onError={(e) => {
            e.currentTarget.src = `https://img.youtube.com/vi/${video.youtube_id}/hqdefault.jpg`;
          }}
        />
      </div>
      <div className="lead-body">
        {video.channel_name && <div className="channel-name">{video.channel_name}</div>}
        <h2 className="lead-title">{video.title}</h2>
        <div className="lead-meta">
          <time dateTime={video.upload_date}>{relativeDate(video.upload_date)}</time>
        </div>
        {points.length > 1 && (
          <ul className={`lead-summary${hasDevanagari(summaryText) ? ' is-devanagari' : ''}`}>
            {points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {points.length === 1 && (
          <p className={`card-summary${hasDevanagari(points[0]) ? ' is-devanagari' : ''}`}>{points[0]}</p>
        )}
        <div className="lead-meters">
          <Signal label="Toxicity" word={bandWord(video.toxicity_label)} level={video.toxicity_label} />
          <Signal label="Bias" word={biasPhrase(video.bias_type)} level={bandFromScore(video.bias_score)} />
          <Signal label="Misinformation" word={bandWord(video.misinformation_potential)} level={video.misinformation_potential} />
          <Signal label="Manipulation" word={bandWord(manipulationLevel)} level={manipulationLevel} />
        </div>
      </div>
    </Link>
  );
}
