import { useRouter } from 'next/router';

export function formatMonthLabel(monthKey) {
  const [y, m] = monthKey.split('-');
  const d = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default function MonthFilter({ slug, months, activeMonth }) {
  const router = useRouter();

  const onChange = (e) => {
    const value = e.target.value;
    const query = { ...router.query };
    if (value) query.month = value;
    else delete query.month;
    delete query.page;
    router.push({ pathname: slug ? `/channel/${slug}` : '/', query });
  };

  return (
    <div className="month-filter">
      <label htmlFor="upload-month">
        Upload month:{' '}
        <select id="upload-month" value={activeMonth || ''} onChange={onChange}>
          <option value="">All months</option>
          {months.map((row) => (
            <option key={row.month} value={row.month}>
              {formatMonthLabel(row.month)} ({row.count})
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
