# Tuiyan Prospective Forecast Log（公开前瞻预测封卷日志）

> **Why this directory exists / 为什么需要公开封卷？**  
> Retrospective backtests (`SVB`, `OpenAI`, `Nvidia`) can only check mechanism fit — they can never fully eliminate hindsight bias. To hold Tuiyan accountable in public, this ledger seals `.worldline.json` models, exact SHA-256 hashes, and deterministic `100-seed` (`baseSeed = 20261207`) probability distributions **before real-world outcomes occur** via Git commit timestamps. Once each event resolves, the actual outcome and Brier Score are logged transparently — whether right or wrong.
>
> *Disclaimer: Strictly for open-source research and calibration tracking — NOT financial, trading, or betting advice. See [`DISCLAIMER.md`](../DISCLAIMER.md).*

## Sealed Forecasts（已封存前瞻记录）

| # | Event / 预测事件 | Sealed (UTC) | Resolution Date | Frozen Model & SHA-256 (prefix) | Sealed Distribution (`N = 100`, `baseSeed = 20261207`) | Actual Outcome | Brier Score |
| :-: | :--- | :---: | :---: | :--- | :--- | :---: | :---: |
| **01** | **Nvidia CEO House Hearing & Governance Aftermath**<br>英伟达国会闭门听证与治理余震 | `2026-12-07` | `2027-01-15` | [`2026-12-07-nvidia-house-hearing.worldline.json`](2026-12-07-nvidia-house-hearing.worldline.json)<br>`sha256:f18f988d68cf` | Founder Retains Control **51%** · Short Selloff **17%** · Ecosystem Shift **17%** · Regulatory Overhaul **15%** (`avgDay = 22`) | *Pending* | — |
| **02** | **Federal Reserve Rate Path vs. Sticky Core PCE**<br>美联储 Q1 降息路径与粘性核心通胀 | `2026-12-07` | `2027-03-31` | [`2026-12-07-fed-rate-path-q1.worldline.json`](2026-12-07-fed-rate-path-q1.worldline.json)<br>`sha256:6cc1a0cef0d3` | Stagflation Hold **63%** · Hard-Landing Cut **32%** · Soft Landing **5%** · Bond Tantrum **0%** (`avgDay = 77`) | *Pending* | — |
| **03** | **Hyperscaler \$300B AI CapEx Guidance & Margin Reckoning**<br>云巨头 3000 亿美元 AI 算力开支与毛利重估 | `2026-12-07` | `2027-05-01` | [`2026-12-07-ai-capex-q1-earnings.worldline.json`](2026-12-07-ai-capex-q1-earnings.worldline.json)<br>`sha256:f026412d27fe` | Open-Weight Margin Reset **48%** · CapEx Bust **31%** · Productivity Supercycle **21%** · Soft Reset **0%** (`avgDay = 62`) | *Pending* | — |

## Verify Locally（一键复现核验）

```bash
shasum -a 256 forecasts/*.worldline.json
npm test   # Validates all sealed JSON files & deterministic 100-seed runs
```

## Submit a Prospective Forecast via PR（社区投稿规范）

1. Export your scenario JSON from Tuiyan and save it as `forecasts/YYYY-MM-DD-<slug>.worldline.json`.
2. Record its `shasum -a 256` prefix, resolution date, objective resolution criteria, and `N = 100` distribution in the table above.
3. Never edit a sealed `.worldline.json` after commit — when the event resolves, open a follow-up PR filling in `Actual Outcome`, `Brier Score`, and a short post-mortem on which assumption held or failed.
