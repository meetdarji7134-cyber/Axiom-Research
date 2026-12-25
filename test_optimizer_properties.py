"""Generated lifecycle checks for the real collector, with temporary SQLite."""

from collections import Counter
from contextlib import ExitStack
from copy import deepcopy
from datetime import datetime, timedelta
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from typing import NamedTuple
from unittest.mock import patch

from hypothesis import settings, strategies as st
from hypothesis.stateful import RuleBasedStateMachine, invariant, precondition, rule

import Axiom_125 as app


TICKERS = ("AMD", "NVDA", "INTC", "MU", "ON", "TXN", "QCOM", "ADI", "AMAT", "LRCX")
SESSION_DAYS = ("2026-12-24", "2026-12-28", "2026-12-29", "2026-12-30")


def eastern(value):
    return datetime.fromisoformat(value).replace(tzinfo=app.NY)


def money(value):
    return Decimal(str(value))


class FeedCase(NamedTuple):
    yahoo: str
    alpaca: str
    missing: str
    move: int


FEED_CASES = st.builds(
    FeedCase,
    st.sampled_from(("partial", "rate limited", "complete")),
    st.sampled_from(("partial", "unavailable", "complete")),
    st.sampled_from(TICKERS),
    st.integers(min_value=-1200, max_value=1200),
)


