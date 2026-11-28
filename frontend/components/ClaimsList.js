function claimText(claim) {
  if (typeof claim === 'string') return claim;
  return claim?.text || '';
}

export default function ClaimsList({ claims }) {
  const lines = (claims || []).map(claimText).filter(Boolean);
  if (lines.length === 0) return null;

  return (
    <section className="claims-block">
      <h2 className="section-title">Claims extracted by the model</h2>
      <p className="claims-note">These are claims the model heard in the video. They are not checked against a source.</p>
      <ol className="claims-list">
        {lines.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ol>
    </section>
  );
}
