import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m4-'))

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
    { title: '统计A', tags: '神作, 测试', note: 'M4 备注 A' },
    { title: '统计B', tags: '一般', note: '' },
    { title: '封面C', tags: '', note: '' },
  ]) {
    await d.locator('[data-testid="manual-title"]').fill(entry.title)
    await d.locator('[data-testid="manual-tags"]').fill(entry.tags)
    await d.locator('[data-testid="manual-note"]').fill(entry.note)
    if (entry.title === '封面C') {
      await d.locator('[data-testid="cover-file"]').setInputFiles(resolve('reports/test-cover.png'))
      await page.waitForTimeout(600)
    }
    await d.getByRole('button', { name: '添加到待排序' }).click()
    await page.waitForTimeout(250)
  }
  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(300)

  await page.getByRole('button', { name: /添加作品/ }).first().click()
  const search = dialog()
  await search.locator('[data-testid="search-input"]').fill('253')
  await search.getByRole('button', { name: /ID \/ 链接/ }).click()
  await search.getByPlaceholder('bgm.tv/subject/253 或 253').fill('253')
  await search.locator('[data-testid="subject-id-add"]').click()
  await page.waitForFunction(
    () => (document.querySelector('[data-testid="pool"]')?.textContent || '').includes('星际牛仔'),
    undefined,
    { timeout: 25000 },
  )
  await search.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(300)

  const count = await page.locator('[data-testid^="item-"]').count()
  if (count !== 4) throw new Error(`添加数量不对：${count}`)
  return { count }
})

await step('itemDrag', async () => {
  await page.locator('[data-testid="pool"]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  const handle = page.locator('button[aria-label="拖动 统计A"]')
  const tier = page.locator('[data-testid^="tier-"]').last()
  const hb = await handle.boundingBox()
  const tb = await tier.boundingBox()
  if (!hb || !tb) throw new Error('找不到物品拖拽坐标')
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(120)
  await page.mouse.move(hb.x + hb.width / 2 + 12, hb.y + hb.height / 2 + 12, { steps: 5 })
  await page.waitForTimeout(120)
  await page.mouse.move(tb.x + 60, tb.y + 50, { steps: 18 })
  await page.waitForTimeout(200)
  await page.mouse.up()
  await page.waitForTimeout(600)
  const text = await tier.innerText()
  if (!text.includes('统计A')) throw new Error('物品拖拽到档位失败')
  return { tierText: text.slice(0, 100) }
})

await step('stats', async () => {
  await page.getByRole('button', { name: '统计', exact: true }).click()
  await page.waitForTimeout(400)
  const d = dialog()
  const text = await d.locator('[data-testid="stats-dialog"]').innerText()
  if (!text.includes('总作品') || !text.includes('4')) throw new Error('统计总作品不对')
  if (!text.includes('平均 Bangumi 评分') || !text.includes('9.1')) {
    throw new Error('统计平均分不对')
  }
  if (!text.includes('拉') || !text.includes('神作')) throw new Error('统计分布/标签缺失')
  await d.getByRole('button', { name: '关闭' }).last().click()
  return { text: text.slice(0, 400) }
})

await step('tierDrag', async () => {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  const grips = page.locator('[data-testid^="grip-"]')
  const firstTier = page.locator('[data-testid^="tier-"]').first()
  const from = await grips.nth(2).boundingBox()
  const to = await firstTier.boundingBox()
  if (!from || !to) throw new Error('找不到档位拖拽坐标')

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(150)
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2 + 10, { steps: 5 })
  await page.waitForTimeout(150)
  await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 18 })
  await page.waitForTimeout(250)
  await page.mouse.up()
  await page.waitForTimeout(700)

  const firstText = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (!firstText.includes('人上人')) throw new Error(`档位拖拽没有生效：${firstText}`)
  await page.locator('header button[aria-label="撤销"]').click()
  await page.waitForTimeout(500)
  const restored = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (!restored.includes('夯')) throw new Error('撤销档位排序失败')
  return { firstText: firstText.slice(0, 60), restored: restored.slice(0, 60) }
})

