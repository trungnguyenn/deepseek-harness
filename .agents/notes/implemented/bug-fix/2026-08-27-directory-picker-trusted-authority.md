# Agent Note: Resolve the browse directory picker for trusted authorities

Status: implemented

English | [中文](2026-08-27-directory-picker-trusted-authority.zh.md)

## Problem

The directory-picker seam has two interactions. The `native` backend drives the host's OS chooser, so `host.pickDirectory` is a privileged method pinned to loopback: a remote browser must not open a modal dialog on an unattended desktop. The `browse` backend serves an in-app directory browser through `host.listDirectory` and `host.createDirectory`, neither of which is privileged.

`directory-picker-auto` chose between them from the webserver bind host, whose rationale is that an all-interfaces bind "admits remote browsers no OS chooser can reach". A loopback bind fronted by a reverse proxy or a tunnel admits exactly those browsers too, and the bind host cannot express it — the socket is still `127.0.0.1`. The chooser resolved `native`, so adding a workspace from a remote browser reached a loopback-pinned method and failed with HTTP 403 and no alternative surface. The deployment shape that triggers it is the recommended one: keeping the bind on loopback and exposing the port through a proxy is what avoids publishing a code-executing GUI to a network.

## Decision

The resolver treats a non-empty trusted-authority list as the same signal the wide bind already was: either one means remote browsers reach this server, so `browse` is the interaction that can serve them. The condition that opens `resolveDirectoryPickerBackend` reads `facts.bindHost !== '127.0.0.1' || facts.trustedHosts.length > 0`.

The authorities arrive as a validated `Config` field on `directory-picker-auto`, fed from the invocation by the web-app composition row with `!!js ctx.webStartup.trustedHosts` — the idiom the `webserver` and `web-runtime` rows already use for the same flag family. Config rather than service injection: the trusted-host list is a deployment-varying choice, and a host-group package injecting a bundle-provided service would invert the group layering.

Resolution stays a single boot-time sample of pure facts, so the mounted capability is stable for the service lifetime as the seam requires. The privileged-method fence is untouched; `host.pickDirectory` remains loopback-only, and remote workspace creation works because the browse backend's listing methods were never privileged.

## Alternatives considered

**Sample the request authority per call instead of the bind at boot.** Rejected because the seam registers one capability for the service lifetime, and `ctx.directoryPicker` has no request in scope. Resolving per request would make the mounted capability a function of whoever asked, which the seam's stable-capability contract forbids.

**Unpin `host.pickDirectory` for trusted authorities.** Rejected because the pin protects a real property: the method opens a dialog on the host's display, and a remote caller cannot see or dismiss it. Serving a remote browser is not a reason to let it drive an unattended desktop.

**Mount both backends and let the client choose.** Rejected because `ctx.directoryPicker` is one service registration, and two providers racing for it is a composition error rather than a feature. The client would also need a rule for which to use, duplicating the resolution this row owns.

**Leave the default and document the overlay.** Rejected because the failure is a 403 with no route forward, reached by following the project's own advice about not widening the bind. A default that breaks the recommended deployment is a defect, and the overlay remains available for the opposite preference.

**Infer the proxy instead of reading config.** Rejected because a loopback-bound process cannot observe what fronts it. Forwarded headers are attacker-controlled on an unauthenticated port, and the trusted-host list is already the operator's explicit statement of the same fact.

## Verification

`resolve.spec.ts` covers a trusted authority behind a loopback bind, single and multiple entries, against the attended-host baseline that otherwise resolves `native`. `loader-composition.spec.ts` boots the real Loader over a two-row `cordis.yml` and asserts that the `trustedHosts` config mounts the browse backend and its client surface, and that the native pair stays absent — the yml row and the `Config` plumbing, not only the pure function.

## Consequences

Adding a workspace from a remote browser works, over the deployment shape the project recommends, without loosening the fence that protects the host desktop.

One backend serves every client of a boot, so a deployment that serves a trusted authority now presents the in-app browser on loopback as well — the operator sitting at the host loses the native dialog. This is the trade-off the all-interfaces branch already made, and it is the direction that fails safe: the in-app browser works for every client, while the native chooser works for one and returns 403 to the rest. Pinning `-native` or `-browse` directly in an overlay still overrides the choice, for a deployment that wants the native dialog and accepts that remote clients cannot add a workspace.

A deployment that configures a trusted authority it never serves — an authority kept for a proxy that is not running — gets the in-app browser on a host where the native chooser would have worked. The list states intent to serve remote browsers, so treating it as that intent is correct even when the proxy is down.

## Related

[Insecure-context wire ids](2026-08-27-insecure-context-wire-ids.md) fixes the carrier a remote browser needs before it reaches this picker at all.
