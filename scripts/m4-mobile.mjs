import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m4-mobile-'))

writeFileSync(
  'reports/test-cover.png',
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=',
    'base64',
  ),
)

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
const metrics = () =>
  page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }))

await page.goto(appUrl, { waitUntil: 'load' })
await page.waitForTimeout(900)

await step('addItem', async () => {
  await page.getByRole('button', { name: /添加/ }).first().tap()
  const d = dialog()
  await d.getByRole('button', { name: /^手动/ }).tap()
  await d.locator('[data-testid="manual-title"]').fill('手机统计')
  await d.locator('[data-testid="manual-tags"]').fill('移动, 手机')
  await d.locator('[data-testid="manual-note"]').fill('手机备注')
  await d.locator('[data-testid="cover-file"]').setInputFiles(resolve('reports/test-cover.png'))
  await page.waitForTimeout(700)
  await d.getByRole('button', { name: '添加到待排序' }).tap()
  await page.waitForTimeout(300)
  await d.getByRole('button', { name: '完成' }).tap()
  await page.waitForTimeout(300)
  return { count: await page.locator('[data-testid^="item-"]').count() }
})

await step('statsMobile', async () => {
  await page.getByRole('button', { name: '统计', exact: true }).tap()
  await page.waitForTimeout(400)
  const d = dialog()
  const text = await d.locator('[data-testid="stats-dialog"]').innerText()
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('统计弹窗横向溢出')
  if (!text.includes('总作品') || !text.includes('移动')) throw new Error('统计内容缺失')
  await page.screenshot({ path: 'reports/m4-mobile-stats.png' })
  await d.getByRole('button', { name: '关闭' }).last().tap()
  return { text: text.slice(0, 250), m }
})

await step('tierDragMobile', async () => {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(400)
  const grips = page.locator('[data-testid^="grip-"]')
  const firstTier = page.locator('[data-testid^="tier-"]').first()
  const from = await grips.nth(2).boundingBox()
  const to = await firstTier.boundingBox()
  if (!from || !to) throw new Error('找不到档位拖拽坐标')

  const client = await context.newCDPSession(page)
  const x1 = from.x + from.width / 2
  const y1 = from.y + from.height / 2
  const x2 = to.x + to.width / 2
  const y2 = to.y + 40

  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1, id: 1 }] })
  await page.waitForTimeout(320)
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + 10, y: y1 + 10, id: 1 }] })
  await page.waitForTimeout(150)
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x2, y: y2, id: 1 }] })
  await page.waitForTimeout(400)
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(700)

  const firstText = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (!firstText.includes('人上人')) throw new Error(`手机档位拖拽失败：${firstText}`)
  await page.locator('header button[aria-label="撤销"]').tap()
  await page.waitForTimeout(400)
  return { firstText: firstText.slice(0, 50) }
})

await step('templatesMobile', async () => {
  await page.getByRole('button', { name: '档位', exact: true }).tap()
  const d = dialog()
  await d.locator('[data-testid="template-six"]').tap()
  await d.locator('[data-testid="palette-candy"]').tap()
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('模板弹窗横向溢出')
  await page.screenshot({ path: 'reports/m4-mobile-templates.png' })
  await d.getByRole('button', { name: '保存' }).tap()
  await page.waitForTimeout(500)
  const count = await page.locator('[data-testid^="tier-"]').count()
  if (count !== 6) throw new Error(`手机模板数量不对：${count}`)
  await page.locator('header button[aria-label="撤销"]').tap()
  await page.waitForTimeout(400)
  return { m, count }
})

await step('storageMobile', async () => {
  await page.getByRole('button', { name: '菜单' }).tap()
  await dialog().getByRole('button', { name: /存储明细/ }).tap()
  await page.waitForTimeout(400)
  const d = dialog()
  const text = await d.locator('[data-testid="storage-dialog"]').innerText()
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('存储明细弹窗横向溢出')
  if (!text.includes('手机统计') || !text.includes('1 张')) throw new Error('存储明细条目缺失')
  await page.screenshot({ path: 'reports/m4-mobile-storage.png' })
  await d.locator('[data-testid^="clear-cover-"]').first().tap()
  await page.waitForTimeout(400)
  const after = await d.locator('[data-testid="storage-dialog"]').innerText()
  if (!after.includes('0 张')) throw new Error('手机清除后没有归零')
  await d.getByRole('button', { name: '关闭' }).last().tap()
  return { text: text.slice(0, 200), after: after.slice(0, 100), m }
})

results.errors = errors
writeFileSync('reports/m4-mobile-report.json', JSON.stringify(results, null, 2), 'utf8')
console.log(JSON.stringify(results, null, 2))
await context.close()
