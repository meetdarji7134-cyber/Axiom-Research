# Axiom architecture

Axiom packages a browser research app and a loopback Python launcher from the same source. The offline demo runs from a single HTML file. The launcher adds local storage, optional SEC and Ollama requests, and collection for forward paper studies.

```mermaid
flowchart LR
    Filings[Source-linked filing facts] --> Explorer[Company explorer]
    Filings --> Signals[Dated portfolio signals]
    Filings --> AI[Optional local research prompts]
    Inputs[Synthetic demo or local price inputs] --> Replay[Historical replay]
    Signals --> Replay
    Replay --> Attribution[Attribution and stress tests]
    Replay --> Optimizer[Historical optimizer validation]
    Providers[Live closing-price providers] --> Collector[Ten-price batch collector]
    Collector --> Ledger[SQLite paper study]
    Ledger --> Receipt[Forward report and read-only verifier]
```

## Research methods

**Axiom 7 and its benchmarks.** Axiom 7 ranks earnings yield, cash quality, and profitability using the filing information available at the signal. It selects five of the ten semiconductor stocks, weights them by score and risk subject to a 25% single-stock cap, and reserves 5% in cash. Attribution traces the change from SOXX through stock selection, cash, and sizing. The comparison depends on the order in which those rules change.

**Stress Test.** A seeded block resampling simulation applies the same sampled return days to Axiom 7, SOXX, and the equal-weight basket. Results show a median and ranges for ending return and largest decline. The percentiles summarize generated paths under the selected reference window, horizon, and block length.

**Historical optimizer.** At each monthly signal, the solver uses 126 completed daily returns and shrinks estimated cross-stock covariances by 20%. It selects long-only weights that sum to 100%, with a 35% cap per stock. The replays execute at the next close and charge 5 basis points for each dollar bought or sold. The historical equal-weight benchmark rebalances on the same dates. The view reports portfolio value after costs and 63-session rolling realized volatility. See the [portfolio theory lecture](https://ocw.mit.edu/courses/15-401-finance-theory-i-fall-2008/pages/video-lectures-and-slides/portfolio-theory/) and [constrained optimization lectures](https://see.stanford.edu/Course/EE364A).

**Forward optimizer.** The live collector records a full validated ten-stock price batch for each eligible session, including its source. A local SHA-256 lock identifies the registered rules. Both paper portfolios freeze their starting positions and compare the same ten stocks over 21 observed closes. The verifier recomputes balances from saved prices and the registered allocation and checks the calendar, source metadata, and collection timestamps. See the [live-study guide](live-study.md).

## Where to start in the source

| Area | Entry points |
| --- | --- |
| Build and app shell | [`pack.py`](../pack.py) builds `Axiom_125.html` and `Axiom_125.py` using the legacy shell and current JavaScript, HTML, and Python modules. [`workspace.js`](../workspace.js) routes between research views. |
| Filing evidence and local AI | [`coverage12.py`](../coverage12.py) checks that SEC data matches the issuer, fiscal period, unit, and filing. [`filings105.py`](../filings105.py) retrieves and extracts primary filing text. [`integrity.py`](../integrity.py) applies response checks to local model output. |
| Research and simulation | [`research.js`](../research.js) replays strategies and reconciles contributions. [`simulation.js`](../simulation.js) calculates stress distributions. [`optimizer.js`](../optimizer.js) solves the capped allocation, and [`optimizer-validation.js`](../optimizer-validation.js) runs the historical comparison. |
| Collection and evidence | [`forward12.py`](../forward12.py) registers the study and maintains its marks. [`optimizer_collect.py`](../optimizer_collect.py) validates and records batches. [`optimizer_receipt.py`](../optimizer_receipt.py) checks saved receipts. |
| Verification | [`verify.sh`](../verify.sh) runs core and browser checks. [`audit111.py`](../audit111.py) implements an independent historical replay. [`test_forward_report.cjs`](../test_forward_report.cjs) exercises the report with intercepted API responses. |

## Data and interpretation

The demo uses deterministic synthetic market prices on bundled session dates and original SEC filing facts. A live study uses a separate local ledger and eligible closing prices. See the [setup guide](setup.md) for the two build modes and the [publishing guide](publishing.md) for the release inputs.

The historical universe was selected retrospectively and consists of surviving companies. The replay models execution at closing prices, fractional shares, and explicit trading costs. The forward comparison measures price returns under a fixed set of paper-study rules. Local model output is qualitative and benefits from reviewing the original filing evidence.

## Interface design

The offline tour and GitHub README lead with the product and a short path into the demo. Axiom borrows the emphasis on showing the tool early from Zed and Excalidraw, and uses the labeled comparisons found in Observable Plot’s examples. The tour includes a capture from the actual synthetic build. [Zed](https://zed.dev/) · [Excalidraw](https://github.com/excalidraw/excalidraw) · [Observable Plot](https://github.com/observablehq/plot)

In the workspace, arrows respond to hover and keyboard focus, and the screen moves briefly when a user switches views. In Validation, each rebalance shows the signal date, allocation, and execution date. Motion helps connect those steps when the user selects a different month. Reduced-motion settings suppress the movement, and the same controls and labels stay available. [Reduced-motion preference](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)
