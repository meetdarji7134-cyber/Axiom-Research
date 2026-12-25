"""Generate repeatable synthetic prices for Axiom's release verification."""

import json
from pathlib import Path
import random


ROOT = Path(__file__).resolve().parent.parent
METADATA = ROOT / "ci" / "series_metadata.json"
DATASET = "synthetic-market-v1"


def generate():
    metadata = json.loads(METADATA.read_text())
    generator = random.Random(125)
    names = metadata["names"]
    levels = [100.0] * len(names)
    prices = {}
    for index, date in enumerate(metadata["dates"]):
        if index:
            market_move = generator.uniform(-0.017, 0.017)
            for asset in range(len(names)):
                drift = 0.00012 + 0.00005 * asset
                market_beta = 0.62 + 0.062 * asset
                noise = (0.005 + 0.002 * asset) * generator.uniform(-1, 1)
                levels[asset] *= 1 + drift + market_beta * market_move + noise
        prices[date] = [round(level, 9) for level in levels]

    months = {}
    for date, treasury in metadata["treasury"].items():
        # Separate nominal price levels from normalized return indexes.
        closes = [
            round(level * (0.3 + 0.13 * asset), 6)
            for asset, level in enumerate(prices[date][:10])
        ]
        months[date] = {**treasury, "close": closes}

    snapshot = {
        "data_fixture": DATASET,
        "names": names,
        "filings": metadata["filings"],
        "months": months,
        "history": [[date, *levels] for date, levels in prices.items()],
    }
    legacy_assets = ("AMD", "NVDA", "INTC", "MU", "ON", "SPY")
    columns = [names.index(name) for name in legacy_assets]
    history = [
        [date, *(prices[date][column] for column in columns)]
        for date in metadata["backtest_dates"]
    ]
    outputs = {"history.json": history, "snapshot.json": snapshot}
    contents = {
        ROOT / name: json.dumps(value, separators=(",", ":")) + "\n"
        for name, value in outputs.items()
    }
    for path, generated in contents.items():
        if path.exists() and path.read_text() != generated:
            raise SystemExit(f"Refusing to replace existing input {path.name}")
    for path, generated in contents.items():
        if not path.exists():
            with path.open("x") as target:
                target.write(generated)
    print(f"Prepared synthetic price inputs for {len(prices)} sessions and {len(names)} symbols.")


if __name__ == "__main__":
    generate()
