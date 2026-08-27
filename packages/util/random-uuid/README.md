# @deepseek-ai/dsh-random-uuid

Zero-dependency RFC 4122 version 4 UUID minting for cross-boundary correlation ids.

`crypto.randomUUID()` is a secure-context-only Web API: browsers omit it on every plain-HTTP page except loopback. A `dsh web` deployment that serves a LAN or tailnet authority (`--trusted-host`) is exactly that case, so an id minted through `randomUUID()` there throws `TypeError: crypto.randomUUID is not a function` and takes the whole RPC carrier down with it. `crypto.getRandomValues()` carries no secure-context restriction, in browsers or in Node, and backs `randomUuid()` here.

```ts
import { randomUuid } from '@deepseek-ai/dsh-random-uuid'

const id = randomUuid() // '1e9c2f30-...-a41c'
```

Every id minted in code that can reach a browser bundle uses this function; `crypto.randomUUID()` stays available to host-only code paths, which have no secure-context restriction.
