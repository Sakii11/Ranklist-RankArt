import { mkdirSync, rmSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

mkdirSync('release', { recursive: true })
const zip = resolve('release/RankArt-ranklist-v1.1.zip')
rmSync(zip, { force: true })

// 用 Windows 自带的 Compress-Archive：它会用 UTF-8 写入中文文件名（flag 0x800）。
// tar -a 在中文 Windows 上会把文件名写成 GBK，安卓解压会乱码，所以不用。
const script = [
  "$ErrorActionPreference='Stop'",
  "$files = Get-ChildItem -LiteralPath 'dist' -File | Where-Object { $_.Name -eq 'ACGN排行榜.html' -or $_.Extension -eq '.txt' }",
  `Compress-Archive -Path $files.FullName -DestinationPath '${zip.replace(/'/g, "''")}' -Force`,
].join('; ')

const res = spawnSync('powershell.exe', ['-NoProfile', '-Command', script], { stdio: 'inherit' })

if (res.status !== 0) {
  console.error('[package] Compress-Archive 失败，退出码', res.status)
  process.exit(res.status ?? 1)
}

console.log('[package] 已生成', zip, statSync(zip).size, 'bytes')
