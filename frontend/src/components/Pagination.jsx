/**
 * Previous / Next buttons for a paginated list.
 * `data` is the API response: { page, pages, total, ... }.
 * Calls onPageChange(newPage) when a button is clicked.
 */
export default function Pagination({ data, itemName, onPageChange }) {
  if (!data || data.pages <= 1) return null // everything fits on one page

  return (
    <nav className="pagination" aria-label="Pages">
      <button
        type="button"
        className="button secondary"
        disabled={data.page <= 1}
        onClick={() => onPageChange(data.page - 1)}
      >
        ← Previous
      </button>
      <span className="muted">
        Page {data.page} of {data.pages} · {data.total} {itemName}
      </span>
      <button
        type="button"
        className="button secondary"
        disabled={data.page >= data.pages}
        onClick={() => onPageChange(data.page + 1)}
      >
        Next →
      </button>
    </nav>
  )
}
