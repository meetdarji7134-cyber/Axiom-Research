# Run and verify a live paper study

The optimizer study compares a locked minimum-variance allocation with the same ten stocks at equal weight. It follows 21 observed closes from the first eligible session and holds both portfolios’ starting shares. Each paper account begins with $100,000 and pays a five-basis-point entry fee. The report uses price returns, and the two accounts have the same entry value after that fee. The SOXX comparison in Monitor is a separate study.

## Start the local collector

Use an existing trusted live launcher or a build prepared from compatible, licensed `history.json` and `snapshot.json` files in a separate checkout. The GitHub demo and CI use synthetic price inputs. Keep the live SQLite ledger and provider credentials on the machine running the collector. The live launcher’s default ledger is `~/.axiom/monitor.sqlite`, and `AXIOM_DB` can point to your existing study ledger.

```sh
python3 Axiom_125.py --serve-optimizer 63624
```

Open [the local Validation report](http://127.0.0.1:63624/#optimizer). Use **Validation → Forward study → Register optimizer study** for a new study. Axiom uses the next eligible market session and shows the saved study in the same report when the launcher reopens. Keep the same ledger path to continue an existing study. The collector polls every five minutes. To perform one collection check on its own, use `python3 Axiom_125.py --collect-optimizer` with the same ledger configuration.

The bundled regular-session calendar covers 2026 through 2028. Collection opens at 5 p.m. New York time on regular sessions and 2 p.m. on scheduled early closes. A session is recorded as a complete batch of ten prices. **Close delayed** appears 15 minutes after the eligible window opens if the batch is still missing. Retry delays grow to a maximum of one hour. **Close missed** appears if the next session becomes eligible before the batch arrives. A missed session, stock split, or conflicting prior price can end the study with an explanation. [NYSE exchange calendar](https://www.nyse.com/trade/hours-calendars)

## Price sources and receipts

The collector tries Yahoo Finance daily closing prices first. For an independent backup, open **Set up Alpaca backup** and enter a local market-data key and secret with historical SIP auction access. Axiom verifies coverage across all ten symbols and checks saved closes before activating the backup. It stores the credentials in a restricted local file beside the ledger.

If a fresh Yahoo batch fails, Axiom can switch the entire batch to Alpaca Nasdaq closing auctions after checking split events and prior closes. An Alpaca receipt includes ten auction timestamps. An eligible Yahoo next-session reference can recover a prior close during the next regular session. That receipt records its reference session and still depends on Yahoo availability. [Alpaca historical auctions](https://docs.alpaca.markets/us/reference/stockauctions-1) · [Alpaca corporate actions](https://docs.alpaca.markets/us/reference/corporateactions-1)

The entry or latest close shows how many prices were saved and which feed supplied them. Choose **Show saved prices** for the full receipt. The entry cash line shows how much each portfolio paid and invested. From the second close, **What drove the gap since entry?** explains the change in the dollar gap using the two portfolios’ locked allocations and the selected receipt’s prices.

## Run the read-only Ultimate verifier

In the app, choose **Verify saved closes** to run the Ultimate verifier against the selected study. The same checks are available from the launcher, where the optional hash selects the exact saved study, including a previous study in the archive.

```sh
python3 Axiom_125.py --verify-optimizer
python3 Axiom_125.py --verify-optimizer --study-hash "$STUDY_HASH"
```

Set `STUDY_HASH` to the full 64-character lock shown in the saved report or the `hash` field in the study export. You can verify an exported study file offline.

```sh
python3 Axiom_125.py --verify-optimizer path/to/optimizer-export.json --study-hash "$STUDY_HASH"
```

The verifier reports the lock, each verified date, the ten prices, feed timestamps, and both fixed-share portfolio values. For the first close, read `optimizer_value` and `equal_weight_value` from the first receipt. The lock and verifier check the saved plan and observations locally. The same ledger stays available to the collector during an audit. The collector updates its heartbeat even while waiting to retry a feed.

| Exit code | Meaning |
| --- | --- |
| `0` | One or more recorded closes verified. Check `study_status` to see whether collection is complete. |
| `1` | The saved study is incomplete or could not be verified. Read the JSON status and details. |
| `2` | The first close is pending or the ledger contains no saved optimizer study yet. |
