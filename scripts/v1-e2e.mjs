import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-v1-'))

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
  viewport: { width: 1280, height: 900 },
  locale: 'zh-CN',
  acceptDownloads: true,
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

await page.goto(appUrl, { waitUntil: 'load' })
await page.waitForTimeout(900)

await step('addItems', async () => {
  await page.getByRole('button', { name: /添加作品/ }).first().click()
  const d = dialog()
  await d.getByRole('button', { name: /^手动/ }).click()
  for (const entry of [
    { title: '清空A', tags: '清空, 测试', note: '清空前备注' },
    { title: '清空B', tags: '', note: '' },
    { title: '清空C', tags: '', note: '' },
  ]) {
    await d.locator('[data-testid="manual-title"]').fill(entry.title)
    await d.locator('[data-testid="manual-tags"]').fill(entry.tags)
    await d.locator('[data-testid="manual-note"]').fill(entry.note)
    if (entry.title === '清空A') {
      await d.locator('[data-testid="cover-file"]').setInputFiles(resolve('reports/test-cover.png'))
      await page.waitForTimeout(500)
    }
    await d.getByRole('button', { name: '添加到待排序' }).click()
    await page.waitForTimeout(250)
  }
  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(300)
  const count = await page.locator('[data-testid^="item-"]').count()
  if (count !== 3) throw new Error(`添加数量不对：${count}`)
  return { count }
})

await step('clearBoard', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  await dialog().getByRole('button', { name: /清空当前榜单/ }).click()
  await page.waitForTimeout(400)
  const confirm = dialog()
  const text = await confirm.innerText()
  if (!text.includes('档位会保留')) throw new Error('清空确认文案不对')
  await confirm.getByRole('button', { name: '清空' }).click()
  await page.waitForTimeout(600)
  const afterClear = await page.locator('[data-testid^="item-"]').count()
  const tierCount = await page.locator('[data-testid^="tier-"]').count()
  if (afterClear !== 0) throw new Error(`清空后还有 ${afterClear} 部作品`)
  if (tierCount !== 5) throw new Error(`清空后档位数量不对：${tierCount}`)

  await page.locator('header button[aria-label="撤销"]').click()
  await page.waitForTimeout(500)
  const afterUndo = await page.locator('[data-testid^="item-"]').count()
  if (afterUndo !== 3) throw new Error(`撤销清空后只有 ${afterUndo} 部`)
  return { text: text.slice(0, 120), afterClear, tierCount, afterUndo }
})

await step('storageDetails', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  await dialog().getByRole('button', { name: /存储明细/ }).click()
  await page.waitForTimeout(500)
  const d = dialog()
  const text = await d.locator('[data-testid="storage-dialog"]').innerText()
  for (const needle of ['榜单数', '作品总数', '榜单数据', '各榜单', '当前', '本地封面明细', '1 张']) {
    if (!text.includes(needle)) throw new Error(`存储明细缺少：${needle}`)
  }
  if (!text.includes('清空A')) throw new Error('存储明细没有本地封面条目')
  await d.getByRole('button', { name: '关闭' }).last().click()
  return { text: text.slice(0, 500) }
})

await step('morePalettes', async () => {
  await page.getByRole('button', { name: '档位', exact: true }).click()
  const d = dialog()
  const paletteCount = await d.locator('[data-testid^="palette-"]').count()
  await d.locator('[data-testid="palette-neon"]').click()
  await d.getByRole('button', { name: '保存' }).click()
  await page.waitForTimeout(500)
  const label = page.locator('[data-testid^="tier-"]').first().locator('.tier-label')
  const bg = await label.evaluate((el) => getComputedStyle(el).backgroundColor)
  if (bg !== 'rgb(255, 45, 141)') throw new Error(`霓虹配色没有应用：${bg}`)
  await page.locator('header button[aria-label="撤销"]').click()
  await page.waitForTimeout(400)
  return { bg, paletteCount }
})

results.errors = errors
writeFileSync('reports/v1-e2e-report.json', JSON.stringify(results, null, 2), 'utf8')
console.log(JSON.stringify(results, null, 2))
await context.close()
