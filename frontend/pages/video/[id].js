import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import SiteShell from '../../components/SiteShell';
import BandMeter from '../../components/BandMeter';
import ClaimsList from '../../components/ClaimsList';
import StateMessage from '../../components/StateMessage';
import { bandFromScore, bandWord, biasPhrase, summaryBullets, hasDevanagari } from '../../lib/scores';
const { slugForChannel } = require('../../lib/channels');
const { getVideoAnalysis } = require('../../lib/api');

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
}

function VerdictCell({ label, word, level, caption, children }) {
  return (
    <div className="verdict-cell">
      <div className="metric-label">{label}</div>
      <div className="verdict-word">{word}</div>
      <BandMeter level={level} />
      {caption && <p className="verdict-caption">{caption}</p>}
      {children}
    </div>
  );
}

export async function getServerSideProps({ params, query }) {
  const wantTranscript = query.transcript === '1';
  try {
    const data = await getVideoAnalysis(params.id, { transcript: wantTranscript });
    if (data?.analysis) {
      const analysis = { ...data.analysis };
      delete analysis.separatist_angle;
      data.analysis = analysis;
    }
    return { props: { data, initialTranscriptOpen: wantTranscript, missing: false, error: null } };
  } catch (err) {
    if (err.status === 404 || err.status === 400) {
      return { props: { data: null, initialTranscriptOpen: false, missing: true, error: null } };
    }
    return {
      props: {
        data: null,
        initialTranscriptOpen: false,
        missing: false,
        error: 'The catalog could not be loaded.',
      },
    };
  }
}

