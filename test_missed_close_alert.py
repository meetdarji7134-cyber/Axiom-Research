"""Exercise optimizer report alerts with an isolated ledger and clock."""

from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import Axiom_125 as app


def eastern(value):
    return datetime.fromisoformat(value).replace(tzinfo=app.NY)


class MissedCloseAlertTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / 'test.sqlite'
        self.clock = eastern('2026-12-23T12:30:00')
        self.provider_failed = True
        for key, value in (
            ('DB9', self.db),
            ('now9', lambda: self.clock),
            ('time', SimpleNamespace(time=lambda: self.clock.timestamp())),
            ('price9', self.price),
            ('optimizer_backup_enabled12', lambda: False),
            ('optimizer_independent_enabled12', lambda: False),
            ('optimizer_independent_setup12', lambda: {'state': 'not_configured'}),
        ):
            mocked = patch.object(app, key, value)
            mocked.start()
            self.addCleanup(mocked.stop)
        reply = app.forward12({'op': 'register', 'study': 'optimizer'})
        self.record = reply['studies'][0]

    def price(self, ticker):
        if self.provider_failed and ticker == 'AMD':
            raise app.PriceFailure125('Price unavailable in fixture')
        day = app.expected9()
        bars = {'2026-12-24': 100, day: 100}
        return {'day': day, 'price': 100, 'bars': bars, 'splits': {}}

    def report(self):
        return app.forward12({'op': 'read', 'study': 'optimizer'})

    def alert_at(self, stamp):
        self.clock = eastern(stamp)
        return (self.report()['collector'] or {}).get('close_alert')

    def test_alert_begins_after_eligibility_grace_without_mutating_the_ledger(self):
        before = self.db.read_bytes()
        self.assertIsNone(self.alert_at('2026-12-24T13:59:59'))
        self.assertIsNone(self.alert_at('2026-12-24T14:14:59'))
        alert = self.alert_at('2026-12-24T14:15:00')
        self.assertEqual(alert, {
            'state': 'delayed',
            'session': '2026-12-24',
            'eligible_at': eastern('2026-12-24T14:00:00').timestamp(),
            'deadline_at': eastern('2026-12-28T17:00:00').timestamp(),
        })
        self.assertEqual(self.report()['studies'][0], self.record)
        self.assertEqual(self.db.read_bytes(), before)

    def test_retry_details_and_recovery_use_the_same_locked_study(self):
        self.clock = eastern('2026-12-24T14:06:00')
        self.assertEqual(app.collect_optimizer12()['status'], 'retry')
        alert = self.alert_at('2026-12-24T14:15:00')
        self.assertEqual(alert['missing'], ['AMD'])
        self.assertEqual(alert['retry_at'], eastern('2026-12-24T14:16:00').timestamp())
        self.assertNotIn('retry_at', self.alert_at('2026-12-24T14:16:00'))
        self.provider_failed = False
        self.assertEqual(app.collect_optimizer12()['status'], 'observed')
        reply = self.report()
        self.assertNotIn('close_alert', reply['collector'])
        record = reply['studies'][0]
        self.assertEqual(record['hash'], self.record['hash'])
        self.assertEqual(record['config'], self.record['config'])
        self.assertEqual(len(record['marks']), 1)
        mark = record['marks'][0]
        self.assertEqual(set(mark['prices']), set(app.CIK9))
        self.assertAlmostEqual(mark['basket'], 100000 / 1.0005)
        self.assertAlmostEqual(mark['benchmark'], mark['basket'])
        self.assertIsNone(self.alert_at('2026-12-28T17:14:59'))
        next_alert = self.alert_at('2026-12-28T17:15:00')
        self.assertEqual(next_alert['session'], '2026-12-28')
        self.assertNotIn('missing', next_alert)

    def test_expiry_before_and_after_collector_poll_at_next_eligible_close(self):
        for stamp in ('2026-12-25T17:01:00', '2026-12-27T17:01:00', '2026-12-28T16:59:59'):
            with self.subTest(stamp=stamp):
                self.assertEqual(self.alert_at(stamp)['state'], 'delayed')
        alert = self.alert_at('2026-12-28T17:00:00')
        self.assertEqual(alert['state'], 'missed')
        self.assertEqual(self.report()['studies'][0], self.record)
        state = app.collect_optimizer12()
        self.assertEqual(state['status'], 'incomplete')
        self.assertNotIn('close_alert', state)
        reply = self.report()
        self.assertEqual(reply['collector']['close_alert'], alert)
        self.assertEqual(reply['studies'][0]['hash'], self.record['hash'])
        self.assertEqual(reply['studies'][0]['marks'], [])
        self.assertEqual(self.alert_at('2029-01-01T12:00:00'), alert)

    def test_unrelated_incomplete_and_equal_studies_have_no_alert(self):
        self.record.update(status='incomplete', reason='Split detected; needs independent corporate-action reconciliation.')
        with app.db9() as conn:
            app.put9(conn, app.FORWARD_STORES12['optimizer'], [self.record])
        self.assertIsNone(self.alert_at('2026-12-28T17:30:00'))
        app.forward12({'op': 'register', 'study': 'equal'})
        equal = app.forward12({'op': 'read', 'study': 'equal'})
        self.assertNotIn('collector', equal)

    def test_reregistering_leaves_prior_missed_alert_out_of_latest_report(self):
        self.assertEqual(self.alert_at('2026-12-28T17:00:00')['state'], 'missed')
        app.collect_optimizer12()
        registered = app.forward12({'op': 'register', 'study': 'optimizer'})
        self.assertNotIn('close_alert', registered['collector'])
        self.assertEqual(len(registered['studies']), 2)
        archived = registered['studies'][1]
        self.assertEqual(archived['hash'], self.record['hash'])
        self.assertNotIn('close_alert', archived['collector'])


if __name__ == '__main__':
    unittest.main()
