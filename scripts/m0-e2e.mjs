import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const checkUrl = pathToFileURL(resolve('dist/m0-check.html')).href
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m0-'))

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: EDGE,
  headless: true,
  viewport: { width: 1280, height: 900 },
  locale: 'zh-CN',
})

const page = context.pages()[0] || (await context.newPage())
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text())
})

const text = (id) => page.evaluate((x) => document.getElementById(x).innerText, id)

async function run(btn, badge, timeout = 45000) {
  await page.evaluate((b) => document.getElementById(b).click(), btn)
  await page.waitForFunction(
    (b) => {
      const el = document.getElementById(b)
      const t = el ? el.textContent : ''
      return t && !/运行中|探测中|未运行|就绪/.test(t)
    },
    badge,
    { timeout },
  )
}

async function safe(name, fn) {
  try {
    return { ok: true, value: await fn() }
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) }
  }
}

await page.goto(checkUrl, { waitUntil: 'load' })
await page.waitForTimeout(600)

const env = await page.evaluate(() => ({
  origin: location.origin,
  protocol: location.protocol,
  href: location.href,
  ua: navigator.userAgent,
  secureContext: window.isSecureContext,
  online: navigator.onLine,
}))

const result = { env, tests: {}, storage: {}, app: {}, errors }

result.tests.probe = await safe('probe', async () => {
  await run('btn-probe', 'b-probe', 40000)
  return { badge: await text('b-probe'), out: await text('probe-out') }
})

result.tests.legacy = await safe('legacy', async () => {
  await run('btn-legacy', 'b-legacy', 45000)
  return { badge: await text('b-legacy'), out: await text('legacy-out'), hits: await text('legacy-hits') }
})

result.tests.post = await safe('post', async () => {
  await run('btn-post', 'b-post', 45000)
  return { badge: await text('b-post'), out: await text('post-out') }
})

result.tests.detail = await safe('detail', async () => {
  await run('btn-detail', 'b-detail', 45000)
  return { badge: await text('b-detail'), out: await text('detail-out') }
})

result.tests.image = await safe('image', async () => {
  await run('btn-image', 'b-image', 45000)
  return { badge: await text('b-image'), out: await text('image-out') }
})

result.storage = await safe('storage', async () => {
  await run('btn-storage', 'b-storage', 20000)
  const before = await text('storage-out')
  await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(1200)
  const after = await text('storage-out')
  const ls = await page.evaluate(() => localStorage.getItem('m0:lastRun'))
  const idb = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('m0-test', 1)
        req.onupgradeneeded = () => {
          const db = req.result
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv')
        }
        req.onsuccess = () => {
          const db = req.result
          if (!db.objectStoreNames.contains('kv')) return resolve(null)
          const tx = db.transaction('kv', 'readonly')
          const g = tx.objectStore('kv').get('lastRun')
          g.onsuccess = () => resolve(g.result || null)
          g.onerror = () => resolve(null)
        }
        req.onerror = () => resolve(null)
      }),
  )
  await page.evaluate(() => localStorage.setItem('e2e:probe', 'ok'))
  await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(600)
  const e2e = await page.evaluate(() => localStorage.getItem('e2e:probe'))
  return { before, after, ls, idb, e2e }
})

await page.screenshot({ path: 'reports/m0-desktop-check.png', fullPage: true })

const app = await context.newPage()
const appErrors = []
app.on('pageerror', (e) => appErrors.push('pageerror: ' + e.message))
app.on('console', (m) => {
  if (m.type() === 'error') appErrors.push('console: ' + m.text())
})
await app.goto(appUrl, { waitUntil: 'load' })
await app.waitForTimeout(800)

result.app = await safe('app', async () => {
  const title = await app.title()
  const body = (await app.locator('body').innerText()).slice(0, 500)
  const tierSel = '[data-testid="drop-tier"]'
  const beforeTier = await app.locator(tierSel).innerText()
  const handle = app.locator('[data-testid="handle-btr"]')
  await handle.scrollIntoViewIfNeeded()
  const hb = await handle.boundingBox()
  const tb = await app.locator(tierSel).boundingBox()
  if (!hb || !tb) throw new Error('找不到拖拽元素位置')
  await app.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
  await app.mouse.down()
  await app.waitForTimeout(120)
  await app.mouse.move(hb.x + hb.width / 2 + 14, hb.y + hb.height / 2 + 14, { steps: 6 })
  await app.waitForTimeout(120)
  await app.mouse.move(tb.x + 60, tb.y + 50, { steps: 18 })
  await app.waitForTimeout(250)
  await app.mouse.up()
  await app.waitForTimeout(800)
  const afterTier = await app.locator(tierSel).innerText()
  return { title, body, beforeTier, afterTier, dragged: afterTier.includes('孤独摇滚') }
})

result.app.errors = appErrors
await app.screenshot({ path: 'reports/m0-desktop-app.png', fullPage: true })

writeFileSync('reports/m0-e2e-report.json', JSON.stringify(result, null, 2), 'utf8')
console.log(JSON.stringify(result, null, 2))

await context.close()
