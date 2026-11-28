import Link from 'next/link';
const { CHANNELS } = require('../lib/channels');

export default function ChannelTabs({ activeSlug, query = {} }) {
  const q = {};
  if (query.month) q.month = query.month;
  const qs = Object.keys(q).length ? `?${new URLSearchParams(q)}` : '';

  return (
    <nav className="tabs" aria-label="Channels">
      <Link href={`/${qs}`} className={`tab${activeSlug ? '' : ' active'}`}>
        All
      </Link>
      {CHANNELS.map((c) => (
        <Link
          key={c.slug}
          href={`/channel/${c.slug}${qs}`}
          className={`tab${c.slug === activeSlug ? ' active' : ''}`}
        >
          {c.name}
        </Link>
      ))}
    </nav>
  );
}
