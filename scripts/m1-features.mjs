import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

mkdirSync('reports', { recursive: true })
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const appUrl = pathToFileURL(resolve('dist/ACGN排行榜.html')).href
const userDataDir = mkdtempSync(join(tmpdir(), 'ranklist-m1-features-'))

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: EDGE,
  headless: true,
  viewport: { width: 1280, height: 900 },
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

await page.goto(appUrl, { waitUntil: 'load' })
await page.waitForTimeout(1000)

await step('batchImport', async () => {
  await page.getByRole('button', { name: /添加作品/ }).first().click()
  const d = dialog()
  await d.getByRole('button', { name: /^批量/ }).click()
  await d.locator('[data-testid="batch-input"]').fill('孤独摇滚\n葬送的芙莉莲\n极乐迪斯科')
  await d.getByRole('button', { name: '开始匹配' }).click()

  await page.waitForFunction(
    () => {
      const buttons = [...document.querySelectorAll('button')]
      const button = buttons.find((b) => (b.textContent || '').includes('加入待排序'))
      return !!button && !button.disabled
    },
    undefined,
    { timeout: 90000 },
  )

  const rows = await d.innerText()
  const addButton = d.getByRole('button', { name: /加入待排序/ })
  const addText = await addButton.innerText()
  await addButton.click()
  await page.waitForTimeout(400)
  await d.getByRole('button', { name: '完成' }).click()
  await page.waitForTimeout(400)

  const poolCount = await page.locator('[data-testid="pool"] [data-testid^="item-"]').count()
  if (poolCount < 2) throw new Error(`批量导入结果太少：${poolCount}`)
  return { rows: rows.slice(0, 500), addText, poolCount }
})

let firstTierItemTitle = ''

await step('tierDeleteReturnsItems', async () => {
  const poolCards = page.locator('[data-testid="pool"] [data-testid^="item-"]')
  const firstCard = poolCards.first()
  const viewButton = firstCard.locator('button[aria-label^="查看 "]')
  const label = await viewButton.getAttribute('aria-label')
  firstTierItemTitle = (label || '').replace('查看 ', '')
  await viewButton.click()
  await dialog().getByRole('button', { name: /^夯/ }).click()
  await page.waitForTimeout(400)

  await page.getByRole('button', { name: '档位', exact: true }).click()
  const d = dialog()
  await d.getByRole('button', { name: '删除档位' }).first().click()
  await d.getByRole('button', { name: '保存' }).click()
  await page.waitForTimeout(500)

  const tierCount = await page.locator('[data-testid^="tier-"]').count()
  const poolText = await page.locator('[data-testid="pool"]').innerText()
  if (tierCount !== 4) throw new Error(`删除档位后数量不对：${tierCount}`)
  if (!poolText.includes(firstTierItemTitle)) throw new Error('删除档位后作品没有回到待排序')

  await page.locator('header button[aria-label="撤销"]').click()
  await page.waitForTimeout(500)
  const restoredTiers = await page.locator('[data-testid^="tier-"]').count()
  const firstTierText = await page.locator('[data-testid^="tier-"]').first().innerText()
  if (restoredTiers !== 5) throw new Error('撤销后档位数量没有恢复')
  if (!firstTierText.includes(firstTierItemTitle)) throw new Error('撤销后作品没有回到原档位')

  return { title: firstTierItemTitle, tierCount, restoredTiers, firstTierText: firstTierText.slice(0, 120) }
})

await step('editItem', async () => {
  const tier = page.locator('[data-testid^="tier-"]').first()
  await tier.locator('button[aria-label^="查看 "]').first().click()
  const d = dialog()
  await d.getByRole('button', { name: '编辑信息' }).click()
  await page.waitForTimeout(300)
  const editDialog = dialog()
  await editDialog.locator('[data-testid="manual-title"]').fill('改过的作品')
  await editDialog.getByRole('button', { name: '保存修改' }).click()
  await page.waitForTimeout(500)
  const text = await page.locator('body').innerText()
  if (!text.includes('改过的作品')) throw new Error('编辑后页面没有出现新标题')
  return { hasEdited: true }
})

await step('reorderWithinTier', async () => {
  for (let i = 0; i < 2; i += 1) {
    const card = page.locator('[data-testid="pool"] [data-testid^="item-"]').first()
    const view = card.locator('button[aria-label^="查看 "]')
    await view.click()
    await dialog().getByRole('button', { name: /顶级/ }).click()
    await page.waitForTimeout(400)
  }

  const tier = page.locator('[data-testid^="tier-"]').nth(1)
  await tier.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(400)
  const before = await tier.innerText()
  const cards = tier.locator('[data-testid^="item-"]')
  const count = await cards.count()
  if (count < 2) throw new Error(`顶级档位里没有两张卡：${count}`)

  const firstHandle = cards.nth(0).locator('button[data-drag-handle]')
  const secondCard = cards.nth(1)
  const hb = await firstHandle.boundingBox()
  const tb = await secondCard.boundingBox()
  if (!hb || !tb) throw new Error('找不到拖拽坐标')

  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(150)
  await page.mouse.move(hb.x + hb.width / 2 + 12, hb.y + hb.height / 2 + 12, { steps: 5 })
  await page.waitForTimeout(120)
  await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 15 })
  await page.waitForTimeout(250)
  await page.mouse.up()
  await page.waitForTimeout(700)

  const after = await tier.innerText()
  const labels = await tier.locator('button[aria-label^="拖动 "]').evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('aria-label') || ''),
  )
  if (after === before) throw new Error(`档内排序没有变化：${after.slice(0, 120)}`)
  return { before: before.slice(0, 150), after: after.slice(0, 150), labels }
})

await step('undoShortcut', async () => {
  const tier = page.locator('[data-testid^="tier-"]').nth(1)
  const beforeUndo = await tier.innerText()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(600)
  const afterUndo = await tier.innerText()
  if (afterUndo === beforeUndo) throw new Error('Ctrl+Z 没有撤销档内排序')
  return { beforeUndo: beforeUndo.slice(0, 120), afterUndo: afterUndo.slice(0, 120) }
})

await step('printPdf', async () => {
  await page.emulateMedia({ media: 'print' })
  await page.waitForTimeout(300)
  const headerVisible = await page.locator('header').isVisible()
  const titleVisible = await page.locator('main h1').isVisible()
  await page.screenshot({ path: 'reports/m1-print.png', fullPage: true })
  const pdfPath = resolve('reports/m1-print.pdf')
  await page.pdf({ path: pdfPath, landscape: true, printBackground: true, format: 'A4' })
  await page.emulateMedia({ media: 'screen' })
  return { headerVisible, titleVisible, pdfSize: statSync(pdfPath).size }
})

await step('keyboardSearch', async () => {
  await page.keyboard.press('/')
  await page.waitForTimeout(400)
  const d = dialog()
  const visible = await d.isVisible()
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  const stillVisible = await d.isVisible().catch(() => false)
  return { visible, focused, closed: !stillVisible }
})

results.errors = errors
writeFileSync('reports/m1-features-report.json', JSON.stringify(results, null, 2), 'utf8')
await page.screenshot({ path: 'reports/m1-features.png', fullPage: true })
console.log(JSON.stringify(results, null, 2))
await context.close()
