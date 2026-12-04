# NSGo 微信可行性验证（issue #1，第 1 步）

> **已终止（2026-12-04）**：用户决定放弃 NSGo，改用微信官方原生小程序。后续执行 [原生迁移计划](../docs/native-wechat-plan.md) 和 issue #1 最新正文；不再继续本目录的开发、输入调查或包体优化。以下环境、命令和失败记录仅作历史追溯，不能作为原生版本验收证据。原型源码与证据暂予保留。

这是隔离的验证工程，**尚不能接替 Taro**。根目录的源码、配置、依赖、`dist/` 和原有未提交 README 均保持不变。

只使用 NSGo `core` / `base`，少量统一字号、留白和边框。信息顺序沿用距离 → 目标时间 → 开始时间 → 配速 → 三列列表。距离弹层支持选择、确认和取消；时分秒使用数字输入。配速和 43 行分段是明确标注的固定样例，计算模块属于尚未开始的第 2 步。

## 固定工具链

- Go **1.27.3**，NSGo 库和 CLI **v0.4.0**。`go.mod` 的 `require` / `tool` 和 `go.sum` 固定依赖；通过 `GOTOOLCHAIN=local` 禁止自动下载其他 Go 版本。
- 本机 Apple Silicon 安装在 `~/.local/share/marathon-miniapp/`，不改全局 Node、Go 或 shell 配置。
- 微信开发者工具 Stable **2.02.2609250**。实测基础库 **3.18.2**；NSGo 生成配置的 `libVersion: 3.0.0` 不能作为实际运行版本证据。

从官方版本下载并校验（Apple Silicon）：

```sh
mkdir -p /tmp/marathon-nsgo-install
cd /tmp/marathon-nsgo-install
curl -fL https://go.dev/dl/go1.27.3.darwin-arm64.tar.gz -o go.tar.gz
curl -fL https://github.com/nsgo-dev/nsgo/releases/download/v0.4.0/nsgo_0.4.0_darwin_arm64.tar.gz -o nsgo.tar.gz
printf '%s\n' 'dd3908cf20959d798c1e06ebe5b72213f0505ce01373b40ce3110975a6cd99c2  go.tar.gz' | shasum -a 256 -c -
printf '%s\n' '59a2271830692201f16dd5bcbc6e955a68e6238793c50c8e4a6c700f366d85f9  nsgo.tar.gz' | shasum -a 256 -c -
mkdir -p "$HOME/.local/share/marathon-miniapp/go1.27.3-darwin-arm64"
mkdir -p "$HOME/.local/share/marathon-miniapp/nsgo-v0.4.0-darwin-arm64"
tar -xzf go.tar.gz -C "$HOME/.local/share/marathon-miniapp/go1.27.3-darwin-arm64"
tar -xzf nsgo.tar.gz -C "$HOME/.local/share/marathon-miniapp/nsgo-v0.4.0-darwin-arm64"
```

## 本地运行与验证

在本目录 `nsgo-wechat/` 执行：

```sh
export PATH="$HOME/.local/share/marathon-miniapp/go1.27.3-darwin-arm64/go/bin:$HOME/.local/share/marathon-miniapp/nsgo-v0.4.0-darwin-arm64:$PATH"
export GOTOOLCHAIN=local
go mod download
go mod verify
go tool nsgo version
go test -v ./...
nsgo build -target miniprogram_wechat
python3 scripts/check-package.py
nsgo dev -target miniprogram_wechat -release
```

微信工具导入路径：

- 本地监听：`nsgo-wechat/.nsgo/dev/miniprogram_wechat/`。
- 发布构建：`nsgo-wechat/dist/releases/miniprogram/wechat/`，含自己的 `project.config.json`。
- 不导入仓库根目录来运行 NSGo；根目录仍是 Taro。两者沿用同一现有 AppID，输出目录完全隔离。

CLI 自动启动需要在微信工具“设置 → 安全 → 服务端口”开启本机服务；本轮已开启，未开启自动获取登录票据或全局信任项目。`Control+C` 停止本轮启动的监听。

**已知失败：**普通 `nsgo dev -target miniprogram_wechat` 仍超出 2 MiB，被 NSGo 拒绝。`-release` 是官方支持的发布模式监听，省略开发客户端，已实际启动；它不代表普通开发模式通过。没有启用模拟器包体超限选项。

初次 `-release` 启动已达到 watching；最终页面复核时编译成功，但内置自动打开停在 starting，显式指定端口和当前项目的 `--trust-project` 后可打开。后续仍需复核自动打开及监听稳定性，不能将最终这次记作监听全部通过。

## 微信模拟器检查

以下命令只在本机打开和操作模拟器，不预览传包、不远程调试、不上传、不发布。需要原有独立 Node 22.23.5，以及 Orca 的后台电脑操作功能。

```sh
export PATH="$HOME/.local/share/marathon-miniapp/node-v22.23.5-darwin-arm64/bin:$PATH"
npm ci --prefix automation --ignore-scripts --no-audit --no-fund
/Applications/wechatwebdevtools.app/Contents/MacOS/cli auto \
  --project "$PWD/dist/releases/miniprogram/wechat" --auto-port 9421 --trust-project
NODE_PATH="$PWD/automation/node_modules" node scripts/simulator-smoke.cjs .nsgo/evidence
```

**当前该检查应以退出码 1 结束**：距离弹层确认/取消后，自定义距离写入 `12.345`，Go 状态和回显已更新，但 500 ms 后原生字段仍读到 `42.195`。检查同时保存失败结果和截图，不能只凭事件成功或第一次写值读回判断通过。其他界面行为的 Go 测试通过，不能掩盖此运行差异。

这是 **v0.4.0 + 当前微信工具 + 自动化输入路径** 的复现；尚未排除自动化写值方式的影响，不能据此断言手动键盘或手机同样失败。下一步先在微信模拟器中手动输入复核，再决定是否需要修复后端同步或调整控件路线。可疑源码入口：上游 `cmd/nsgo/miniprogram/common/nsgo/tree.js` 的 `typed()`、`runtime.js` 的输入事件转发，以及 `wechat/components/nsgo-node/index.js` 的 `onInput()`。本轮没有修改或打补丁到上游依赖。

已处理的另一个可见问题：弹层打开时原生输入文字曾穿透到上层。验证页现在在弹层打开期间，以同尺寸文本替代背景输入框，关闭后按状态重建；最终弹层截图确认不再遮挡。该处理不等于原生输入持久同步问题已解决。

## 验收状态与回退

完整本轮记录见 [2026-12-04 验证记录](evidence/2026-12-04/PROGRESS.md)。第 1 步仍未通过：普通 dev 超限、原生输入持久回读失败、微信真实打包检查及手机验收均未完成。第 2～4 步未开始，不切换默认入口、不删除 Taro。

继续使用旧版只需按根 README 运行 `pnpm dev:weapp`，微信工具导入仓库根目录。旧基线提交为 `087de15d7754b689983e60436b83ae48a983ec69`；无需重置当前工作区即可运行旧版。

官方参考：[v0.4.0](https://github.com/nsgo-dev/nsgo/releases/tag/v0.4.0)、[环境准备](https://nsgo.dev/zh/docs/getting-started/)、[小程序构建](https://nsgo.dev/zh/docs/building/#小程序)。
