# Agent Note: Mint wire ids without a secure context

Status: implemented

English | [中文](2026-08-27-insecure-context-wire-ids.zh.md)

## Problem

`crypto.randomUUID()` is a secure-context-only Web API. Browsers expose it on `https:` pages and on loopback, and omit it everywhere else, so it is absent on exactly the pages a `dsh web --trusted-host` deployment serves: a LAN address, or a tailnet authority fronted by a reverse proxy. Any id minted through it there raises `TypeError: crypto.randomUUID is not a function`.

The failure is silent about its cause and disproportionate to it. `AbstractApiClient.mintRpcId` mints the rpcId of every typed API call, so the throw preceded each request: the GUI shell loaded and rendered, then listed no workspaces and no sessions, and the WebSocket downlink retried without bound because its generation was torn down before `host.describe` was ever sent. Calls carried by `client/rpc.ts` kept working, because that path already minted ids from `getRandomValues()`, so part of the surface stayed live and the browser reported a connection problem rather than a missing platform API. `dsh-llm`'s `createMessage` and the conversation service's draft attachment ids carried the same defect and would have failed the next two interactions a remote operator attempted.

## Decision

`@deepseek-ai/dsh-random-uuid` owns one RFC 4122 version 4 UUID generator backed by `crypto.getRandomValues()`, which carries no secure-context restriction in browsers or in Node. It is a zero-dependency util package because its three consumers span the host, llm, and client groups and share no nearer ancestor; `dsh-brand` is type-only by charter and cannot hold runtime code.

Every id minted in code that can reach a client bundle comes from `randomUuid()`: the api-client rpcId, `createMessage`, and draft attachment ids. Host-only code keeps `crypto.randomUUID`, which Node exposes unconditionally, so the rule is scoped to what a browser can execute rather than applied repository-wide. The generator that `client/connection` had already needed for its own RPC ids is gone from that package, leaving one home for the fact.

The package is listed in `INLINE_SAFE` in [tsdown.client.ts](../../../../packages/client/tsdown.client.ts). A pure function has no Symbol, `instanceof`, or singleton state whose identity a second copy would split, which is the property that allowlist encodes; without the row the client-bundle-purity gate rejects the import and fails the build.

## Alternatives considered

**Serve the Web GUI only over HTTPS.** Rejected because it does not fix the defect, only hides it. The `--trusted-host` flag family exists to serve plain-HTTP authorities, TLS on a bare MagicDNS short name is impossible, and a LAN deployment has no certificate at all.

**Feature-detect and fall back inside each call site.** Rejected because three call sites would each carry the same branch, and a fallback reachable only on insecure origins is a path tests exercise by accident at best.

**Mint the id on the host and hand it to the browser.** Rejected because an rpcId correlates a request the browser has not sent yet; a round trip to obtain one inverts the carrier's direction and adds a failure mode to every call.

**Put the generator in `dsh-brand`.** Rejected because that package documents itself as owning only the erased `Branded<B>` primitive, with no runtime code, so that packages may brand ids without depending on an unrelated capability. Runtime entropy there would contradict its stated charter.

**Keep `crypto.randomUUID` with a code comment naming the restriction.** Rejected because the comment already claimed the API was platform-neutral, and a comment does not stop the next minting site from reintroducing the throw.

## Verification

Package tests pin the canonical version-4 form, the version and variant bits over fixed entropy, non-repetition, and generation under a `crypto` global that exposes `getRandomValues` alone — the shape an insecure origin presents. The pre-existing connection test that carries RPC calls without a secure-context `randomUUID` now covers the api-client path it named, because that path no longer bypasses the guarantee. `scripts/client-bundle-purity.spec.ts` covers the new `INLINE_SAFE` row.

## Consequences

A browser reaching the Web GUI over plain HTTP on a non-loopback authority is a working client, so `--trusted-host` is usable rather than nominal. One package and one function own insecure-origin id minting, and a future minting site inherits it by importing the util instead of rediscovering the restriction from a `TypeError`.

The cost is a package for one function, and a rule that browser-reachable code cannot use a Web API that is available in Node and on loopback — a distinction no compiler enforces. The `INLINE_SAFE` row means each client bundle inlines its own copy of the generator, which is correct for a pure function and would not be for anything holding state.

## Related

[Directory-picker browse resolution for trusted authorities](2026-08-27-directory-picker-trusted-authority.md) fixes the other blocker a remote browser meets once the carrier works.
