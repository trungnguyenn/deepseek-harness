# Agent Note: Mint wire ids without a secure context

Status: implemented

[English](2026-08-27-insecure-context-wire-ids.md) | 中文

## Problem

`crypto.randomUUID()` 是仅限安全上下文的 Web API。浏览器只在 `https:` 页面和 loopback 上暴露它，其余场景一概不提供，因此在 `dsh web --trusted-host` 部署所服务的页面上它恰好缺失：LAN 地址，或由反向代理承接的 tailnet 授权方。在这类页面上经由它生成的任何 id 都会抛出 `TypeError: crypto.randomUUID is not a function`。

这一失败既不暴露自身成因，其后果也与成因不成比例。`AbstractApiClient.mintRpcId` 生成每个类型化 API 调用的 rpcId，因此抛错发生在每个请求之前：GUI 外壳完成加载并渲染，随后既不列出任何工作区也不列出任何会话，而 WebSocket 下行链路无限重试，因为它所属的连接代次在 `host.describe` 发出之前就已被拆除。由 `client/rpc.ts` 承载的调用仍然可用，因为该路径本就使用 `getRandomValues()` 生成 id，于是部分界面保持存活，浏览器报告的是连接问题而非缺失的平台 API。`dsh-llm` 的 `createMessage` 与会话服务的草稿附件 id 带有同一缺陷，会在远端操作者尝试的后续两个交互上失败。

## Decision

`@deepseek-ai/dsh-random-uuid` 独家持有一个由 `crypto.getRandomValues()` 支撑的 RFC 4122 版本 4 UUID 生成器，该 API 在浏览器和 Node 中都不受安全上下文限制。它是零依赖 util 包，因为其三个消费方横跨 host、llm 与 client 分组，不存在更近的共同祖先；`dsh-brand` 按其章程仅含类型，无法承载运行时代码。

凡是可能进入 client bundle 的代码，其生成的 id 一律来自 `randomUuid()`：api 客户端的 rpcId、`createMessage`，以及草稿附件 id。仅在 host 侧执行的代码保留 `crypto.randomUUID`，Node 无条件暴露该 API，因此这条规则的范围是浏览器可执行的代码，而非整个仓库。`client/connection` 此前为自身 RPC id 所需的那个生成器已从该包移除，使这一事实只有一个归属。

该包列入 [tsdown.client.ts](../../../../packages/client/tsdown.client.ts) 中的 `INLINE_SAFE`。纯函数不含 Symbol、`instanceof` 或单例状态，第二份副本不会分裂其标识，而这正是该允许清单所编码的性质；缺少这一行时，client bundle 纯度门禁会拒绝该导入并使构建失败。

## Alternatives considered

**仅通过 HTTPS 提供 Web GUI。** 已否决，因为这并不修复缺陷，只是掩盖它。`--trusted-host` 这组 flag 的存在正是为了服务明文 HTTP 授权方，裸 MagicDNS 短名上无法建立 TLS，而 LAN 部署根本没有证书。

**在每个调用点做特性检测并降级。** 已否决，因为三个调用点各自都要携带同一分支，而只在不安全来源上可达的降级路径，最好的情况也只是被测试偶然覆盖。

**在 host 侧生成 id 再交给浏览器。** 已否决，因为 rpcId 关联的是浏览器尚未发出的请求；为取得一个 id 而往返一次会反转载体方向，并为每个调用新增一种失败模式。

**把生成器放进 `dsh-brand`。** 已否决，因为该包自述只持有被擦除的 `Branded<B>` 原语、不含运行时代码，从而让各个包可以在不依赖无关能力包的前提下为 id 加品牌。在其中放入运行时熵会与其明示章程相矛盾。

**保留 `crypto.randomUUID` 并用代码注释说明该限制。** 已否决，因为原注释已经声称该 API 是平台中立的，而注释无法阻止下一个生成 id 的位置重新引入这次抛错。

## Verification

包内测试固定了规范的版本 4 形态、固定熵下的版本位与变体位、不重复性，以及在只暴露 `getRandomValues` 的 `crypto` 全局对象下的生成行为——这正是不安全来源所呈现的形态。connection 中原有的「RPC 调用不依赖安全上下文 `randomUUID`」测试现在真正覆盖了它所指的 api 客户端路径，因为该路径不再绕过这一保证。`scripts/client-bundle-purity.spec.ts` 覆盖新增的 `INLINE_SAFE` 行。

## Consequences

浏览器经明文 HTTP 在非 loopback 授权方上访问 Web GUI 时是一个可用的客户端，因此 `--trusted-host` 名实相符而非徒有其表。不安全来源下的 id 生成由一个包和一个函数持有，未来新增的生成位置通过导入该 util 继承它，而不必从一次 `TypeError` 重新发现该限制。

代价是为一个函数设立一个包，以及一条规则：浏览器可达的代码不得使用某个在 Node 与 loopback 上均可用的 Web API——这一区分没有编译器能够强制。`INLINE_SAFE` 行意味着每个 client bundle 内联各自的生成器副本，这对纯函数是正确的，对任何持有状态的东西则不然。

## Related

[Directory-picker browse resolution for trusted authorities](2026-08-27-directory-picker-trusted-authority.zh.md) 修复远端浏览器在载体可用之后遇到的另一处阻塞。
