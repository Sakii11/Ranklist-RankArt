import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m1-mobile-'))

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: EDGE,
  headless: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
})
const page = context.pages()[0] || (await context.newPage())
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text())
})

const results = {}
async function step(name, fn) {
  try {
    results[name] = { ok: true, value: await fn() }
  } catch (error) {
    results[name] = { ok: false, error: String(error && error.message ? error.message : error) }
  }
}
const dialog = () => page.getByRole('dialog').last()

async function addManual(title) {
  await page.getByRole('button', { name: /添加/ }).first().click()
  const d = dialog()
  await d.getByRole('button', { name: /^手动/ }).click()
  await d.locator('[data-testid="manual-title"]').fill(title)
  await d.getByRole('button', { name: '添加到待排序' }).click()
  await page.waitForTimeout(250)
  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(300)
}

await page.goto(appUrl, { waitUntil: 'load' })
await page.waitForTimeout(1000)

await step('layout', async () => {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    innerHeight: window.innerHeight,
  }))
  if (metrics.scrollWidth > metrics.innerWidth) throw new Error('出现横向溢出')
  return metrics
})

await step('addItems', async () => {
  await addManual('手机作品 A')
  await addManual('手机作品 B')
  return {
    pool: (await page.locator('[data-testid="pool"]').innerText()).slice(0, 160),
  }
})

await step('tapToMove', async () => {
  await page.locator('[data-testid="pool"]').scrollIntoViewIfNeeded()
  await page.locator('button[aria-label="查看 手机作品 A"]').tap()
  const d = dialog()
  const title = (await d.innerText()).slice(0, 80)
  await d.getByRole('button', { name: /顶级/ }).tap()
  await page.waitForTimeout(900)
  const topTier = page.locator('[data-testid^="tier-"]').nth(1)
  return { sheetTitle: title, topTierText: (await topTier.innerText()).slice(0, 120) }
})

await step('touchDrag', async () => {
  await page.locator('[data-testid="pool"]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(800)
  const handle = page.locator('button[aria-label="拖动 手机作品 B"]')
  const tier = page.locator('[data-testid^="tier-"]').last()
  const content = tier.locator('.tier-content')
  const hb = await handle.boundingBox()
  const cb = await content.boundingBox()
  if (!hb || !cb) throw new Error('找不到拖拽坐标')
  const debug = { hb, cb, tierClass: await tier.getAttribute('class') }

  const client = await context.newCDPSession(page)
  const x1 = hb.x + hb.width / 2
  const y1 = hb.y + hb.height / 2
  const x2 = cb.x + Math.min(80, cb.width / 2)
  const y2 = cb.y + Math.min(50, cb.height / 2)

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
  await page.waitForTimeout(400)
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(700)

  const tierText = (await tier.innerText()).slice(0, 160)
  if (!tierText.includes('手机作品 B')) {
    await page.screenshot({ path: 'reports/m1-mobile-drag-fail.png' })
    throw new Error(`触摸拖拽失败：${tierText}｜${JSON.stringify(debug)}｜class=${await tier.getAttribute('class')}`)
  }
  return { tierText }
})

await step('tierSettingsMobile', async () => {
  await page.getByRole('button', { name: '档位', exact: true }).tap()
  const d = dialog()
  const visible = await d.isVisible()
  await d.getByRole('button', { name: '取消' }).tap()
  return { visible }
})

await step('finalLayout', async () => {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }))
  if (metrics.scrollWidth > metrics.innerWidth) throw new Error('出现横向溢出')
  return metrics
})

results.errors = errors
writeFileSync('reports/m1-mobile-report.json', JSON.stringify(results, null, 2), 'utf8')
await page.screenshot({ path: 'reports/m1-mobile.png', fullPage: true })
console.log(JSON.stringify(results, null, 2))
await context.close()
