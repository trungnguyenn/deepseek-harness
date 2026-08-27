# dsh-random-uuid

English | [中文](README.zh.md)

One RFC 4122 version 4 UUID generator for cross-boundary correlation ids — a zero-dependency pure function, no `ctx`, no registration, no state.

It exists because `crypto.randomUUID()` is a **secure-context-only** Web API. Browsers expose it on `https:` pages and on loopback, and omit it everywhere else, so a `dsh web --trusted-host` deployment that serves a LAN address or a proxied tailnet authority gets `TypeError: crypto.randomUUID is not a function` from every id it mints. `crypto.getRandomValues()` carries no such restriction, in browsers or in Node, and backs `randomUuid()` here. The [Agent Note](../../../.agents/notes/implemented/bug-fix/2026-08-27-insecure-context-wire-ids.md) owns the rationale.

## API

```ts
import { randomUuid } from '@deepseek-ai/dsh-random-uuid'

const rpcId = randomUuid() // '1e9c2f30-7a4b-4c81-9f2e-3d5a6b7c8d9e'
```

`randomUuid(): string` returns a fresh UUID in canonical hyphenated 8-4-4-4-12 form, with the version and variant bits set.

## When to use it

Any id minted in code that can reach a client bundle. `crypto.randomUUID()` stays correct for host-only paths, which Node exposes it on unconditionally — the restriction is a property of browser origins, not of the API.

## Known Limitations and Deferred Work

- **No ordering** — version 4 carries no timestamp, so an id says nothing about when it was minted; a consumer that needs ordering carries its own sequence.
- **No collision detection** — uniqueness rests on 122 bits from the platform CSPRNG and nothing here checks a generated id against ids already in flight.
- **WebCrypto is required** — an environment without `crypto.getRandomValues` throws rather than degrading, because a non-random fallback would break correlation silently instead of loudly.
- **The insecure-origin rule is not mechanically enforced** — nothing stops a new browser-reachable call site from reaching for `crypto.randomUUID()` directly; only review and this package's existence keep that from recurring.
