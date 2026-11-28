export default function BandMeter({ level }) {
  const filled = level === 'high' ? 3 : level === 'medium' ? 2 : level === 'low' ? 1 : 0;
  return (
    <div className="band-meter" aria-hidden="true">
      {[1, 2, 3].map((step) => (
        <span key={step} className={step <= filled ? 'on' : ''} />
      ))}
    </div>
  );
}
