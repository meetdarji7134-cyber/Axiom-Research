"""Read-only receipt audits against synthetic Axiom optimizer studies."""
import contextlib
import datetime as dt
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import Axiom_125 as axiom


def east(day, hhmm):
    return dt.datetime.fromisoformat(f'{day}T{hhmm}').replace(tzinfo=axiom.NY)


class OptimizerReceipt(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.check_clock = east('2026-12-29', '18:00')
        mocks = (
            patch.object(axiom, 'DB9', self.folder / 'optimizer.sqlite'),
            patch.object(axiom, 'now9', lambda: east('2026-12-23', '15:30')),
            patch.object(axiom, 'time', SimpleNamespace(time=lambda: self.check_clock.timestamp())),
            patch.object(axiom, 'optimizer_independent_setup12', return_value={'state': 'not_configured'}),
            patch.object(axiom, 'fetch9', side_effect=AssertionError('Audit accessed the network')),
        )
        for mock in mocks:
            mock.start()
            self.addCleanup(mock.stop)
        self.study = axiom.forward12({'op': 'register', 'study': 'optimizer'})['studies'][0]

    def seed_two_receipts(self):
        cfg = self.study['config']
        net = cfg['seed'] / (1 + cfg['cost_bp'] / 10000)
        first = '2026-12-24'
        second = '2026-12-28'
        self.study['status'] = 'observing'
        self.study['marks'] = [
            {
                'day': first, 'prices': dict.fromkeys(axiom.CIK9, 100),
                'source': axiom.OPTIMIZER_PRIMARY_SOURCE12, 'basket': net, 'benchmark': net,
                'fetch_started_at': east(first, '14:01').timestamp(),
                'fetch_finished_at': east(first, '14:02').timestamp(),
                'observed_at': east(first, '14:03').timestamp(),
            },
            {
                'day': second, 'prices': dict.fromkeys(axiom.CIK9, 100) | {'NVDA': 110},
                'source': axiom.OPTIMIZER_INDEPENDENT_SOURCE12,
                'auction_times': dict.fromkeys(axiom.CIK9, '2026-12-28T21:00:00Z'),
                'basket': net * (1 + .1 * cfg['allocation']['NVDA']),
                'benchmark': net * 1.01,
                'fetch_started_at': east(second, '17:01').timestamp(),
                'fetch_finished_at': east(second, '17:02').timestamp(),
                'observed_at': east(second, '17:03').timestamp(),
            },
        ]

    def export(self):
        export = self.folder / 'browser-export.json'
        export.write_text(json.dumps(self.study))
        return str(export)

    def run_cli(self, *args):
        captured = io.StringIO()
        with contextlib.redirect_stdout(captured), patch.object(
            axiom, 'alpaca_settings12', side_effect=AssertionError('Audit accessed credentials'),
        ), patch.object(axiom, 'db9', side_effect=AssertionError('Audit used the write-capable database helper')):
            code = axiom.optimizer_receipt_cli12(args)
        return code, json.loads(captured.getvalue())

    def test_pending_live_study_keeps_database_and_lock_unchanged(self):
        before = axiom.DB9.read_bytes()
        code, result = self.run_cli('--study-hash', self.study['hash'])
        self.assertEqual(code, 2)
        self.assertEqual(result['schema'], 'axiom-optimizer-receipt-v1')
        self.assertEqual(result['study_status'], 'waiting')
        self.assertEqual(result['status'], 'pending')
        self.assertEqual(result['study_hash'], self.study['hash'])
        self.assertEqual(result['verified_closes'], 0)
        self.assertEqual(axiom.DB9.read_bytes(), before)

    def test_report_uses_the_exact_read_only_ultimate_audit(self):
        self.seed_two_receipts()
        with axiom.db9() as conn:
            axiom.put9(conn, axiom.FORWARD_STORES12['optimizer'], [self.study])
        before = axiom.DB9.read_bytes()
        request = {'op': 'verify', 'study': 'optimizer', 'study_hash': self.study['hash']}
        with patch.object(axiom, 'db9', side_effect=AssertionError('Verification opened a write transaction')):
            verdict = axiom.forward12(request)
            self.assertEqual(verdict, {'status': 'verified', 'study_hash': self.study['hash'],
                                      'verified_closes': 2, 'study_status': 'observing'})
            self.assertEqual(axiom.forward12({**request, 'study_hash': 'f' * 64})['status'], 'invalid')
            self.assertEqual(axiom.forward12({**request, 'study_hash': 'bad'})['status'], 'invalid')
        self.assertEqual(axiom.DB9.read_bytes(), before)
        self.study['marks'][1]['prices'].pop('AMD')
        with axiom.db9() as conn:
            axiom.put9(conn, axiom.FORWARD_STORES12['optimizer'], [self.study])
        verdict = axiom.forward12(request)
        self.assertEqual(verdict['status'], 'invalid')
        self.assertIn('exactly the ten study tickers', verdict['error'])

    def test_exact_lock_verifies_archived_receipts_after_a_new_registration(self):
        self.seed_two_receipts()
        self.study['status'] = 'incomplete'
        with axiom.db9() as conn:
            axiom.put9(conn, axiom.FORWARD_STORES12['optimizer'], [self.study])
        with patch.object(axiom, 'now9', lambda: east('2026-12-29', '17:30')):
            latest = axiom.forward12({'op': 'register', 'study': 'optimizer'})['studies'][0]
        before = axiom.DB9.read_bytes()

        code, result = self.run_cli()
        self.assertEqual(code, 2)
        self.assertEqual(result['study_hash'], latest['hash'])

        code, result = self.run_cli('--study-hash', self.study['hash'])
        self.assertEqual(code, 1)
        self.assertEqual(result['status'], 'incomplete')
        self.assertEqual(result['study_hash'], self.study['hash'])
        self.assertEqual(result['verified_closes'], 2)
        self.assertEqual(result['receipts'][0]['day'], '2026-12-24')
        self.assertEqual(result['receipts'][1]['feed'], axiom.OPTIMIZER_INDEPENDENT_SOURCE12)
        self.assertEqual(axiom.DB9.read_bytes(), before)

    def test_missing_or_ambiguous_lock_cannot_return_another_studys_receipts(self):
        self.seed_two_receipts()
        with axiom.db9() as conn:
            axiom.put9(conn, axiom.FORWARD_STORES12['optimizer'], [self.study, self.study])
        for lock, error in (('f' * 64, 'No saved optimizer study matches'),
                            (self.study['hash'], 'More than one saved optimizer study matches')):
            with self.subTest(error=error):
                code, result = self.run_cli('--study-hash', lock)
                self.assertEqual(code, 1)
                self.assertEqual(result['status'], 'invalid')
                self.assertIn(error, result['error'])
                self.assertNotIn('receipts', result)

    def test_missing_ledger_is_pending_and_audit_does_not_create_one(self):
        missing = self.folder / 'unused' / 'new.sqlite'
        with patch.object(axiom, 'DB9', missing):
            code, result = self.run_cli()
        self.assertEqual(code, 2)
        self.assertEqual(result['status'], 'pending')
        self.assertFalse(missing.parent.exists())

    def test_export_reconciles_both_portfolios_and_provenance(self):
        self.seed_two_receipts()
        self.study['collector'] = {'internal_note': 'private fixture metadata'}
        code, result = self.run_cli(self.export(), '--study-hash', self.study['hash'])
        self.assertEqual(code, 0)
        self.assertEqual(result['status'], 'verified')
        self.assertEqual(result['verified_closes'], 2)
        entry, next_receipt = result['receipts']
        self.assertEqual(entry['feed'], axiom.OPTIMIZER_PRIMARY_SOURCE12)
        self.assertEqual(entry['optimizer_value'], entry['equal_weight_value'])
        self.assertAlmostEqual(entry['optimizer_value'], 99950.02, places=2)
        self.assertEqual(entry['gap_percentage_points'], 0)
        self.assertEqual(next_receipt['feed'], axiom.OPTIMIZER_INDEPENDENT_SOURCE12)
        self.assertEqual(next_receipt['auction_times'].keys(), axiom.CIK9.keys())
        self.assertEqual(next_receipt['prices'].keys(), axiom.CIK9.keys())
        self.assertGreater(next_receipt['gap_percentage_points'], 0)
        self.assertNotIn('private fixture metadata', json.dumps(result))

    def test_valid_export_with_the_wrong_requested_lock_fails(self):
        self.seed_two_receipts()
        code, result = self.run_cli(self.export(), '--study-hash', 'f' * 64)
        self.assertEqual(code, 1)
        self.assertEqual(result['status'], 'invalid')
        self.assertIn('expected lock', result['error'])

    def test_internally_consistent_future_receipt_cannot_pass_today(self):
        self.seed_two_receipts()
        self.check_clock = east('2026-12-28', '17:02')
        code, result = self.run_cli(self.export())
        self.assertEqual(code, 1)
        self.assertEqual(result['status'], 'invalid')
        self.assertIn('invalid collection timestamps', result['error'])

    def test_rehashed_export_cannot_claim_unavailable_optimizer_weights(self):
        self.seed_two_receipts()
        for vintage in ('2026-12-28', '2026-12-23', '2026-12-20'):
            with self.subTest(vintage=vintage):
                self.study['config']['weight_date'] = vintage
                self.study['hash'] = axiom.hash12(self.study['config'])
                code, result = self.run_cli(self.export())
                self.assertEqual(code, 1)
                self.assertEqual(result['status'], 'invalid')
                self.assertIn('weight date was unavailable', result['error'])

    def test_same_day_weights_become_available_at_the_registration_gate(self):
        self.seed_two_receipts()
        self.study['config'].update(weight_date='2026-12-23', registered='2026-12-23T22:00:00+00:00')
        self.study['hash'] = axiom.hash12(self.study['config'])
        code, result = self.run_cli(self.export())
        self.assertEqual(code, 0)
        self.assertEqual(result['status'], 'verified')

    def test_bad_hash_prices_timestamps_feed_and_balances_are_invalid(self):
        changes = (
            ('lock', lambda row: self.study['config'].update(seed=50)),
            ('partial', lambda row: row['prices'].pop('AMD')),
            ('non-finite', lambda row: row['prices'].update(AMD=float('inf'))),
            ('wrong-feed', lambda row: row.update(source='Unrecognized close')),
            ('wrong-date', lambda row: row.update(day='2026-12-29')),
            ('out-of-window', lambda row: row.update(observed_at=east('2026-12-29', '17:00').timestamp())),
            ('bad-auction', lambda row: row['auction_times'].update(NVDA='2026-12-28T20:59:59Z')),
            ('wrong-value', lambda row: row.update(benchmark=100000)),
        )
        pristine = json.dumps(self.study)
        for name, change in changes:
            with self.subTest(name=name):
                self.study = json.loads(pristine)
                self.seed_two_receipts()
                change(self.study['marks'][1])
                code, result = self.run_cli(self.export())
                self.assertEqual(code, 1)
                self.assertEqual(result['status'], 'invalid')
                self.assertNotIn('receipts', result)

    def test_incomplete_study_keeps_its_verified_receipt_without_success_exit(self):
        self.seed_two_receipts()
        self.study['status'] = 'incomplete'
        code, result = self.run_cli(self.export())
        self.assertEqual(code, 1)
        self.assertEqual(result['status'], 'incomplete')
        self.assertEqual(result['verified_closes'], 2)

    def test_yahoo_reference_has_the_following_session_and_a_valid_collection_time(self):
        self.seed_two_receipts()
        entry = self.study['marks'][0]
        entry['source'] = axiom.OPTIMIZER_BACKUP_SOURCE12
        entry['reference_session'] = '2026-12-28'
        entry['fetch_started_at'] = east('2026-12-28', '09:29').timestamp()
        entry['fetch_finished_at'] = east('2026-12-28', '09:31').timestamp()
        entry['observed_at'] = east('2026-12-28', '09:32').timestamp()
        code, result = self.run_cli(self.export())
        self.assertEqual(code, 0)
        self.assertEqual(result['receipts'][0]['reference_session'], '2026-12-28')
        entry['fetch_finished_at'] = east('2026-12-28', '09:29').timestamp()
        self.assertEqual(self.run_cli(self.export())[1]['status'], 'invalid')


if __name__ == '__main__':
    unittest.main()
