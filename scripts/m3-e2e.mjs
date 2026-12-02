import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m3-'))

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

  const entries = [
    { title: '测试一', tags: '神作, 2025', note: '备注一：这是第一条' },
    { title: '测试二', tags: '一般', note: '备注二：这是第二条' },
    { title: '测试三', tags: '', note: '' },
    { title: '测试四', tags: '', note: '' },
  ]
  for (const entry of entries) {
    await d.locator('[data-testid="manual-title"]').fill(entry.title)
    await d.locator('[data-testid="manual-tags"]').fill(entry.tags)
    await d.locator('[data-testid="manual-note"]').fill(entry.note)
    await d.getByRole('button', { name: '添加到待排序' }).click()
    await page.waitForTimeout(250)
  }

  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(400)
  const count = await page.locator('[data-testid^="item-"]').count()
  if (count !== 4) throw new Error(`手动添加数量不对：${count}`)
  return { count }
})

await step('notesAndTags', async () => {
  await page.locator('button[aria-label="查看 测试一"]').click()
  const d = dialog()
  const sheet = await d.innerText()
  await d.getByRole('button', { name: '关闭' }).click()
  await page.waitForTimeout(200)

  const filter = page.locator('[data-testid="board-filter"]')
  await filter.fill('神作')
  await page.waitForTimeout(300)
  const filtered = await page.locator('[data-testid^="item-"]').count()
  await filter.fill('')
  await page.waitForTimeout(200)
  const all = await page.locator('[data-testid^="item-"]').count()
  if (!sheet.includes('#神作') || !sheet.includes('备注一')) {
    throw new Error('作品弹层没有显示标签/备注')
  }
  if (filtered !== 1) throw new Error(`按标签筛选数量不对：${filtered}`)
  return { hasTag: sheet.includes('#神作'), hasNote: sheet.includes('备注一'), filtered, all }
})

await step('multiSelectMove', async () => {
  await page.locator('[data-testid="select-mode"]').click()
  await page.locator('button[aria-label="选择 测试一"]').click()
  await page.locator('button[aria-label="选择 测试二"]').click()
  await page.waitForTimeout(200)
  const selectedText = await page
    .locator('[data-testid="select-all-visible"]')
    .evaluate((el) => el.parentElement?.innerText || '')
  await page.locator('[data-testid="bulk-target"]').selectOption({ label: '顶级' })
  await page.locator('[data-testid="bulk-move"]').click()
  await page.waitForTimeout(500)
  const tier = page.locator('[data-testid^="tier-"]').nth(1)
  const tierText = await tier.innerText()
  const selectMode = await page.locator('[data-testid="select-mode"]').innerText()
  if (!tierText.includes('测试一') || !tierText.includes('测试二')) {
    throw new Error('批量移动没有进入顶级')
  }
  if (selectMode !== '多选') throw new Error('批量移动后没有退出多选')
  return { selectedText: selectedText.slice(0, 80), tierText: tierText.slice(0, 120) }
})

await step('multiSelectDeleteUndo', async () => {
  await page.locator('[data-testid="select-mode"]').click()
  await page.locator('[data-testid="select-all-visible"]').click()
  await page.waitForTimeout(200)
  await page.locator('[data-testid="bulk-delete"]').click()
  await page.locator('[data-testid="bulk-delete"]').click()
  await page.waitForTimeout(500)
  const afterDelete = await page.locator('[data-testid^="item-"]').count()
  await page.locator('header button[aria-label="撤销"]').click()
  await page.waitForTimeout(500)
  const afterUndo = await page.locator('[data-testid^="item-"]').count()
  if (afterDelete !== 0) throw new Error(`批量删除后还有 ${afterDelete} 部`)
  if (afterUndo !== 4) throw new Error(`撤销批量删除后只有 ${afterUndo} 部`)
  return { afterDelete, afterUndo }
})

