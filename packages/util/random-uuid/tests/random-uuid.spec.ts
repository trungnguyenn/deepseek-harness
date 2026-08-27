import { describe, expect, it, vi } from 'vitest'
import { randomUuid } from '../src/index.ts'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('randomUuid', () => {
  it('mints a canonical version 4 UUID', () => {
    expect(randomUuid()).toMatch(UUID_V4)
  })

  it('sets the version and variant bits over arbitrary entropy', () => {
    for (const fill of [0x00, 0xff, 0x5a]) {
      vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(fill) })
      expect(randomUuid()).toMatch(UUID_V4)
    }
    vi.unstubAllGlobals()
  })

  it('needs no secure-context randomUUID', () => {
    vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(0x11) })
    expect(randomUuid()).toBe('11111111-1111-4111-9111-111111111111')
    vi.unstubAllGlobals()
  })

  it('does not repeat across calls', () => {
    expect(new Set(Array.from({ length: 64 }, () => randomUuid())).size).toBe(64)
  })
})
