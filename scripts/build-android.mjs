import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const jdk = 'D:\\Java\\jdk21'
const sdk = 'D:\\Android\\Sdk'

if (!existsSync(jdk)) {
  console.error('[android] 找不到 JDK：', jdk)
  process.exit(1)
}
if (!existsSync(sdk)) {
  console.error('[android] 找不到 Android SDK：', sdk)
  process.exit(1)
}

process.env.JAVA_HOME = jdk
process.env.ANDROID_HOME = sdk
process.env.ANDROID_SDK_ROOT = sdk
process.env.Path = [join(jdk, 'bin'), join(sdk, 'platform-tools'), process.env.Path ?? '']
  .filter(Boolean)
  .join(';')

const build = spawnSync('npm.cmd', ['run', 'build'], { stdio: 'inherit', shell: true })
if (build.status !== 0) process.exit(build.status ?? 1)

const copy = spawnSync('npx.cmd', ['cap', 'copy', 'android'], {
  stdio: 'inherit',
  shell: true,
})
if (copy.status !== 0) process.exit(copy.status ?? 1)

const gradle = spawnSync('gradlew.bat', ['assembleRelease', '--console=plain'], {
  cwd: resolve('android'),
  stdio: 'inherit',
  shell: true,
  env: process.env,
})
if (gradle.status !== 0) {
  console.error('[android] Gradle 构建失败，退出码', gradle.status)
  process.exit(gradle.status ?? 1)
}

const apk = resolve('android/app/build/outputs/apk/release/app-release.apk')
if (!existsSync(apk)) {
  console.error('[android] 找不到 APK：', apk)
  process.exit(1)
}

const releaseDir = resolve('release')
mkdirSync(releaseDir, { recursive: true })
const target = join(releaseDir, 'RankArt-v1.1.0-android.apk')
copyFileSync(apk, target)
console.log('[android] 已生成', target, statSync(target).size, 'bytes')
