import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m2-'))

// 1x1 PNG，用来测试本地封面上传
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

async function openAdd(tab) {
  await page.getByRole('button', { name: /添加作品/ }).first().click()
  const d = dialog()
  if (tab) await d.getByRole('button', { name: new RegExp('^' + tab) }).click()
  return d
}

async function closeAdd() {
  await page.getByRole('dialog').last().getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(300)
}

await page.goto(appUrl, { waitUntil: 'load' })
await page.waitForTimeout(1000)

await step('searchLoadMore', async () => {
  const d = await openAdd('搜索')
  await d.locator('[data-testid="search-input"]').fill('魔法')
  await d.locator('[data-testid^="search-hit-"]').first().waitFor({ timeout: 30000 })
  const before = await d.locator('[data-testid^="search-hit-"]').count()
  const loadMore = d.locator('[data-testid="search-load-more"]')
  await loadMore.waitFor({ timeout: 10000 })
  await loadMore.click()
  await page.waitForFunction(
    (previous) =>
      document.querySelectorAll('[data-testid^="search-hit-"]').length > previous,
    before,
    { timeout: 25000 },
  )
  const after = await d.locator('[data-testid^="search-hit-"]').count()
  if (after <= before) throw new Error(`加载更多没有增加结果：${before} -> ${after}`)
  return { before, after }
})

await step('searchToggle', async () => {
  const d = dialog()
  const total = await d.locator('[data-testid^="search-hit-"]').count()
  const first = d.locator('[data-testid^="search-hit-"]').first()

  await first.click()
  await page.waitForTimeout(300)
  const afterAdd = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  const pressedAfterAdd = await first.getAttribute('aria-pressed')

  await first.click()
  await page.waitForTimeout(300)
  const afterRemove = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  const pressedAfterRemove = await first.getAttribute('aria-pressed')

  await d.locator('[data-testid="search-select-all"]').click()
  await page.waitForFunction(
    (n) =>
      document.querySelectorAll('[data-testid^="search-hit-"][aria-pressed="true"]').length === n,
    total,
    { timeout: 15000 },
  )
  const afterSelectAll = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()

  await d.locator('[data-testid="search-deselect-all"]').click()
  await page.waitForFunction(
    () =>
      document.querySelectorAll('[data-testid^="search-hit-"][aria-pressed="true"]').length === 0,
    undefined,
    { timeout: 15000 },
  )
  const afterDeselectAll = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  await closeAdd()

  if (afterAdd !== 1 || afterRemove !== 0) {
    throw new Error(`搜索单张切换失败：${afterAdd} -> ${afterRemove}`)
  }
  if (pressedAfterAdd !== 'true' || pressedAfterRemove !== 'false') {
    throw new Error('搜索卡片的选中状态没有切换')
  }
  if (afterSelectAll !== total) {
    throw new Error(`搜索全选数量不对：${afterSelectAll}/${total}`)
  }
  if (afterDeselectAll !== 0) {
    throw new Error(`搜索取消选择后还有 ${afterDeselectAll} 部`)
  }
  return { total, afterAdd, afterRemove, afterSelectAll, afterDeselectAll }
})

await step('collectionImport', async () => {
  const d = await openAdd('收藏')
  await d.locator('[data-testid="collection-username"]').fill('sai')
  await d.locator('[data-testid="collection-load"]').click()
  await d.locator('[data-testid^="collection-hit-"]').first().waitFor({ timeout: 40000 })
  const count = await d.locator('[data-testid^="collection-hit-"]').count()
  if (count < 3) throw new Error(`收藏只加载了 ${count} 条`)
  const first = d.locator('[data-testid^="collection-hit-"]').nth(0)
  const second = d.locator('[data-testid^="collection-hit-"]').nth(1)
  const firstTitle = (await first.innerText()).slice(0, 80)

  await first.click()
  await page.waitForTimeout(300)
  const afterAdd = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  await first.click()
  await page.waitForTimeout(300)
  const afterRemove = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (afterAdd !== 1 || afterRemove !== 0) {
    throw new Error(`收藏单张切换失败：${afterAdd} -> ${afterRemove}`)
  }

  await first.click()
  await second.click()
  await page.waitForTimeout(300)

  await d.locator('[data-testid="collection-select-all"]').click()
  await page.waitForTimeout(600)
  const afterSelectAll = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (afterSelectAll < count) throw new Error(`收藏全选没有加入全部：${afterSelectAll}/${count}`)

  await d.locator('[data-testid="collection-deselect-all"]').click()
  await page.waitForTimeout(600)
  const afterDeselectAll = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (afterDeselectAll !== 0) throw new Error(`收藏全选取消后仍有 ${afterDeselectAll} 部`)

  await first.click()
  await second.click()
  await page.waitForTimeout(300)
  await closeAdd()
  const poolCount = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (poolCount !== 2) throw new Error(`收藏导入后待排序数量不对：${poolCount}`)
  return { count, firstTitle, afterAdd, afterRemove, afterSelectAll, afterDeselectAll, poolCount }
})

