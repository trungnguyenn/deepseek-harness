# dsh-random-uuid

[English](README.md) | 中文

一个用于跨边界关联 id 的 RFC 4122 版本 4 UUID 生成器：零依赖纯函数，无 `ctx`，不做注册，不持有状态。

它的存在是因为 `crypto.randomUUID()` 是**仅限安全上下文**的 Web API。浏览器只在 `https:` 页面和 loopback 上暴露它，其余场景一概不提供，因此服务 LAN 地址或经代理的 tailnet 授权方的 `dsh web --trusted-host` 部署，在生成每个 id 时都会得到 `TypeError: crypto.randomUUID is not a function`。`crypto.getRandomValues()` 在浏览器和 Node 中都不受该限制，并在此支撑 `randomUuid()`。[Agent Note](../../../.agents/notes/implemented/bug-fix/2026-08-27-insecure-context-wire-ids.zh.md) 持有其理由。

## API

```ts
import { randomUuid } from '@deepseek-ai/dsh-random-uuid'

const rpcId = randomUuid() // '1e9c2f30-7a4b-4c81-9f2e-3d5a6b7c8d9e'
```

`randomUuid(): string` 返回一个规范的连字符 8-4-4-4-12 形态的新 UUID，并已设置版本位与变体位。

## 何时使用

凡是可能进入 client bundle 的代码所生成的 id。`crypto.randomUUID()` 对仅在 host 侧执行的路径仍然正确，Node 无条件暴露该 API——该限制是浏览器来源的性质，而非该 API 本身的性质。

## 已知限制与暂缓事项

- **不含顺序**：版本 4 不携带时间戳，因此 id 无法说明其生成时刻；需要顺序的消费方需自行携带序号。
- **不做冲突检测**：唯一性依赖平台 CSPRNG 提供的 122 位熵，本包不会将新生成的 id 与在途 id 进行比对。
- **必须具备 WebCrypto**：缺少 `crypto.getRandomValues` 的环境会抛错而非降级，因为非随机的降级方案会静默破坏关联，而不是显式失败。
- **不安全来源规则没有机制化强制**：没有任何东西能阻止新增的浏览器可达调用点直接使用 `crypto.randomUUID()`；防止其再次发生只靠评审和本包的存在。
