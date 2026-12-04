# 微信原生马拉松配速计算器

按 [issue #1](https://github.com/halil-pan/marathon-calcutor-miniapp/issues/1) 和 [原生迁移计划](../docs/native-wechat-plan.md) 推进。页面使用 WXML / WXSS / JavaScript / JSON 和微信内置控件，无交付依赖、无 npm 构建。原 Taro 和已终止的 NSGo 历史文件保留。

## 打开工程

微信开发者工具导入本目录 `native-wechat/`，不是仓库根目录。`project.config.json` 指向 `miniprogram/`，沿用原 AppID `wx6c64a5c2999ff1c9`，基础库配置 `3.18.2`；实际版本以运行证据为准。点击编译即可，无需 Taro、Go 或构建命令。个人工具设置 `project.private.config.json` 不提交。

根 `dist/` 和默认工程未切换。禁止为验收擅自预览、上传、远程真机调试或发布。

## 可选模拟器自动化

自动化只用微信官方 `miniprogram-automator@0.13.0`，开发依赖放在 `automation/`，不在 `miniprogram/` 内，不参与交付。先在仓库根执行：

```sh
npm ci --prefix native-wechat/automation --ignore-scripts --no-audit --no-fund
/Applications/wechatwebdevtools.app/Contents/MacOS/cli auto --project "$PWD/native-wechat" --auto-port 9422 --trust-project
NODE_PATH="$PWD/native-wechat/automation/node_modules" node native-wechat/scripts/simulator-smoke.cjs native-wechat/.local/smoke
python3 native-wechat/scripts/check-package.py
```

`WECHAT_WS` 可指定其他本地自动化端口。脚本使用官方 SDK 输入、组件事件和页面滚动，读取真实页面/字段状态，不注入 Page 数据、计算结果或 wx mock。选择器事件测试不等于真实弹起控件的确认/取消验证；成功写值及回读不等于手机软键盘验证。`check-package.py` 是交付源码文件字节清单，**不是微信编译包体或服务端包体**。

## 当前证据

见 `evidence/2026-12-04/`。第 1 步工程与 SDK 检查已实现，手动输入、实际 picker 弹起确认/取消/重开、键盘仍待复核；iPhone / Android 未验收。缺少实际证据的验收项不勾选。
