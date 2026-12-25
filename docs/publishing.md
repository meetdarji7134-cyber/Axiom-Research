# Preparing Axiom for a public release

The public Axiom snapshot builds its demo from the checked-in source and generated synthetic prices. The live collector, ledger, and provider credentials belong to the separate local installation.

## Verify the release files

- Build the demo from a fresh checkout and run the same verification workflow used in GitHub Actions. Open the generated HTML to confirm that the synthetic-data label is visible and read the first-run instructions as a new user.
- Review the files in the release and the names in reachable Git history. Use `git ls-files` for the current index and `git log --all --name-only --format=` for history. Check for real price snapshots, optimizer exports, SQLite databases and sidecars, provider credentials, generated launchers built with local prices, and debug files. The intended inputs are the synthetic generator, bundled filing facts, and the session and Treasury metadata it needs.
- Review Actions logs and artifacts along with release downloads and tags. A private repository’s Actions history and logs become visible when it is made public. For a downloadable demo, verify the exact artifact was built from synthetic inputs and contains no saved study or credentials. [GitHub repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility) · [Viewing workflow logs](https://docs.github.com/en/actions/how-tos/monitor-workflows/use-workflow-run-logs)

## Decide what to publish

- Review author and committer addresses in a local clone with `git log --all --format='%h %ae %ce'`. Choose whether to carry the existing history into the public release or publish a separate, reviewed snapshot. GitHub’s `noreply` address can protect future commits. Existing commits keep the addresses recorded when they were created. [GitHub commit email settings](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address)
- Decide what reuse rights to grant for Axiom’s own code. Keep source links for bundled filing excerpts. The SEC permits reuse of public EDGAR filings, and market data providers set separate terms for their datasets. Use synthetic prices for the demo and review any third-party material added for release. [GitHub licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) · [SEC reuse policy](https://www.sec.gov/about/webmaster-frequently-asked-questions)
- Confirm the intended GitHub visibility once the exact files and history are ready. Public repositories can be viewed and forked. People may keep copies after the repository is made private again. [GitHub repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
