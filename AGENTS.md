# STLA-TDM Agent 入口

开始任务时，从仓库根目录定位 `docs/`。先读取 [协作规范](docs/CONTRIBUTING.md)，再依次读取 [README.md](docs/README.md)、[PRD.md](docs/PRD.md) 和 [ARCHITECTURE.md](docs/ARCHITECTURE.md) 的正文。交付前按协作规范核对文档是否随实际改动更新。

两位协作者及各自的 agent 均须遵守 [GitHub 协作流程](docs/CONTRIBUTING.md#github-协作流程)。首次使用一份克隆时，先启用仓库的推送钩子。每个任务从最新 `main` 开独立分支，所有改动经另一位协作者批准当前提交后，通过 PR 合并。

发布或调整产品版本号时，按[产品版本号原则](docs/CONTRIBUTING.md#产品版本号)判断兼容性影响，并在 PR 中说明升版理由。
