import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-v11-'))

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

await step('createCharacterBoard', async () => {
  await page.getByRole('button', { name: /新榜/ }).click()
  const d = dialog()
  await d.locator('[data-testid="new-board-name"]').fill('人物测试')
  await d.locator('[data-testid="board-kind-character"]').click()
  await d.locator('[data-testid="new-board-create"]').click()
  await page.waitForTimeout(500)
  const header = await page.locator('header').innerText()
  const pool = await page.locator('[data-testid="pool"]').innerText()
  if (!header.includes('人物榜')) throw new Error('没有切换为人物榜')
  if (!header.includes('添加角色')) throw new Error('添加按钮没有变成添加角色')
  if (!pool.includes('还没有待排序的角色')) throw new Error('人物榜空状态不对')
  return { header: header.slice(0, 120), pool: pool.slice(0, 80) }
})

await step('workToCharacter', async () => {
  await page.getByRole('button', { name: /添加角色/ }).first().click()
  const d = dialog()
  await d.locator('[data-testid="character-work-search"]').fill('星际牛仔')
  await d.locator('[data-testid^="character-subject-"]').first().waitFor({ timeout: 30000 })
  const subjectText = (await d.locator('[data-testid^="character-subject-"]').first().innerText()).slice(0, 120)
  await d.locator('[data-testid="character-subject-253"]').click().catch(async () => {
    await d.locator('[data-testid^="character-subject-"]').first().click()
  })
  await d.locator('[data-testid="character-hit-77"]').waitFor({ timeout: 30000 })
  await d.locator('input[placeholder="筛选角色名 / 定位 / CV"]').fill('スパイク')
  await page.waitForTimeout(300)
  await d.locator('[data-testid="character-hit-77"]').click()
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="pool"] [data-testid^="item-"]').length === 1,
    null,
    { timeout: 30000 },
  )
  const poolCount1 = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (poolCount1 !== 1) throw new Error(`单张加入角色失败：${poolCount1}`)
  const label = await page.locator('[data-testid="pool"] button[aria-label^="查看 "]').first().getAttribute('aria-label')
  if (!label || (!label.includes('派克') && !label.includes('スパイク'))) {
    throw new Error(`角色中文名/原名没有写入：${label}`)
  }

  await d.locator('[data-testid="character-hit-77"]').click()
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="pool"] [data-testid^="item-"]').length === 0,
    null,
    { timeout: 30000 },
  )
  const poolAfterRemove = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (poolAfterRemove !== 0) throw new Error('角色再次点击没有移除')

  await d.locator('[data-testid="character-hit-77"]').click()
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="pool"] [data-testid^="item-"]').length === 1,
    null,
    { timeout: 30000 },
  )

  await d.locator('[data-testid="character-select-all"]').click()
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="pool"] [data-testid^="item-"]').length >= 90,
    null,
    { timeout: 30000 },
  )
  const poolAfterAll = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (poolAfterAll < 90) throw new Error(`全选角色数量不对：${poolAfterAll}`)
  await d.getByRole('button', { name: '取消选择' }).click()
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="pool"] [data-testid^="item-"]').length === 0,
    null,
    { timeout: 30000 },
  )
  const poolAfterClear = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (poolAfterClear !== 0) throw new Error(`取消选择后还有 ${poolAfterClear} 位`)

  await d.locator('[data-testid="character-hit-77"]').click()
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="pool"] [data-testid^="item-"]').length === 1,
    null,
    { timeout: 30000 },
  )
  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(400)
  const poolCount = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (poolCount !== 1) throw new Error(`关闭后待排序角色数量不对：${poolCount}`)
  return { subjectText, label, poolAfterAll, poolCount }
})

