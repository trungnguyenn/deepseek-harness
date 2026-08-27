// Web e2e scenario: the GUI reached over a trusted non-loopback authority on
// an INSECURE origin — the shape `dsh web --trusted-host` serves behind a
// reverse proxy or a tunnel, and the one browser context where
// `crypto.randomUUID` does not exist. Two shipped behaviors depend on it and
// nothing else in this lane covers them: every typed API call mints an rpcId
// (so the sidebar is empty when minting throws), and the shipped `-auto`
// chooser must resolve `browse`, because its `native` alternative answers a
// remote browser with 403 from a loopback-pinned method.
//
// `remote.test` is deliberately NOT a `*.localhost` name: Chrome treats
// localhost and its subdomains as potentially trustworthy, so the existing
// remote-welcome authority is a SECURE context and cannot exercise either
// behavior. The resolver rule maps the name onto the loopback-bound server.
// Zero model calls: the sidebar comes from a seeded fixture and
// workspace.create is a host RPC.
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import type { Browser, Page } from 'playwright'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, it, onTestFailed } from 'vitest'
import {
  captureStableAria, compareOrRefreshGolden, launchWebScaffold, seedSession,
  watchConsole, webSnapshotMode, WELCOME_NOTICE_COPY, type WebScaffold,
} from './scaffold.ts'
import { newEnglishPage, saveFailureShot } from './support.ts'

const SNAPSHOT_DIR = fileURLToPath(new URL('./snapshots/remote-insecure-origin', import.meta.url))
// Another scenario's committed fixture, reused read-only: this spec needs any
// one session row to prove the carrier delivered a projection, not new content.
const SEED = fileURLToPath(new URL('./snapshots/seeded-history/seed.jsonl', import.meta.url))
const MODE = webSnapshotMode()
const BROWSER_EXPECTED = join(SNAPSHOT_DIR, 'directory-browser.expected.md')
const SEED_ID = 'remote-insecure-origin-web-e2e'
const REMOTE_AUTHORITY = 'remote.test'

