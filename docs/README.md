# STLA-TDM 试验数据管理

## 1. 项目简介

STLA-TDM 面向约 50 人的标定团队。工程师可以先登记试验，再分次补传 ZIP、7z 或完整文件夹。同事按车型、试验分类、VIN 等条件查找登记，按需下载原件。每个车型还有独立的资源库，可共享模板、操作说明和其他资料。

首版采用本机 B/S 架构。每位工程师在自己的 Windows 电脑上启动 ASP.NET Core 服务，用浏览器操作。SQLite 保存本机账号、离线草稿、待同步操作和有限的查询索引。公司 SMB 共享盘保存正式台账和原件，原件按需读取。试验进度看板与按模板出报告属于后续版本。[产品需求和验收标准](PRD.md)

## 2. 如何运行

**当前仓库提供可交互的前端原型，并已建好首版应用的工程骨架（0.1.0）。** 骨架只含本机服务的健康检查接口和页面外壳，登记、上传等功能按开发计划逐项加入。The page shell has a Chinese/English language switch at the top right; the first visit follows the browser language and the choice is remembered.

**运行骨架。** 需要 .NET 10 SDK 和 Node.js 24。在仓库根目录执行以下命令后，浏览器打开 `http://127.0.0.1:5180`。开发前端时可在 `web` 目录运行 `npm run dev`，它把 `/api` 转发到本机服务。

```powershell
cd web; npm ci; npm run build; cd ..
dotnet run --project server
dotnet test StlaTdm.slnx
```

**前端原型。** 双击[登录演示](../prototype/login.html)，选择「填入演示账号」后登录，也可切换到「注册」体验本地注册再登录。注册的演示账号仅在当前页面有效。也可直接打开[台账原型](../prototype/index.html)。台账为左侧栏布局，应用栏左端的按钮可隐藏或显示侧栏。登录与注册页使用整页同一幅星轨背景，卡片为磨砂玻璃质感，打开时播放一次入场动效，点击背景空白处可再播放。台账、详情和对话框采用同一深蓝背景和磨砂玻璃界面层，背景静止不播放。使用近期 Edge 或 Chrome，页面资源随仓库提供。可试用分类切换、查找、试验详情、登记、Excel 示例表导入、文件选择、Comment、有效性判定、撤回上传项、资源下载，以及点击应用栏的共享盘状态查看同步信息。登记、导入、判定和选取的文件保留在当前页面会话，刷新即恢复合成数据。窄屏下车型与分类收进「车型与分类」导航。原型登录使用本地演示账号，表单值留在当前页面。原型采用浏览器原生选择框和日期控件。首版应用沿用架构约定的框架、账号审批、SQLite 和 SMB。

可从仓库根目录用 PowerShell 查阅首版规格。

```powershell
Get-Content -Encoding utf8 -LiteralPath .\docs\PRD.md
Get-Content -Encoding utf8 -LiteralPath .\docs\ARCHITECTURE.md
```

**首版发布后的启动流程**

1. 在公司网络中，用自己的 Windows 账号访问 IT 确认的团队共享目录。把 Windows 发布包解压到本机目录，运行包内启动程序。
2. 在浏览器打开启动程序给出的本机地址。首次注册本机账号，选择团队共享目录并提交设备申请，管理员批准后即可进入工作区。常用电脑可勾选“记住登录”。
3. 选择车型与试验分类，登记一笔试验。看到同步成功后，另一台获批电脑应能按 VIN 找到这条记录。需要补传时再选择原始文件或文件夹。

上线前在公司实际电脑和测试共享盘验证访问权限、浏览器目录上传、并发提交和断线接手。管理员更改显示名后原共享路径仍有效。撤回会关闭应用下载入口，原件保留在共享盘。[部署前提](ARCHITECTURE.md#公司共享盘权限与部署前提) · [验收标准](PRD.md#7-首版验收标准)

换版本时，关闭旧程序，将新包解压到另一个目录。账号、设备身份和待同步草稿保存在当前 Windows 用户的 `%LOCALAPPDATA%\STLA-TDM\data`。新包复用该目录，原件继续保存在共享盘。[换包验收](PRD.md#72-换包升级和共享锁验收)

## 3. 技术栈

| 用途 | 首版选型 |
| --- | --- |
| 浏览器界面 | React、TypeScript、Ant Design，使用 Vite 构建后随包分发。 |
| 本机 Web 服务 | C#、ASP.NET Core 10 LTS、Kestrel，只监听 `127.0.0.1`。 |
| 本机数据库 | SQLite、Microsoft.Data.Sqlite，保存持久状态和可重建的查询索引。 |
| 团队存储 | 现有 SMB 共享盘存放团队台账和原件，使用按项目短锁和可校验发布回执。 |
| 登录保护 | ASP.NET Core 密码哈希和 Cookie 认证，Windows DPAPI 保护本机密钥。 |

## 4. 文档导航

| 类别 | 文档入口 |
| --- | --- |
| 项目与运行 | [项目简介](#1-项目简介) · [如何运行](#2-如何运行) · [技术栈](#3-技术栈) |
| 产品需求 | [产品定位](PRD.md#1-产品定位) · [核心功能列表](PRD.md#2-核心功能列表) · [用户使用流程](PRD.md#3-用户使用流程) |
| 技术设计 | [技术选型](ARCHITECTURE.md#1-技术栈选择和原因) · [目录结构](ARCHITECTURE.md#2-项目目录结构) · [核心模块](ARCHITECTURE.md#3-核心模块说明) · [数据模型](ARCHITECTURE.md#4-数据模型设计) · [代码规范](ARCHITECTURE.md#5-代码规范) |
| 升级与同步 | [换包升级和本机数据](ARCHITECTURE.md#换包升级与固定-data-目录) · [共享写锁和重试](ARCHITECTURE.md#共享写锁与重试设置) · [共享盘权限](ARCHITECTURE.md#公司共享盘权限与部署前提) |
| 验收标准 | [首版功能验收](PRD.md#7-首版验收标准) · [共享盘性能与本机占用](PRD.md#71-共享盘性能与本机占用) · [换包升级和共享锁验收](PRD.md#72-换包升级和共享锁验收) |
| 前端设计 | [视觉规范与台账样稿](../DESIGN.md) · [首页骨架](../UX-CONTRACT.md#首页骨架) · [界面交互约定](../UX-CONTRACT.md) |
| 开发协作 | [GitHub 分支与互审流程](CONTRIBUTING.md#github-协作流程) · [产品版本号](CONTRIBUTING.md#产品版本号) · [文档同步规则](CONTRIBUTING.md#文档与项目变更一起交付) |

## 文档维护

运行与发布方式变化时更新 README，功能和验收变化时更新 PRD，技术设计变化时更新架构文档。受影响的文档与项目改动一并交付，提交说明记录更新了哪些文档，或为何无需更新。[文档同步规则](CONTRIBUTING.md#文档与项目变更一起交付)
