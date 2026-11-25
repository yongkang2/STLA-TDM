# STLA-TDM 项目协作指令

本规范适用于 STLA-TDM 仓库及其子目录。开始任务前，先读取 `docs/` 中的三份项目文档。

1. [README.md](README.md) 说明项目阶段、运行方式与交付物。
2. [PRD.md](PRD.md) 定义用户流程、权限和首版验收标准。
3. [ARCHITECTURE.md](ARCHITECTURE.md) 说明选型、数据模型、共享写入协议与代码规范。

## GitHub 协作流程

两位协作者分别使用本人的 GitHub 账号，各自的 agent 沿用操作者的身份。以下流程适用于本仓库的所有改动，包括文档和配置。

1. **从最新 `main` 开分支。** 每次新任务先执行 `git switch main` 和 `git pull --ff-only origin main`。同步成功后，从该版本创建自己的描述性分支，例如 `git switch --no-track -c feature/login-form origin/main` 或使用 `fix/header-bug`。两人并行工作时各用自己的分支和工作目录，保留已有的未提交改动。
2. **按逻辑改动提交并推送。** 一次提交完成一件事，提交信息写清改了什么和原因。每完成一个可独立审阅的改动就提交并推送。首次用 `git push -u origin HEAD` 建立跟踪，后续用 `git push`。
3. **通过 PR 互审。** 向 `main` 发起 PR，说明改动目的和实际验证结果，请另一位协作者在 **Files changed** 查看差异并提交审阅。`main` 只通过 PR 接收改动，作者和代其操作的 agent 都不能代替另一人批准。等待审阅期间保持 PR 开放。
4. **合并前同步并核对批准。** 在任务分支执行 `git fetch origin` 和 `git merge origin/main`。如有冲突，在本地解决。推送新提交前重新验证，推送后请对方重新审阅。合并前再次执行 `git fetch origin`，确认 `git merge-base --is-ancestor origin/main '@{upstream}'` 返回 0，并核对另一位协作者对 PR 最新提交的有效审阅为 **Approve**。若 `main` 再次前进，先重复同步和核对。
5. **合并后清理远程分支。** 确认 PR 状态为 **Merged** 后，由 GitHub 自动删除任务分支。若远程分支仍在，分支作者核对其仍指向该 PR 的最后提交后再删除。两人的克隆可用 `git fetch --prune origin` 清理过期引用。

### 每份克隆启用推送钩子

新克隆中，agent 首次工作时执行 `git config --local core.hooksPath .githooks`。已有自定义钩子的克隆沿用原钩子目录，将本仓库的 [pre-push](../.githooks/pre-push) 检查并入已有推送检查。该钩子会拦住目标为 `refs/heads/main` 的推送，包括从任务分支误推到 `main`。

从最新 `main` 分出的任务分支有新提交后，可用 `git push --dry-run origin HEAD:refs/heads/main` 自检。看到“请推送任务分支，并通过 PR 合并到 main”即表示钩子已生效。通过 GitHub 网页或 API 合并时，执行合并的人或 agent 须核对第 4 步的审阅记录。

## 文档与项目变更一起交付

用户本次明确的要求优先。每次改动交付前，根据实际变更核对三份文档，并在同一次改动中更新受影响的内容。

| 文档 | 需要同步的变化 |
| --- | --- |
| [README.md](README.md) | 项目阶段、前置条件、安装和运行、配置、发布或升级方式。新增可运行入口时，同步更新项目状态和实际命令。 |
| [PRD.md](PRD.md) | 产品范围、功能、用户流程、权限和验收标准。每份新建或更新的 PRD 都要写明如何验收和何时通过。性能用例要写清测试负载和测量口径。 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 技术选型及理由、目录和模块、接口和数据模型、存储与同步、迁移方式和代码规范。 |

交付前核对受影响的命令、路径、配置项、功能状态和验收编号。区分设计、已实现和已验收，使用实际验证结果更新状态，并注明验证环境，如 Windows 本机、模拟共享目录或公司 SMB。涉及多份文档时，核对约定和链接一致。

在 PR 或交付摘要中列出更新的文档与验证结果。确实无需更新时，一句话说明原因。走 GitHub PR 时使用仓库的文档核对项。纯内部修改只有在影响上述约定时才需要改文档。
