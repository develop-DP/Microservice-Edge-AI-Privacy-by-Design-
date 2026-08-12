import { IconChevronLeft, IconChevronRight } from './icons'

interface PaginationProps {
  page: number
  pageCount: number
  total: number
  from: number
  to: number
  pageSize: number
  canPrev: boolean
  canNext: boolean
  onPage: (p: number) => void
  onPrev: () => void
  onNext: () => void
  onPageSize?: (n: number) => void
  pageSizeOptions?: number[]
  /** Nom des éléments au pluriel (ex. « entrées »). */
  itemLabel?: string
}

/** Fenêtre de numéros de page avec ellipses pour les grands volumes. */
function pageWindow(current: number, count: number): (number | 'ellipsis')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  const pages: (number | 'ellipsis')[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(count - 1, current + 1)
  if (start > 2) pages.push('ellipsis')
  for (let p = start; p <= end; p += 1) pages.push(p)
  if (end < count - 1) pages.push('ellipsis')
  pages.push(count)
  return pages
}

/** Barre de pagination réutilisable (info + taille de page + numéros). */
export default function Pagination({
  page,
  pageCount,
  total,
  from,
  to,
  pageSize,
  canPrev,
  canNext,
  onPage,
  onPrev,
  onNext,
  onPageSize,
  pageSizeOptions = [10, 25, 50],
  itemLabel = 'éléments',
}: PaginationProps) {
  if (total === 0) return null

  const windows = pageWindow(page, pageCount)

  return (
    <nav className="pagination" aria-label="Pagination">
      <p className="pagination-info">
        <strong>{from}</strong>–<strong>{to}</strong> sur <strong>{total}</strong> {itemLabel}
      </p>

      <div className="pagination-controls">
        {onPageSize && (
          <label className="pagination-size">
            Par page
            <select
              className="pagination-size-select"
              value={pageSize}
              onChange={e => onPageSize(Number(e.target.value))}
              aria-label="Éléments par page"
            >
              {pageSizeOptions.map(n => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        )}

        {pageCount > 1 && (
          <div className="pagination-pages">
            <button
              type="button"
              className="pagination-btn"
              onClick={onPrev}
              disabled={!canPrev}
              aria-label="Page précédente"
            >
              <IconChevronLeft size={15} />
            </button>
            {windows.map((p, i) =>
              p === 'ellipsis' ? (
                <span key={`gap-${i}`} className="pagination-ellipsis" aria-hidden>
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  className={`pagination-btn${p === page ? ' is-active' : ''}`}
                  onClick={() => onPage(p)}
                  aria-current={p === page ? 'page' : undefined}
                  aria-label={`Page ${p}`}
                >
                  {p}
                </button>
              ),
            )}
            <button
              type="button"
              className="pagination-btn"
              onClick={onNext}
              disabled={!canNext}
              aria-label="Page suivante"
            >
              <IconChevronRight size={15} />
            </button>
          </div>
        )}
      </div>
    </nav>
  )
}
