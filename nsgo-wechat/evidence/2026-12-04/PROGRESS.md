# Issue #1，第 1 步验证记录（2026-12-04）

> **后续决定：NSGo 路线已终止。** 用户于 2026-12-04 决定改用微信官方原生小程序。本文是历史验证记录，下方“下一步入口”和关卡不再执行；当前计划见 `docs/native-wechat-plan.md` 及 issue #1 最新正文。未通过的验收项继续保留为未通过，不因终止路线而改成完成。

**结论：第 1 步保持未勾选。发布构建和基础页面可运行，但普通开发模式超限，原生输入在当前自动化路径下持久回读失败，手机未验证。第 2～4 步未开始。**

## 工作区与实现

- 接续前读取 issue 正文和全部评论；GitHub API 返回评论数 0，分页接口无评论。基线与本地 HEAD 均为 `087de15d7754b689983e60436b83ae48a983ec69`，分支 `main`。
- 原有未跟踪根 README 保留，SHA-256 为 `670833e9066d335334fa874f6ae5768abfbabe71116c13bda7624716b26f08cc`。原锁文件 SHA-256 为 `4bab7382f51ae3881e2b9f88238d527276e4fd91367b9a742006f178bdcd5ad8`。
- 所有新增文件在 `nsgo-wechat/`。未修改根 Taro 源码、配置或依赖；原有 Taro 监听进程保留。NSGo 输出隔离在本子目录。
- 固定 Go 1.27.3、NSGo 库/CLI v0.4.0；官方二进制经 SHA-256 校验，安装在项目专用用户目录，未改全局工具或 shell 配置。
- `core/base` 验证页覆盖中文、距离选择、数字输入、时分秒、确认/取消弹层和长列表。配速与分段明确标注为固定样例，未将它们当作已迁移计算逻辑。
- 弹层曾有原生输入文字穿透，已在应用层用同尺寸文本替代弹层背后的输入；[最终弹层截图](simulator-dialog.png) 不再有文字穿透。Go 测试验证关闭后恢复字段和保存的状态。

## 命令与结果

以下 Go/NSGo 命令在 `nsgo-wechat/`，使用 README 中的专用 PATH 和 `GOTOOLCHAIN=local`。

| 命令 | 实际结果 |
| --- | --- |
| `go mod verify` | 退出码 0，`all modules verified` |
| `go tool nsgo version` | 退出码 0，`nsgo v0.4.0` |
| `go test -v ./...` | 退出码 0，3 项行为测试通过；见 [输出](go-test.log) |
| `nsgo build -target miniprogram_wechat` | 退出码 0，32.2 秒，最终发布产物已生成；见 [输出](build-release.log) |
| `python3 scripts/check-package.py` | 退出码 0，主包和分包文件字节总数均小于 2 MiB；见 [JSON](package-sizes.json) |
| `nsgo dev -target miniprogram_wechat` | 构建失败后保持监听，报压缩模块超过 2 MiB；见 [输出](dev-default-failure.log)。已停止本轮进程 |
| `nsgo dev -target miniprogram_wechat -release` | 初次原型达到 watching，见 [初次输出](dev-release-initial.log)。最终页面复核编译 32.4 秒，但内置 CLI 自动打开停在 starting，未确认进入 watching，见 [最终输出](dev-release.log)；随后显式 `cli auto --auto-port 9420 --trust-project` 成功，见 [输出](dev-explicit-open.log)。本轮两个监听均已停止 |
| `npm ci --prefix automation --ignore-scripts --no-audit --no-fund` | 退出码 0，固定 `miniprogram-automator@0.13.0` 的独立可选测试依赖，安装 77 个包；见 [输出](npm-ci-automation.log)，未添加到根工程 |
| `NODE_PATH="$PWD/automation/node_modules" node scripts/simulator-smoke.cjs .nsgo/evidence` | 退出码 **1**，刻意保留真实运行失败；见 [失败输出](simulator-smoke-failure.log) 和 [结构化结果](simulator-results.json) |

## 包体与设备证据

- 产物：`nsgo-wechat/dist/releases/miniprogram/wechat/`。主包 **106,472 B**；`nsgo-app` 分包 **1,950,220 B**；其中压缩 WASM **1,950,199 B**。每包上限检查为 **2,097,152 B**，分包剩余 **146,932 B**。
- 压缩 WASM SHA-256：`4986aad7a7d30268069fba6b424fce0445387020f476df1405bafdf449272559`。
- 这是生成目录逐文件保守统计，**不是微信上传/服务端打包结果**。没有用允许超限选项规避限制，也没有上传包。
- 微信工具 Stable **2.02.2609250**，实际 `systemInfo.SDKVersion` **3.18.2**，平台 **devtools**，机型名称 **iPhone 12/13 (Pro)**，逻辑尺寸 **390 × 753**。该名称是模拟器配置，**不是 iPhone 真机**。
- [首页](simulator-home.png)、[弹层](simulator-dialog.png)、[输入失败现场](simulator-failure.png)、[滚动到底](simulator-last-row.png) 均为本地截图，没有上传附件。
- 已观察到：中文启动、五种距离选项显示、距离待选/取消/确认、Go 状态与输入事件回显、原生列表可滚动到底。独立滚动操作读到 `scrollTop=1509`、`scrollHeight=2262`、视口高度 `753`，底行截图为 `42.195 公里 / 04:13:10 / 12:13:10`。
- Go 状态测试另覆盖 320 × 568 的滚动；不是窄屏微信真机证据。原生列表报告 `scrollWidth=430 > viewport 390`，窄屏/水平溢出仍须检查，不能记作完成。
- iPhone 微信、Android 微信、真实软键盘、前后台恢复：**未验证**。预览/真机调试传包不在本轮“不上传”的授权内。

## 未通过项与下一步入口

1. **普通 dev 包体超限。** `dev -release` 是可用的本地监听方式，但保留普通模式失败记录，不自动升级 nightly，也未更换 v0.4.0。
2. **输入持久回读失败。** 模拟器通过后台原生写值接口写 `12.345`，第一次返回 verified，Go 状态和回显变为 `12.345`；500 ms 后原生字段重新读到并显示初始 `42.195`。脚本现在断言持久读回，明确失败，不能把事件接口成功或头一次写值成功当成输入验收。
3. **影响范围待确定。** 当前证据只证明 NSGo v0.4.0 + 本机微信模拟器 + 自动化写值路径不一致，尚未手动键盘复核，也不能外推为手机必现。后续先手动输入比较字段与回显；区分自动化适配问题和框架同步问题后，再决定修复位置。
4. **源码调查入口。** 应用 `app.go` 的 `numberField` / `Value` / `OnChange`；上游 v0.4.0 的 `cmd/nsgo/miniprogram/common/nsgo/tree.js:typed()` 只更新树中 `n.v`，`runtime.js` 先调用它再转发事件，`wechat/components/nsgo-node/index.js:onInput()` 负责发送输入。它们是调查线索，尚未用手动输入证明根因。本轮没有修改框架、生成运行时或原项目以绕过失败。
5. **保持关卡。** 先消除/解释输入差异，再核对水平溢出、包体及手机基本交互。缺少这些证据前，第 1 步不勾选，不进入第 2 步，不切换工程入口。

本轮仅本地提交本目录文件；相关提交哈希写入 issue 进展评论。未推送、未上传包或附件、未发布。