await step('collapsePersistence', async () => {
  const toggle = page.locator('[data-testid^="collapse-"]').first()
  await toggle.click()
  await page.waitForTimeout(300)
  const collapsedText = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (!collapsedText.includes('已折叠')) throw new Error('档位没有折叠')

  await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(900)
  const afterReload = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (!afterReload.includes('已折叠')) throw new Error('刷新后折叠状态没有保留')
  await page.locator('[data-testid^="collapse-"]').first().click()
  await page.waitForTimeout(300)
  const expanded = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (expanded.includes('已折叠')) throw new Error('档位没有展开')
  return { collapsedText: collapsedText.slice(0, 60), afterReload: afterReload.slice(0, 60) }
})

await step('tierTemplate', async () => {
  await page.getByRole('button', { name: '档位', exact: true }).click()
  const d = dialog()
  await d.locator('[data-testid="template-sabcd"]').click()
  await d.getByRole('button', { name: '保存' }).click()
  await page.waitForTimeout(500)
  const labels = await page.locator('[data-testid^="tier-"]').evaluateAll((nodes) =>
    nodes.map((node) => node.textContent || ''),
  )
  const poolCount = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (labels.length !== 5 || !labels[0].includes('S') || !labels[4].includes('D')) {
    throw new Error(`模板没有应用：${labels.join(' | ')}`)
  }
  if (poolCount !== 4) throw new Error(`应用模板后作品没有回到待排序：${poolCount}`)

  await page.locator('header button[aria-label="撤销"]').click()
  await page.waitForTimeout(500)
  const restored = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (!restored.includes('夯')) throw new Error('撤销模板后没有恢复原档位')
  return { labels: labels.map((label) => label.slice(0, 12)), poolCount }
})

await step('localCoverUsage', async () => {
  await page.getByRole('button', { name: /添加作品/ }).first().click()
  const d = dialog()
  await d.getByRole('button', { name: /^手动/ }).click()
  await d.locator('[data-testid="manual-title"]').fill('本地封面统计')
  await d.locator('[data-testid="cover-file"]').setInputFiles(resolve('reports/test-cover.png'))
  await page.waitForTimeout(700)
  await d.getByRole('button', { name: '添加到待排序' }).click()
  await page.waitForTimeout(300)
  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(300)

  await page.getByRole('button', { name: '菜单' }).click()
  const menu = dialog()
  const text = await menu.innerText()
  if (!text.includes('本地封面占用') || !text.includes('1 张')) {
    throw new Error('菜单没有显示本地封面占用')
  }
  if (!text.includes('清理：')) throw new Error('菜单没有显示清理说明')
  await menu.getByRole('button', { name: '关闭' }).click()
  return { text: text.slice(0, 500) }
})

await step('lightTheme', async () => {
  await page.getByRole('button', { name: '切换到浅色主题' }).click()
  await page.waitForTimeout(500)
  const theme = await page.evaluate(() => document.documentElement.dataset.theme)
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  if (theme !== 'light') throw new Error(`主题没有切换：${theme}`)
  await page.screenshot({ path: 'reports/m3-light.png', fullPage: true })

  await page.getByRole('button', { name: /添加作品/ }).first().click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'reports/m3-light-add.png' })
  await dialog().getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(300)

  await page.getByRole('button', { name: '菜单' }).click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'reports/m3-light-menu.png' })
  await dialog().getByRole('button', { name: '关闭' }).click()

  await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(900)
  const persisted = await page.evaluate(() => document.documentElement.dataset.theme)
  if (persisted !== 'light') throw new Error('刷新后浅色主题没有保留')
  await page.getByRole('button', { name: '切换到深色主题' }).click()
  await page.waitForTimeout(300)
  const back = await page.evaluate(() => document.documentElement.dataset.theme)
  return { theme, bg, persisted, back }
})

results.errors = errors
writeFileSync('reports/m3-e2e-report.json', JSON.stringify(results, null, 2), 'utf8')
console.log(JSON.stringify(results, null, 2))
await context.close()