class CollectorMachine(RuleBasedStateMachine):
    def __init__(self):
        super().__init__()
        self.resources = ExitStack()
        self.clock = eastern("2026-12-23T12:35:00")
        self.session_index = -1
        self.receipts = []
        self.requested = []
        self.retry_at = None
        self.failures = 0
        self.expired = False
        self.case = None
        assert tuple(app.CIK9) == TICKERS

        with ExitStack() as setup:
            directory = setup.enter_context(TemporaryDirectory())
            fake_clock = SimpleNamespace(time=lambda: self.clock.timestamp())
            setup.enter_context(patch.multiple(
                app,
                DB9=Path(directory) / "property-test.sqlite",
                now9=lambda: self.clock,
                time=fake_clock,
                price9=self.yahoo_prices,
                independent_prices12=self.alpaca_prices,
                optimizer_independent_enabled12=lambda: True,
                optimizer_backup_enabled12=lambda: False,
                fetch9=self.unexpected_network,
            ))
            self.registered = app.forward12({"op": "register", "study": "optimizer"})["studies"][0]
            assert self.registered["config"]["start"] == SESSION_DAYS[0]
            assert not self.registered["marks"]
            self.resources = setup.pop_all()

    def teardown(self):
        self.resources.close()

    @staticmethod
    def unexpected_network(*args, **kwargs):
        raise AssertionError("The collector property tests use generated prices only.")

    def study(self):
        return app.forward12({"op": "read", "study": "optimizer"})["studies"][0]

    def quote(self, symbol, source):
        index = TICKERS.index(symbol)
        day = SESSION_DAYS[self.session_index]
        # Distinct prices expose crossed source batches and different weight math.
        price = 50 + 13 * index + (self.session_index + 1) * (index + 2) / 4
        price += self.case.move * (index % 3 + 1) / 100
        price += .25 if source == "alpaca" else 0
        bars = {receipt["day"]: receipt["prices"][symbol] for receipt in self.receipts}
        bars[day] = price
        hour = "13" if self.session_index == 0 else "16"
        return {
            "day": day, "price": price, "bars": bars, "splits": {},
            "auction_at": f"{day}T{hour}:00:01-05:00",
        }

    def yahoo_prices(self, symbol):
        self.requested.append(("yahoo", symbol))
        if self.case.yahoo == "rate limited":
            raise app.PriceFailure125("HTTP 429")
        if self.case.yahoo == "partial" and symbol == self.case.missing:
            raise app.PriceFailure125("Latest completed session missing")
        return self.quote(symbol, "yahoo")

    def alpaca_prices(self, symbols, day, from_day):
        self.requested.append(("alpaca", day))
        assert tuple(symbols) == TICKERS
        assert day == SESSION_DAYS[self.session_index]
        assert from_day == (self.receipts[0]["day"] if self.receipts else day)
        if self.case.alpaca == "unavailable":
            raise app.PriceFailure125("HTTP 503")
        # A second provider can omit a different name. Their union is not a batch.
        missing = TICKERS[(TICKERS.index(self.case.missing) + 1) % len(TICKERS)]
        return {
            symbol: self.quote(symbol, "alpaca")
            for symbol in symbols
            if self.case.alpaca == "complete" or symbol != missing
        }

    def attempt(self, case):
        self.case = case
        self.requested.clear()
        result = app.collect_optimizer12()
        if self.expired or self.session_index > len(self.receipts):
            assert result["status"] == "incomplete"
            assert self.study()["status"] == "incomplete"
            assert not self.requested
            self.expired = True
            self.retry_at = None
            return

        day = SESSION_DAYS[self.session_index]
        expected_calls = Counter(("yahoo", symbol) for symbol in TICKERS)
        if case.yahoo != "complete":
            expected_calls[("alpaca", day)] = 1
        assert Counter(self.requested) == expected_calls

        if case.yahoo == "complete":
            source_label, source_key = app.OPTIMIZER_PRIMARY_SOURCE12, "yahoo"
        elif case.alpaca == "complete":
            source_label, source_key = app.OPTIMIZER_INDEPENDENT_SOURCE12, "alpaca"
        else:
            assert result["status"] == "retry"
            self.failures += 1
            delay = (600, 1200, 2400, 3600)[min(self.failures - 1, 3)]
            self.retry_at = self.clock + timedelta(seconds=delay)
            assert result["retry_at"] == self.retry_at.timestamp()
            return

        assert result["status"] == "observed"
        marks = self.study()["marks"]
        assert len(marks) == len(self.receipts) + 1
        receipt = marks[-1]
        assert receipt["day"] == day and receipt["source"] == source_label
        quotes = {symbol: self.quote(symbol, source_key) for symbol in TICKERS}
        assert receipt["prices"] == {symbol: quote["price"] for symbol, quote in quotes.items()}
        assert receipt["fetch_started_at"] == self.clock.timestamp()
        assert receipt["fetch_finished_at"] == receipt["observed_at"] == self.clock.timestamp()
        if source_key == "alpaca":
            assert receipt["auction_times"] == {
                symbol: quote["auction_at"] for symbol, quote in quotes.items()
            }
        self.receipts.append(deepcopy(receipt))
        self.failures = 0
        self.retry_at = None

    @precondition(lambda self: self.session_index + 1 < len(SESSION_DAYS))
    @rule(case=FEED_CASES)
    def next_eligible_session(self, case):
        self.session_index += 1
        self.failures = 0
        day = SESSION_DAYS[self.session_index]
        gate = "14:00:00" if self.session_index == 0 else "17:00:00"
        self.clock = eastern(f"{day}T{gate}")
        self.attempt(case)

    @precondition(lambda self: self.retry_at is not None)
    @rule(case=FEED_CASES)
    def retry_when_due(self, case):
        self.clock = self.retry_at
        self.attempt(case)

    @precondition(lambda self: self.retry_at is not None)
    @rule()
    def retry_one_second_early(self):
        self.clock = self.retry_at - timedelta(seconds=1)
        self.repeat_poll()

    @rule()
    def repeat_poll(self):
        self.requested.clear()
        result = app.collect_optimizer12()
        expected = "incomplete" if self.expired else ("retry" if self.retry_at else "scheduled")
        assert result["status"] == expected
        assert not self.requested

    @invariant()
    def only_complete_receipts_move_the_locked_portfolios(self):
        actual = self.study()
        config = self.registered["config"]
        assert actual["config"] == config and actual["hash"] == self.registered["hash"]
        expected_status = "incomplete" if self.expired else ("observing" if self.receipts else "waiting")
        assert actual["status"] == expected_status
        assert actual["marks"] == self.receipts
        if not self.receipts:
            return

        initial = self.receipts[0]["prices"]
        net = money(config["seed"]) / (1 + money(config["cost_bp"]) / 10000)
        shares = {symbol: net * money(config["allocation"][symbol]) / money(initial[symbol]) for symbol in TICKERS}
        equal = {symbol: net / (len(TICKERS) * money(initial[symbol])) for symbol in TICKERS}
        for mark in actual["marks"]:
            prices = mark["prices"]
            optimizer_value = sum(shares[symbol] * money(prices[symbol]) for symbol in TICKERS)
            benchmark_value = sum(equal[symbol] * money(prices[symbol]) for symbol in TICKERS)
            assert abs(money(mark["basket"]) - optimizer_value) < Decimal(".000001")
            assert abs(money(mark["benchmark"]) - benchmark_value) < Decimal(".000001")


OptimizerCollectorProperties = CollectorMachine.TestCase
OptimizerCollectorProperties.settings = settings(
    max_examples=32, stateful_step_count=12, derandomize=True, database=None, deadline=None,
)
