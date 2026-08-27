# Agent Note: Resolve the browse directory picker for trusted authorities

Status: implemented

[English](2026-08-27-directory-picker-trusted-authority.md) | 中文

## Problem

directory-picker seam 有两种交互。`native` 后端驱动宿主的操作系统选择器，因此 `host.pickDirectory` 是一个固定在 loopback 上的特权方法：远端浏览器不得在无人看管的桌面上弹出模态对话框。`browse` 后端通过 `host.listDirectory` 与 `host.createDirectory` 提供应用内目录浏览器，二者都不是特权方法。

`directory-picker-auto` 依据 webserver 的绑定主机在两者之间选择，其理由是绑定全部接口会「引入操作系统选择器无法触达的远端浏览器」。由反向代理或隧道承接的 loopback 绑定同样引入这类浏览器，而绑定主机无法表达这一点——套接字仍然是 `127.0.0.1`。选择器解析为 `native`，于是从远端浏览器添加工作区触达了固定在 loopback 上的方法，以 HTTP 403 失败且没有替代界面。触发它的部署形态正是推荐形态：把绑定保持在 loopback 并通过代理暴露端口，正是避免把可执行代码的 GUI 发布到网络上的做法。

## Decision

解析器把非空的受信任授权方列表视为与宽泛绑定同等的信号：二者任一都意味着远端浏览器可以到达本服务器，因此 `browse` 才是能够服务它们的交互。`resolveDirectoryPickerBackend` 开头的判断条件为 `facts.bindHost !== '127.0.0.1' || facts.trustedHosts.length > 0`。

这些授权方作为 `directory-picker-auto` 上一个经校验的 `Config` 字段抵达，由 web-app 组合项以 `!!js ctx.webStartup.trustedHosts` 从本次调用喂入——即 `webserver` 与 `web-runtime` 两项针对同一组 flag 已在使用的写法。采用配置而非服务注入：受信任主机列表是随部署而变的选择，而 host 分组的包注入由 bundle 提供的服务会反转分组层次。

解析仍然是对纯事实的一次启动期取样，因此已挂载的能力在服务生命周期内保持稳定，正如该 seam 所要求。特权方法围栏未被触动；`host.pickDirectory` 仍然仅限 loopback，而远端创建工作区之所以可行，是因为 browse 后端的列目录方法从来不是特权方法。

## Alternatives considered

**按调用取样请求授权方，而非在启动期取样绑定。** 已否决，因为该 seam 为整个服务生命周期注册一个能力，且 `ctx.directoryPicker` 的作用域内没有请求。按请求解析会使已挂载的能力成为「谁在询问」的函数，而这为该 seam 的稳定能力契约所禁止。

**为受信任授权方解除 `host.pickDirectory` 的固定。** 已否决，因为该固定保护着一项真实性质：该方法在宿主的显示器上弹出对话框，而远端调用者既看不到也无法关闭它。服务一个远端浏览器不构成让它驱动无人看管桌面的理由。

**同时挂载两个后端，交由客户端选择。** 已否决，因为 `ctx.directoryPicker` 是一次服务注册，两个提供方争抢它属于组合错误而非特性。客户端还需要一条「用哪一个」的规则，从而重复本项所持有的解析。

**保留默认行为并在文档中说明 overlay。** 已否决，因为该失败是一个没有前进路径的 403，而且是遵循本项目自身关于不要放宽绑定的建议才会遇到的。让推荐部署失效的默认值是缺陷，而 overlay 仍然为相反偏好保留着。

**推断代理而不读取配置。** 已否决，因为绑定在 loopback 的进程无法观测是谁在其前方。在未经认证的端口上，转发类头部由攻击者控制，而受信任主机列表本就是运维方对同一事实的显式陈述。

## Verification

`resolve.spec.ts` 覆盖 loopback 绑定背后的受信任授权方、单条与多条条目，并以否则会解析为 `native` 的有人看管宿主基线作为对照。`loader-composition.spec.ts` 基于两项的 `cordis.yml` 启动真实 Loader，断言 `trustedHosts` 配置挂载了 browse 后端及其客户端界面，且 native 一对保持缺席——覆盖的是 yml 项与 `Config` 的接线，而不仅是那个纯函数。

## Consequences

在本项目推荐的部署形态下，从远端浏览器添加工作区可以正常工作，且无需放宽保护宿主桌面的那道围栏。

一次启动中只有一个后端服务所有客户端，因此服务受信任授权方的部署现在在 loopback 上也呈现应用内浏览器——坐在宿主前的操作者失去原生对话框。这是绑定全部接口的分支早已做出的取舍，也是向安全侧失败的方向：应用内浏览器对每个客户端都可用，而原生选择器只对一个客户端可用，对其余客户端返回 403。在 overlay 中直接固定 `-native` 或 `-browse` 仍然可以覆盖该选择，供希望使用原生对话框、并接受远端客户端无法添加工作区的部署使用。

配置了受信任授权方却从不实际服务它的部署——例如为一个并未运行的代理保留的授权方——会在原生选择器本可工作的宿主上得到应用内浏览器。该列表陈述的是服务远端浏览器的意图，因此即便代理未运行，按该意图处理仍然正确。

## Related

[Insecure-context wire ids](2026-08-27-insecure-context-wire-ids.zh.md) 修复远端浏览器在触达本选择器之前就已需要的载体。
