<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
  <img alt="Tuiyan · 推衍" src="docs/assets/banner-light.svg" width="100%" />
</picture>

<br /><br />

[![License: MIT](https://img.shields.io/badge/License-MIT-2ea043?style=flat-square&labelColor=21262d)](LICENSE)
[![Tests](https://img.shields.io/badge/Vitest-32%20passed-2ea043?style=flat-square&labelColor=21262d)](.github/workflows/ci.yml)
[![Runtime Deps](https://img.shields.io/badge/Runtime%20Deps-4-38bdf8?style=flat-square&labelColor=21262d)](#tech-stack)
[![Engine](https://img.shields.io/badge/Engine-Zero--Eval%20AST-e6edf3?style=flat-square&labelColor=21262d)](#worldline-as-code)

[**Live Demo (English · GitHub Pages)**](https://waylean.github.io/tuiyan/?lang=en) · [**简体中文 README**](README.zh-CN.md) · [**Disclaimer**](DISCLAIMER.md) · [**Prospective Forecasts**](forecasts/README.md)

</div>

---

## Demo · Live Showcase

> Featured scenario: **"The $300B AI CapEx Reckoning: Supercycle or Bust?"** — zero API key, 60-seed instant probability board, interactive 3-pane causal topology, hand-checkable stock-flow ledger (`Before ± Δ = After`), and 160-pair CRN counterfactual Monte Carlo in `74ms`.

<div align="center">
  <img src="docs/assets/demo-en.gif" alt="Tuiyan English showcase: Launchpad, 60-seed probability board, 3-pane causal sandbox, hand-checkable stock-flow ledger, and 160-pair CRN A/B counterfactual lab" width="100%" />
</div>

---

## Quick Start (Zero Config · 30 Seconds)

**No `.env`, no API key, no Python, no Docker required.**

```bash
git clone https://github.com/waylean/tuiyan.git
cd tuiyan
npm install
npm run dev
```

Open `http://127.0.0.1:5173/?lang=en` (full `EN / 中文` switcher in the top bar; auto-detects browser language).

> **GitHub Pages Static Demo vs. Local Run**
> - **GitHub Pages** (auto-deployed via `.github/workflows/deploy-pages.yml`) runs **all 9 curated scenarios (4 English + 5 Chinese)**, the 3-pane simulation canvas, live stock-flow ledger audit traces, paired A/B counterfactual lab, and custom `.worldline.json` imports right in your browser with zero installation.
> - **Local `npm run dev`** (or `npm run preview`) additionally activates the built-in `/api/research` proxy for **7-channel live web intelligence retrieval** (Google News EN/ZH, Bing News, Wikipedia, Hacker News) without needing any API key.
> - **Optional AI Enhancement**: Click **Connect AI** in the top-right corner to plug in any OpenAI-compatible endpoint (OpenAI, DeepSeek, Claude proxy, Ollama, etc.) for niche long-tail topics.

---

## Why Tuiyan?

| Dimension | Black-Box LLM Chat | Multi-Agent LLM Sandboxes | **Tuiyan（推衍）** |
| :--- | :--- | :--- | :--- |
| **Setup Friction** | Account / API key | Python + Docker + LLM + Memory API keys | **`npm install && npm run dev` (0 keys, 4 deps)** |
| **Live News Grounding** | Hidden search snippets | Often static seed docs | **7-channel live retrieval in ~2s with source links & freshness filter** |
| **Reproducibility** | Random every prompt | Non-deterministic, expensive tokens | **100% deterministic Seed PRNG + zero-`eval` AST equations** |
| **What-If Experiments** | Text storytelling | Re-run costly agent loops | **Paired CRN Monte Carlo A/B diff & Tornado sensitivity** |
| **Inspectability** | Black box | Black box | **Every daily stock delta (`before ± Δ = after`) is hand-checkable** |

---

## How It Works

```mermaid
flowchart LR
    A["Trending Event Prompt"] --> B["7-Channel Web Retrieval (/api/research)"]
    B --> C["10-Domain Hybrid Modeler & Editable Evidence"]
    C --> D["40-Seed White-Box Quality Gate (Raw Probabilities)"]
    D --> E["Deterministic Zero-Eval AST Engine + Stock-Flow Ledger"]
    E --> F["3-Pane Tactical Map & Paired A/B Counterfactual Lab"]
```

### Worldline-as-Code (`.worldline.json`)

Every scenario—built-in or generated—is a plain, portable JSON file with zero-`eval` AST formulas. You can edit any stock, equation, or red-line threshold and verify every daily step with a calculator:

```json
"ledger": {
  "title": "SVB Cashflow & Uninsured Deposits Ledger",
  "stocks": [
    {
      "id": "cash_reserves",
      "name": "Immediate Available Cash",
      "unit": "$B",
      "initial": 600,
      "dailyDeltaExpr": "-(12 + liquidity_collapse * 0.42 + contagion_fear * 0.16 - bailout_deal * 0.34 + seed_noise * 6)",
      "threshold": 0,
      "thresholdDirection": "below"
    }
  ]
}
```

---

## Built-In Scenarios (Ready on GitHub Pages)

All 9 external scenarios (4 native English + 5 Chinese) live under [`public/scenarios/`](public/scenarios/index.json) and load dynamically at runtime:

| English Scenario | Category | Highlights |
| :--- | :--- | :--- |
| **The \$300B AI CapEx Reckoning: Supercycle or Bust?** | `2026` · Tech & Macro | Annualized CapEx burn (`$310B`) vs Enterprise AI revenue, API margin floor & grid GW ledger |
| **The Fed's Knife-Edge: Rate Cut vs. Sticky Inflation** | `2026` · Macro Policy | Core PCE (`2.9%`), Unemployment (`4.1%`), 10Y Treasury Yield (`4.45%`) & FOMC dissent flips |
| **OpenAI's 5-Day Boardroom Coup (Nov 2023)** | `Nov 2023` · Governance | 95% staff open-letter signatures, 4 board holdout votes, Microsoft Azure compute leverage |
| **Silicon Valley Bank: The 48-Hour Bank Run (Mar 2023)** | `Mar 2023` · Liquidity | `$60B` liquid cash vs `$165B` uninsured deposits ledger, VC herd-run contagion & early BTFP |

*(Plus 5 Chinese scenarios — Jensen Huang Senate Hearing, OpenAI 5 Days, SVB 48h, Zombie Day Zero, Three-Body Deterrence — accessible anytime via the top-right `EN / 中文` switcher or Scenario Library.)*

---

## Screenshots

<details>
<summary>View static high-resolution English screenshots (Launchpad · Live Ledger Sandbox · Counterfactual Lab)</summary>

| Launchpad (EN) | 3-Pane Sandbox & Live Ledger | Paired A/B Counterfactual Lab |
| :---: | :---: | :---: |
| ![Launchpad](docs/assets/screenshot-launchpad-en.png) | ![Workspace](docs/assets/screenshot-workspace-en.png) | ![Counterfactual](docs/assets/screenshot-counterfactual-en.png) |

</details>

---

## Honest Engineering Boundaries

Tuiyan is designed to be transparent about what it **can** and **cannot** prove:

1. **Coverage ≠ Accuracy**: The `0–100` Intelligence Coverage indicator measures retrieval volume, outlet diversity, angle balance, and channel health—**not** prediction correctness. Failed retrieval channels visibly deduct points.
2. **No Silent Probability Distortion**: The 40-seed quality gate preserves raw posterior probabilities by default (`autoRebalance = false`) and only adjusts balance if you explicitly opt into preview mode.
3. **Retrospective Fit ≠ Prospective Proof**: The built-in 3 historical cases (`SVB`, `OpenAI`, `Nvidia`) validate mechanism fit retrospectively. True out-of-sample forecasting performance will be tracked transparently in [`forecasts/`](forecasts/README.md) with pre-outcome Git commits and post-outcome Brier scores.

---

## Tech Stack

- **Runtime Dependencies (4 total)**: `react`, `react-dom`, `lucide-react`, `zod`
- **Tooling**: `Vite 6`, `TypeScript 5 (strict)`, `Tailwind CSS 4`, `Vitest`
- **Tests**: `npm test` (6 suites, 32 tests, `< 1s`) · `npm run build` (`tsc -b && vite build`)

---

## Disclaimer

> **For research, education, and scenario exploration only — NOT financial, investment, trading, or gambling advice.**  
> All probabilities, stock-flow projections, and Monte Carlo outputs are deterministic results of simplified, user-editable models and public news snippets. **Do not** use Tuiyan to trade stocks, crypto, or options, or to place sports bets or prediction-market wagers. The software is provided **"AS IS"** under the MIT License; the authors and contributors accept **zero liability** for any financial loss or decision made using this tool. See the full [Disclaimer](DISCLAIMER.md).

---

## License

Released under the [MIT License](LICENSE).
