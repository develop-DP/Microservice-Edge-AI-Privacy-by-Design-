import { describe, expect, it } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { usePagination } from '@/hooks/usePagination'

describe('usePagination', () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1)

  it('slices page items and reports from/to', () => {
    const { result } = renderHook(() => usePagination(items, { pageSize: 10 }))
    expect(result.current.page).toBe(1)
    expect(result.current.pageCount).toBe(3)
    expect(result.current.pageItems).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(result.current.from).toBe(1)
    expect(result.current.to).toBe(10)
    expect(result.current.canPrev).toBe(false)
    expect(result.current.canNext).toBe(true)
  })

  it('navigates next/prev and clamps page', () => {
    const { result } = renderHook(() => usePagination(items, { pageSize: 10 }))
    act(() => result.current.next())
    expect(result.current.page).toBe(2)
    expect(result.current.pageItems[0]).toBe(11)
    act(() => result.current.setPage(99))
    expect(result.current.page).toBe(3)
    expect(result.current.canNext).toBe(false)
    act(() => result.current.prev())
    expect(result.current.page).toBe(2)
  })

  it('resets to page 1 when resetKey changes', () => {
    let resetKey = 'a'
    const { result, rerender } = renderHook(() =>
      usePagination(items, { pageSize: 10, resetKey }),
    )
    act(() => result.current.setPage(2))
    expect(result.current.page).toBe(2)
    resetKey = 'b'
    rerender()
    expect(result.current.page).toBe(1)
  })
})
