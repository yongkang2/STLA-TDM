# STLA-TDM 首版架构设计

设计依据为 [STLA-TDM 产品需求文档](PRD.md)。首版定为 **Windows 本机 B/S 单体应用，加上本机 SQLite 和公司 SMB 共享存储**。ASP.NET Core 10 在每台电脑提供页面和 API。SQLite 持久保存账号、草稿和待同步操作，并提供可重建的本机查询索引。共享盘上的项目发布日志、文件清单和原件构成团队台账。该方案采用公司现有共享服务，无需部署中心应用服务。

## 1. 技术栈选择和原因

每台电脑运行一个本机 Web 进程，同时提供浏览器页面和 API。工程师之间通过已有 SMB 文件共享协作。公司终端的实际兼容性按 PRD 的 AC15 在标准电脑上验收。

| 层次 | 选择 | 在本项目中的理由 |
| --- | --- | --- |
| 浏览器界面 | React、TypeScript、Ant Design | 台账、筛选、Excel 字段映射和批量上传可直接使用成熟的表格与表单组件。TypeScript 让字段名、可空值和上传状态在多个页面之间保持一致，服务端仍独立验证输入。 |
| 前端构建 | Vite | 开发时构建页面，发布时产出静态文件并随本机服务分发。工程师电脑只需浏览器和发布包。 |
| 本机服务 | C#、ASP.NET Core 10 LTS、Kestrel | 同一进程处理鉴权、业务规则及大文件流式传输。自包含包带运行时，Kestrel 只监听 `127.0.0.1`，适合逐台解压运行。[微软自包含发布](https://learn.microsoft.com/zh-cn/dotnet/core/deploying/) |
| 本机数据库 | SQLite、Microsoft.Data.Sqlite | 本机事务让草稿和待同步操作一起保存，SQL 索引支持按 VIN 分页查询。索引可回收，原件留在共享盘。多台电脑各自打开本机库，团队数据通过共享发布记录交换。[SQLite 网络文件系统说明](https://www.sqlite.org/useovernet.html) |
| 团队存储 | 公司现有 SMB 共享盘、Windows 文件权限 | 共用原件、目录和发布记录。沿用公司已有的文件访问路径，通过每个项目的短时写锁协调发布，工程师按需读取几十至上百 GB 数据集中的目标文件。 |
| 本机身份保护 | ASP.NET Core 密码哈希、Cookie 认证、Data Protection 和 Windows DPAPI | 密码按哈希校验，记住登录依赖可撤销的持久会话。本机密钥随 Windows 用户保护，换应用版本后仍可接续已批准设备的有效登录。 |

## 2. 项目目录结构

项目说明、产品需求和架构设计放在 `docs/`。根目录维护前端视觉规范和交互约定，由 `AGENTS.md` 提供项目文档入口。下图同时列出首版计划创建的代码、测试和发布脚本。

```text
STLA-TDM/
├─ AGENTS.md                   Agent 加载入口
├─ DESIGN.md                   前端视觉规范与主题取值
├─ UX-CONTRACT.md              界面交互约定与验收
├─ Directory.Build.props       产品版本号与编译选项
├─ StlaTdm.slnx                后端解决方案
├─ web/src/
│  ├─ app/                     浏览器入口、路由、布局
│  ├─ api/                     本机 API 的类型、请求和错误处理
│  └─ features/
│     ├─ account/              登录、加入团队与审批
│     ├─ catalog/              项目、分类与资源目录
│     ├─ experiments/          台账、详情、Excel 导入预览
│     └─ files/                上传、按项重试、下载与撤回
├─ server/
│  ├─ StlaTdm.Api.csproj
│  ├─ Program.cs               启动本机服务、注册模块与路由
│  ├─ Features/
│  │  ├─ Identity/
│  │  ├─ Catalog/
│  │  ├─ Experiments/          手工登记与 Excel 导入共用校验
│  │  ├─ Files/
│  │  └─ Sync/
│  └─ Storage/
│     ├─ Sqlite/               参数化查询、事务及 Migrations/
│     └─ SharedFolder/         共享路径、发布锁、文件移动
├─ tests/
│  ├─ Api.Tests/               业务规则、SQLite 与多客户端同步
│  └─ Browser/                 登记、查找、补传等端到端流程
├─ scripts/publish.ps1         构建前端，生成 Windows 发布包
└─ docs/
   ├─ assets/                  Logo 素材与台账样稿
   ├─ README.md                项目介绍、运行方式、技术栈和文档导航
   ├─ PRD.md                   产品需求与验收标准
   ├─ ARCHITECTURE.md          技术决策、数据模型与代码规范
   └─ CONTRIBUTING.md          开发协作与文档维护规范
```

前端 `npm run build` 把页面输出到 `server/wwwroot/`（已忽略，不入库），由本机服务托管，未知路径回落到 `index.html`。服务地址由 `server/appsettings.json` 的 Kestrel 配置固定为 `127.0.0.1:5180`，`AllowedHosts` 只放行回环主机名。产品版本号只在 `Directory.Build.props` 维护。

例如，修改“谁可以判定有效性”时，开发者进入 `server/Features/Experiments/` 修改业务规则，并在 `tests/Api.Tests/` 增加权限用例。调整列表筛选组件则进入 `web/src/features/experiments/`。

## 3. 核心模块说明

| 模块 | 负责的业务 | 关键规则 |
| --- | --- | --- |
| 账号与团队（Identity） | 本机注册登录、记住登录、申请加入、成员角色和设备审批 | 一个团队成员可绑定多台经批准的设备。口令验证信息留在本机。审批名册由管理员维护，普通成员可提交申请。重新联网后先复核成员和设备，再发布离线操作。 |
| 项目目录（Catalog） | 车型或项目、试验分类树、车型资源的同级文件夹 | 使用稳定 ID 和物理目录段。管理员可改显示名或归档，历史项目仍可查阅和下载。 |
| 试验台账（Experiments） | 登记、筛选、编辑、有效性判定、Excel 导入 | 手工和 Excel 共用登记校验与权限。导入先预览映射，可补填或跳过行，未知有效性归为待判定。登记人和执行工程师可更正基本信息，管理员可协助处理登记。有效性由执行工程师维护。 |
| 附件与资源（Files） | 试验补传、资源上传、目录清单、按需下载与撤回 | 两类文件共用流式传输和校验。按项发布与重试。获准撤回后更新应用状态，原件保留在原路径。 |
| 共享盘同步（Sync） | 发送与接收变更、检查权限及版本、恢复遗留发布 | 原件按需读取。在线客户端在打开或重连项目后检查可接手的发布意图，业务模块复用相同的授权和状态规则。 |

一次登记的调用顺序是 **浏览器 → 本机接口 → 试验台账 → 本机事务 → 共享盘同步**。列表使用本机索引并叠加当前成员的离线草稿，标明待同步、冲突和最近同步时间。附件下载由 Files 校验权限和状态后打开原件。SQLite 访问、路径校验和系统文件操作集中在 Storage，业务模块可以直接调用具体实现。

## 4. 数据模型设计

### 团队共享的业务数据

下表是逻辑模型。共享盘保存已发布的登记和文件清单，本机 SQLite 只投影查询所需的字段。业务实体使用创建时生成的 UUID，人员字段保存成员 ID。可编辑实体带有递增的 `version`。

| 实体 | 主要字段 | 关系与约束 |
| --- | --- | --- |
| Member、DeviceBinding | `memberId, displayName, role, enabled`。绑定含 `deviceId, localAccountId, memberId, windowsSid, approvalState` | 管理员核实并绑定设备、账号及 Windows 用户 SID。共享名册是联机时的应用核权依据。 |
| Project | `id, name, directoryName, archivedAt?` | 一个项目对应一个共享盘一级目录。`name` 可修改，创建后 `directoryName` 保持稳定。 |
| TrialCategory、ResourceFolder | 均有 `id, projectId, name, directoryName, archivedAt?`。试验分类另有 `parentId?` | 试验分类可嵌套，同项目内关联并禁止成环。资源文件夹位于车型资源库同一级。 |
| Experiment | `id, projectId, categoryId, name, testDate, vin, vehicleModel, executorId, registeredBy, createdAt, updatedAt, validity, directoryName`。可选 `batteryConfig, comment, dataset, legacyUrl` | 分类须属于所选项目。一个分类有多笔试验。同名同日可重复登记。执行人和登记人分别记录，实际车辆车型单独填写。有效性取 `pending / valid / invalid`。 |
| UploadBatch | `id, experimentId?, resourceFolderId?, uploadedBy, createdAt, comment?` | 每批归属一笔试验或一个资源文件夹，两个归属字段中恰有一个有值。所属对象由外键关联，上传人取当前会话。 |
| UploadItem | `id, batchId, kind, originalName, storageName, byteSize, manifestRef, state, publishedAt, withdrawnBy?, withdrawnAt?` | 共享台账状态为 `ready / withdrawn`。物理位置以 `upload-<id>/<storageName>` 定位，成功发布后的原件保持稳定。列表仅统计可用项。 |
| ManifestEntry | `itemId, relativePath, entryKind, byteSize?, sha256?` | 每个上传项的清单在共享盘保存，含根条目。相对路径以该项为根，目录有独立条目以保留空目录，文件记录大小和校验值。 |

```mermaid
erDiagram
    PROJECT ||--o{ TRIAL_CATEGORY : contains
    TRIAL_CATEGORY o|--o{ TRIAL_CATEGORY : parent
    TRIAL_CATEGORY ||--o{ EXPERIMENT : groups
    MEMBER ||--o{ EXPERIMENT : executes
    PROJECT ||--o{ RESOURCE_FOLDER : contains
    EXPERIMENT o|--o{ UPLOAD_BATCH : receives
    RESOURCE_FOLDER o|--o{ UPLOAD_BATCH : receives
    UPLOAD_BATCH ||--|{ UPLOAD_ITEM : contains
    UPLOAD_ITEM ||--|{ MANIFEST_ENTRY : describes
```

同一父目录下按 Windows 名称规则检查重名。创建目录时遇到物理名字冲突可追加稳定 ID 后缀。上传原名冲突在同一业务目录内检查，保留已发布项并提示改名或取消。上传项以独立 ID 子目录保存，目录内保留原文件或文件夹名。基本信息修改、有效性、补传和撤回的回执记录操作 ID、操作者、目标、动作、版本与时间。

### 本机账号、草稿与待同步记录

| 数据 | 标识与关系 | 写入与恢复规则 |
| --- | --- | --- |
| 本机账号与会话 | `localAccountId` 标识账号，持久会话关联本机账号、设备和到期时间。团队名册通过 `deviceId` 和 `localAccountId` 关联 `memberId`。 | 密码保存为加盐哈希。退出或确认设备被撤销时，结束对应会话。 |
| Draft、Outbox | 草稿按工作区、成员及目标记录隔离。每笔待同步写入的 `opId` 唯一，并关联 `targetId` 和 `baseVersion`。 | 保存登记时在一个本机事务内写入草稿与操作。收到可核对的共享回执后更新同步状态，冲突保留草稿。 |
| 项目查询索引与游标 | 按 `projectId` 保存摘要与已应用的最后一个连续共享版本。 | 在同一缓存事务里更新摘要和游标。回收后按共享快照重建，草稿与 Outbox 单独持久保存。 |

### 落盘位置和生命周期

本机数据根默认为 `%LOCALAPPDATA%\STLA-TDM\data`，由当前 Windows 用户持有。表中 `data/` 表示解析后的数据根。发布包可解压在不同目录。

| 位置 | 保存内容 | 生命周期 |
| --- | --- | --- |
| `data/state.sqlite` | 本机账号、设备标识、会话、最近的审批结果、`Draft` 和 `Outbox`。待同步项含 `opId, workspaceId, memberId, deviceId, targetId, baseVersion, payload, status` | 登记草稿与待同步操作在同一事务中写入。按工作区和登录身份隔离，冲突或未确认的操作保留。 |
| `data/keys/` | 当前 Windows 用户的 DPAPI 保护 ASP.NET Core 密钥环。跨版本固定 `SetApplicationName("STLA-TDM")`、认证方案及同一配置档的 Cookie 名。 | 同一浏览器中的有效登录可以随新包接续。会话到期、主动退出以及设备撤销仍按原规则生效。[微软 Data Protection 配置](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/configuration/overview?view=aspnetcore-10.0) |
| `data/cache/<projectId>/` | 可重建的 SQLite 查询索引、已应用的共享版本、资源文件名和可用附件数量 | 变更与同步游标在同一缓存事务中提交。按最近访问回收，删除后可由共享台账重建。 |
| `data/backups/`、`data/logs/` | 备份只含状态库、受保护密钥和校验清单，沿用当前用户访问权限。诊断日志按大小轮换。 | 新备份验证成功后才轮换上一个可用副本，正在恢复的副本保留。这两项与 100 MB 可重建索引预算分别计量。 |
| 共享盘上的试验或资源目录 | ZIP、7z、原格式文件和完整目录。对应清单统一在共享控制目录中按上传项 ID 查找。 | 浏览和筛选使用登记与索引，用户选中下载项时才读取原件。 |

查询台账时先按当前项目和分类限定范围，再按 VIN、名称、车型、日期、执行人或有效性筛选。首版常用索引设为 `(categoryId, vin)`、`(categoryId, testDate, id)`、`UploadItem(batchId, state)` 和项目资源文件名索引。列表一次取一页，使用稳定排序。上传项发布或撤回时更新摘要计数，打开试验详情才读取对应清单。

### 换包升级与固定 data 目录

**实现状态（0.2.0）：** 已实现第 1 步的定位与绑定（`profile.json`、`STLA_TDM_DATA_DIR` 校验、不一致时拒绝启动）、第 2 步的独占 `instance.lock`（第二个实例提示后退出，旧新包交接留待换包升级阶段）、第 3 步的编号迁移与迁移前备份（`user_version`、`state.pre-migrate.sqlite`，校验通过才替换上一份；库版本高于程序时只提示、不改动）。已有数据目录的复制迁移、多候选目录选择界面、迁移中断后的恢复入口尚未实现。代码位于 `server/Storage/`，迁移脚本为 `server/Storage/Sqlite/Migrations/NNNN_name.sql`（嵌入程序集），日志按 5 MB 轮换并保留 5 份。

Vehicle Manager 的主分支 `5f8e0f6` 将账号和设备身份放在 `%LOCALAPPDATA%\VehicleManager\data`，支持指定目录、复制校验和原目录备份。它也有用两个实际发布包核对账号与未同步操作的测试。发现多个旧包目录时，其迁移逻辑会优先采用最近使用的一个。STLA-TDM 用固定身份标识选择目录，消除多个测试包或备份并存时按时间选错账号的风险。[VM 数据目录实现](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/shared/data-directory.ts#L39-L112) · [VM 换包验收](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/scripts/verify-portable-upgrade.mjs#L100-L145)

1. **定位数据。** 发布包只包含程序、运行时和页面。首次登记将产品标识、Windows 用户 SID、配置档 ID 和实际数据路径记在版本目录外的 `%LOCALAPPDATA%\STLA-TDM\profile.json`，并在状态库保存相同标识。正常换包直接复用。IT 或隔离测试可显式指定本机绝对路径 `STLA_TDM_DATA_DIR`，解析映射盘和目录联接后须是独立于程序目录的本地位置。已有绑定与指定目录不一致、目录失踪或存在多个候选时，展示路径和账号摘要供用户选择，核对 STLA-TDM 产品标识、当前 Windows 用户 SID 及已绑定的配置档 ID。不能匹配时提示恢复原配置或按新设备办理审批。确需迁移目录时，停止源写入，把持久状态和密钥复制到新的本机暂存位置，按清单、SHA-256 和配置档 ID 核验后再切换定位文件。保留原目录供恢复，已有其他身份的目标目录保持完整。普通用户可在设置中查看实际位置。隔离验收为每个模拟客户端分配独立的用户配置和数据根。换电脑或 Windows 用户走新设备审批。
2. **阻止双开。** 在固定的用户配置目录内以独占句柄打开 `instance.lock`，同一用户配置的写实例持有它直到退出。先取得句柄，再变更数据定位或打开数据库，即使迁移数据根也沿用同一把本机锁。遇到已运行实例，核实实例 ID、数据目录和控制凭据。同版本双击复用该实例，换版本则让旧进程停止接收新写入、落盘在途状态并退出，取得句柄后再启动新包。共享盘离线时，已持久化的待同步项可以随包交接。[VM 启动与交接](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/launcher.mjs#L89-L117)
3. **校验后迁移。** 只有本机结构需要升级时才创建一致的 SQLite 备份，覆盖已提交到 WAL 的状态，同时保全密钥。读回检查数据库完整性、版本、设备 ID 和待同步操作 ID，再事务迁移并复核，成功后开放业务写入。失败保留原库或恢复已验证的副本。旧包面对较新库时提示所需版本并停止写入。新版本已产生业务数据时，恢复前先核对新增操作。程序版本、本机库版本和共享协议版本分别管理。[SQLite 备份 API](https://www.sqlite.org/backup.html) · [VM 迁移前校验](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/store.ts#L164-L177)

## 5. 代码规范

- TypeScript 开启 `strict`，C# 开启可空引用检查。组件和 C# 类型用 `PascalCase`，浏览器 API 的 JSON 字段用 `camelCase`。接口请求/响应使用有明确字段的 DTO，由服务端重新校验用户输入。提交前运行前端类型检查、lint、后端构建和相关测试。
- 登录使用框架的 `PasswordHasher` 保存加盐密码哈希。会话 Cookie 设为 `HttpOnly` 和 `SameSite`，写接口校验来源与防伪令牌，退出或撤销设备时使相应持久会话失效。离线期间的远端撤权在设备重新联网复核时生效。[微软密码存储建议](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/consumer-apis/password-hashing?view=aspnetcore-10.0) · [Windows 用户范围的密钥保护](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/implementation/key-encryption-at-rest?view=aspnetcore-10.0)
- 接口层处理输入、身份和 HTTP 响应。业务权限、字段校验与状态转换在对应模块只有一个入口，手工登记、导入和离线重放复用它。把“共享盘断开”“无权访问”“版本冲突”“同名冲突”返回为稳定的错误码，界面分别处理。
- `testDate` 用本地日历日期表示，审计时间统一存 UTC 并在界面转当地时间。记录和上传项用 UUID 标识。共享协议版本、项目变更序号、业务记录版本分别命名，排序与冲突判断使用版本号。
- SQL 使用参数绑定并启用外键。数据库改动使用编号迁移。升级先备份含草稿的本机库。共享元数据带格式版本，遇到超出支持范围的写入格式时提示升级。错误日志包含操作 ID 和阶段，敏感凭据及试验正文留在受控的数据文件中。
- 文件名允许中文与空格，服务端按 Windows 规则验证每一段，拒绝越界路径与跨出工作区的重解析点。应用内撤回和审计覆盖经程序执行的操作。直接访问由文件服务器按当前 Windows 身份和 SMB/NTFS 权限判定。备份与恢复覆盖同一备份点的控制目录、原件和权限。
- 优先验证断网登记后清缓存再同步、两人向同一笔试验同时补传，以及文件已移动但提交回执丢失后重试。再覆盖目录改名、撤回权限、Excel 跳行和空状态。测试客户端使用独立本机数据目录，共享文件的独占写入和移动行为在公司实际 SMB 环境验收。

性能和一致性以 PRD 的专项用例为准。50 客户端常态混合负载下，已加载项目 VIN 查询至少 95% 在 1 秒内正确返回且读取原件 0 字节，跨客户端同步可见要求至少 95% 在 60 秒内。可重建本机索引预算为 100 MB，上传额外完整原件副本为 0。长历史对账、换包、锁隔离和断线接管单独验证。[性能验收](PRD.md#71-共享盘性能与本机占用) · [换包与共享锁验收](PRD.md#72-换包升级和共享锁验收)

首个实现切片在两台公司 Windows 电脑和 IT 指定的测试共享盘上验证权限、真实目录选择及同卷移动。随后打通离线登记到另一台按 VIN 查到，再验证目录补传、传输中断及发布接手。Excel 导入和车型资源库复用这两条通路。

### 前端开发规范

避免不需要的辅助标签和说明，让布局本身发挥解释作用。

前端统一使用[视觉规范](../DESIGN.md)中的字号、颜色、间距和动效，按[界面交互约定](../UX-CONTRACT.md)处理列表、表单和反馈。Ant Design 主题及应用公共样式在 `web/src/app/` 维护，字标和字体由本机程序随包提供。界面改动交付前，按[五轮界面走查](../UX-CONTRACT.md#五轮界面走查)核对结构、视觉层级、交互状态、内容表达和组件系统。

**实现状态（0.3.0）：** `web/src/app/theme.ts` 的取值对应 DESIGN.md 的 YAML，并映射到 Ant Design `ConfigProvider`，`web/src/index.css` 维护应用公共样式和布局。Encode Sans 与许可证位于 `web/public/fonts/`，字标位于 `web/src/assets/`，均随构建输出由本机服务提供。路由使用 `react-router`，服务端对未知的非 `/api` 路径回落到 `index.html`，未知的 `/api/*` 路径返回 JSON 错误。`web/src/api/client.ts` 的 `apiFetch` 把服务端 `{ code, message }` 转为 `ApiError`，稳定错误码与 `server/ApiError.cs` 的 `ErrorCodes` 对应，另有仅在浏览器端使用的 `unavailable`（本机服务无法连接）和 `unknown`。前端测试使用 Vitest 与 Testing Library（`npm test`）。登录页的星轨入场动效、GSAP 抽屉和各业务页面随对应功能加入。

## 6. 登记、同步和上传如何落盘

共享盘继续使用 PRD 第 5 节的项目、试验和资源层级。项目物理路径与稳定 ID 绑定，管理员改显示名时更新台账。原件和控制目录部署在经 IT 验证可同卷移动的共享路径。

```text
.stla-tdm/team/                                             审批名册及申请目录
.stla-tdm/projects/<projectId>/                             发布日志、变更、快照、清单、发布意图和暂存区
<项目>/试验/<分类…>/<试验目录>/upload-<上传项ID>/<原名>     试验原件
<项目>/资源/<资源文件夹>/upload-<上传项ID>/<原名>           车型资料
```

**登记与并发修改。** 用户离线保存时，Experiments 把草稿和带唯一 `opId` 的操作一起写入本机。联网后 Sync 复核权限，取得该项目的短时独占写锁，读取最新版本。两个不同 ID 的试验或上传项可分别提交。并发补传各自追加上传项，附件计数是派生值，独立于试验基本信息的版本。编辑同一笔登记时比较 `baseVersion`，版本过期则保留本地草稿，显示本地值与已发布值，由有权人员确认后重新提交。Excel 预览确认后按合格行分配稳定 ID，一批发布，重试沿用相同的操作和记录 ID。

**快照与回执索引。** 项目初始化后生成版本化只读快照，此后每累积约 1,000 条新回执，在锁外从已确认变更生成新快照。每份快照保存项目发布序号、日志偏移、查询摘要及截至该序号的 `opId → 回执位置与摘要` 索引。写完整并校验后以版本命名发布，已有同版保留。接收端选择最新有效快照，补读连续日志尾段，在本机同一事务更新查询索引和游标。发布者在取锁前按操作 ID 查历史索引并读尾段，取得句柄后复核预读版本，只对新增尾段做有界补读。超过本轮可核对范围时先释放句柄再预读。旧版快照、已提交回执及其引用按备份策略保全，首版保留全量权威日志。回执索引按需读取，落盘到本机时计入可重建缓存预算。

**补传与撤回。** 公司标准浏览器的目录选择入口须提供文件和目录条目，显式记录嵌套空目录。服务端先分配 `uploadItemId`，从请求流直写共享暂存区并计算 SHA-256。写入关闭后在锁外核验共享文件、字节数和清单。通过核验的项才进入发布流程。失败项可重选源文件重传，已发布项继续可用。撤回使用版本检查和同一发布协议记录 `withdrawn`，原件原位保留。每次新下载打开原件前复核共享台账的最新状态与权限，无法复核时提示稍后重试。上传路由使用流式请求，设独立的大小、文件数及并发限制，并按实际样本校准。[ASP.NET Core 文件上传](https://learn.microsoft.com/zh-cn/aspnet/core/mvc/models/file-uploads?view=aspnetcore-10.0)

**文件转正与接手。** 暂存上传本身没有发布权。校验成功后，按原发起者的名册身份在项目锁内核对权限、引用和同名条件，持久写入唯一 `opId` 的发布意图，再用不覆盖的同卷移动把该项放入自身 ID 子目录。发布意图保存发起成员和设备、来源、目标、清单摘要及版本。文件移动成功后通过同一日志句柄写回执。只有有效回执指向的项目变更对应用读者生效。

客户端打开或重新连上项目时扫描遗留发布意图，活跃项目在常规同步中复查，由获得项目句柄的获批客户端接手。所需原件核验放在锁外，取锁后再复核对应意图、权限和记录版本。补写回执时保留原操作者，并另记接手客户端。接手按以下规则处理。

| 共享状态 | 接手动作 |
| --- | --- |
| 有完整有效回执，且 `opId` 与摘要一致 | 确认原结果，关闭对应意图。 |
| 回执缺失，阶段文件或目标之一可核对，发起者权限和版本仍有效 | 阶段文件存在时完成不覆盖移动。目标已核实则直接补写同一个 `opId` 的回执。 |
| 发起者被撤权、出现业务冲突、源和目标无法唯一核对 | 保留文件与意图，标记为待管理员处理。其他不受影响的记录继续发布。 |
| 回执日志中段损坏或出现无法确认的连续版本 | 保全现场并暂停该项目发布，从验证过的备份恢复。 |

未通过完整校验的暂存内容交给重试或维护清理。只有确认无活跃传输、无发布回执且无待处理意图的遗留暂存项才可回收。项目路径稳定且上传项有独立目标，迟到的移动结果也无法覆盖其他上传项。

**查询和容量。** 新设备先加载当前项目摘要，已有索引只补缺少的版本。每台电脑为可重建索引保留总计 100 MB 的磁盘预算，同时计入索引的辅助文件及临时占用。按项目回收时避开正在查询的索引，优先回收最久未访问的项目。单一项目摘要超过预算时，将共享索引快照按分类或资源文件夹分片，按查询范围流式读取相关分片。超出磁盘预算的分片仅在内存取本次结果页，离线界面标明已缓存范围。文件下载按上传项 ID 解析路径并检查状态，原件通过本机服务流式返回。

### 共享写锁与重试设置

Vehicle Manager 在共享目录建立团队租约。每次持有有唯一标记，默认等锁 3 秒、每 10 秒续约，超过 120 秒才按共享盘时间和两次文件状态检查判定能否回收。它在发布前复核所有者，常规同步释放租约后才刷新本机索引，并分别记录等待和持有时间。STLA-TDM 保留这三项保护，把日常写入按项目隔离，交由 SMB 文件服务器仲裁句柄。[VM 租约与回收](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/team.ts#L17-L104) · [VM 锁外刷新与诊断](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/sync.ts#L92-L139)

| 操作范围 | 何时取锁 | 锁外工作 |
| --- | --- | --- |
| 单个项目 | 登记、判定、补传转正及撤回，在 `.stla-tdm/projects/<projectId>/commits.log` 上取得短时独占写句柄。同一项目在同一客户端仅安排一个发布者。 | 原件传输及校验、读取已发布快照、刷新 SQLite、列表筛选。甲项目繁忙时，乙项目仍可提交。 |
| 工作区目录 | 项目首次创建、显示名或归档状态变更使用 `.stla-tdm/catalog/commits.log`。涉及已有项目的写入固定先取工作区、再取项目。 | 普通登记和补传直接定位所属项目。成员名册单独由管理员维护。 |
| 本机实例 | 一个用户配置只允许一个可写实例。固定配置目录中的句柄随进程退出由操作系统收回。 | 打开第二个浏览器页复用同一实例。此锁独立于共享盘连接。 |

**提交的唯一确认点。** 先将变更文件写完整、校验并保存为不可覆盖的候选文件。发布者以 `FileAccess.ReadWrite + FileShare.None` 打开对应范围的固定日志，在锁内核对权限、基础版本及操作 ID，通过**同一个已持有的句柄**追加一条带长度、序号、父版本、操作 ID、变更摘要和回执自身校验值的记录，并执行 `Flush(true)`。客户端据完整、可校验的连续回执读取对应变更。只有回执指向的变更进入已发布台账，孤立的候选文件或原件按待完成记录对账。持锁后只核对预读版本之后的尾段和涉及的记录。若索引需大范围重建，先释放锁再重建并重试。查询直接使用本机索引，后台读游标遇忙可延后。共享锁内只做小型发布和必要的同卷改名。[Windows 句柄共享模式](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew) · [FileStream 刷新语义](https://learn.microsoft.com/en-us/dotnet/api/system.io.filestream.flush?view=net-10.0)

**断线与回收。** 任一写入、刷新或释放的结果不明时，旧执行停止推进，保留同一操作 ID 与本机草稿。文件服务器重新授予句柄后，按操作 ID 查询历史回执及最新连续尾段，即使已有其他人提交也能找回原结果。相同 ID 和摘要已出现就确认成功，缺失则重新核权、检查版本和移动意图后补发，同 ID 异内容交给冲突处理。接手者在独占状态下留存并清理确定未写完的尾段。完整记录校验失败或中段缺失则保全日志、暂停该项目写入并提示恢复。固定发布日志长期保留，接手只取决于服务器重新授予的句柄。客户端时钟、文件年龄和界面超时仅用于诊断。网络中断时，SMB 可能为重连保留句柄，其他客户端等文件服务器实际释放后再接手。[微软 SMB 断连处理](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/eb5bfe99-47fe-4e87-8e87-08a084dcefb6)

下列数字是首轮公司环境压测的客户端默认值，由维护者统一管理。工程师在工作区可查看连接状态、待同步数、最近成功时间并手动重试。

| 设置 | 首版默认与行为 |
| --- | --- |
| 前台等待同项目写锁 | 3 秒交互预算。仅对共享冲突做带随机间隔的短重试，到时显示“本机已保存，等待同步”。权限拒绝提示权限异常，记录版本变化提示解决冲突。 |
| 后台探测及锁忙退避 | 活跃项目每 25–35 秒检查一次。连续锁忙时以 60、120 秒为基准加入 ±20% 随机偏移，最终等待上限 120 秒，成功后恢复常规间隔。手动重试可跳过后台定时，合并仍在处理的同一请求。[VM 后台调度](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/main.ts#L25-L30) · [VM 忙时退避](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/sync-poll.ts#L1-L12) |
| 共享盘连接检查 | 10 秒为界面等待预算。保留有效本机会话和草稿，用户可继续离线登记。底层 SMB 调用可能稍后才返回，迟到结果按请求代次与操作 ID 核对，写入结果不明时先查回执。[VM 连接恢复](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/src/App.tsx#L96-L140) |

本机诊断按操作 ID、项目 ID 和程序版本关联 `lockWaitMs`、`lockHeldMs`、重试次数、错误类别及索引刷新耗时。`Storage/SharedFolder` 统一实现写锁、转正和回执，`Sync` 调度重试及遗留发布接手，`Files` 负责流式传输、清单和完整性核验。

### 公司共享盘权限与部署前提

IT 确认项目采用的公司共享路径。APOGEE 若是该路径的名称，按此共享目录接入。标准 Windows 账号应以集成身份访问，客户端不保存另一个共享账号或使用高权限代写。安全边界以文件服务器配置为准，应用角色和设备审批负责正常客户端业务操作。

| 区域 | 最小访问约定 |
| --- | --- |
| 审批名册 | 团队客户端能读，管理员能写。待审批设备只需具备申请所需权限。 |
| 申请目录 | 申请人能提交自己的申请，管理员能审查和处理。 |
| 项目控制目录、暂存区与正式原件 | IT 授权的项目成员具备运行发布、接手和读取所需的权限，实际可直接执行的操作以 ACL 验收结果为准。 |

使用不同 Windows 账号核对权限矩阵并记录有效权限。当前选型适用于允许获批团队成员拥有共享写权限的内部协作。如果组织要求连拥有共享写权的用户也只能经程序修改正式存储，需要另行批准受控写入部署后复审。恢复演练使用独立测试目录，先核对权限、发布版本和原件校验值，再开启客户端发布。

## 7. 后续扩展

| 需求 | 可直接复用 | 需求启动时再设计 |
| --- | --- | --- |
| 试验进度看板 | Experiments 的查询、项目/分类、执行人、试验日期、有效性及已上传数量 | 计划试验、里程碑、截止日期和进度分母。有效性表达试验结论，计划完成率需要单独定义。 |
| 按模板自动出报告 | 按试验 ID 读取登记和已发布清单，以试验 ID、上传项 ID 及原件 SHA-256 追溯输入 | 后续定义结果规则与模板版本、触发时机和格式。排放原件保留原格式，解析结果另存。首期可在本机由用户触发，全员关机时执行定时任务需获准的运行环境。 |

扩展时从相应业务模块的查询入口取数，沿用现有权限与归档规则。首版目录、表和发布包均按当前登记与共享流程建立。
