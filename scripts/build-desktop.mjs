import { copyFileSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const cargoBin = join(homedir(), '.cargo', 'bin')
const mingwBin = 'D:\\winlibs\\bin'
const pathParts = [mingwBin, cargoBin, process.env.Path ?? '']
process.env.Path = pathParts.filter(Boolean).join(';')
process.env.CC = 'gcc'
process.env.CXX = 'g++'
process.env.AR = 'ar'
process.env.CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER = 'gcc'
process.env.RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'

const build = spawnSync('npx.cmd', ['tauri', 'build', '--no-bundle'], {
  stdio: 'inherit',
  shell: true,
  env: process.env,
})

if (build.status !== 0) {
  console.error('[desktop] Tauri 构建失败，退出码', build.status)
  process.exit(build.status ?? 1)
}

const exe = resolve('src-tauri/target/x86_64-pc-windows-gnu/release/rankart.exe')
if (!existsSync(exe)) {
  console.error('[desktop] 找不到构建产物：', exe)
  process.exit(1)
}

const releaseDir = resolve('release')
mkdirSync(releaseDir, { recursive: true })
const target = join(releaseDir, 'RankArt-v1.1.0-windows-x64.exe')
copyFileSync(exe, target)

const dll = join(resolve('src-tauri/target/x86_64-pc-windows-gnu/release'), 'WebView2Loader.dll')
if (existsSync(dll)) {
  copyFileSync(dll, join(releaseDir, 'WebView2Loader.dll'))
} else {
  console.warn('[desktop] 警告：没有找到 WebView2Loader.dll，便携版可能无法启动')
}

const stage = join(releaseDir, '.stage-desktop')
rmSync(stage, { recursive: true, force: true })
mkdirSync(stage, { recursive: true })
copyFileSync(exe, join(stage, 'RankArt.exe'))
if (existsSync(dll)) copyFileSync(dll, join(stage, 'WebView2Loader.dll'))
writeFileSync(
  join(stage, '使用说明.txt'),
  `RankArt v1.1 · Windows 便携版

1. 解压后双击「RankArt.exe」。
2. 必须保留同目录下的 WebView2Loader.dll，否则程序无法启动。
3. 数据保存在本机 WebView2 存储中；备份：菜单 → 导出全部榜单 JSON。
4. 人物榜：右上角「+ 新榜」→ 类型选「人物榜」→「+ 添加角色」。

系统要求：Windows 10/11，已安装 Microsoft Edge WebView2 Runtime（Win11 通常自带）。
数据来源 Bangumi，本地生成，非商业用途。
`,
  'utf8',
)

const zip = join(releaseDir, 'RankArt-v1.1.0-windows-x64.zip')
rmSync(zip, { force: true })
const script = [
  "$ErrorActionPreference='Stop'",
  `$files = Get-ChildItem -LiteralPath '${stage}' -File`,
  `Compress-Archive -Path $files.FullName -DestinationPath '${zip.replace(/'/g, "''")}' -Force`,
].join('; ')
const packed = spawnSync('powershell.exe', ['-NoProfile', '-Command', script], { stdio: 'inherit' })
rmSync(stage, { recursive: true, force: true })
if (packed.status !== 0) {
  console.error('[desktop] 便携版压缩失败')
  process.exit(packed.status ?? 1)
}

console.log('[desktop] 已生成', target, statSync(target).size, 'bytes')
console.log('[desktop] 已生成', zip, statSync(zip).size, 'bytes')
