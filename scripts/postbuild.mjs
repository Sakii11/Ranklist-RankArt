import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dist = resolve('dist')
const built = join(dist, 'index.html')
const legacy = join(dist, 'ACGN排行榜.html')

if (!existsSync(built)) {
  console.error('[postbuild] dist/index.html 不存在，构建可能失败。')
  process.exit(1)
}

// file:// 下最稳的是普通 script；同时把脚本移到 body 末尾，确保 #root 已存在。
let html = readFileSync(built, 'utf8')
html = html.replace('<script type="module" crossorigin>', '<script>')

const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/g
let match
let mainScript = null
while ((match = scriptRe.exec(html)) !== null) {
  if (match[1].includes('createRoot')) {
    mainScript = { full: match[0], body: match[1], index: match.index }
    break
  }
}

if (mainScript) {
  html = html.slice(0, mainScript.index) + html.slice(mainScript.index + mainScript.full.length)
  // 用函数替换，避免压缩 JS 里的 $& / $` 被 String.replace 当成替换模式
  html = html.replace('</body>', () => `    <script>${mainScript.body}</script>\n  </body>`)
}

writeFileSync(built, html, 'utf8')
writeFileSync(legacy, html, 'utf8')

copyFileSync(resolve('m0-check.html'), join(dist, 'm0-check.html'))

const readme = `RankArt（v1.1）

1. 用 Chrome 或 Edge 打开「ACGN排行榜.html」。
2. 手机上：把文件传到手机，用 Chrome 打开（不要用文件管理器的内置查看器）。
3. 添加作品：右上角「+ 添加作品」。
4. 添加人物：先点「+ 新榜」，类型选「人物榜」；再点「+ 添加角色」。
   - 按作品：搜索作品 → 选择作品 → 勾选角色（推荐，最可靠）。
   - 人物：直接搜索角色名，建议用日文名或罗马音。
5. 拖动卡片到档位；也可以拖回「待排序」。
6. 备份：菜单 →「导出榜单 JSON」。
7. 分享：菜单 →「导出图片 PNG」，可选深色 / 浅色模板；也可以打印 / 导出 PDF。

快捷键：/ 搜索，Ctrl+Z 撤销，Ctrl+Shift+Z 重做。
数据来源 Bangumi，本地生成，非商业用途。
`

writeFileSync(join(dist, '使用说明.txt'), readme, 'utf8')

mkdirSync(dist, { recursive: true })
console.log('[postbuild] 产物：')
console.log('  dist/index.html（Tauri / Capacitor 使用）')
console.log('  dist/ACGN排行榜.html（直接打开使用）')
console.log('  dist/m0-check.html')
console.log('  dist/使用说明.txt')
