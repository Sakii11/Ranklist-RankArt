import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m1-'))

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

function dialog() {
  return page.getByRole('dialog').last()
}

async function closeDialog() {
  const d = dialog()
  const done = d.getByRole('button', { name: '完成' })
  if (await done.count()) {
    await done.click()
  } else {
    await d.getByRole('button', { name: '关闭' }).click().catch(() => {})
  }
  await page.waitForTimeout(200)
}

async function addManual(title) {
  await page.getByRole('button', { name: /添加作品/ }).first().click()
  const d = dialog()
  await d.getByRole('button', { name: /^手动/ }).click()
  await d.locator('[data-testid="manual-title"]').fill(title)
  await d.getByRole('button', { name: '添加到待排序' }).click()
  await page.waitForTimeout(250)
}

await page.goto(appUrl, { waitUntil: 'load' })
await page.waitForTimeout(1000)

await step('initial', async () => {
  const text = await page.locator('body').innerText()
  return {
    hasTitle: text.includes('我的 ACGN 榜单'),
    tierCount: await page.locator('[data-testid^="tier-"]').count(),
    poolText: await page.locator('[data-testid="pool"]').innerText(),
  }
})

await step('addManualA', async () => {
  await addManual('测试作品 A')
  const d = dialog()
  const addedText = await d.innerText()
  await closeDialog()
  return {
    dialogText: addedText.slice(0, 200),
    poolHasA: (await page.locator('[data-testid="pool"]').innerText()).includes('测试作品 A'),
  }
})

await step('addManualB', async () => {
  await addManual('测试作品 B')
  await closeDialog()
  return {
    poolText: (await page.locator('[data-testid="pool"]').innerText()).slice(0, 200),
  }
})

await step('dragToLastTier', async () => {
  const handle = page.locator('button[aria-label="拖动 测试作品 A"]')
  const tier = page.locator('[data-testid^="tier-"]').last()
  await page.locator('[data-testid="pool"]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  const hb = await handle.boundingBox()
  const tb = await tier.boundingBox()
  if (!hb || !tb) throw new Error('找不到拖拽坐标')
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(120)
  await page.mouse.move(hb.x + hb.width / 2 + 12, hb.y + hb.height / 2 + 12, { steps: 6 })
  await page.waitForTimeout(120)
  await page.mouse.move(tb.x + 60, tb.y + 50, { steps: 20 })
  await page.waitForTimeout(200)
  await page.mouse.up()
  await page.waitForTimeout(600)
  const lastTierText = (await tier.innerText()).slice(0, 160)
  const poolText = (await page.locator('[data-testid="pool"]').innerText()).slice(0, 160)
  if (!lastTierText.includes('测试作品 A')) {
    throw new Error(`拖拽失败，最后档位内容：${lastTierText}`)
  }
  return { lastTierText, poolText }
})

await step('undo', async () => {
  await page.locator('header button[aria-label="撤销"]').click()
  await page.waitForTimeout(400)
  return {
    poolHasA: (await page.locator('[data-testid="pool"]').innerText()).includes('测试作品 A'),
  }
})

await step('moveWithSheet', async () => {
  await page.locator('[data-testid="pool"]').scrollIntoViewIfNeeded()
  await page.locator('button[aria-label="查看 测试作品 A"]').click()
  const d = dialog()
  await d.getByRole('button', { name: /顶级/ }).click()
  await page.waitForTimeout(400)
  const topTier = page.locator('[data-testid^="tier-"]').nth(1)
  return {
    topTierText: (await topTier.innerText()).slice(0, 160),
  }
})

await step('persistReload', async () => {
  await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(1200)
  const text = await page.locator('body').innerText()
  return { hasA: text.includes('测试作品 A'), hasB: text.includes('测试作品 B') }
})

await step('searchBangumi', async () => {
  await page.getByRole('button', { name: /添加作品/ }).first().click()
  const d = dialog()
  await d.locator('[data-testid="search-input"]').fill('孤独摇滚')
  await d.locator('[data-testid^="search-hit-"]').first().waitFor({ timeout: 35000 })
  const hitCount = await d.locator('[data-testid^="search-hit-"]').count()
  const first = d.locator('[data-testid^="search-hit-"]').first()
  const firstText = (await first.innerText()).slice(0, 120)
  await first.click()
  await page.waitForTimeout(300)
  const added = (await first.getAttribute('aria-pressed')) === 'true'
  const poolAfterAdd = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  await first.click()
  await page.waitForTimeout(300)
  const removed = (await first.getAttribute('aria-pressed')) === 'false'
  const poolAfterRemove = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  await first.click()
  await page.waitForTimeout(300)
  const readded = (await first.getAttribute('aria-pressed')) === 'true'
  await closeDialog()
  return { hitCount, firstText, added, removed, readded, poolAfterAdd, poolAfterRemove }
})

await step('exportPng', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  const d = dialog()
  await d.getByRole('button', { name: /导出图片 PNG/ }).click()
  await page.waitForTimeout(500)
  const exportDialog = page.getByRole('dialog').last()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 90000 }),
    exportDialog.locator('[data-testid="export-confirm"]').click(),
  ])
  const target = resolve('reports/m1-export.png')
  await download.saveAs(target)
  return { path: target, size: statSync(target).size }
})

await step('exportJson', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  const d = dialog()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    d.getByRole('button', { name: /导出当前榜单 JSON/ }).click(),
  ])
  const target = resolve('reports/m1-board.json')
  await download.saveAs(target)
  return { path: target, size: statSync(target).size }
})

await step('importJson', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  const d = dialog()
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    d.getByRole('button', { name: /导入 JSON/ }).click(),
  ])
  await chooser.setFiles(resolve('reports/m1-board.json'))
  await page.waitForTimeout(1200)
  const text = await page.locator('body').innerText()
  return { title: await page.locator('header input[aria-label="榜单名称"]').inputValue(), hasImported: text.includes('（导入）') }
})

await step('tierSettings', async () => {
  await page.getByRole('button', { name: '档位', exact: true }).click()
  const d = dialog()
  await d.getByRole('button', { name: /添加档位/ }).click()
  const inputs = d.locator('input[aria-label="档位名称"]')
  const count = await inputs.count()
  await inputs.nth(count - 1).fill('神')
  await d.getByRole('button', { name: '保存' }).click()
  await page.waitForTimeout(500)
  return { tierCount: await page.locator('[data-testid^="tier-"]').count(), bodyHasShen: (await page.locator('body').innerText()).includes('神') }
})

await step('newBoard', async () => {
  await page.getByRole('button', { name: /新榜/ }).click()
  const d = dialog()
  await d.locator('[data-testid="new-board-name"]').fill('测试新榜')
  await d.locator('[data-testid="new-board-create"]').click()
  await page.waitForTimeout(400)
  return {
    title: await page.locator('header input[aria-label="榜单名称"]').inputValue(),
    tierCount: await page.locator('[data-testid^="tier-"]').count(),
  }
})

results.errors = errors
writeFileSync('reports/m1-e2e-report.json', JSON.stringify(results, null, 2), 'utf8')
await page.screenshot({ path: 'reports/m1-desktop.png', fullPage: true })
console.log(JSON.stringify(results, null, 2))
await context.close()
