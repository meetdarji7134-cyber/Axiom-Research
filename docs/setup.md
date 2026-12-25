# Set up Axiom

## Run the offline demo

Use Python 3.14 and Node.js 26.13.1. Clone the repository using the URL in GitHub’s **Code** menu, then run these commands from the repository root.

```sh
python3 ci/generate_fixtures.py
python3 pack.py
```

Open `site/index.html` in Chromium or Chrome for the interactive tour, or open `Axiom_125.html` to go straight to the workspace. On macOS, `open site/index.html` uses your default browser. The fixture generator creates deterministic synthetic prices on bundled session dates. Company Explorer displays original annual filing facts, and the portfolio results use the generated prices. The two commands use Python’s standard library and Node.js. The tour and workspace both run offline.

The build also emits `Axiom_125.py`. Edit the source files and rerun the build to update either output. The fixture generator checks existing price inputs before writing. If it reports that an input differs, build the demo in a fresh checkout and keep any existing datasets in place.

## Run the release checks

Use a Bash shell from the repository root. The release checks run on Ubuntu 24.04 in GitHub Actions and have also been verified on Apple Silicon macOS.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --require-hashes --only-binary=:all: -r requirements-dev.lock
npm ci --ignore-scripts
python ci/generate_fixtures.py
```

Install the pinned Playwright browser on macOS.

```sh
npm exec -- playwright install --only-shell chromium
```

On Ubuntu, include Chromium’s system libraries during installation. [Playwright browser setup](https://playwright.dev/docs/browsers#chromium-headless-shell)

```sh
npm exec -- playwright install --with-deps --only-shell chromium
```

Then run the full suite.

```sh
bash verify.sh
```

Use `bash verify.sh core` for the packaged build, unit tests, optimizer, reconciliations, and loopback checks. After the build and browser install, use `bash verify.sh browser` for the Chromium workflows. The scripts create temporary SQLite databases for tests. Set `TEST_BROWSER` to your Chromium executable if you need to use a system browser.

## Set up GitHub Actions

1. Push the source checkout to your GitHub repository with [the bundled workflow](../.github/workflows/verify.yml) at `.github/workflows/verify.yml`.
2. Open **Actions → Verify Axiom** to inspect a run. Pushes and pull requests trigger the workflow automatically. With repository write access, you can also choose **Run workflow** from that page once the workflow is on the default branch. [GitHub manual workflow guide](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
3. Download `axiom-offline-demo` from **Artifacts** on a successful `main` run, unzip the entire archive, and open `site/index.html`. The tour opens the workspace from the same extracted folder.

Actions builds and checks the demo with its own synthetic prices and temporary ledgers. The workflow needs no market-data keys or SEC contact email. Keep credentials, live ledgers, market-data snapshots, and real study exports on the collection host.

## Try the local Python app

The generated launcher serves the same app over loopback. Use a temporary demo ledger for experiments.

```sh
demo_dir=$(mktemp -d)
AXIOM_DB="$demo_dir/monitor.sqlite" python3 Axiom_125.py
```

The launcher opens your browser at its local address. Press `Ctrl+C` in the terminal to stop it. By default the synthetic launcher uses `~/.axiom-fixture/monitor.sqlite`, and `AXIOM_DB` overrides the ledger path. Optional AI research uses local Ollama and the `AXIOM_MODEL` setting, which defaults to `qwen2.5:7b`.

Use a separate licensed-data build and ledger for an actual paper study. See [the live-study guide](live-study.md) for the local collector and receipt verifier.

## Optional second filing reviewer

The Filing analyst can run a separate, on-demand text review with Neutrino-2. The main review uses Axiom's configured Ollama model. The second review uses the same selected filing passages, checks the returned source IDs, and can leave the question unanswered when no passage applies.

For several filings, search for each question and choose **Queue filing review**, then choose **Run queued reviews**. You can queue up to four questions. Axiom uses its default Ollama model for all queued filings, releases it once, then uses Neutrino on the same excerpts. Each pair shows both answers and their filing dates.

On a Mac that can keep both reviewers in memory, set `AXIOM_FILING_SINGLE_MODEL` to an installed local Ollama tag sized for the machine. Axiom uses that tag for single filing reviews and keeps it loaded for two minutes after each primary review. The Filing analyst shows the active model. Queued reviews and other Axiom tools use `AXIOM_MODEL`. Without the optional setting, individual reviews release the primary after each answer when Neutrino is configured. [Ollama model keep-alive settings](https://docs.ollama.com/faq#how-do-i-keep-a-model-loaded-in-memory-or-make-it-unload-immediately)

Run a separate Neutrino-2 server on this computer, bound to `127.0.0.1` with an API key. Set `AXIOM_NEUTRINO_PORT` and `AXIOM_NEUTRINO_API_KEY` in the local Axiom launcher's environment. Use a dedicated local key for the pilot. Axiom reveals **Check with local Neutrino-2** after the main filing review when the optional reviewer is configured. Stop the separate model server when the review is done. [Neutrino local server documentation](https://www.fermionresearch.com/docs/server-reference/)

Neutrino is a separate optional runtime with its own use terms. [Fermion model and license terms](https://www.fermionresearch.com/models/neutrino-2/)
