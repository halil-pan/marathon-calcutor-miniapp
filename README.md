# 马拉松配速计算器

<!-- hl-brand:block:halio-badges -->
<a href="https://github.com/halil-pan#gh-light-mode-only"><img alt="HL: open source" src="./assets/badges/light/signature.svg#gh-light-mode-only"></a>
<a href="https://github.com/halil-pan#gh-dark-mode-only"><img alt="HL: open source" src="./assets/badges/dark/signature.svg#gh-dark-mode-only"></a>
<a href="./LICENSE#gh-light-mode-only"><img alt="license: MIT" src="./assets/badges/light/license.svg#gh-light-mode-only"></a>
<a href="./LICENSE#gh-dark-mode-only"><img alt="license: MIT" src="./assets/badges/dark/license.svg#gh-dark-mode-only"></a>
<!-- /hl-brand:block:halio-badges -->

<img src="./assets/logo/icon-144.png" width="96" height="96" alt="马拉松配速计算器图标">

输入目标用时或目标配速，得到全马、半马和任意距离的分段配速、每段到达时刻，以及可以打印带上跑道的配速手环。

## 功能

- **两种算法**：按目标用时算配速，或按配速反算完赛用时。支持 5 公里、10 公里、半马、全马与自定义距离（0.0001～1000 公里）。
- **三种配速策略**：均匀、负分段、正分段，前后半程可以相差 10 秒到 30 分钟。
- **分段表**：关键分段、每公里、自定义检查点（补给站、公里牌）。可设平均配速 ±3/±5/±10 秒的区间，并在表格里标出越界段。
- **到达时刻**：填上起跑时刻后，每段给出预计到达时间，跨午夜标「次日」。
- **成绩估算与训练配速**：输入近期比赛成绩，按 Daniels–Gilbert 公式换算等效成绩与 VDOT，再给出 E/M/T/I/R 训练配速和对应的轻松跑、阈值跑、间歇跑课表。
- **带走计划**：收藏最多 10 份、自动记住上次输入、复制纯文本、转发后按原参数还原。
- **图片导出**：配速卡片，或按 25 × 178 毫米可打印的配速手环。

## 使用

尚未发布。用微信开发者工具导入本仓库**根目录**，基础库选 3.18.2，编译即用，不需要安装依赖或运行构建。

界面跟随微信语言（中文环境简体中文，其他语言英文），也跟随微信日夜主题。

## 状态

- 首页计算、成绩估算、训练配速、图片导出均已实现，issue #1–#17 已关闭。
- 本地验收覆盖根工程编译、计算测试、模拟器交互、320/390 窄屏与日夜主题；真机未验收。
- 上线版本与审核状态以微信公众平台「版本管理」为准。

## 开发

```sh
node --test tests/                                    # 计算、缓存与出图测试
python3 scripts/check-package.py --max-bytes 412000   # 源文件总量上限
```

工程结构、模拟器自动化和汇总验证配置见 [docs/development.md](docs/development.md)；输入范围、取整、分享参数与微信侧能力见 [docs/features.md](docs/features.md)。

## 边界

- 配速与训练强度来自公开公式（Daniels–Gilbert、Daniels' Running Formula 第 4 版），实际成绩还受天气、赛道、补给与当天状态影响。
- 只处理配速与课表计算，不提供心率、伤病或医疗建议。

## 许可

[MIT](LICENSE)。随包引入的第三方素材沿用各自许可：`miniprogram/assets/hampe`（SIL OFL）、`miniprogram/assets/kubai-line`（MIT）。