await step('characterSearch', async () => {
  await page.getByRole('button', { name: /添加角色/ }).first().click()
  const d = dialog()
  await d.getByRole('button', { name: /^人物/ }).click()
  await d.locator('[data-testid="character-search-input"]').fill('faye')
  await d.locator('[data-testid^="character-search-hit-"]').first().waitFor({ timeout: 30000 })
  const count = await d.locator('[data-testid^="character-search-hit-"]').count()
  const firstText = (await d.locator('[data-testid^="character-search-hit-"]').first().innerText()).slice(0, 120)
  await d.locator('[data-testid^="character-search-hit-"]').first().click()
  await page
    .locator('[data-testid="pool"] button[aria-label="查看 Faye"]')
    .first()
    .waitFor({ timeout: 30000 })
  const poolCount = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (poolCount < 2) throw new Error(`直接人物搜索加入失败：${poolCount}`)
  const fayeText = await page
    .locator('[data-testid="pool"] button[aria-label="查看 Faye"]')
    .first()
    .innerText()
  if (fayeText.includes('Bangumi 角色') || fayeText.split('\n').length < 3) {
    throw new Error(`直接搜索没有补作品信息：${fayeText}`)
  }
  await d.getByRole('button', { name: '完成' }).click()
  return { count, firstText, poolCount, fayeText }
})

await step('manualCharacter', async () => {
  await page.getByRole('button', { name: /添加角色/ }).first().click()
  const d = dialog()
  await d.getByRole('button', { name: /^手动/ }).click()
  await d.locator('[data-testid="character-name"]').fill('手动角色')
  await d.locator('[data-testid="character-original"]').fill('Manual Character')
  await d.locator('[data-testid="character-work"]').fill('手动作品')
  await d.locator('[data-testid="character-role"]').selectOption({ label: '主角' })
  await d.locator('[data-testid="character-actors"]').fill('CV A, CV B')
  await d.locator('[data-testid="character-tags"]').fill('手动, 测试')
  await d.locator('[data-testid="character-note"]').fill('v1.1 手动角色')
  await d.getByRole('button', { name: '添加到待排序' }).click()
  await page.waitForTimeout(400)
  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(400)
  const count = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (count < 3) throw new Error(`手动角色添加失败：${count}`)
  return { count }
})

await step('characterSheetFilterStats', async () => {
  const pool = page.locator('[data-testid="pool"]')
  const label = await pool.locator('button[aria-label^="查看 "]').first().getAttribute('aria-label')
  await pool.locator('button[aria-label^="查看 "]').first().click()
  const sheet = dialog()
  const text = await sheet.innerText()
  await sheet.getByRole('button', { name: '关闭' }).click()
  if (!text.includes('CV') && !text.includes('角色')) throw new Error('角色弹层缺少信息')

  const filter = page.locator('[data-testid="board-filter"]')
  await filter.fill('手动')
  await page.waitForTimeout(300)
  const filtered = await page.locator('[data-testid^="item-"]').count()
  await filter.fill('')
  await page.waitForTimeout(200)

  await page.getByRole('button', { name: '统计', exact: true }).click()
  const stats = dialog()
  const statsText = await stats.locator('[data-testid="stats-dialog"]').innerText()
  await stats.getByRole('button', { name: '关闭' }).last().click()
  if (!statsText.includes('总角色') || !statsText.includes('角色定位') || !statsText.includes('作品分布')) {
    throw new Error('人物统计缺少内容')
  }
  if (statsText.includes('平均 Bangumi 评分')) throw new Error('人物统计不应出现平均分')
  return { label, text: text.slice(0, 250), filtered, statsText: statsText.slice(0, 400) }
})

await step('characterExport', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  await dialog().getByRole('button', { name: /导出图片 PNG/ }).click()
  await page.waitForTimeout(400)
  const exportDialog = dialog()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 90000 }),
    exportDialog.locator('[data-testid="export-confirm"]').click(),
  ])
  const target = resolve('reports/v1.1-character-export.png')
  await download.saveAs(target)
  return { filename: download.suggestedFilename(), size: statSync(target).size }
})

await step('persistReload', async () => {
  await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(1000)
  const header = await page.locator('header').innerText()
  const pool = await page.locator('[data-testid="pool"]').innerText()
  if (!header.includes('人物榜')) throw new Error('刷新后人物榜没有保留')
  if (!(await page.locator('[data-testid="pool"] [data-testid^="item-"]').count())) {
    throw new Error('刷新后角色丢失')
  }
  return { header: header.slice(0, 80), pool: pool.slice(0, 100) }
})

results.errors = errors
writeFileSync('reports/v1.1-e2e-report.json', JSON.stringify(results, null, 2), 'utf8')
await page.screenshot({ path: 'reports/v1.1-character-board.png', fullPage: true })
console.log(JSON.stringify(results, null, 2))
await context.close()
