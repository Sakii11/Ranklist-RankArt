import { copyFileSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const html = resolve('dist/ACGN排行榜.html')
if (!existsSync(html)) {
  console.error('[package:split] 找不到 dist/ACGN排行榜.html，先运行 npm run build')
  process.exit(1)
}

const release = resolve('release')
mkdirSync(release, { recursive: true })

const pcText = `RankArt v1.1 · 电脑端

1. 解压后双击「ACGN排行榜.html」，用 Chrome 或 Edge 打开。
2. 不需要安装；不联网也能排序，搜索作品和加载封面需要联网。
3. 数据保存在当前浏览器里，刷新不丢；清理浏览器数据或换浏览器会丢。
   备份：菜单 → 导出全部榜单 JSON。
4. 人物榜：右上角「+ 新榜」→ 类型选「人物榜」→「+ 添加角色」。
   - 按作品：搜索作品 → 选择作品 → 勾选角色（推荐）。
   - 人物：直接搜角色名，建议用日文名或罗马音。
5. 分享：菜单 → 导出图片 PNG（深色 / 浅色模板），或打印 / 导出 PDF。
6. 也可以把「ACGN排行榜.html」直接发给朋友，他们双击就能用。
7. 搜索默认走镜像 api.bgm.lat；失败时可以在菜单里切换接口，或手动添加。

快捷键：/ 搜索，Ctrl+Z 撤销，Ctrl+Shift+Z 重做。
`

const mobileText = `RankArt v1.1 · 手机端（Android 网页版）

推荐直接安装 RankArt-v1.1.apk（同目录），体验更接近 App。
下面是免安装的网页版用法：

1. 用文件管理器解压这个 zip。
2. 找到「ACGN排行榜.html」，长按 → 打开方式 → Chrome。
   不要用文件管理器的“HTML 查看器”，也不要在微信/QQ 内置浏览器里打开。
3. 数据保存在 Chrome 里，刷新不丢；清理 Chrome 数据或换浏览器会丢。
   备份：菜单 → 导出全部榜单 JSON（会下载到手机）。
4. 人物榜：右上角「+ 新榜」→ 类型选「人物榜」→「+ 添加角色」。
5. 拖拽：按住卡片右上角 ⠿ 拖动；也可以点卡片，在弹层里选择档位。
6. 多选：在「待排序」右侧点「多选」→ 勾选卡片 → 底部批量移动 / 删除。
7. 主题：右上角 ☀ / 🌙 切换深色 / 浅色。
8. 分享：菜单 → 导出图片 PNG（深色 / 浅色模板），或打印 / PDF。
9. 如果 Chrome 找不到文件：先把 HTML 复制到手机的“下载”目录，再从 Chrome 的下载内容里打开。

搜索默认走镜像 api.bgm.lat；失败时可以在菜单里切换接口，或手动添加。
`

function makePackage(stageName, zipName, usageName, usageText) {
  const stage = resolve('release', `.stage-${stageName}`)
  rmSync(stage, { recursive: true, force: true })
  mkdirSync(stage, { recursive: true })
  copyFileSync(html, join(stage, 'ACGN排行榜.html'))
  writeFileSync(join(stage, usageName), usageText, 'utf8')

  const zipPath = resolve('release', zipName)
  rmSync(zipPath, { force: true })
  const script = [
    "$ErrorActionPreference='Stop'",
    `$files = Get-ChildItem -LiteralPath '${stage}' -File`,
    `Compress-Archive -Path $files.FullName -DestinationPath '${zipPath}' -Force`,
  ].join('; ')
  const result = spawnSync('powershell.exe', ['-NoProfile', '-Command', script], { stdio: 'inherit' })
  rmSync(stage, { recursive: true, force: true })
  if (result.status !== 0) {
    console.error('[package:split] 打包失败：', zipName, result.status)
    process.exit(result.status ?? 1)
  }
  console.log('[package:split]', zipPath, statSync(zipPath).size, 'bytes')
}

makePackage('pc', 'RankArt-电脑端-v1.1.zip', '使用说明-电脑端.txt', pcText)
makePackage('mobile', 'RankArt-手机端-v1.1.zip', '使用说明-手机端.txt', mobileText)
