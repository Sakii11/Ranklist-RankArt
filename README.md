# RankArt（夯 → 拉）· v1.1

本地优先的 ACGN 梯度榜工具。搜索 Bangumi、批量粘贴、导入公开收藏或手动添加，把作品拖进「夯 / 顶级 / 人上人 / NPC / 拉」；v1.1 新增独立的**人物榜**：按作品选角色或直接搜索角色。

没有后端、没有账号，数据只存在本机；PC 端提供 Tauri exe，Android 端提供签名 APK，同时保留免安装 HTML 版本。

## v1.1 新增

- **人物榜（独立榜单类型）**：新建榜单时可选「作品榜 / 人物榜」，旧榜单自动按作品榜读取。
- **按作品选角色**：先搜作品，再进入该作品的角色列表；显示角色定位、CV，可单张或全选加入。
- **直接搜人物**：`POST /v0/search/characters`，建议用日文名或罗马音（中文检索较弱）。
- **角色信息**：中文名、原名、所属作品、定位、CV、收藏数、性别、简介、标签、备注、本地封面。
- **角色卡片**：角色定位角标 + 作品名；PNG 导出额外显示作品名与最多 2 位 CV。
- **人物统计**：总角色 / 已入档 / 待排序 / 涉及作品、档位分布、角色定位分布、作品分布、标签备注与本地封面统计。
- **品牌升级**：产品名 RankArt，使用 `icon.jpg` 生成 Windows / Android 图标。
- **原生产出**：Tauri Windows exe、Capacitor Android 签名 APK；原生保存 / 分享适配。
- **完全兼容 v1.0**：旧 JSON、旧本地数据无需迁移。

## 发布产物

```
release/RankArt-v1.1.0-windows-x64.zip      Windows 便携版压缩包（exe + DLL + 说明）
release/RankArt-v1.1.0-windows-x64.exe      Windows 便携版主程序（需同目录 WebView2Loader.dll）
release/WebView2Loader.dll                  Windows 便携版依赖
release/RankArt-v1.1.0-android.apk          Android 签名安装包
release/RankArt-电脑端-v1.1.zip             电脑端 HTML 免安装包
release/RankArt-手机端-v1.1.zip             手机端 HTML 免安装包
release/RankArt-ranklist-v1.1.zip           通用 HTML 包
dist/ACGN排行榜.html                        单文件网页版
dist/index.html                             Tauri / Capacitor 使用的前端入口
```

Windows 用户优先下载 `RankArt-v1.1.0-windows-x64.zip`，解压后双击 `RankArt.exe`；不要单独移动 exe，必须保留同目录的 `WebView2Loader.dll`。

打开网页版：电脑用 Chrome / Edge 双击 `ACGN排行榜.html`；手机把文件传到手机后用 Chrome 打开（不要用文件管理器内置查看器）。

安装 APK：允许“安装未知来源应用”后安装。覆盖升级时请使用同一签名（`keystore/rankart-release.jks`），并递增 `versionCode`。

## 人物榜使用

1. 右上角「+ 新榜」→ 类型选「人物榜」→ 创建。
2. 点「+ 添加角色」：
   - **按作品**（推荐）：搜索作品 → 点作品 → 勾选角色。单张加入会补一次角色详情（中文名、收藏数）；「全选本页」批量加入使用角色原名，不逐条请求。
   - **人物**：直接搜索角色名，优先日文名 / 罗马音。
   - **手动**：搜不到时填写角色名、作品、定位、CV 等。
3. 拖动卡片到档位，或点卡片在弹层里选择档位。
4. 菜单 →「导出图片 PNG」生成角色卡片；菜单 →「统计」查看角色/作品分布。

## 开发命令

```bash
npm install
npm run dev            # 本地开发
npm run build          # 产出 dist/index.html + dist/ACGN排行榜.html
npm run test:all       # M1–M4 + v1 回归
npm run test:v11       # 人物榜端到端
npm run package:desktop # Tauri Windows exe
npm run package:android # Capacitor 签名 APK
npm run package:v1     # 通用 HTML 包
npm run package:split  # 电脑端 / 手机端 HTML 包
```

### 本机构建环境

- Node 22、JDK 21（`D:\Java\jdk21`）、Android SDK 35（`D:\Android\Sdk`）。
- Windows 桌面端使用 `x86_64-pc-windows-gnu` 目标，MinGW-w64 位于 `D:\winlibs`；`src-tauri/.cargo/config.toml` 已固定目标。
- Gradle 发行版走腾讯镜像，Maven 走阿里云镜像（`android/build.gradle`）。
- APK 签名配置在 `android/keystore.properties`，密钥库为 `keystore/rankart-release.jks`；**发布更新必须保留该文件与密码**。

## 数据与隐私

- 榜单、标签、备注、本地封面全部保存在浏览器 / WebView 的本地存储（IndexedDB / localStorage）。
- Bangumi 搜索与封面通过 `api.bgm.lat` 镜像，失败时可切换官方接口；不登录、不上传本地数据。
- 跨设备迁移使用「菜单 → 导出全部榜单 JSON」。

## 已知限制

- 只支持公开 Bangumi 收藏；私有收藏需要 OAuth。
- 角色中文搜索命中率较低，推荐日文名 / 罗马音或按作品选择。
- 镜像 `api.bgm.lat` 为第三方服务，可能限流或下线。
- 打印 / PDF 依赖系统浏览器或 WebView 的打印能力；Android 上更推荐导出 PNG。
- 没有云同步。
