import { describe, expect, it } from 'vitest'
import { generateUUID } from '@/utils/uuid'

describe('smoke — uuid Zero-PII', () => {
  it('génère un UUID v4-like', () => {
    const id = generateUUID()
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    )
  })

  it('produit des identifiants distincts', () => {
    const a = generateUUID()
    const b = generateUUID()
    expect(a).not.toBe(b)
  })
})