await step('subjectIdAdd', async () => {
  const d = await openAdd('搜索')
  await d.getByRole('button', { name: /ID \/ 链接/ }).click()
  await d.getByPlaceholder('bgm.tv/subject/253 或 253').fill('https://bgm.tv/subject/253')
  await d.locator('[data-testid="subject-id-add"]').click()
  await page.waitForFunction(
    () => (document.querySelector('[data-testid="pool"]')?.textContent || '').includes('星际牛仔'),
    undefined,
    { timeout: 25000 },
  )
  await closeAdd()
  const text = await page.locator('[data-testid="pool"]').innerText()
  if (!text.includes('星际牛仔')) throw new Error('按 ID 添加没有出现星际牛仔')
  return { hasCowboy: true }
})

await step('boardFilter', async () => {
  const filter = page.locator('[data-testid="board-filter"]')
  await filter.fill('星际')
  await page.waitForTimeout(400)
  const visible = await page.locator('[data-testid^="item-"]').count()
  const body = await page.locator('body').innerText()
  await filter.fill('')
  await page.waitForTimeout(300)
  const all = await page.locator('[data-testid^="item-"]').count()
  if (visible !== 1) throw new Error(`筛选后应只有 1 张卡，实际 ${visible}`)
  if (!body.includes('1 /')) throw new Error('筛选计数没有显示')
  return { visible, all }
})

await step('localCoverUpload', async () => {
  const d = await openAdd('手动')
  await d.locator('[data-testid="manual-title"]').fill('本地封面测试')
  await d.locator('[data-testid="cover-file"]').setInputFiles(resolve('reports/test-cover.png'))
  await page.waitForTimeout(800)
  const inputValue = await d.locator('input[readonly]').inputValue().catch(() => '')
  await d.getByRole('button', { name: '添加到待排序' }).click()
  await page.waitForTimeout(500)
  await closeAdd()
  const card = page.locator('button[aria-label="查看 本地封面测试"]')
  await card.waitFor({ timeout: 5000 })
  const src = await card.locator('img').getAttribute('src')
  if (!src || !src.startsWith('data:image/')) throw new Error('本地封面没有以 data URL 保存')
  return { inputValue, coverPrefix: src.slice(0, 30), coverLength: src.length }
})

async function exportOnce(theme, filename) {
  await page.getByRole('button', { name: '菜单' }).click()
  const menu = dialog()
  await menu.getByRole('button', { name: /导出图片 PNG/ }).click()
  await page.waitForTimeout(400)
  const exportDialog = dialog()
  await exportDialog.locator(`[data-testid="export-theme-${theme}"]`).click()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 90000 }),
    exportDialog.locator('[data-testid="export-confirm"]').click(),
  ])
  const target = resolve(filename)
  await download.saveAs(target)
  return { filename: download.suggestedFilename(), size: statSync(target).size }
}

await step('exportThemes', async () => {
  const light = await exportOnce('light', 'reports/m2-export-light.png')
  const dark = await exportOnce('dark', 'reports/m2-export-dark.png')
  if (!light.filename.includes('浅色')) throw new Error(`浅色文件名不对：${light.filename}`)
  if (!dark.filename.includes('深色')) throw new Error(`深色文件名不对：${dark.filename}`)
  return { light, dark }
})

await step('exportAllAndDuplicate', async () => {
  const menu = async () => {
    await page.getByRole('button', { name: '菜单' }).click()
    return dialog()
  }

  let m = await menu()
  const [allDownload] = await Promise.all([
    page.waitForEvent('download'),
    m.getByRole('button', { name: /导出全部榜单 JSON/ }).click(),
  ])
  const allPath = resolve('reports/m2-all-boards.json')
  await allDownload.saveAs(allPath)
  const before = JSON.parse(readFileSync(allPath, 'utf8'))
  if (!Array.isArray(before.boards) || before.boards.length !== 1) {
    throw new Error(`全部榜单导出数量不对：${before.boards?.length}`)
  }

  m = await menu()
  await m.getByRole('button', { name: /复制当前榜单/ }).click()
  await page.waitForTimeout(600)
  const title = await page.locator('header input[aria-label="榜单名称"]').inputValue()
  const boardCount = await page.locator('header select option').count()
  if (!title.includes('副本')) throw new Error(`复制后的标题不对：${title}`)
  if (boardCount !== 2) throw new Error(`复制后榜单数量不对：${boardCount}`)

  m = await menu()
  const [afterDownload] = await Promise.all([
    page.waitForEvent('download'),
    m.getByRole('button', { name: /导出全部榜单 JSON/ }).click(),
  ])
  await afterDownload.saveAs(allPath)
  const after = JSON.parse(readFileSync(allPath, 'utf8'))
  if (!Array.isArray(after.boards) || after.boards.length !== 2) {
    throw new Error(`复制后全部榜单导出数量不对：${after.boards?.length}`)
  }

  return { boardsBefore: before.boards.length, boardsAfter: after.boards.length, title, boardCount }
})

await step('importMultiple', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  const m = dialog()
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    m.getByRole('button', { name: /导入 JSON/ }).click(),
  ])
  await chooser.setFiles(resolve('reports/m2-all-boards.json'))
  await page.waitForTimeout(1200)
  const boardCount = await page.locator('header select option').count()
  if (boardCount < 4) throw new Error(`导入全部榜单后数量不对：${boardCount}`)
  return { boardCount }
})

results.errors = errors
writeFileSync('reports/m2-e2e-report.json', JSON.stringify(results, null, 2), 'utf8')
await page.screenshot({ path: 'reports/m2-desktop.png', fullPage: true })
console.log(JSON.stringify(results, null, 2))
await context.close()
