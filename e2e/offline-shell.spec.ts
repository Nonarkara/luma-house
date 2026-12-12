import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { initialPlan } from '../src/plan'
import { encodePlanToHash } from '../src/sharePlan'

/**
 * The offline shell.
 *
 * designon is installed as a web app and every drawing, sun study and cost
 * estimate is computed on the device. This spec proves the claim the app
 * makes to a person standing on a site with no signal: the application
 * opens, and it draws.
 *
 * The application skips worker registration under automation on purpose, so
 * this spec installs the shell itself and then reads what it served.
 */

const guideTitle = 'A home, from the first line.'

test('an incomplete update retains the previous offline build at the mirror path', async ({ page, context }) => {
  const mount = '/luma-house/'
  const root = resolve('dist')
  const mime: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
  let updating = false
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
      if (!pathname.startsWith(mount)) { response.writeHead(404).end(); return }
      const file = resolve(root, pathname.slice(mount.length) || 'index.html')
      if (!file.startsWith(root + sep)) { response.writeHead(404).end(); return }
      const body = await readFile(file)
      response.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream')
      if (updating && file === resolve(root, 'sw.js')) {
        response.end(body.toString().replace(/const VERSION = '[^']+'/, "const VERSION = 'incomplete-test'")
          .replace('const CORE_ASSETS = [', 'const CORE_ASSETS = ["assets/missing-required-test.js",'))
      } else response.end(body)
    } catch { response.writeHead(404).end() }
  })
  await new Promise<void>(accept => server.listen(0, '127.0.0.1', accept))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Test server did not bind.')
    await page.goto(`http://127.0.0.1:${address.port}${mount}`)
    await page.evaluate(async () => {
      await navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href)
      await navigator.serviceWorker.ready
    })
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
    updating = true
    const state = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      const failedUpdate = new Promise<string>(accept => {
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing!
          worker.addEventListener('statechange', () => {
            if (worker.state === 'redundant' || worker.state === 'activated') accept(worker.state)
          })
        }, { once: true })
      })
      await registration.update()
      return failedUpdate
    })
    expect(state).toBe('redundant')
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.clearBrowserCache')
    await context.setOffline(true)
    const studio = new URL('./?studio=1#plan=' + encodePlanToHash(initialPlan), page.url())
    const response = await page.goto(studio.href)
    expect(new URL(page.url()).pathname).toBe(mount)
    expect(response?.headers()['x-designon-shell']).toBe('offline')
    await page.getByRole('button', { name: 'Spatial', exact: true }).click()
    await expect(page.locator('.spatial-model canvas')).toBeVisible()
  } finally {
    server.closeAllConnections()
    await new Promise<void>(accept => server.close(() => accept()))
  }
})

async function installShell(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href)
    await navigator.serviceWorker.ready
  })
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true)
}

test('the installed app opens with no network at all', async ({ page, context }) => {
  await installShell(page)

  // Clear the browser's own HTTP cache. Without this the page's assets would
  // be answered by the disk cache — which is a different promise — and the
  // worker would look like it worked when it had done nothing.
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.clearBrowserCache')

  await context.setOffline(true)

  // Prove the network really is gone, from inside the page.
  const probe = await page.evaluate(() =>
    fetch('/__offline_probe__', { cache: 'no-store' }).then(() => 'reached', () => 'unreachable'),
  )
  expect(probe).toBe('unreachable')

  const response = await page.reload()
  // The shell is served by the worker, not by the browser's HTTP cache:
  // only the worker's offline fallback carries this header.
  expect(response?.headers()['x-designon-shell']).toBe('offline')
  await expect(page.getByRole('dialog', { name: guideTitle })).toBeVisible()

  await page.goto('./?studio=1#plan=' + encodePlanToHash(initialPlan))
  await expect(page.locator('button.room')).toHaveCount(initialPlan.rooms.length)
  await page.getByRole('button', { name: 'Room options', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Room options', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Close room options' }).click()
  await page.getByRole('button', { name: 'Spatial', exact: true }).click()
  await expect(page.locator('.spatial-model canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await expect(page.locator('button.room')).toHaveCount(initialPlan.rooms.length)
})

test('a missing Spatial bundle leaves the drawing and view controls usable', async ({ page }) => {
  await page.route('**/Spatial3D-*.js', route => route.abort())
  await page.goto('./?studio=1#plan=' + encodePlanToHash(initialPlan))
  await page.getByRole('button', { name: 'Spatial', exact: true }).click()
  await page.getByRole('button', { name: 'Return to Plan', exact: true }).click()
  await expect(page.locator('button.room')).toHaveCount(initialPlan.rooms.length)
})

test('the shell does not disturb the application when the network answers', async ({ page }) => {
  await installShell(page)

  const response = await page.reload()
  expect(response?.headers()['x-designon-shell']).toBeUndefined()
  await expect(page.getByRole('dialog', { name: guideTitle })).toBeVisible()

  await page.goto('/?studio=1')
  await expect(page.getByTestId('plan-canvas')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const faces = await page.evaluate(() =>
    Array.from(document.fonts).filter(face => face.status === 'loaded').map(face => face.family),
  )
  expect(faces.length).toBeGreaterThan(0)
})
