# Axiom Research

**What did the quieter portfolio cost?**

Follow one decision from the SEC filing to the portfolio weights, the backtest, and the paper study.

**[Try the interactive demo](https://meetdarji7134-cyber.github.io/Axiom-Research/site/)** · [See the real-data results](#what-the-real-data-replay-showed) · [Run locally](#run-the-demo-locally)

[<img src="docs/assets/axiom-rebalance.gif" width="760" alt="Axiom shows the inputs, weights, and replay for a synthetic rebalance.">](https://meetdarji7134-cyber.github.io/Axiom-Research/site/)

*The interactive demo uses synthetic prices and source-linked SEC filing facts.*

## Follow a decision

| View | What to try |
| --- | --- |
| **Company explorer** | Trace a financial figure to its SEC filing and check the period and units. |
| **Attribution** | See how stock selection, reserves, and position sizing contributed to the gap versus SOXX. |
| **Stress Test** | Compare ending returns and drawdowns across the same resampled market days. |
| **Validation** | Run the optimizer backtest. Switch to rolling volatility or open **Why these weights?** for a rebalance. |

## What the real-data replay showed

January 2023 through November 2026, using the same ten semiconductor stocks, the same rebalance dates, and modeled trading costs.

| | Minimum variance | Equal weight |
| --- | ---: | ---: |
| Net return | +119.09% | +355.94% |
| Annualized volatility | 33.05% | 39.67% |
| Worst drawdown | −37.86% | −42.92% |

In this sample, the lower-volatility portfolio also earned less. The replay uses a stock list chosen with hindsight. The separate live paper study holds its starting weights and compares the same stocks over 21 new closes. [Research and verification notes](docs/architecture.md) · [How the live study works](docs/live-study.md)

## Run the demo locally

Use Python 3.14 and Node.js 26.13.1. From the project directory, run:

```sh
python3 ci/generate_fixtures.py
python3 pack.py
```

Open `site/index.html` in Chromium or Chrome. The demo uses generated prices and genuine SEC filing facts. The local launcher adds the live paper study and optional filing reviews. Qwen and Neutrino can suggest follow-up questions from the same excerpts. Axiom’s portfolio calculations run in deterministic code. [Local setup](docs/setup.md)

## What MCP could add

**Hypothesis.** An analyst with licensed point-in-time data and read-only MCP tools could test the same risk rule across more sectors and market cycles, including companies that later delisted. An AI assistant could look up filings and corporate actions, call Axiom’s backtester for several predefined scenarios, then draft a comparison with citations and run IDs. The test would be whether the risk reduction survives unseen periods, realistic costs, and a broader universe. [Model Context Protocol overview](https://modelcontextprotocol.io/docs/2026-07-28/getting-started/intro)

If Axiom helps you explain a portfolio decision, star the repo.
