import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import '../styles/globals.css';
import { RouteBusyContext } from '../lib/routeBusy';

export default function App({ Component, pageProps }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const on = () => setBusy(true);
    const off = () => setBusy(false);
    router.events.on('routeChangeStart', on);
    router.events.on('routeChangeComplete', off);
    router.events.on('routeChangeError', off);
    return () => {
      router.events.off('routeChangeStart', on);
      router.events.off('routeChangeComplete', off);
      router.events.off('routeChangeError', off);
    };
  }, [router.events]);

  return (
    <>
      {busy && <div className="route-bar" role="progressbar" aria-label="Loading page" />}
      <div aria-busy={busy}>
        <RouteBusyContext.Provider value={busy}>
          <Component {...pageProps} />
        </RouteBusyContext.Provider>
      </div>
    </>
  );
}
