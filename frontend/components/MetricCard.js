export default function MetricCard({ label, score, description }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{score}</div>
      <div className="score-bar"><div className="score-fill" style={{ width: `${score * 10}%` }} /></div>
      {description && <div className="metric-description">{description}</div>}
    </div>
  );
}
