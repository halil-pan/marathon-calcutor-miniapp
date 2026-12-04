# 马拉松配速计算器

微信官方原生小程序，使用 WXML、WXSS、JavaScript、JSON 和微信内置控件。**仓库根目录就是唯一开发工程**；旧 Taro/Vue/Vite 和 NSGo 工程已移除。

## 打开与开发

在微信开发者工具中导入**本仓库根目录**（包含 `project.config.json` 的目录），直接点击“编译”。配置中的 `miniprogramRoot` 为 `miniprogram/`，AppID 沿用 `wx6c64a5c2999ff1c9`，基础库配置 `3.18.2`；实际运行版本以证据为准。

不需要安装业务依赖，也不需要运行构建或监听命令。直接修改 `miniprogram/` 下的原生文件。`project.private.config.json` 为工具个人设置，已忽略，不提交。

```text
project.config.json       微信开发者工具根工程配置
miniprogram/              唯一交付源码目录
  app.js / app.json / app.wxss
  pages/index/            原生页面四件套
  utils/pace.js           纯 JavaScript 计算模块
scripts/                  本地检查和模拟器脚本
tests/                   Node 内置计算测试
automation/              可选的微信官方自动化 SDK（仅开发机使用）
docs/                     计划、待验收清单、运行证据和历史文档
```

## 计算测试

在仓库根目录执行：

```sh
node --test tests/*.test.cjs
python3 scripts/check-package.py
```

测试只需 Node，不需要 npm 安装；计算模块是小程序与 Node 共用的 CommonJS 源码。Python 脚本统计 `miniprogram/` 源文件的字节和 SHA-256，**不是微信编译包体或服务端包体**。

## 可选模拟器自动化

只在需要自动化时安装微信官方 `miniprogram-automator@0.13.0`。依赖放在 `automation/`，不会打包进小程序。

```sh
npm ci --prefix automation --ignore-scripts --no-audit --no-fund
/Applications/wechatwebdevtools.app/Contents/MacOS/cli auto --project "$PWD" --auto-port 9422 --trust-project
NODE_PATH="$PWD/automation/node_modules" node scripts/simulator-smoke.cjs
```

截图和结果默认写到忽略目录 `.local/smoke/`；也可传入输出目录。`WECHAT_WS` 可指定其他本地自动化端口。脚本不注入 Page 数据、计算结果或 wx mock。SDK 输入及组件事件检查不替代手动键盘、真实选择器弹起或手机验收。

## 功能与计算规则

页面顺序为距离 → 目标时间 → 开始时间 → 建议配速 → 每公里累计用时 / 完成时间。保留 5/10 公里、半马、全马和自定义距离，使用基础组件样式。

- 距离 0.0001～1000 公里，最多 4 位小数，最多 1000 行。保留原始输入，空值或末尾小数点等未完成输入先隐藏结果并提示。
- 目标时间 00:00:01～23:59:59，开始时间 00:00:00～23:59:59。内部按秒计算，显示时四舍五入；每行直接按总距离和总用时计算，最后一行等于目标时间。
- 到达时刻跨午夜标“次日”。切换预设距离按最近有效配速换算目标；自定义输入保留目标并即时重算。预设换算越界则保留原目标并提示。
- 初始全马、目标 04:13:10、开始 08:00:00，配速显示 06:00 / 公里。

## 进度与历史

进度入口：[issue #1](https://github.com/halil-pan/marathon-calcutor-miniapp/issues/1)、[迁移计划](docs/native-wechat-plan.md)、[待验收清单](docs/acceptance.md)、[运行证据](docs/evidence/README.md)。根工程切换与旧工程清理已执行；手动控件、窄屏、实际代码包和 iPhone/Android 验收继续按证据记录。

原有未跟踪根 README 已完整保存在 [旧运行说明](docs/archive/taro-README-2026-12-04.md)，不作为当前运行方式。旧 Taro 基线 `087de15`、NSGo 原型 `bedd204`、原生子工程 `7c8607d` 可从 Git 历史追溯；当前工作树不保留旧工程或构建依赖。

继续遵守：不推送、不上传、不发布。预览/真机调试涉及传包时，须另获明确授权。
