import { useEffect, useMemo, useState } from 'react'

interface PaginationOptions {
  /** Taille de page initiale (défaut 10). */
  pageSize?: number
  /** Quand cette clé change (filtres, recherche…), on revient à la page 1. */
  resetKey?: unknown
}

export interface Pagination<T> {
  page: number
  pageSize: number
  pageCount: number
  pageItems: T[]
  total: number
  /** Index 1-based du premier élément affiché (0 si liste vide). */
  from: number
  /** Index 1-based du dernier élément affiché. */
  to: number
  canPrev: boolean
  canNext: boolean
  setPage: (p: number) => void
  next: () => void
  prev: () => void
  setPageSize: (n: number) => void
}

/** Pagination client réutilisable pour listes/tableaux (audit, événements…). */
export function usePagination<T>(items: T[], options: PaginationOptions = {}): Pagination<T> {
  const { pageSize: initialPageSize = 10, resetKey } = options
  const [pageSize, setPageSizeState] = useState(initialPageSize)
  const [page, setPageState] = useState(1)

  const total = items.length
  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  useEffect(() => {
    setPageState(1)
  }, [resetKey, pageSize])

  useEffect(() => {
    setPageState(p => Math.min(p, pageCount))
  }, [pageCount])

  const safePage = Math.min(page, pageCount)

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return items.slice(start, start + pageSize)
  }, [items, safePage, pageSize])

  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const to = Math.min(safePage * pageSize, total)

  function setPage(p: number) {
    setPageState(Math.min(Math.max(1, p), pageCount))
  }

  return {
    page: safePage,
    pageSize,
    pageCount,
    pageItems,
    total,
    from,
    to,
    canPrev: safePage > 1,
    canNext: safePage < pageCount,
    setPage,
    next: () => setPage(safePage + 1),
    prev: () => setPage(safePage - 1),
    setPageSize: setPageSizeState,
  }
}
