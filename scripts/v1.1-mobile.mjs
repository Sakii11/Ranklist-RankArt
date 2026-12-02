import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'rankart-v11-mobile-'))

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: EDGE,
  headless: true,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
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

await step('layout', async () => {
  const value = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }))
  if (value.scrollWidth > value.innerWidth || value.bodyScrollWidth > value.innerWidth) {
    throw new Error(`横向溢出：${JSON.stringify(value)}`)
  }
  return value
})

await step('createCharacterBoard', async () => {
  await page.getByRole('button', { name: /新榜/ }).click()
  const d = dialog()
  await d.locator('[data-testid="new-board-name"]').fill('手机人物榜')
  await d.locator('[data-testid="board-kind-character"]').click()
  await d.locator('[data-testid="new-board-create"]').click()
  await page.waitForTimeout(500)
  const header = await page.locator('header').innerText()
  if (!header.includes('人物榜')) {
    throw new Error('手机端没有切换为人物榜')
  }
  return header.slice(0, 80)
})

await step('manualCharacters', async () => {
  await page.getByRole('button', { name: /添加角色/ }).first().click()
  const d = dialog()
  await d.getByRole('button', { name: /^手动/ }).click()
  await d.locator('[data-testid="character-name"]').fill('手机角色一号')
  await d.locator('[data-testid="character-original"]').fill('Mobile Character One')
  await d.locator('[data-testid="character-work"]').fill('一部名字很长的测试作品用来检查手机端换行')
  await d.locator('[data-testid="character-role"]').selectOption({ label: '主角' })
  await d
    .locator('[data-testid="character-actors"]')
    .fill('声优甲, 声优乙, Voice Actor With A Very Long Name')
  await d.locator('[data-testid="character-tags"]').fill('手机, 测试')
  await d.locator('[data-testid="character-note"]').fill('390px 下的角色卡片与统计')
  await d.getByRole('button', { name: '添加到待排序' }).click()
  await page.waitForTimeout(300)

  await d.locator('[data-testid="character-name"]').fill('手机角色二号')
  await d.locator('[data-testid="character-role"]').selectOption({ label: '配角' })
  await d.getByRole('button', { name: '添加到待排序' }).click()
  await page.waitForTimeout(300)
  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(400)

  const count = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (count !== 2) throw new Error(`手动角色数量不对：${count}`)
  return { count }
})

await step('noOverflowAfterContent', async () => {
  const value = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }))
  if (value.scrollWidth > value.innerWidth || value.bodyScrollWidth > value.innerWidth) {
    throw new Error(`内容溢出：${JSON.stringify(value)}`)
  }
  return value
})

await step('characterSheetAndStats', async () => {
  const pool = page.locator('[data-testid="pool"]')
  await pool.locator('button[aria-label^="查看 "]').first().click()
  const sheet = dialog()
  const sheetText = await sheet.innerText()
  await sheet.getByRole('button', { name: '关闭' }).click()
  if (!sheetText.includes('主角') || !sheetText.includes('CV')) {
    throw new Error('角色弹层缺少定位或 CV')
  }

  await page.getByRole('button', { name: '统计', exact: true }).click()
  const stats = dialog()
  const statsText = await stats.locator('[data-testid="stats-dialog"]').innerText()
  await stats.getByRole('button', { name: '关闭' }).last().click()
  if (!statsText.includes('总角色') || !statsText.includes('作品分布')) {
    throw new Error('人物统计内容不完整')
  }
  return { sheetText: sheetText.slice(0, 180), statsText: statsText.slice(0, 300) }
})

await step('exportPng', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  await dialog().getByRole('button', { name: /导出图片 PNG/ }).click()
  await page.waitForTimeout(400)
  const exportDialog = dialog()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 90000 }),
    exportDialog.locator('[data-testid="export-confirm"]').click(),
  ])
  const target = resolve('reports/v1.1-mobile-export.png')
  await download.saveAs(target)
  return { filename: download.suggestedFilename(), size: statSync(target).size }
})

await page.screenshot({ path: 'reports/v1.1-mobile.png', fullPage: true })
results.errors = errors
writeFileSync('reports/v1.1-mobile-report.json', JSON.stringify(results, null, 2), 'utf8')
console.log(JSON.stringify(results, null, 2))
await context.close()
