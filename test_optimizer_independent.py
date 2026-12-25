"""Alpaca wire-format, credential storage and all-symbol activation regressions."""
import datetime as dt
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import Axiom_125 as app


class OptimizerIndependent(unittest.TestCase):
    due = '2026-12-24'
    previous = '2026-12-23'
    settings = {'key_id': 'TestKeyOnly1234', 'secret': 'TestSecretOnly1234'}

    def setUp(self):
        self.symbols = tuple(app.CIK9)
        self.today = dt.datetime(2026, 12, 24, 14, 20, tzinfo=app.NY)
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        for change in (patch.object(app, 'DB9', Path(self.temp.name) / 'fixture.sqlite'),
                       patch.object(app, 'now9', lambda: self.today)):
            change.start()
            self.addCleanup(change.stop)

    def series(self, symbol):
        base = 100 + self.symbols.index(symbol)
        return [
            {'d': day, 'o': [{'x': 'Q', 'c': 'Q', 't': '09:30', 'p': 30}], 'c': [
                {'x': 'P', 'c': 'M', 't': f'{day}T{clock}:00.100000001Z', 'p': 61},
                {'x': 'Q', 'c': '6', 't': f'{day}T{clock}:00.800000007Z', 'p': p},
                {'x': 'Q', 'c': 'M', 't': f'{day}T{clock}:00.800100003Z', 'p': p},
            ]}
            for day, clock, p in [(self.previous, '21:00', base), (self.due, '18:00', base + .25)]
        ]

    def auction_page(self):
        return {'auctions': {symbol: self.series(symbol) for symbol in self.symbols}, 'next_page_token': None}

    def adapter(self, auctions=None, actions=None):
        fixtures = [self.auction_page() if auctions is None else auctions,
                    {'corporate_actions': {}, 'next_page_token': None} if actions is None else actions]
        with patch.object(app, 'alpaca_request12', side_effect=fixtures):
            return app.independent_prices12(self.symbols, self.due, self.previous, self.settings)

    def test_official_nasdaq_auction_all_ten_and_corporate_actions_across_pages(self):
        auction = self.auction_page()
        remaining = {symbol: auction['auctions'].pop(symbol) for symbol in self.symbols[5:]}
        auction['next_page_token'] = 'auction page/2'
        first_actions = {'corporate_actions': {'cash_dividends': []}, 'next_page_token': 'split page/2'}
        second_actions = {'corporate_actions': {'forward_splits': [
            {'symbol': 'NVDA', 'ex_date': self.due, 'old_rate': 1, 'new_rate': 2},
        ]}}
        with patch.object(app, 'alpaca_request12', side_effect=[auction, {'auctions': remaining}, first_actions, second_actions]) as req:
            result = app.independent_prices12(self.symbols, self.due, self.previous, self.settings)
        self.assertEqual(tuple(result), self.symbols)
        for index, symbol in enumerate(self.symbols):
            q = result[symbol]
            self.assertTrue(app.valid_quote123(q))
            self.assertEqual(q['day'], self.due)
            self.assertEqual(q['bars'][self.previous], 100 + index)
            self.assertEqual(q['price'], 100.25 + index)
            self.assertTrue(q['auction_at'].startswith(self.due + 'T18:00:'))
            self.assertEqual(q['splits'], {self.due: 2} if symbol == 'NVDA' else {})
        calls = req.call_args_list
        self.assertEqual(calls[0].args[0], 'v2/stocks/auctions')
        self.assertEqual(calls[0].args[1]['symbols'], ','.join(self.symbols))
        self.assertEqual(calls[0].args[1]['feed'], 'sip')
        self.assertEqual(calls[0].args[1]['currency'], 'USD')
        self.assertEqual(calls[0].args[1]['end'], self.due + 'T13:30:00-05:00')
        self.assertEqual(calls[1].args[1]['page_token'], 'auction page/2')
        self.assertEqual(calls[2].args[0], 'v1/corporate-actions')
        self.assertEqual(calls[2].args[1]['data_quality'], 'all')
        self.assertEqual(calls[3].args[1]['page_token'], 'split page/2')

    def test_missing_ticker_preceding_close_or_nasdaq_listing_print_rejects_entire_batch(self):
        for case in ('ticker', 'previous', 'venue', 'preclose', 'conflict'):
            with self.subTest(case=case):
                payload = self.auction_page()
                rows = payload['auctions']['AMD']
                if case == 'ticker':
                    del payload['auctions']['AMD']
                elif case == 'previous':
                    rows.pop(0)
                elif case == 'venue':
                    rows[-1]['c'] = rows[-1]['c'][:1]
                elif case == 'preclose':
                    rows[-1]['c'][-1]['t'] = self.due + 'T17:59:59Z'
                else:
                    rows[-1]['c'][-1]['p'] += 1
                with self.assertRaises(app.PriceFailure125):
                    self.adapter(payload)

    def test_corrected_listing_close_and_incomplete_split(self):
        payload = self.auction_page()
        payload['auctions']['AMD'][-1]['c'].append(
            {'x': 'Q', 'c': '9', 't': self.due + 'T18:15:00.220Z', 'p': 100.50})
        self.assertEqual(self.adapter(payload)['AMD']['price'], 100.50)
        actions = {'corporate_actions': {'reverse_splits': [{'symbol': 'AMD', 'ex_date': None}]}}
        with self.assertRaisesRegex(app.PriceFailure125, 'corporate-action'):
            self.adapter(actions=actions)

    def test_http_denial_omits_response_body_and_redirects_are_refused(self):
        error = HTTPError('https://data.alpaca.markets/', 403, 'Denied', None,
                          io.BytesIO(self.settings['secret'].encode()))
        with patch.object(app.urllib.request, 'build_opener') as factory:
            factory.return_value.open.side_effect = error
            with self.assertRaisesRegex(app.PriceFailure125, r'^Alpaca denied access to the requested market data\.$'):
                app.alpaca_request12('v2/stocks/auctions', {'feed': 'sip'}, self.settings)
            handler = factory.call_args.args[0]
            self.assertIsNone(handler.redirect_request(None, None, None, None, None, 'https://elsewhere.invalid/'))
            request = factory.return_value.open.call_args.args[0]
            self.assertEqual(request.host, 'data.alpaca.markets')
            self.assertEqual(request.get_header('Apca-api-secret-key'), self.settings['secret'])

    def test_connect_verifies_all_ten_stores_private_credentials_and_preserves_study(self):
        close_time = self.today
        self.today = close_time - dt.timedelta(days=1)
        registered = app.forward12({'op': 'register', 'study': 'optimizer'})['studies'][0]
        self.today = close_time
        self.assertEqual(app.optimizer_independent_setup12()['state'], 'not_configured')
        params = {'op': 'connect', **self.settings}
        with patch.object(app, 'alpaca_request12', side_effect=[
                self.auction_page(), {'corporate_actions': {}, 'next_page_token': None}]):
            connected = app.optimizer_independent_connect12(params)['independent']
        self.assertEqual(connected['state'], 'ready')
        self.assertEqual(connected['verified_count'], 10)
        self.assertEqual(connected['verified_session'], self.due)
        path = app.alpaca_settings_path12()
        saved = path.read_bytes()
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        self.assertTrue(app.optimizer_independent_enabled12())
        self.assertNotIn(self.settings['secret'], json.dumps(connected))
        with patch.object(app, 'alpaca_request12', side_effect=app.PriceFailure125('Alpaca rejected the credentials.')):
            result = app.optimizer_independent_connect12(dict(params, secret='TestReplacement1234'))
        self.assertIn('error', result)
        self.assertEqual(path.read_bytes(), saved)
        report = app.forward12({'op': 'read', 'study': 'optimizer'})
        self.assertEqual(report['studies'][0], registered)
        self.assertEqual(report['collector']['independent'], connected)
        self.assertNotIn(self.settings['secret'], json.dumps(report))


if __name__ == '__main__':
    unittest.main()
