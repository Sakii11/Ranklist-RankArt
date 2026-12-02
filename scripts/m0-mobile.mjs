import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const checkUrl = pathToFileURL(resolve('dist/m0-check.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m0-mobile-'))

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: EDGE,
  headless: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
})

const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text())
})

await page.goto(appUrl, { waitUntil: 'load' })
await page.waitForTimeout(900)

const overflow = await page.evaluate(() => ({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  bodyScrollWidth: document.body.scrollWidth,
  dpr: window.devicePixelRatio,
}))

const tierSel = '[data-testid="drop-tier"]'
await page.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: 'center' }), tierSel)
await page.waitForTimeout(400)

const handle = page.locator('[data-testid="handle-btr"]')
const hb = await handle.boundingBox()
const tb = await page.locator(tierSel).boundingBox()
if (!hb || !tb) throw new Error('找不到拖拽元素位置')

const beforeTier = await page.locator(tierSel).innerText()
const client = await context.newCDPSession(page)
const x1 = hb.x + hb.width / 2
const y1 = hb.y + hb.height / 2
const x2 = tb.x + Math.min(60, tb.width / 2)
const y2 = tb.y + Math.min(50, tb.height / 2)

await client.send('Input.dispatchTouchEvent', {
  type: 'touchStart',
  touchPoints: [{ x: x1, y: y1, id: 1 }],
})
await page.waitForTimeout(340)
await client.send('Input.dispatchTouchEvent', {
  type: 'touchMove',
  touchPoints: [{ x: x1 + 10, y: y1 + 10, id: 1 }],
})
await page.waitForTimeout(120)
await client.send('Input.dispatchTouchEvent', {
  type: 'touchMove',
  touchPoints: [{ x: x1 + 24, y: y1 + 24, id: 1 }],
})
await page.waitForTimeout(120)
await client.send('Input.dispatchTouchEvent', {
  type: 'touchMove',
  touchPoints: [{ x: x2, y: y2, id: 1 }],
})
await page.waitForTimeout(320)
await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
await page.waitForTimeout(900)

const afterTier = await page.locator(tierSel).innerText()
await page.screenshot({ path: 'reports/m0-mobile-app.png', fullPage: true })

const check = await context.newPage()
await check.goto(checkUrl, { waitUntil: 'load' })
await check.waitForTimeout(700)
const checkOverflow = await check.evaluate(() => ({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
}))
await check.screenshot({ path: 'reports/m0-mobile-check.png', fullPage: true })

const result = {
  viewport: overflow,
  beforeTier,
  afterTier,
  dragged: afterTier.includes('孤独摇滚'),
  checkOverflow,
  errors,
}
console.log(JSON.stringify(result, null, 2))

await context.close()
