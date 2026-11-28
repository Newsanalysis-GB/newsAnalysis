import { useRouter } from 'next/router';
import SiteShell from '../components/SiteShell';
import ChannelTabs from '../components/ChannelTabs';
import MonthFilter, { formatMonthLabel } from '../components/MonthFilter';
import VideoCard from '../components/VideoCard';
import BriefingStrip from '../components/BriefingStrip';
import LeadStory from '../components/LeadStory';
import StateMessage from '../components/StateMessage';
import Pager from '../components/Pager';
const { getVideos, getUploadMonths } = require('../lib/api');
const { groupVideosByDate } = require('../lib/dateGroups');

const PAGE_SIZE = 20;

export async function getServerSideProps({ query }) {
  const page = Math.max(0, parseInt(query.page, 10) || 0);
  const month = typeof query.month === 'string' ? query.month : undefined;
  try {
    const [{ videos, total }, monthsRes] = await Promise.all([
      getVideos({ limit: PAGE_SIZE, skip: page * PAGE_SIZE, month }),
      getUploadMonths(),
    ]);
    return {
      props: {
        videos,
        total,
        page,
        months: monthsRes?.months || [],
        activeMonth: month || null,
        error: null,
      },
    };
  } catch (err) {
    return {
      props: {
        videos: [],
        total: 0,
        page: 0,
        months: [],
        activeMonth: month || null,
        error: 'The catalog could not be loaded.',
      },
    };
  }
}

export default function Home({ videos, total, page, months, activeMonth, error }) {
  const router = useRouter();
  const showLead = page === 0 && videos.length > 0;
  const rest = showLead ? videos.slice(1) : videos;
  const restGroups = groupVideosByDate(rest);

  const setPage = (nextPage) => {
    const query = {};
    if (activeMonth) query.month = activeMonth;
    if (nextPage > 0) query.page = String(nextPage);
    router.push({ pathname: '/', query });
  };

  return (
    <SiteShell title="News Analysis">
      <h1 className="page-heading">All channels</h1>
      <ChannelTabs query={{ month: activeMonth || undefined }} />
      <MonthFilter months={months} activeMonth={activeMonth} />

      {error && (
        <StateMessage heading="Analysis service is unavailable" body={error}>
          <button type="button" className="text-action" onClick={() => router.reload()}>Try again</button>
        </StateMessage>
      )}

      {!error && videos.length === 0 && !activeMonth && (
        <StateMessage
          heading="No completed analyses yet"
          body="Videos appear here after a daily run finishes an analysis."
        />
      )}

      {!error && videos.length === 0 && activeMonth && (
        <StateMessage
          heading="Nothing matches"
          body="No analyzed videos for this month or these labels."
        >
          <button type="button" className="text-action" onClick={() => router.push('/')}>Clear filters</button>
        </StateMessage>
      )}

      {!error && videos.length > 0 && (
        <>
          <BriefingStrip videos={videos} scope={activeMonth ? formatMonthLabel(activeMonth) : 'This page'} />
          {showLead && <LeadStory video={videos[0]} />}
          {restGroups.map((group) => (
            <div key={group.label} className="date-group">
              <h2 className="date-heading">{group.label}</h2>
              <div className="videos-grid">
                {group.videos.map((video) => (
                  <VideoCard key={video.id} video={video} showChannel />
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