await step('storageCleanup', async () => {
  await page.getByRole('button', { name: '菜单' }).click()
  const menu = dialog()
  const menuText = await menu.innerText()
  if (!menuText.includes('本地封面占用') || !menuText.includes('1 张')) {
    throw new Error('菜单没有显示本地封面占用')
  }
  await menu.getByRole('button', { name: /存储明细/ }).click()
  await page.waitForTimeout(400)
  const storage = dialog()
  const before = await storage.locator('[data-testid="storage-dialog"]').innerText()
  if (!before.includes('封面C') || !before.includes('1 张')) {
    throw new Error('存储明细列表不对')
  }
  await storage.locator('[data-testid^="clear-cover-"]').first().click()
  await page.waitForTimeout(500)
  const after = await storage.locator('[data-testid="storage-dialog"]').innerText()
  if (!after.includes('0 张')) throw new Error('清除后占用没有归零')
  await storage.getByRole('button', { name: '关闭' }).last().click()

  await page.getByRole('button', { name: '菜单' }).click()
  const again = await dialog().innerText()
  if (!again.includes('0 张')) throw new Error('菜单占用没有同步归零')
  await dialog().getByRole('button', { name: '关闭' }).click()
  return { before: before.slice(0, 300), after: after.slice(0, 200) }
})

await step('templatesColors', async () => {
  await page.getByRole('button', { name: '档位', exact: true }).click()
  const d = dialog()
  await d.locator('[data-testid="template-six"]').click()
  await d.locator('[data-testid="palette-candy"]').click()
  await d.getByRole('button', { name: '保存' }).click()
  await page.waitForTimeout(600)

  const tierCount = await page.locator('[data-testid^="tier-"]').count()
  const firstLabel = page.locator('[data-testid^="tier-"]').first().locator('.tier-label')
  const bg = await firstLabel.evaluate((el) => getComputedStyle(el).backgroundColor)
  const poolCount = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (tierCount !== 6) throw new Error(`模板档位数量不对：${tierCount}`)
  if (bg !== 'rgb(244, 114, 182)') throw new Error(`配色没有应用：${bg}`)
  if (poolCount !== 4) throw new Error(`模板应用后作品没有回待排序：${poolCount}`)

  await page.locator('header button[aria-label="撤销"]').click()
  await page.waitForTimeout(500)
  const restoredCount = await page.locator('[data-testid^="tier-"]').count()
  if (restoredCount !== 5) throw new Error('撤销模板失败')
  return { tierCount, bg, poolCount, restoredCount }
})

await step('storageClearAll', async () => {
  await page.getByRole('button', { name: /添加作品/ }).first().click()
  const add = dialog()
  await add.getByRole('button', { name: /^手动/ }).click()
  await add.locator('[data-testid="manual-title"]').fill('封面D')
  await add.locator('[data-testid="cover-file"]').setInputFiles(resolve('reports/test-cover.png'))
  await page.waitForTimeout(600)
  await add.getByRole('button', { name: '添加到待排序' }).click()
  await page.waitForTimeout(300)
  await add.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(300)

  await page.getByRole('button', { name: '菜单' }).click()
  await dialog().getByRole('button', { name: /存储明细/ }).click()
  await page.waitForTimeout(400)
  const storage = dialog()
  const before = await storage.locator('[data-testid="storage-dialog"]').innerText()
  if (!before.includes('1 张')) throw new Error('清除全部前没有本地封面')
  await storage.locator('[data-testid="clear-all-covers"]').click()
  await storage.locator('[data-testid="clear-all-covers"]').click()
  await page.waitForTimeout(500)
  const after = await storage.locator('[data-testid="storage-dialog"]').innerText()
  if (!after.includes('0 张')) throw new Error('清除全部后没有归零')
  await storage.getByRole('button', { name: '关闭' }).last().click()
  return { before: before.slice(0, 100), after: after.slice(0, 100) }
})

results.errors = errors
writeFileSync('reports/m4-e2e-report.json', JSON.stringify(results, null, 2), 'utf8')
console.log(JSON.stringify(results, null, 2))
await context.close()
