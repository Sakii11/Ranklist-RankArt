import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m3-mobile-'))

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
    { title: '移动A', tags: '移动, 标签', note: '手机备注 A' },
    { title: '移动B', tags: '第二', note: '手机备注 B' },
  ]) {
    await d.locator('[data-testid="manual-title"]').fill(entry.title)
    await d.locator('[data-testid="manual-tags"]').fill(entry.tags)
    await d.locator('[data-testid="manual-note"]').fill(entry.note)
    await d.getByRole('button', { name: '添加到待排序' }).tap()
    await page.waitForTimeout(250)
  }
  await d.getByRole('button', { name: '完成' }).tap()
  await page.waitForTimeout(400)
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('添加后横向溢出')
  return { m, count: await page.locator('[data-testid^="item-"]').count() }
})

await step('multiSelectMove', async () => {
  await page.locator('[data-testid="select-mode"]').tap()
  await page.locator('button[aria-label="选择 移动A"]').tap()
  await page.locator('button[aria-label="选择 移动B"]').tap()
  await page.waitForTimeout(200)
  const m = await metrics()
  if (m.scrollWidth > m.innerWidth) throw new Error('多选栏横向溢出')
  await page.screenshot({ path: 'reports/m3-mobile-select.png' })
  await page.locator('[data-testid="bulk-target"]').selectOption({ label: '顶级' })
  await page.locator('[data-testid="bulk-move"]').tap()
  await page.waitForTimeout(500)
  const tierText = await page.locator('[data-testid^="tier-"]').nth(1).innerText()
  if (!tierText.includes('移动A') || !tierText.includes('移动B')) {
    throw new Error('手机批量移动失败')
  }
  return { tierText: tierText.slice(0, 100) }
})

await step('collapseTemplate', async () => {
  await page.locator('[data-testid^="collapse-"]').first().tap()
  await page.waitForTimeout(300)
  const collapsed = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (!collapsed.includes('已折叠')) throw new Error('手机档位没有折叠')

  await page.getByRole('button', { name: '档位', exact: true }).tap()
  const d = dialog()
  await d.locator('[data-testid="template-sabcd"]').tap()
  await d.getByRole('button', { name: '保存' }).tap()
  await page.waitForTimeout(500)
  const labels = await page.locator('[data-testid^="tier-"]').evaluateAll((nodes) =>
    nodes.map((node) => node.textContent || ''),
  )
  if (labels.length !== 5 || !labels[0].includes('S')) throw new Error('手机模板应用失败')
  await page.locator('header button[aria-label="撤销"]').tap()
  await page.waitForTimeout(400)
  return { collapsed: collapsed.slice(0, 40), labels: labels.map((x) => x.slice(0, 10)) }
})

await step('notesAndLight', async () => {
  await page.locator('button[aria-label="查看 移动A"]').tap()
  const sheet = dialog()
  const text = await sheet.innerText()
  if (!text.includes('#移动') || !text.includes('手机备注 A')) {
    throw new Error('手机作品弹层没有显示标签/备注')
  }
  await sheet.getByRole('button', { name: '关闭' }).tap()
  await page.waitForTimeout(200)

  await page.getByRole('button', { name: '切换到浅色主题' }).tap()
  await page.waitForTimeout(500)
  const theme = await page.evaluate(() => document.documentElement.dataset.theme)
  const m = await metrics()
  if (theme !== 'light') throw new Error('手机浅色主题切换失败')
  if (m.scrollWidth > m.innerWidth) throw new Error('浅色主题横向溢出')
  await page.screenshot({ path: 'reports/m3-mobile-light.png', fullPage: true })
  return { theme, m, hasTag: text.includes('#移动'), hasNote: text.includes('手机备注 A') }
})

results.errors = errors
writeFileSync('reports/m3-mobile-report.json', JSON.stringify(results, null, 2), 'utf8')
console.log(JSON.stringify(results, null, 2))
await context.close()
