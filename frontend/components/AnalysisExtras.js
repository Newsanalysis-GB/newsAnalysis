function formatLabel(value) {
  if (!value) return '';
  return String(value).replace(/_/g, ' ');
}

export default function AnalysisExtras({ analysis }) {
  if (!analysis) return null;

  const hasTopics = analysis.topics?.length > 0;
  const hasTags = analysis.manipulation_tags?.length > 0;
  const hasQuotes = analysis.notable_quotes?.length > 0;
  const hasFraming = analysis.framing || analysis.headline_misleading;

  if (!hasTopics && !hasTags && !hasQuotes && !hasFraming) return null;

  return (
    <div className="analysis-extras">
      {hasTopics && (
        <div className="extras-row">
          <div className="metric-label">Topics</div>
          <div className="topic-chips">
            {analysis.topics.map((t) => (
              <span key={t} className="topic-chip">
                {t}
              </span>
            ))}
          </div>
        </div>
      )}

      {analysis.framing && (
        <div className="extras-row">
          <div className="metric-label">Narrative framing</div>
          <p className="extras-text">{analysis.framing}</p>
        </div>
      )}

      {analysis.headline_misleading && (
        <div className="extras-row">
          <div className="metric-label">Title / sensationalism risk</div>
          <span className={`headline-badge headline-${analysis.headline_misleading}`}>
            {formatLabel(analysis.headline_misleading)}
          </span>
        </div>
      )}

      {hasTags && (
        <div className="extras-row">
          <div className="metric-label">Manipulation patterns</div>
          <div className="topic-chips">
            {analysis.manipulation_tags.map((tag) => (
              <span key={tag} className="topic-chip manipulation-tag">
                {formatLabel(tag)}
              </span>
            ))}
          </div>
        </div>
      )}

      {hasQuotes && (
        <div className="extras-row">
          <div className="metric-label">Notable lines</div>
          {analysis.notable_quotes.map((q, i) => (
            <blockquote key={i} className="notable-quote">
              &ldquo;{q.text}&rdquo;
              {q.context && <cite> — {q.context}</cite>}
            </blockquote>
          ))}
        </div>
      )}
    </div>
  );
}