describe.skipIf(MODE === 'record')('web e2e: trusted non-loopback authority on an insecure origin', () => {
  let scaffold: WebScaffold
  let browser: Browser
  let page: Page
  let tripwire: ReturnType<typeof watchConsole>

  beforeAll(async () => {
    scaffold = await launchWebScaffold({
      remoteAuthority: REMOTE_AUTHORITY,
      shippedDirectoryPicker: true,
    })
    // Register the workspace and attach the seeded session host-side, so the
    // sidebar has real content to project: an empty registry renders the same
    // "nothing here" sidebar whether the carrier worked or threw, which is the
    // ambiguity this scenario exists to remove.
    const seeded = await seedSession(scaffold, await readFile(SEED, 'utf8'), SEED_ID)
    const workspace = await scaffold.ctx.workspaceRegistry.create(scaffold.workspaceCwd)
    await workspace.attachSession(seeded)
    browser = await chromium.launch({
      // The server binds loopback; only the browser needs to believe the
      // authority resolves, exactly as MagicDNS or a LAN name would make it.
      args: [`--host-resolver-rules=MAP ${REMOTE_AUTHORITY} 127.0.0.1`],
    })
    page = await newEnglishPage(browser)
    tripwire = watchConsole(page)
    await page.goto(scaffold.baseUrl, { waitUntil: 'load' })
    await page.waitForSelector('[class*="frame"]', { timeout: 30_000 })
    // The scaffold acknowledges the notice host-side, but this origin cannot
    // read that: settings.describe is one of the loopback-pinned methods, so a
    // remote browser always raises the notice and its mask holds every click
    // until it advances (the [remote welcome](./remote-welcome.e2e.ts) lane
    // owns that behavior).
    const welcome = page.getByRole('dialog', { name: WELCOME_NOTICE_COPY.en.title })
    await welcome.waitFor({ timeout: 15_000 })
    await welcome.getByRole('button', { name: WELCOME_NOTICE_COPY.en.continueLabel }).click()
    await welcome.waitFor({ state: 'detached', timeout: 15_000 })
  }, 120_000)

  afterAll(async () => {
    await browser?.close()
    await scaffold?.close()
  })

  it('serves a page that is not a secure context, so the lane keeps covering insecure-origin minting', async () => {
    // Without this the scenario silently stops being about its subject: a
    // `*.localhost` authority, or a future default that upgrades the origin,
    // would leave every assertion below passing for the wrong reason.
    expect(new URL(scaffold.baseUrl).hostname).toBe(REMOTE_AUTHORITY)
    expect(await page.evaluate(() => window.isSecureContext)).toBe(false)
    expect(await page.evaluate(() => typeof globalThis.crypto.randomUUID)).toBe('undefined')
  })

  it('carries the typed API, so the projection arrives instead of an empty sidebar', async () => {
    // Every one of these rows is a typed call whose rpcId is minted in the
    // browser: the workspace list, the session list, and the session's own
    // history. An id minted through the secure-context API throws before the
    // request leaves, which reads as a connected GUI with nothing in it.
    // Rows, not text: the session row's own label is the workspace basename,
    // which the temp root makes per-run. A carrier that threw while minting
    // leaves this tree in its empty state instead — the shape cold-blank-session
    // holds as a golden — so row presence separates the two outcomes exactly.
    const tree = page.getByRole('tree', { name: 'Sessions' })
    await expect.poll(
      () => tree.getByRole('treeitem').count(),
      { timeout: 20_000 },
    ).toBeGreaterThan(1)
    expect(await tree.getByText('No sessions yet').count()).toBe(0)
    expect(await page.getByText('Workspaces').isVisible()).toBe(true)
    expect(tripwire.warnings).toEqual([])
    expect(tripwire.pageErrors).toEqual([])
  }, 60_000)

  it('resolves the browse interaction from the shipped chooser and adopts a directory over the wire', async () => {
    onTestFailed(async () => { await saveFailureShot(page, 'remote-insecure-origin-browse') })
    // The chooser is the shipped -auto row here, not a pinned backend: the
    // dialog existing at all is the assertion. `native` would have answered
    // this browser with 403 from host.pickDirectory and shown the error modal.
    expect(scaffold.ctx.directoryPicker.capability().kind).toBe('browse')

    // Staged subtree plus a cwd-rooted HOME, exactly as the loopback
    // [workspace management](./workspace-management.e2e.ts) golden does it: the
    // listing and the breadcrumb ancestry then hold no machine-specific
    // segment and no real home contents.
    const staged = join(scaffold.workspaceCwd, 'browse-golden')
    await mkdir(join(staged, 'alpha'), { recursive: true })
    await mkdir(join(staged, 'beta'), { recursive: true })
    const realHome = process.env.HOME
    const realUserProfile = process.env.USERPROFILE
    process.env.HOME = scaffold.workspaceCwd
    process.env.USERPROFILE = scaffold.workspaceCwd
    try {
      await page.getByRole('button', { name: 'Add workspace' }).click()
      const dialog = page.getByRole('dialog', { name: 'Select Workspace Directory' })
      await dialog.waitFor({ timeout: 10_000 })
      await dialog.getByRole('button', { name: 'Edit path' }).click()
      const pathInput = dialog.locator('input[aria-label="Edit path"]')
      await pathInput.fill(staged)
      await pathInput.press('Enter')
      await expect.poll(() => dialog.getByText('alpha', { exact: true }).count(), { timeout: 10_000 }).toBe(1)

      const snapshot = await captureStableAria(page, '[role="dialog"]', scaffold.workspaceCwd)
      await compareOrRefreshGolden(BROWSER_EXPECTED, snapshot, MODE)

      // Adoption completes the round trip: workspace.create is a typed call
      // too, and it is the one that failed on this origin in the defect.
      await dialog.getByRole('button', { name: 'Open', exact: true }).click()
      await dialog.waitFor({ state: 'hidden', timeout: 10_000 })
    } finally {
      if (realHome === undefined) delete process.env.HOME
      else process.env.HOME = realHome
      if (realUserProfile === undefined) delete process.env.USERPROFILE
      else process.env.USERPROFILE = realUserProfile
    }
    await expect.poll(
      () => scaffold.ctx.workspaceRegistry.resolveByPath(staged),
      { timeout: 10_000 },
    ).not.toBeUndefined()
    expect(tripwire.pageErrors).toEqual([])
  }, 90_000)
})
