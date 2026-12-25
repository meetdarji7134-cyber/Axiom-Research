"""Compare Axiom's standard-library collector calendar to a pinned dev reference."""

from datetime import date, datetime, timedelta
import unittest
from unittest.mock import patch

import pandas_market_calendars as market_calendars

import Axiom_125 as app
from test_optimizer_production import SESSIONS


# The library's NASDAQ alias uses NYSE data. These checks also anchor important
# dates to the actual U.S. cash-market schedules published by the exchanges.
# https://www.nasdaq.com/market-activity/stock-market-holiday-schedule
# https://www.nasdaqtrader.com/TraderNews.aspx?id=ETA2026-79
NASDAQ_CLOSES = {
    "2026-07-02": "16:00",
    "2026-07-03": None,
    "2026-11-27": "13:00",
    "2026-12-24": "13:00",
    "2026-12-25": None,
    "2026-12-28": "16:00",
    "2027-01-01": None,
    "2027-01-18": None,
    "2027-06-18": None,
    "2027-11-26": "13:00",
    "2027-12-23": "16:00",
    "2027-12-24": None,
}

# Nasdaq publishes 2026 and 2027 on the page above. Axiom's documented
# regular-session proxy for 2028 is the published NYSE schedule.
# https://www.nyse.com/trade/hours-calendars
NYSE_2028_CLOSES = {
    "2028-07-03": "13:00",
    "2028-07-04": None,
    "2028-11-24": "13:00",
    "2028-12-25": None,
}


class MarketCalendarReference(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.calendar = market_calendars.get_calendar("NASDAQ")
        schedule = cls.calendar.schedule("2025-12-31", "2028-12-31", tz="America/New_York")
        cls.closes = {session.date(): close.to_pydatetime() for session, close in schedule.market_close.items()}

    def test_supported_market_sessions_and_collection_gates_match_reference(self):
        first, last = date(2025, 12, 31), date(2028, 12, 31)
        days = (first + timedelta(days=i) for i in range((last - first).days + 1))
        builtin = {day for day in days if app.session9(day)}
        self.assertEqual(builtin, set(self.closes))
        for day, close in self.closes.items():
            with self.subTest(day=day):
                self.assertEqual(app.optimizer_close_time12(str(day)), close)
                self.assertEqual(app.optimizer_eligible_time12(str(day)), (close + timedelta(hours=1)).timestamp())
        expected_next = [*list(self.closes)[1:], None]
        self.assertEqual(
            [app.next_session9(str(day)) for day in self.closes],
            [str(day) if day else None for day in expected_next],
        )

    def test_published_sessions_confirm_relevant_holidays_and_early_closes(self):
        for key, clock in {**NASDAQ_CLOSES, **NYSE_2028_CLOSES}.items():
            with self.subTest(day=key):
                day = date.fromisoformat(key)
                close = self.closes.get(day)
                self.assertEqual(app.session9(day), clock is not None)
                self.assertEqual(close.strftime("%H:%M") if close else None, clock)

    def test_first_locked_window_and_half_day_rollover(self):
        self.assertEqual(tuple(str(day) for day in self.closes if SESSIONS[0] <= str(day) <= SESSIONS[-1]), SESSIONS)
        for probe, expected in (
            ("2026-12-24T13:59:59", "2026-12-23"),
            ("2026-12-24T14:00:00", "2026-12-24"),
            ("2026-12-25T17:00:00", "2026-12-24"),
            ("2026-12-28T16:59:59", "2026-12-24"),
            ("2026-12-28T17:00:00", "2026-12-28"),
        ):
            clock = datetime.fromisoformat(probe).replace(tzinfo=app.NY)
            with self.subTest(probe=probe), patch.object(app, "now9", return_value=clock):
                self.assertEqual(app.expected9(), expected)

    def test_reference_keeps_a_published_exceptional_closure(self):
        # Check library behavior for an ad hoc closure outside Axiom's supported period.
        # https://www.nasdaqtrader.com/TraderNews.aspx?id=ETA2024-87
        window = self.calendar.schedule("2025-01-08", "2025-01-10")
        self.assertEqual([str(day.date()) for day in window.index], ["2025-01-08", "2025-01-10"])
