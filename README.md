# RankArt（夯 → 拉）· v1.1

本地优先的 ACGN 梯度榜工具。搜索 Bangumi、批量粘贴、导入公开收藏或手动添加，把作品拖进「夯 / 顶级 / 人上人 / NPC / 拉」；v1.1 新增独立的**人物榜**：按作品选角色或直接搜索角色。

没有后端、没有账号，数据只存在本机；PC 端提供 Tauri 程序，Android 端提供签名 APK。

> 源码仓库：https://github.com/Sakii11/Ranklist-RankArt  
> 发布包下载：https://github.com/Sakii11/Ranklist-RankArt/releases

## v1.1 新增

- **人物榜（独立榜单类型）**：新建榜单时可选「作品榜 / 人物榜」，旧榜单自动按作品榜读取。
- **按作品选角色**：先搜作品，再进入该作品的角色列表；显示角色定位、CV，可单张或全选加入。
- **直接搜人物**：`POST /v0/search/characters`，建议用日文名或罗马音（中文检索较弱）。
- **角色信息**：中文名、原名、所属作品、定位、CV、收藏数、性别、简介、标签、备注、本地封面。
- **角色卡片**：角色定位角标 + 作品名；PNG 导出额外显示作品名与最多 2 位 CV。
- **人物统计**：总角色 / 已入档 / 待排序 / 涉及作品、档位分布、角色定位分布、作品分布、标签备注与本地封面统计。
- **原生产出**：Tauri Windows 程序、Capacitor Android 签名 APK；原生保存 / 分享适配。
- **完全兼容 v1.0**：旧 JSON、旧本地数据无需迁移。

## 下载与发布

发布包通过 GitHub Releases 提供：

| 平台 | Release 文件 | 说明 |
|---|---|---|
| Windows | `RankArt-v1.1.0-windows-x64.zip` | 解压后运行 `RankArt.exe`，需保留同目录的 `WebView2Loader.dll` |
| Android | `RankArt-v1.1.0-android.apk` 

Windows 用户优先下载 zip，不要单独移动 exe；缺少 `WebView2Loader.dll` 时程序无法启动。

## 人物榜使用

1. 右上角「+ 新榜」→ 类型选「人物榜」→ 创建。
2. 点「+ 添加角色」：
   - **按作品**（推荐）：搜索作品 → 点作品 → 勾选角色。单张加入会补一次角色详情（中文名、收藏数）；「全选本页」批量加入使用角色原名，不逐条请求。
   - **人物**：直接搜索角色名，优先日文名 / 罗马音。单张加入会补所属作品、定位和 CV。
   - **手动**：搜不到时填写角色名、作品、定位、CV 等。
3. 拖动卡片到档位，或点卡片在弹层里选择档位。
4. 菜单 →「导出图片 PNG」生成角色卡片；菜单 →「统计」查看角色/作品分布。

## 项目结构

```
src/                前端源码
src-tauri/          Tauri Windows 工程
android/            Capacitor Android 工程
scripts/            测试、构建、打包脚本
icon.jpg            应用图标源图
package.json        npm 脚本与依赖
capacitor.config.json
```

## 数据与隐私

- 榜单、标签、备注、本地封面全部保存在浏览器 / WebView 的本地存储（IndexedDB / localStorage）。
- Bangumi 搜索与封面通过 `api.bgm.lat` 镜像，失败时可切换官方接口；不登录、不上传本地数据。
- 跨设备迁移使用「菜单 → 导出全部榜单 JSON」。


