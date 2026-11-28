import Link from 'next/link';
import Head from 'next/head';
import { useRouteBusy } from '../lib/routeBusy';

export default function SiteShell({ title, narrow = false, children }) {
  const busy = useRouteBusy();

  return (
    <>
      <Head>
        <title>{title}</title>
      </Head>
      <a href="#main" className="skip-link">Skip to content</a>
      <header>
        <Link href="/" className="logo">News Analysis</Link>
      </header>
      <main className={`container${narrow ? ' narrow' : ''}`} id="main" aria-busy={busy}>
        <p className="masthead">AI labels for long political videos from Republic Bharat, Aaj Tak, and Zee News.</p>
        <div className="disclaimer">
          These are model labels, not a fact-check and not a legal finding. They can be wrong.{' '}
          <Link href="/about">How scoring works</Link>
        </div>
        {children}
      </main>
      <footer className="site-footer">
        <Link href="/about">How scoring works</Link>
        <p>Completed analyses only. Transcripts are auto-generated captions.</p>
      </footer>
    </>
  );
}
