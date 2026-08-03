import { describe, expect, it, vi } from 'vitest'
import { runBatchPool } from '@/utils/batchRunner'

describe('runBatchPool', () => {
  it('runs all items and preserves index order', async () => {
    const results = await runBatchPool(
      [10, 20, 30],
      async (n, i) => n + i,
      { concurrency: 2 },
    )
    expect(results.map(r => (r.ok ? r.value : null))).toEqual([10, 21, 32])
  })

  it('honours AbortController — marks remaining as Annulé', async () => {
    const ac = new AbortController()
    let started = 0

    const promise = runBatchPool(
      [1, 2, 3, 4, 5],
      async () => {
        started++
        if (started === 1) {
          ac.abort()
        }
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(resolve, 30)
          ac.signal.addEventListener('abort', () => {
            clearTimeout(t)
            reject(new DOMException('Aborted', 'AbortError'))
          })
        })
        return 'ok'
      },
      { concurrency: 1, signal: ac.signal },
    )

    const results = await promise
    expect(results.every(r => !r.ok)).toBe(true)
    expect(results.some(r => !r.ok && r.error === 'Annulé')).toBe(true)
    expect(started).toBeLessThanOrEqual(2)
  })

  it('stopOnError skips remaining work', async () => {
    const worker = vi.fn(async (_n: number, i: number) => {
      if (i === 1) throw new Error('boom')
      return i
    })
    const results = await runBatchPool([0, 1, 2, 3], worker, {
      concurrency: 1,
      stopOnError: true,
    })
    expect(results[1]).toMatchObject({ ok: false, error: 'boom' })
    expect(results[2]).toMatchObject({ ok: false, error: 'Non traité (arrêt sur erreur)' })
    expect(worker.mock.calls.length).toBeLessThanOrEqual(2)
  })
})