export default function VideoDetail({ data, initialTranscriptOpen, missing, error }) {
  const router = useRouter();
  const [transcriptOpen, setTranscriptOpen] = useState(initialTranscriptOpen);
  const [transcript, setTranscript] = useState(data?.transcript || null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptError, setTranscriptError] = useState(false);
  const transcriptRef = useRef(null);

  const toggleTranscript = async () => {
    const opening = !transcriptOpen;
    setTranscriptOpen(opening);
    if (opening && !transcript && !transcriptLoading && data?.video) {
      setTranscriptLoading(true);
      setTranscriptError(false);
      try {
        const full = await getVideoAnalysis(data.video.id, { transcript: true });
        setTranscript(full.transcript);
      } catch {
        setTranscriptError(true);
      } finally {
        setTranscriptLoading(false);
      }
    }
  };

  useEffect(() => {
    if (initialTranscriptOpen && transcriptRef.current) {
      transcriptRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [initialTranscriptOpen]);

  if (missing) {
    return (
      <SiteShell title="News Analysis" narrow>
        <StateMessage heading="This video is not in the catalog" body="It may be missing, or it does not have a completed analysis.">
          <Link href="/">All channels</Link>
        </StateMessage>
      </SiteShell>
    );
  }

  if (error || !data) {
    return (
      <SiteShell title="News Analysis" narrow>
        <StateMessage heading="Analysis service is unavailable" body={error || 'The catalog could not be loaded.'}>
          <button type="button" className="text-action" onClick={() => router.reload()}>Try again</button>
        </StateMessage>
      </SiteShell>
    );
  }

  const { video, analysis } = data;
  const slug = slugForChannel(video.channel_name);
  const quotes = Array.isArray(analysis?.notable_quotes) ? analysis.notable_quotes.filter((q) => q?.text) : [];
  const pull = quotes[0];
  const moreQuotes = quotes.slice(1);
  const points = summaryBullets(analysis?.summary);
  const manipulationLevel = analysis ? bandFromScore(analysis.manipulation_score) : null;
  const biasLevel = analysis ? bandFromScore(analysis.bias_score) : null;

  let transcriptBody = 'No transcript is stored for this video.';
  if (transcriptLoading) transcriptBody = 'Loading transcript…';
  else if (transcriptError) transcriptBody = 'Transcript could not be loaded.';
  else if (transcript?.text) transcriptBody = transcript.text;

  return (
    <SiteShell title={`${video.title} · News Analysis`} narrow>
      <Link href={`/channel/${slug}`} className="back-link">{video.channel_name}</Link>
      <h1 className="detail-title">{video.title}</h1>
      <p className="detail-meta">
        <time dateTime={video.upload_date}>{formatDate(video.upload_date)}</time>
        {' · '}
        {formatDuration(video.duration_seconds)}
        {' · '}
        {video.channel_name}
      </p>
      <a href={video.youtube_url} className="youtube-link" target="_blank" rel="noreferrer">
        Watch on YouTube
      </a>

      <div className="video-section">
        <div className="video-player">
          <iframe
            src={`https://www.youtube.com/embed/${video.youtube_id}`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      </div>

      {!analysis && (
        <StateMessage
          heading="No completed analysis for this video"
          body="The player is available. Labels for this video are not."
        />
      )}

      {analysis && (
        <>
          {analysis.prompt_version && (
            <p className="prompt-version">Model run: {analysis.prompt_version}</p>
          )}
          <div className="verdict-row">
            <VerdictCell
              label="Toxicity"
              word={bandWord(analysis.toxicity_label)}
              level={analysis.toxicity_label}
              caption="Inflammatory or abusive language."
            />
            <VerdictCell
              label="Bias"
              word={biasPhrase(analysis.bias_type)}
              level={biasLevel}
              caption={<>Intensity: {bandWord(biasLevel)}. <Link href="/about">How scoring works</Link></>}
            />
            <VerdictCell
              label="Manipulation"
              word={bandWord(manipulationLevel)}
              level={manipulationLevel}
              caption={analysis.manipulation_indicators}
            >
              {analysis.manipulation_tags?.length > 0 && (
                <div className="topic-chips">
                  {analysis.manipulation_tags.map((tag) => (
                    <span key={tag} className="topic-chip">{String(tag).replace(/_/g, ' ')}</span>
                  ))}
                </div>
              )}
            </VerdictCell>
            <VerdictCell
              label="Misinformation"
              word={bandWord(analysis.misinformation_potential)}
              level={analysis.misinformation_potential}
              caption="Whole-video risk. Not a fact-check of each claim."
            />
          </div>

          {points.length > 0 && (
            <section>
              <h2 className="section-title">Summary</h2>
              <ul className="summary-points">
                {points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          )}

          {pull && (
            <blockquote className={`pull-quote${hasDevanagari(pull.text) ? ' is-devanagari' : ''}`}>
              “{pull.text}”
              {pull.context && <cite>{pull.context}</cite>}
            </blockquote>
          )}

          <ClaimsList claims={analysis.claims} />

          {moreQuotes.length > 0 && (
            <section>
              <h2 className="section-title">Lines</h2>
              <div className="lines-list">
                {moreQuotes.map((q) => (
                  <blockquote key={q.text} className="notable-quote">
                    “{q.text}”
                    {q.context && <cite>{q.context}</cite>}
                  </blockquote>
                ))}
              </div>
            </section>
          )}

          <section className="analysis-extras">
            {analysis.headline_misleading && (
              <div className="extras-row">
                <div className="metric-label">Title risk</div>
                <p>{bandWord(analysis.headline_misleading)}</p>
              </div>
            )}
            {analysis.sentiment && (
              <div className="extras-row">
                <div className="metric-label">Sentiment</div>
                <span className="topic-chip">{bandWord(analysis.sentiment)}</span>
              </div>
            )}
            {analysis.topics?.length > 0 && (
              <div className="extras-row">
                <div className="metric-label">Topics</div>
                <div className="topic-chips">
                  {analysis.topics.map((topic) => (
                    <span key={topic} className="topic-chip">{topic}</span>
                  ))}
                </div>
              </div>
            )}
            {analysis.framing && (
              <div className="extras-row">
                <div className="metric-label">Framing</div>
                <p className="extras-text">{analysis.framing}</p>
              </div>
            )}
            {analysis.inflammatory_language && (
              <p className="flag-stamp">Model flagged: inflammatory language.</p>
            )}
          </section>
        </>
      )}

      <div className="transcript-section" ref={transcriptRef}>
        <button
          type="button"
          className="transcript-toggle"
          aria-expanded={transcriptOpen}
          aria-controls="transcript-panel"
          onClick={toggleTranscript}
        >
          Full transcript
        </button>
        {transcriptOpen && (
          <div id="transcript-panel" className="transcript-content active" role="region" aria-label="Full transcript">
            {transcriptBody}
          </div>
        )}
      </div>
    </SiteShell>
  );
}
