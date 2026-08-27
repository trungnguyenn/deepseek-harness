/**
 * UUID v4 minting that works on insecure origins.
 *
 * `crypto.randomUUID()` is restricted to secure contexts in browsers, so it is
 * absent on any plain-HTTP page other than loopback — the exact shape a
 * `dsh web --trusted-host` LAN or tailnet deployment serves. `getRandomValues()`
 * carries no such restriction and is available in every browser and in Node,
 * so every id minted for cross-boundary correlation goes through this function
 * instead of the secure-context-only Web API.
 *
 * @module @deepseek-ai/dsh-random-uuid
 */

/**
 * Mint an RFC 4122 version 4 UUID.
 * @returns a fresh UUID in canonical 8-4-4-4-12 hyphenated form.
 */
export function randomUuid(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  view.setUint8(6, (view.getUint8(6) & 0x0f) | 0x40)
  view.setUint8(8, (view.getUint8(8) & 0x3f) | 0x80)
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
