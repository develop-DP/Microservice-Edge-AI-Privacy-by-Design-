/**
 * Limited-concurrency runner for sequential incentive API calls.
 */

export type BatchJobResult<T> = {
  index: number
  ok: true
  value: T
} | {
  index: number
  ok: false
  error: string
}

export type BatchRunOptions = {
  concurrency: number
  stopOnError?: boolean
  signal?: AbortSignal
  onProgress?: (done: number, total: number, last: BatchJobResult<unknown>) => void
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const name = (err as { name?: string }).name
  return name === 'AbortError' || name === 'TimeoutError'
}

/**
 * Run `worker` over items with a concurrency pool.
 * Preserves result order by index.
 * When `signal` aborts, in-flight work should honour the same AbortSignal
 * (e.g. fetch); remaining slots are marked « Annulé ».
 */
export async function runBatchPool<TIn, TOut>(
  items: TIn[],
  worker: (item: TIn, index: number) => Promise<TOut>,
  opts: BatchRunOptions,
): Promise<BatchJobResult<TOut>[]> {
  const total = items.length
  const results: BatchJobResult<TOut>[] = new Array(total)
  let nextIndex = 0
  let done = 0
  let stopped = false

  async function pump(): Promise<void> {
    while (true) {
      if (stopped || opts.signal?.aborted) return
      const i = nextIndex++
      if (i >= total) return

      try {
        const value = await worker(items[i], i)
        if (opts.signal?.aborted) {
          const last: BatchJobResult<TOut> = { index: i, ok: false, error: 'Annulé' }
          results[i] = last
          done++
          opts.onProgress?.(done, total, last)
          stopped = true
          return
        }
        const last: BatchJobResult<TOut> = { index: i, ok: true, value }
        results[i] = last
        done++
        opts.onProgress?.(done, total, last)
      } catch (err) {
        const aborted = opts.signal?.aborted || isAbortError(err)
        const last: BatchJobResult<TOut> = {
          index: i,
          ok: false,
          error: aborted
            ? 'Annulé'
            : err instanceof Error
              ? err.message
              : 'Erreur inconnue',
        }
        results[i] = last
        done++
        opts.onProgress?.(done, total, last)
        if (aborted || opts.stopOnError) {
          stopped = true
          return
        }
      }
    }
  }

  const workers = Array.from(
    { length: Math.max(1, Math.min(opts.concurrency, total || 1)) },
    () => pump(),
  )
  await Promise.all(workers)

  // Fill skipped slots if stop-on-error / abort aborted remaining work
  for (let i = 0; i < total; i++) {
    if (!results[i]) {
      results[i] = {
        index: i,
        ok: false,
        error: opts.signal?.aborted ? 'Annulé' : 'Non traité (arrêt sur erreur)',
      }
    }
  }

  return results
}
