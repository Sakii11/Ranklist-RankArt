import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-v1-mobile-'))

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

await step('addItems', async () => {
  await page.getByRole('button', { name: /添加/ }).first().tap()
  const d = dialog()
  await d.getByRole('button', { name: /^手动/ }).tap()
  for (const entry of [
    { title: 'V1A', tags: 'v1, 手机', note: 'v1 备注' },
    { title: 'V1B', tags: '', note: '' },
  ]) {
    await d.locator('[data-testid="manual-title"]').fill(entry.title)
    await d.locator('[data-testid="manual-tags"]').fill(entry.tags)
    await d.locator('[data-testid="manual-note"]').fill(entry.note)
    if (entry.title === 'V1A') {
      await d.locator('[data-testid="cover-file"]').setInputFiles(resolve('reports/test-cover.png'))
      await page.waitForTimeout(500)
    }
    await d.getByRole('button', { name: '添加到待排序' }).tap()
    await page.waitForTimeout(250)
  }
  await d.getByRole('button', { name: '完成' }).tap()
  await page.waitForTimeout(300)
  return { count: await page.locator('[data-testid^="item-"]').count() }
})

await step('clearBoardMobile', async () => {
  await page.getByRole('button', { name: '菜单' }).tap()
  await dialog().getByRole('button', { name: /清空当前榜单/ }).tap()
  await page.waitForTimeout(300)
  await dialog().getByRole('button', { name: '清空' }).tap()
  await page.waitForTimeout(500)
  const afterClear = await page.locator('[data-testid^="item-"]').count()
  if (afterClear !== 0) throw new Error(`手机清空后还有 ${afterClear} 部`)
  await page.locator('header button[aria-label="撤销"]').tap()
  await page.waitForTimeout(400)
  const afterUndo = await page.locator('[data-testid^="item-"]').count()
  if (afterUndo !== 2) throw new Error(`手机撤销清空后只有 ${afterUndo} 部`)
  return { afterClear, afterUndo }
})

await step('storageDetailsMobile', async () => {
  await page.getByRole('button', { name: '菜单' }).tap()
  await dialog().getByRole('button', { name: /存储明细/ }).tap()
  await page.waitForTimeout(400)
  const d = dialog()
  const text = await d.locator('[data-testid="storage-dialog"]').innerText()
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('存储明细横向溢出')
  for (const needle of ['榜单数', '作品总数', '榜单数据', '各榜单', '当前', '本地封面明细']) {
    if (!text.includes(needle)) throw new Error(`存储明细缺少：${needle}`)
  }
  await page.screenshot({ path: 'reports/v1-mobile-storage.png' })
  await d.getByRole('button', { name: '关闭' }).last().tap()
  return { text: text.slice(0, 300), m }
})

await step('palettesMobile', async () => {
  await page.getByRole('button', { name: '档位', exact: true }).tap()
  const d = dialog()
  const count = await d.locator('[data-testid^="palette-"]').count()
  const m = await metrics()
  if (count < 12) throw new Error(`配色数量太少：${count}`)
  if (m.scrollWidth > m.innerWidth) throw new Error('配色区域横向溢出')
  await page.screenshot({ path: 'reports/v1-mobile-palettes.png' })
  await d.getByRole('button', { name: '取消' }).tap()
  return { count, m }
})

results.errors = errors
writeFileSync('reports/v1-mobile-report.json', JSON.stringify(results, null, 2), 'utf8')
console.log(JSON.stringify(results, null, 2))
await context.close()
