"""Offline production fixture for the dated 21-close optimizer protocol."""

import copy
import datetime as dt
from decimal import Decimal
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import Axiom_125 as axiom


# NYSE calendar, 2026 Christmas Eve early close through the 21st session.
# https://www.nyse.com/trade/hours-calendars
SESSIONS = (
    '2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
    '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08',
    '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15',
    '2027-01-19', '2027-01-20', '2027-01-21', '2027-01-22', '2027-01-25',
    '2027-01-26',
)


def east(day, time):
    return dt.datetime.fromisoformat(f'{day}T{time}').replace(tzinfo=axiom.NY)


class OptimizerProduction(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.clock = east('2026-12-23', '12:35:00')
        for key, value in (
            ('DB9', Path(folder.name) / 'optimizer.sqlite'),
            ('now9', lambda: self.clock),
            ('optimizer_backup_enabled12', lambda: False),
            ('optimizer_independent_enabled12', lambda: False),
        ):
            mock = patch.object(axiom, key, value)
            mock.start()
            self.addCleanup(mock.stop)

    def register(self):
        reply = axiom.forward12({'op': 'register', 'study': 'optimizer'})
        self.assertNotIn('error', reply)
        return reply['studies'][0]

    @staticmethod
    def values(index):
        # Give the ten names different opening prices, trajectories and reversals.
        return {
            ticker: 50 + 19 * k + index * (k - 4) / 5 + index % (k + 3) / 8
            for k, ticker in enumerate(axiom.CIK9)
        }

    def quote_frame(self, index):
        day = SESSIONS[index]
        self.clock = east(day, '14:15:00' if index == 0 else '17:15:00')
        history = [self.values(i) for i in range(index + 1)]
        return {
            symbol: {
                'ok': self.clock.timestamp() - 60,
                'data': {
                    'day': day,
                    'price': history[-1][symbol],
                    'bars': dict(zip(SESSIONS[:index + 1], [row[symbol] for row in history])),
                    'splits': {},
                },
            }
            for symbol in axiom.CIK9
        }

    def step(self, study, quotes):
        return axiom.advance12(study, quotes, self.clock.timestamp(), axiom.expected9())

    def test_locked_weights_and_published_session_schedule(self):
        record = self.register()
        config = record['config']
        self.assertEqual(config['weight_date'], '2026-11-30')
        self.assertEqual(config['start'], SESSIONS[0])
        self.assertEqual(config['sessions'], len(SESSIONS))
        self.assertEqual(config['cost_bp'], 5)
        self.assertEqual(config['allocation'], axiom.OPTIMIZER_FORWARD_PLAN12['allocation'])
        self.assertAlmostEqual(sum(config['allocation'].values()), 1)
        expected = ['AMD', 'NVDA', 'INTC', 'MU', 'ON'] if axiom.DATA_FIXTURE12 else ['NVDA', 'TXN', 'QCOM', 'ADI']
        self.assertEqual([ticker for ticker, weight in config['allocation'].items() if weight], expected)
        self.assertTrue(all(0 <= w <= .35 for w in config['allocation'].values()))
        self.assertEqual(record['status'], 'waiting')
        self.assertEqual(record['marks'], [])
        self.assertEqual(axiom.forward12({'op': 'read'})['studies'], [])
        self.assertIn('error', axiom.forward12({'op': 'register', 'study': 'optimizer'}))
        self.assertEqual(tuple(axiom.next_session9(day) for day in SESSIONS[:-1]), SESSIONS[1:])
        for when, completed in (
            ('2026-12-24T13:59:59', '2026-12-23'),
            ('2026-12-24T14:00:00', '2026-12-24'),
            ('2026-12-25T17:01:00', '2026-12-24'),
            ('2026-12-27T17:01:00', '2026-12-24'),
            ('2026-12-28T16:59:59', '2026-12-24'),
            ('2026-12-28T17:00:00', '2026-12-28'),
            ('2027-01-01T17:01:00', '2026-12-31'),
            ('2027-01-18T17:01:00', '2027-01-15'),
        ):
            with self.subTest(when=when):
                self.clock = east(*when.split('T'))
                self.assertEqual(axiom.expected9(), completed)

    def test_twenty_one_observed_closes_match_independent_fixed_shares(self):
        study = self.register()
        config = study['config']
        fingerprint = study['hash']
        opening = self.values(0)
        net = Decimal(config['seed']) / (1 + Decimal(config['cost_bp']) / 10000)
        shares = {
            ticker: net * Decimal(str(config['allocation'][ticker])) / Decimal(str(price))
            for ticker, price in opening.items()
        }
        equal_shares = {ticker: net / len(opening) / Decimal(str(price))
                        for ticker, price in opening.items()}
        for index, date in enumerate(SESSIONS):
            quotes = self.quote_frame(index)
            self.step(study, quotes)
            self.step(study, quotes)  # Daily retries and read polling are idempotent.
            self.assertEqual(len(study['marks']), index + 1)
            observation = study['marks'][-1]
            values = self.values(index)
            expected = sum(shares[t] * Decimal(str(p)) for t, p in values.items())
            expected_equal = sum(equal_shares[t] * Decimal(str(p)) for t, p in values.items())
            self.assertEqual(observation['day'], date)
            self.assertEqual(observation['observed_at'], self.clock.timestamp())
            self.assertGreater(observation['observed_at'], dt.datetime.fromisoformat(config['registered']).timestamp())
            self.assertEqual(observation['prices'], values)
            self.assertAlmostEqual(observation['basket'], float(expected), places=8)
            self.assertAlmostEqual(observation['benchmark'], float(expected_equal), places=8)
            self.assertAlmostEqual(observation['basket'] - observation['benchmark'], float(expected - expected_equal), places=8)
            self.assertEqual(axiom.hash12(study['config']), fingerprint)
        self.assertEqual(study['status'], 'complete')
        self.assertAlmostEqual(study['marks'][0]['basket'], study['marks'][0]['benchmark'], places=8)
        self.assertAlmostEqual(config['seed'] - study['marks'][0]['basket'], float(net * Decimal('.0005')))
        self.assertNotAlmostEqual(study['marks'][-1]['basket'], study['marks'][-1]['benchmark'])

    def test_selector_to_collector_to_report_reconciles_all_closes(self):
        initial = self.register()
        config = initial['config']
        net = Decimal(config['seed']) / (1 + Decimal(config['cost_bp']) / 10000)
        opening = self.values(0)
        fixture = {}
        requests = []

        def price(symbol):
            requests.append(symbol)
            entry = fixture[symbol]
            if entry.get('error'):
                raise axiom.PriceFailure125(entry['error'])
            return entry['data']

        with patch.object(axiom, 'price9', price), patch.object(
            axiom, 'time', SimpleNamespace(time=lambda: self.clock.timestamp()),
        ):
            self.clock = east(SESSIONS[0], '13:59:59')
            self.assertEqual(axiom.collect_optimizer12()['status'], 'scheduled')
            self.assertEqual(requests, [])
            for index, date in enumerate(SESSIONS):
                fixture = self.quote_frame(index)
                if index in (0, 7, 19):
                    fixture['AMD']['error'] = 'Latest completed session missing'
                    self.assertEqual(axiom.collect_optimizer12()['status'], 'retry')
                    before = axiom.forward12({'op': 'read', 'study': 'optimizer'})['studies'][0]
                    self.assertEqual(len(before['marks']), index)
                    attempts = len(requests)
                    axiom.collect_optimizer12()
                    self.assertEqual(len(requests), attempts)
                    self.clock += dt.timedelta(seconds=axiom.OPTIMIZER_RETRY12 + 1)
                    del fixture['AMD']['error']
                result = axiom.collect_optimizer12()
                self.assertEqual(result['status'], 'complete' if index == 20 else 'observed')
                report = axiom.forward12({'op': 'read', 'study': 'optimizer'})['studies'][0]
                self.assertEqual(report['hash'], initial['hash'])
                self.assertEqual(report['config'], config)
                self.assertEqual(len(report['marks']), index + 1)
                last = report['marks'][-1]
                self.assertEqual(last['day'], date)
                self.assertEqual(last['observed_at'], self.clock.timestamp())
                price_ratios = {ticker: Decimal(str(p)) / Decimal(str(opening[ticker]))
                                for ticker, p in self.values(index).items()}
                optimized = net * sum(price_ratios[t] * Decimal(str(w))
                                      for t, w in config['allocation'].items())
                equal = net * sum(price_ratios.values()) / len(price_ratios)
                self.assertAlmostEqual(last['basket'], float(optimized), places=8)
                self.assertAlmostEqual(last['benchmark'], float(equal), places=8)
            self.assertEqual(len(requests), (21 + 3) * len(axiom.CIK9))
            self.assertNotIn('SOXX', requests)
            axiom.collect_optimizer12()
            self.assertEqual(len(requests), (21 + 3) * len(axiom.CIK9))
            with axiom.db9() as connection:
                self.assertIsNone(axiom.read9(connection, 'book'))

    def test_locked_ledger_reconciles_across_primary_and_backup_closes(self):
        initial = self.register()
        config = initial['config']
        seed = Decimal(config['seed'])
        net = seed / (1 + Decimal(config['cost_bp']) / 10000)
        opening = self.values(0)
        shares = {ticker: net * Decimal(str(config['allocation'][ticker])) / Decimal(str(price))
                  for ticker, price in opening.items()}
        equal_shares = {ticker: net / len(opening) / Decimal(str(price))
                        for ticker, price in opening.items()}
        backup_days = {SESSIONS[i] for i in (0, 7, 19)}
        backup_requests = {}
        frame = {}

        def primary(symbol):
            quote = frame[symbol]['data']
            if symbol == 'AMD' and quote['day'] in backup_days:
                raise axiom.PriceFailure125('Latest completed session missing')
            return quote

        def backup(symbol, session):
            self.assertIn(session, backup_days)
            self.assertEqual(str(self.clock.date()), axiom.next_session9(session))
            backup_requests.setdefault(session, []).append(symbol)
            return dict(frame[symbol]['data'], reference_session=str(self.clock.date()),
                        reference_at=self.clock.timestamp() - 60)

        with patch.object(axiom, 'optimizer_backup_enabled12', return_value=True), patch.object(
            axiom, 'price9', primary,
        ), patch.object(axiom, 'backup_price12', backup), patch.object(
            axiom, 'time', SimpleNamespace(time=lambda: self.clock.timestamp()),
        ):
            for index, session in enumerate(SESSIONS):
                frame = self.quote_frame(index)
                is_backup = session in backup_days
                if is_backup:
                    self.clock = east(axiom.next_session9(session), '10:30:00')
                self.assertEqual(axiom.expected9(), session)
                state = axiom.collect_optimizer12()
                self.assertEqual(state['status'], 'complete' if index == 20 else 'observed')
                self.assertEqual(state['fallback'], is_backup)
                axiom.collect_optimizer12()  # A second poll cannot duplicate the mark.
                report = axiom.forward12({'op': 'read', 'study': 'optimizer'})['studies'][0]
                self.assertEqual(report['config'], config)
                self.assertEqual(report['hash'], initial['hash'])
                self.assertEqual(len(report['marks']), index + 1)
                observed = report['marks'][-1]
                self.assertEqual(observed['day'], session)
                self.assertEqual(observed['source'], axiom.OPTIMIZER_BACKUP_SOURCE12 if is_backup
                                 else axiom.OPTIMIZER_PRIMARY_SOURCE12)
                if is_backup:
                    self.assertEqual(observed['reference_session'], str(self.clock.date()))
                self.assertEqual(observed['observed_at'], self.clock.timestamp())
                raw = self.values(index)
                expected = sum(shares[ticker] * Decimal(str(price)) for ticker, price in raw.items())
                expected_equal = sum(equal_shares[ticker] * Decimal(str(price)) for ticker, price in raw.items())
                self.assertEqual(observed['prices'], raw)
                self.assertAlmostEqual(observed['basket'], float(expected), places=8)
                self.assertAlmostEqual(observed['benchmark'], float(expected_equal), places=8)
                self.assertAlmostEqual(observed['basket'] - observed['benchmark'],
                                       float(expected - expected_equal), places=8)
        self.assertEqual(set(backup_requests), backup_days)
        for requested in backup_requests.values():
            self.assertCountEqual(requested, list(axiom.CIK9))

    def test_independent_feed_carries_the_same_locked_comparison_through_yahoo_outages(self):
        initial = self.register()
        config = initial['config']
        capital = Decimal(config['seed']) / (1 + Decimal(config['cost_bp']) / 10000)
        opening = self.values(0)
        outage_codes = {0: 429, 1: 403, 7: 429, 8: 403, 19: 429, 20: 403}
        outage_calls = []
        batch_calls = []
        frame = {}
        code = None

        def primary(symbol):
            if code is not None:
                outage_calls.append((str(self.clock.date()), symbol))
                raise axiom.PriceFailure125('HTTP ' + str(code))
            return frame[symbol]['data']

        def independent(symbols, session, from_day):
            batch_calls.append(session)
            self.assertCountEqual(symbols, opening)
            self.assertEqual(session, str(self.clock.date()))
            self.assertEqual(from_day, SESSIONS[0])
            closing_time = east(session, '13:00:02' if session == SESSIONS[0] else '16:00:02')
            stamp = closing_time.astimezone(dt.timezone.utc).isoformat()
            return {ticker: dict(frame[ticker]['data'], auction_at=stamp) for ticker in symbols}

        book = {'cash': 2301, 'hold': {}, 'orders': [{'status': 'pending'}]}
        with axiom.db9() as conn:
            axiom.put9(conn, 'book', book)

        with patch.object(axiom, 'optimizer_independent_enabled12', return_value=True), patch.object(
            axiom, 'independent_prices12', side_effect=independent,
        ), patch.object(axiom, 'optimizer_backup_enabled12', return_value=True), patch.object(
            axiom, 'backup_price12', side_effect=AssertionError('Yahoo access was already refused'),
        ) as same_vendor, patch.object(axiom, 'price9', side_effect=primary), patch.object(
            axiom, 'time', SimpleNamespace(time=lambda: self.clock.timestamp()),
        ):
            for index, session in enumerate(SESSIONS):
                frame = self.quote_frame(index)
                code = outage_codes.get(index)
                use_backup = code is not None
                state = axiom.collect_optimizer12()
                self.assertEqual(state['status'], 'complete' if index == 20 else 'observed')
                self.assertEqual(state['fallback'], use_backup)
                source = axiom.OPTIMIZER_INDEPENDENT_SOURCE12 if use_backup else axiom.OPTIMIZER_PRIMARY_SOURCE12
                self.assertEqual(state['provider'], source)
                if use_backup:
                    self.assertCountEqual(state['primary_missing'], opening)
                axiom.collect_optimizer12()  # A second poll leaves this mark untouched.
                report = axiom.forward12({'op': 'read', 'study': 'optimizer'})['studies'][0]
                self.assertEqual(report['config'], config)
                self.assertEqual(report['hash'], initial['hash'])
                self.assertEqual(len(report['marks']), index + 1)
                observed = report['marks'][-1]
                self.assertEqual(observed['source'], source)
                self.assertEqual(observed['day'], session)
                self.assertEqual(observed['prices'], self.values(index))
                if use_backup:
                    self.assertNotIn('reference_session', observed)
                    self.assertCountEqual(observed['auction_times'], opening)
                    stamp, = set(observed['auction_times'].values())
                    self.assertEqual(dt.datetime.fromisoformat(stamp).astimezone(axiom.NY).hour,
                                     13 if index == 0 else 16)

                ratios = {ticker: Decimal(str(price)) / Decimal(str(opening[ticker]))
                          for ticker, price in observed['prices'].items()}
                optimized = capital * sum(ratios[t] * Decimal(str(weight))
                                          for t, weight in config['allocation'].items())
                equal = capital * sum(ratios.values()) / len(opening)
                self.assertAlmostEqual(observed['basket'], float(optimized), places=8)
                self.assertAlmostEqual(observed['benchmark'], float(equal), places=8)
                self.assertAlmostEqual(observed['basket'] - observed['benchmark'],
                                       float(optimized - equal), places=8)
            same_vendor.assert_not_called()
        outage_days = [SESSIONS[i] for i in outage_codes]
        self.assertEqual(batch_calls, outage_days)
        self.assertCountEqual(outage_calls, [(day, ticker) for day in outage_days for ticker in opening])
        self.assertEqual(report['status'], 'complete')
        self.assertNotAlmostEqual(report['marks'][-1]['basket'], report['marks'][-1]['benchmark'])
        with axiom.db9() as conn:
            self.assertEqual(axiom.read9(conn, 'book'), book)
            self.assertTrue(all(axiom.read9(conn, 'p' + ticker) is None for ticker in opening))

    def test_independent_retry_cannot_drop_a_benchmark_member_or_revise_entry_price(self):
        config = self.register()['config']
        benchmark_only = [ticker for ticker, weight in config['allocation'].items()
                          if weight == 0 and ticker not in ('LRCX', 'TXN')]
        self.assertTrue(benchmark_only, 'The fixture needs a separate equal-weight-only ticker')
        missing_benchmark = benchmark_only[0]
        initial = {}
        with patch.object(axiom, 'time', SimpleNamespace(time=lambda: self.clock.timestamp())), patch.object(
            axiom, 'price9', side_effect=lambda ticker: initial[ticker]['data'],
        ):
            for index in range(2):
                initial = self.quote_frame(index)
                self.assertEqual(axiom.collect_optimizer12()['status'], 'observed')
        saved = axiom.forward12({'op': 'read', 'study': 'optimizer'})['studies'][0]

        next_frame = {ticker: entry['data'] for ticker, entry in self.quote_frame(2).items()}
        without_benchmark = {ticker: price for ticker, price in next_frame.items()
                             if ticker != missing_benchmark}
        without_entry = copy.deepcopy(next_frame)
        del without_entry['LRCX']['bars'][SESSIONS[0]]
        wrong_history = copy.deepcopy(next_frame)
        wrong_history['TXN']['bars'][SESSIONS[0]] += .01
        with patch.object(axiom, 'time', SimpleNamespace(time=lambda: self.clock.timestamp())), patch.object(
            axiom, 'price9', side_effect=axiom.PriceFailure125('HTTP 429'),
        ), patch.object(axiom, 'optimizer_independent_enabled12', return_value=True), patch.object(
            axiom, 'independent_prices12', side_effect=[without_benchmark, without_entry, wrong_history, next_frame],
        ):
            for missing in (missing_benchmark, 'LRCX', 'TXN'):
                state = axiom.collect_optimizer12()
                self.assertEqual(state['status'], 'retry')
                self.assertEqual(state['missing'], [missing])
                after = axiom.forward12({'op': 'read', 'study': 'optimizer'})['studies'][0]
                self.assertEqual(after['marks'], saved['marks'])
                self.assertEqual(after['hash'], saved['hash'])
                self.clock = dt.datetime.fromtimestamp(state['retry_at'] + 1, tz=axiom.NY)
            state = axiom.collect_optimizer12()
            self.assertEqual(state['status'], 'observed')
        after = axiom.forward12({'op': 'read', 'study': 'optimizer'})['studies'][0]
        self.assertEqual(after['marks'][:2], saved['marks'])
        self.assertEqual(after['marks'][2]['prices'], self.values(2))
        self.assertEqual(after['hash'], saved['hash'])

    def test_waits_for_close_and_requires_all_ten_valid_current_sources(self):
        initial = self.register()
        quotes = self.quote_frame(0)
        self.clock = east(SESSIONS[0], '13:59:59')
        self.assertEqual(self.step(initial, quotes)['marks'], [])
        self.clock = east(SESSIONS[0], '14:15:00')
        for problem in ('absent', 'stale', 'future receipt', 'fetch error', 'partial close', 'future close'):
            with self.subTest(problem=problem):
                broken = copy.deepcopy(quotes)
                # AMD has zero optimized weight but is required by the benchmark.
                quote = broken['AMD']
                if problem == 'absent':
                    del broken['AMD']
                elif problem == 'stale':
                    quote['ok'] = self.clock.timestamp() - 3600.1
                elif problem == 'future receipt':
                    quote['ok'] = self.clock.timestamp() + 1
                elif problem == 'fetch error':
                    quote['error'] = 'Feed unavailable'
                elif problem == 'partial close':
                    quote['data']['bars'].clear()
                else:
                    quote['data']['day'] = SESSIONS[1]
                    quote['data']['bars'][SESSIONS[1]] = quote['data']['price']
                s = copy.deepcopy(initial)
                self.step(s, broken)
                self.assertEqual(s['status'], 'waiting')
                self.assertEqual(s['marks'], [])
                self.step(s, quotes)
                self.assertEqual(s['status'], 'observing')
                self.assertEqual(len(s['marks']), 1)

    def test_missed_closes_and_corporate_changes_cannot_fill_retroactively(self):
        study = self.register()
        self.step(study, self.quote_frame(0))
        for problem in ('missed', 'split', 'revision', 'missing preceding close'):
            with self.subTest(problem=problem):
                s = copy.deepcopy(study)
                quotes = self.quote_frame(2 if problem == 'missed' else 1)
                if problem == 'split':
                    quotes['AMD']['data']['splits'][SESSIONS[1]] = 2
                elif problem == 'revision':
                    quotes['AMD']['data']['bars'][SESSIONS[0]] += 1e-3
                elif problem == 'missing preceding close':
                    del quotes['AMD']['data']['bars'][SESSIONS[0]]
                self.step(s, quotes)
                self.assertEqual(s['status'], 'incomplete')
                self.assertEqual(s['marks'], study['marks'])
                self.step(s, self.quote_frame(1))
                self.assertEqual(len(s['marks']), 1)
        rounded = self.quote_frame(1)
        rounded['AMD']['data']['bars'][SESSIONS[0]] += 1e-7
        self.step(study, rounded)
        self.assertEqual(len(study['marks']), 2)

    def test_provider_parser_rejects_future_sessions_and_mismatched_symbols(self):
        day_before = '2026-12-23'
        rows = {'2026-12-22': 150, day_before: 151, SESSIONS[0]: 999}
        chart = {'chart': {'result': [{
            'meta': {'symbol': 'NVDA', 'currency': 'USD'},
            'timestamp': [int(east(day, '09:30:00').timestamp()) for day in rows],
            'indicators': {'quote': [{'close': list(rows.values())}]},
        }]}}
        parsed = axiom.parse_price125(json.dumps(chart), 'NVDA', day_before)
        self.assertEqual(parsed['day'], day_before)
        self.assertEqual(parsed['price'], 151)
        self.assertNotIn(SESSIONS[0], parsed['bars'])
        for symbol, currency in (('AMD', 'USD'), ('NVDA', 'CAD')):
            chart['chart']['result'][0]['meta'] = {'symbol': symbol, 'currency': currency}
            with self.assertRaisesRegex(ValueError, 'Issuer or currency mismatch'):
                axiom.parse_price125(json.dumps(chart), 'NVDA', day_before)
        series = chart['chart']['result'][0]
        series['meta'] = {'symbol': 'NVDA', 'currency': 'USD'}
        del series['timestamp'][1]
        del series['indicators']['quote'][0]['close'][1]
        with self.assertRaisesRegex(ValueError, 'Missing preceding regular session'):
            axiom.parse_price125(json.dumps(chart), 'NVDA', SESSIONS[0])


if __name__ == '__main__':
    unittest.main(verbosity=2)
