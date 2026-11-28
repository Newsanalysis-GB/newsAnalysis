export default function Pager({ page, total, pageSize, onPage }) {
  if (total <= pageSize) return null;
  const pages = Math.ceil(total / pageSize);
  return (
    <div className="pagination">
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page + 1} of {pages}</span>
      <button type="button" disabled={(page + 1) * pageSize >= total} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}
