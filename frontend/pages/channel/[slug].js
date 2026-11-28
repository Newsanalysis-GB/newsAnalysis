import Link from 'next/link';
import { useRouter } from 'next/router';
import SiteShell from '../../components/SiteShell';
import ChannelTabs from '../../components/ChannelTabs';
import MonthFilter, { formatMonthLabel } from '../../components/MonthFilter';
import BriefingStrip from '../../components/BriefingStrip';
import LeadStory from '../../components/LeadStory';
import VideoCard from '../../components/VideoCard';
import StateMessage from '../../components/StateMessage';
import Pager from '../../components/Pager';
const { CHANNELS } = require('../../lib/channels');
const { getVideos, getUploadMonths } = require('../../lib/api');
const { groupVideosByDate } = require('../../lib/dateGroups');

const PAGE_SIZE = 20;

export async function getServerSideProps({ params, query }) {
  const channel = CHANNELS.find((c) => c.slug === params.slug);
  if (!channel) return { notFound: true };

  const page = Math.max(0, parseInt(query.page, 10) || 0);
  const month = typeof query.month === 'string' ? query.month : undefined;
  try {
    const [{ videos, total }, monthsRes] = await Promise.all([
      getVideos({ channel: params.slug, limit: PAGE_SIZE, skip: page * PAGE_SIZE, month }),
      getUploadMonths({ channel: params.slug }),
    ]);
    return {
      props: {
        slug: params.slug,
        channelName: channel.name,
        videos,
        total,
        page,
        activeMonth: month || null,
        months: monthsRes?.months || [],
        error: null,
      },
    };
  } catch (err) {
    return {
      props: {
        slug: params.slug,
        channelName: channel.name,
        videos: [],
        total: 0,
        page: 0,
        activeMonth: month || null,
        months: [],
        error: 'The catalog could not be loaded.',
      },
    };
  }
}

export default function ChannelPage({ slug, channelName, videos, total, page, activeMonth, months, error }) {
  const router = useRouter();
  const showLead = page === 0 && videos.length > 0;
  const rest = showLead ? videos.slice(1) : videos;
  const dateGroups = groupVideosByDate(rest);

  const setPage = (nextPage) => {
    const query = {};
    if (activeMonth) query.month = activeMonth;
    if (nextPage > 0) query.page = String(nextPage);
    router.push({ pathname: `/channel/${slug}`, query });
  };

  return (
    <SiteShell title={`${channelName} · News Analysis`}>
      <h1 className="page-heading">{channelName}</h1>
      <ChannelTabs activeSlug={slug} query={{ month: activeMonth || undefined }} />
      <MonthFilter slug={slug} months={months} activeMonth={activeMonth} />

      {error && (
        <StateMessage heading="Analysis service is unavailable" body={error}>
          <button type="button" className="text-action" onClick={() => router.reload()}>Try again</button>
        </StateMessage>
      )}

      {!error && videos.length === 0 && !activeMonth && (
        <StateMessage
          heading="No completed analyses yet"
          body="Videos appear here after a daily run finishes an analysis."
        >
          <Link href="/">All channels</Link>
        </StateMessage>
      )}

      {!error && videos.length === 0 && activeMonth && (
        <StateMessage
          heading="Nothing matches"
          body="No analyzed videos for this month or these labels."
        >
          <Link href={`/channel/${slug}`}>Clear filters</Link>
        </StateMessage>
      )}

      {!error && videos.length > 0 && (
        <>
          <BriefingStrip videos={videos} scope={activeMonth ? formatMonthLabel(activeMonth) : 'This page'} />
          {showLead && <LeadStory video={videos[0]} />}
          {dateGroups.map((group) => (
            <div key={group.label} className="date-group">
              <h2 className="date-heading">{group.label}</h2>
              <div className="videos-grid">
                {group.videos.map((video) => (
                  <VideoCard key={video.id} video={video} />
                ))}
              </div>
            </div>
          ))}
          <Pager page={page} total={total} pageSize={PAGE_SIZE} onPage={setPage} />
        </>
      )}
    </SiteShell>
  );
}
