<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
  <img alt="Tuiyan · 推衍" src="docs/assets/banner-light.svg" width="100%" />
</picture>

<br /><br />

[![License: MIT](https://img.shields.io/badge/License-MIT-2ea043?style=flat-square&labelColor=21262d)](LICENSE)
[![Tests](https://img.shields.io/badge/Vitest-26%20%E9%80%9A%E8%BF%87-2ea043?style=flat-square&labelColor=21262d)](.github/workflows/ci.yml)
[![Runtime Deps](https://img.shields.io/badge/%E7%94%9F%E4%BA%A7%E4%BE%9D%E8%B5%96-%E4%BB%85%204%20%E4%B8%AA-38bdf8?style=flat-square&labelColor=21262d)](#技术栈)
[![Engine](https://img.shields.io/badge/%E5%BC%95%E6%93%8E-%E9%9B%B6%20eval%20%E5%AE%89%E5%85%A8%20AST-e6edf3?style=flat-square&labelColor=21262d)](#世界线即代码)

[**在线试玩 (GitHub Pages)**](https://waylean.github.io/tuiyan/) · [**English README**](README.md) · [**5 分钟贡献案例**](CONTRIBUTING.md) · [**前瞻封卷记录**](forecasts/README.md)

</div>

---

## 实机演示

> 以真实热点 **「黄仁勋听证会到底会怎么发展」** 为例：无需 API Key，2 秒抓取 7 路全网公开新闻并构建四方势力图谱，公开可查的 AST 方程与 40 组平行世界线概率分布，一键进入三栏态势推演与配对 A/B 反事实压力测试。

<div align="center">
  <img src="docs/assets/demo-jensen.gif" alt="Tuiyan 推衍实机演示：从热点提问到实时情报抓取、势力建图、公式透视、三栏沙盘与反事实压力测试" width="100%" />
</div>

---

## 30 秒极速启动（零配置 · 无需 API Key）

**不需要 `.env`，不需要 API Key，不需要 Python，不需要 Docker。**

```bash
git clone https://github.com/waylean/tuiyan.git
cd tuiyan
npm install
npm run dev
```

浏览器打开 `http://127.0.0.1:5173/`，输入任意热点事件即可开始推演。

> **在线 Demo（GitHub Pages）与本地启动的区别**
> - **GitHub Pages 在线 Demo**（推送到 `main` 后由 `.github/workflows/deploy-pages.yml` 自动部署）：零安装直接畅玩 **5 个内置精选案例**、三栏交互沙盘、逐日可手算账本轨迹、配对 A/B 反事实压力测试，以及自定义 `.worldline.json` 导入导出。
> - **本地 `npm run dev`（或 `npm run preview`）**：额外激活内置 `/api/research` 代理，开启 **7 路零 Key 实时全网新闻抓取**（Google News 中英文多视角、Bing News、Wikipedia、Hacker News）。
> - **可选接入大模型**：点击右上角 **接入 AI**，可自由填入任意 OpenAI 兼容接口（OpenAI、DeepSeek、Claude 代理、本地 Ollama 等），针对冷门长尾事件深度通读报道定制推演。

---

## 为什么做 Tuiyan（推衍）？

| 对比维度 | 传统 AI 对话问答 | 多智能体黑盒沙盘 | **Tuiyan（推衍）** |
| :--- | :--- | :--- | :--- |
| **上手门槛** | 需账号 / API Key | 需配置 Python + Docker + 多组 API Key | **`npm install && npm run dev`（0 Key，仅 4 个生产依赖）** |
| **实时情报抓取** | 内部隐藏摘要，难以核验 | 往往依赖手动导入静态文档 | **~2 秒 7 路并发实搜，附原文链接、过期旧闻自动过滤** |
| **结果可复现性** | 每次提问回答飘移 | 随机性高、消耗大量 Token | **确定性 Seed PRNG + 零 `eval` AST 公式，同种子 100% 复现** |
| **反事实实验** | 只能靠文字脑补 | 重跑一遍耗时长、成本高 | **同种子配对 A/B 蒙特卡洛（CRN）+ 龙卷风敏感性排行** |
| **过程透明度** | 黑盒 | 黑盒 | **每一步指标变化（`昨日值 ± Δ = 今日值`）均可拿计算器验算** |

---

## 工作链路

```mermaid
flowchart LR
    A["输入热点事件"] --> B["7 路全网公开情报抓取 (/api/research)"]
    B --> C["10 大垂类混合建模 & 可手动剔除证据"]
    C --> D["40 组平行推演质量校验（原样保留真实分布）"]
    D --> E["确定性零 eval AST 引擎 + 声明式物理账本"]
    E --> F["三栏态势推演沙盘 & 配对 A/B 反事实实验室"]
```

### 世界线即代码（`.worldline.json`）

无论是内置案例还是实时生成的推演，本质都是一份可读、可改、可分享的标准 JSON 文件，支持声明式物理存量与红线触发器：

```json
"ledger": {
  "title": "SVB 现金流与未投保存款守恒账本",
  "stocks": [
    {
      "id": "cash_reserves",
      "name": "即时可用现金",
      "unit": "亿美元",
      "initial": 600,
      "dailyDeltaExpr": "-(12 + liquidity_collapse * 0.42 + contagion_fear * 0.16 - bailout_deal * 0.34 + seed_noise * 6)",
      "threshold": 0,
      "thresholdDirection": "below"
    }
  ]
}
```

---

## 内置精选案例（GitHub Pages 点开即玩）

所有案例完全外置在 [`public/scenarios/`](public/scenarios/index.json)，随时可复制改写或拖拽导入：

| 案例名称 | 类型 | 核心看点 |
| :--- | :--- | :--- |
| **黄仁勋听证会到底会怎么发展** | `2026.11` · 真实事件 | 请辞、11 天返聘与国会听证交织，市值折价账本与现实时间轴对照 |
| **OpenAI五日逼宫与CEO去留** | `2023.11` · 历史案例 | 770 名员工联署红线（`≥ 462 人`）、微软算力兜底与董事会博弈 |
| **硅谷银行48小时能否撑住挤兑** | `2023.03` · 金融危机 | 600 亿现金 vs 1650 亿未投保存款守恒账本、创投社群踩踏挤兑 |
| **丧尸零号日孤城能否守住防线** | `第 0 日` · 危机推演 | 病原零号爆发点、隔离防线、血清研发与焦土协议生死竞速 |
| **三体威慑纪元执剑人会按开关吗** | `科幻` · 策略博弈 | 黑暗森林威慑度、智子监控暗影网与曲率飞船突围抉择 |

---

## 界面一览

<details>
<summary>展开查看高清静态截图（发射台 · 实时情报建模 · 三栏推演与实时账本）</summary>

| 极简黑白发射台 | 2 秒实时抓取与势力建图 | 三栏态势沙盘与实时账本 |
| :---: | :---: | :---: |
| ![发射台](docs/assets/screenshot-launchpad.png) | ![建模工作台](docs/assets/screenshot-modeling.png) | ![三栏沙盘](docs/assets/screenshot-workspace.png) |

</details>

---

## 诚实的工程边界

1. **情报覆盖度 ≠ 预测正确率**：`0–100` 情报覆盖分只衡量检索数量、媒体多样性、视角广度与渠道健康度，不代表结论一定正确；任一渠道报错会明示并扣分。
2. **默认不篡改原始概率**：40 组蒙特卡洛默认原样展示真实计算结果，不偷偷为了“分布好看”修改初始参数（仅提供明确标注的可选均衡预览开关）。
3. **历史拟合 ≠ 前瞻预测证明**：内置历史案例用于检验机制解释力；真正的未决热点前瞻预测将在 [`forecasts/`](forecasts/README.md) 中以 Git 时间戳封卷并公开事后结算。

---

## 技术栈

- **生产依赖（仅 4 个）**：`react`、`react-dom`、`lucide-react`、`zod`
- **工程工具**：`Vite 6`、`TypeScript 5 (strict)`、`Tailwind CSS 4`、`Vitest`
- **测试与构建**：`npm test`（6 个测试套件、32 条用例，`< 1s`）· `npm run build`（`tsc -b && vite build`）

---

## 免责声明

> **本项目仅用于研究、教学与情景推演演示，不构成任何投资/股票建议或赌球/博彩指导。**  
> 本工具输出的所有概率分布、存量账本曲线与蒙特卡洛结果均为简化因果模型与公开网络片段的演算产物，**不代表真实赔率或未来必然结果**。严禁将其用于股票/期货/加密货币交易、赌球、博彩或真金押注。本软件依据 MIT 协议按「现状（AS IS）」提供，作者与贡献者对任何直接或间接财务损失及决策后果**不承担任何法律责任**。详见完整 [免责声明](DISCLAIMER.md)。

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
