import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m2-mobile-'))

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

await step('openAdd', async () => {
  await page.getByRole('button', { name: /添加/ }).first().tap()
  await page.waitForTimeout(300)
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('添加弹窗横向溢出')
  const tabs = await dialog().getByRole('button').evaluateAll((nodes) =>
    nodes.map((node) => node.textContent || '').filter((text) => /搜索|批量|收藏|手动/.test(text)),
  )
  await page.screenshot({ path: 'reports/m2-mobile-add.png' })
  return { m, tabs }
})

await step('collectionMobile', async () => {
  const d = dialog()
  await d.getByRole('button', { name: /^收藏/ }).tap()
  await d.locator('[data-testid="collection-username"]').fill('sai')
  await d.locator('[data-testid="collection-load"]').tap()
  await d.locator('[data-testid^="collection-hit-"]').first().waitFor({ timeout: 40000 })
  const count = await d.locator('[data-testid^="collection-hit-"]').count()
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('收藏面板横向溢出')
  await page.screenshot({ path: 'reports/m2-mobile-collection.png' })
  await d.getByRole('button', { name: '完成' }).tap()
  await page.waitForTimeout(300)
  return { count, m }
})

await step('exportDialogMobile', async () => {
  await page.getByRole('button', { name: '菜单' }).tap()
  await dialog().getByRole('button', { name: /导出图片 PNG/ }).tap()
  await page.waitForTimeout(500)
  const d = dialog()
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('导出弹窗横向溢出')
  const themeCount = await d.locator('[data-testid^="export-theme-"]').count()
  await page.screenshot({ path: 'reports/m2-mobile-export.png' })
  await d.getByRole('button', { name: '取消' }).tap()
  return { m, themeCount }
})

await step('filterMobile', async () => {
  const filter = page.locator('[data-testid="board-filter"]')
  await filter.waitFor({ timeout: 3000 })
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('筛选栏横向溢出')
  return { m, visible: await filter.isVisible() }
})

results.errors = errors
writeFileSync('reports/m2-mobile-report.json', JSON.stringify(results, null, 2), 'utf8')
await page.screenshot({ path: 'reports/m2-mobile-app.png', fullPage: true })
console.log(JSON.stringify(results, null, 2))
await context.close()
