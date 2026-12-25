#!/usr/bin/env bash
set -euo pipefail

phase=${1:-all}
if [[ $# -gt 1 || ! "$phase" =~ ^(all|core|browser)$ ]]; then
    printf 'Usage: bash verify.sh [all|core|browser]\n' >&2
    exit 2
fi

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
test_dir=$(mktemp -d "${TMPDIR:-/tmp}/axiom-verify.XXXXXXXX")
trap 'rm -rf -- "$test_dir"' EXIT
export AXIOM_DB="$test_dir/monitor.sqlite"

run() {
    printf '\n[verify] %s\n' "$*"
    "$@"
}

verify_core() {
    run python3 pack.py
    printf '\n[verify] Check bundled JavaScript syntax\n'
    python3 - <<'PY'
import re
import subprocess

import Axiom_125 as app

page = app.PAGE.decode()
assert 'AXIOM &nbsp; / &nbsp; 12.5' in page
scripts = re.findall(r'<script[^>]*>(.*?)</script>', page, re.S)
assert scripts, 'The bundled app does not contain any scripts'
for script in scripts:
    subprocess.run(['node', '--check'], input=script, text=True, check=True)
PY
    run python3 test_feed.py
    run python3 Axiom_125.py --self-check
    run python3 -m unittest -v \
        review_tests test_optimizer_backup test_optimizer_independent test_optimizer_collector \
        test_optimizer_production test_optimizer_properties test_optimizer_receipt \
        test_market_calendar_reference test_optimizer_reference test_filing_reference test_missed_close_alert
    run python3 test121.py
    run python3 test12_api.py
    run python3 test12.py --api-only
    run python3 test12_http.py
    run node test12_handlers.js
    run node test7.js
    run node test8.js
    run node --test test_stress.cjs
    run node --test test_optimizer.cjs test_optimizer_validation.js
    run node audit55.js
    run python3 audit111.py
    printf '\nCore checks complete\n'
}

verify_browser() {
    if [[ ! -f Axiom_125.html ]]; then
        printf '[verify] Build Axiom_125.html with bash verify.sh core before running browser checks.\n' >&2
        return 1
    fi
    run npm run test:browser
    printf '\nBrowser checks complete\n'
}

case "$phase" in
    core) verify_core ;;
    browser) verify_browser ;;
    all)
        verify_core
        verify_browser
        printf '\nRelease checks complete\n'
        ;;
esac
