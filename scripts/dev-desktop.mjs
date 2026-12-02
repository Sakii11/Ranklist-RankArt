import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'

const cargoBin = join(homedir(), '.cargo', 'bin')
const mingwBin = 'D:\\winlibs\\bin'
process.env.Path = [mingwBin, cargoBin, process.env.Path ?? ''].filter(Boolean).join(';')
process.env.CC = 'gcc'
process.env.CXX = 'g++'
process.env.AR = 'ar'
process.env.CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER = 'gcc'
process.env.RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'

const dev = spawnSync('npx.cmd', ['tauri', 'dev'], {
  stdio: 'inherit',
  shell: true,
  env: process.env,
})
process.exit(dev.status ?? 1)
