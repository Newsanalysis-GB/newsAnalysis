export default function BriefingStrip({ videos, scope = 'This page' }) {
  if (!videos?.length) return null;

  const total = videos.length;
  let highTox = 0;
  let partisan = 0;
  let highMis = 0;
  let neutral = 0;

  for (const v of videos) {
    if (v.toxicity_label === 'high') highTox++;
    if (v.bias_type && v.bias_type !== 'neutral' && v.bias_type !== 'multi-perspective') partisan++;
    else if (v.bias_type) neutral++;
    if (v.misinformation_potential === 'high') highMis++;
  }

  const parts = [`${total} video${total === 1 ? '' : 's'}`];
  if (highTox) parts.push(`${highTox} high toxicity`);
  if (partisan) parts.push(`${partisan} partisan lean`);
  if (highMis) parts.push(`${highMis} high misinformation`);
  if (!highTox && !partisan && !highMis && neutral) parts.push(`${neutral} neutral/multi`);

  return (
    <div className="briefing-strip" role="status">
      <span className="briefing-scope">{scope}</span>
      <span className="briefing-text">{parts.join(' · ')}</span>
    </div>
  );
}
