"""Headless live-collection regressions using temporary SQLite and provider fixtures."""
import concurrent.futures
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import Axiom_125 as app


class CollectorTest(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.set_clock('2026-12-23T12:30:00')
        patches=(patch.object(app,'DB9',Path(folder.name)/'isolated.sqlite'),
                 patch.object(app,'now9',lambda:self.clock),
                 patch.object(app.time,'time',lambda:self.clock.timestamp()),
                 patch.object(app,'optimizer_backup_enabled12',return_value=False),
                 patch.object(app,'optimizer_independent_enabled12',return_value=False))
        for mock in patches:
            mock.start()
            self.addCleanup(mock.stop)
        self.calls=[]
        self.history={}
        self.failed=set()
        provider=patch.object(app,'price9',side_effect=self.price)
        provider.start()
        self.addCleanup(provider.stop)

    def set_clock(self,iso):
        self.clock=app.dt.datetime.fromisoformat(iso).replace(tzinfo=app.NY)

    def price(self,symbol):
        self.calls.append(symbol)
        if symbol in self.failed:raise app.PriceFailure125('HTTP 503')
        day=app.expected9()
        bars={**self.history.get(symbol,{}),day:100}
        return {'day':day,'price':100,'change':0,'bars':bars,'splits':{}}

    def register(self):
        return app.forward12({'op':'register','study':'optimizer'})['studies'][0]

    def study(self):
        return app.forward12({'op':'read','study':'optimizer'})['studies'][0]

    def backup_frame(self,day,price,bars):
        return {'day':day,'price':price,'bars':bars,'splits':{},
                'reference_session':app.next_session9(day)}

    def test_scheduled_first_close_and_ten_symbol_provenance(self):
        initial=self.register()
        self.assertEqual(initial['config']['start'],'2026-12-24')
        book={'cash':2301,'hold':{},'orders':[{'status':'pending'}]}
        with app.db9() as conn:app.put9(conn,'book',book)
        for stamp in ('2026-12-23T17:30:00','2026-12-24T13:59:59'):
            self.set_clock(stamp)
            state=app.collect_optimizer12()
            self.assertEqual(state['status'],'scheduled')
            self.assertEqual(state['next_session'],'2026-12-24')
            self.assertEqual(state['next_eligible_at'],app.dt.datetime(2026,12,24,14,tzinfo=app.NY).timestamp())
            self.assertEqual(self.calls,[])
        self.set_clock('2026-12-24T14:00:00')
        observed=app.collect_optimizer12()
        self.assertEqual(observed['status'],'observed')
        self.assertEqual(observed['next_eligible_at'],app.dt.datetime(2026,12,28,17,tzinfo=app.NY).timestamp())
        self.assertCountEqual(self.calls,list(app.CIK9))
        self.assertEqual(self.study()['hash'],initial['hash'])
        close=self.study()['marks'][0]
        self.assertEqual(close['day'],'2026-12-24')
        self.assertGreaterEqual(close['fetch_started_at'],self.clock.timestamp())
        self.assertEqual(close['fetch_started_at'],close['fetch_finished_at'])
        self.assertEqual(close['source'],'Yahoo Finance daily closing prices')
        self.assertAlmostEqual(close['basket'],100000/1.0005)
        self.assertAlmostEqual(close['benchmark'],100000/1.0005)
        self.assertEqual(app.collect_optimizer12()['status'],'scheduled')
        self.assertEqual(len(self.calls),10)
        with app.db9() as conn:
            self.assertEqual(app.read9(conn,'book'),book)
            self.assertIsNone(app.read9(conn,'pAMD'))

    def test_retries_without_partial_marks_and_recovers_after_sleep(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.add('AMD')
        retry=app.collect_optimizer12()
        self.assertEqual(retry['status'],'retry')
        self.assertEqual(retry['missing'],['AMD'])
        self.assertEqual(self.study()['marks'],[])
        self.set_clock('2026-12-24T14:05:00')
        sleeping=app.collect_optimizer12()
        self.assertEqual(sleeping,{**retry,'heartbeat_at':self.clock.timestamp()})
        self.assertEqual(self.study()['collector'],sleeping)
        self.assertEqual(len(self.calls),10)
        self.failed.clear()
        # December 24 remains the most recent completed session on waking,
        # ahead of the next eligible close on December 28.
        self.set_clock('2026-12-28T09:00:00')
        self.assertEqual(app.collect_optimizer12()['status'],'observed')
        self.assertEqual(self.study()['marks'][0]['day'],'2026-12-24')

    def test_does_not_backfill_after_expected_session_advances(self):
        self.register()
        self.set_clock('2026-12-28T17:00:00')
        self.assertEqual(app.collect_optimizer12()['status'],'incomplete')
        self.assertIn('2026-12-24',self.study()['reason'])
        self.assertEqual(self.study()['marks'],[])
        self.assertEqual(self.calls,[])
        self.assertEqual(app.collect_optimizer12()['status'],'incomplete')

    def test_repeated_provider_errors_back_off_to_one_hour(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.update(app.CIK9)
        for idx, delay in enumerate((600,1200,2400,3600,3600),1):
            attempt=app.collect_optimizer12()
            self.assertEqual(attempt['status'],'retry')
            self.assertEqual(attempt['consecutive_failures'],idx)
            self.assertEqual(attempt['retry_at']-attempt['attempted_at'],delay)
            self.clock+=app.dt.timedelta(seconds=delay)
        self.assertEqual(len(self.calls),50)
        self.assertEqual(self.study()['marks'],[])

    def test_backoff_records_liveness_without_fetching_or_changing_the_retry(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.update(app.CIK9)
        app.collect_optimizer12()
        self.set_clock('2026-12-24T14:10:00')
        second=app.collect_optimizer12()
        self.set_clock('2026-12-24T14:25:00')
        heartbeat=app.collect_optimizer12()
        self.assertEqual(heartbeat,{**second,'heartbeat_at':self.clock.timestamp()})
        self.assertEqual(self.study()['collector'],heartbeat)
        self.assertEqual(len(self.calls),20)
        self.assertEqual(self.study()['marks'],[])
        self.assertEqual(app.optimizer_poll_delay12(heartbeat,self.clock.timestamp()),300)
        self.set_clock('2026-12-24T14:29:35')
        self.assertEqual(app.optimizer_poll_delay12(heartbeat,self.clock.timestamp()),25)
        self.assertEqual(app.optimizer_poll_delay12({'next_eligible_at':float('nan')},self.clock.timestamp()),300)
        self.assertEqual(app.optimizer_poll_delay12({'next_eligible_at':self.clock.timestamp()+32},self.clock.timestamp()),32)

    def test_duplicate_ticks_share_one_fetched_batch(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        started=threading.Event()
        release=threading.Event()
        def blocking_price(symbol):
            started.set()
            if not release.wait(timeout=5):raise TimeoutError()
            return self.price(symbol)
        with patch.object(app,'price9',side_effect=blocking_price):
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                active=pool.submit(app.collect_optimizer12)
                try:
                    self.assertTrue(started.wait(timeout=2))
                    self.assertEqual(app.collect_optimizer12()['status'],'fetching')
                finally:
                    release.set()
                self.assertEqual(active.result(timeout=5)['status'],'observed')
        self.assertEqual(len(self.study()['marks']),1)
        self.assertEqual(len(self.calls),10)

    def test_clock_advancing_during_fetch_does_not_admit_late_marks(self):
        self.register()
        self.set_clock('2026-12-28T16:59:59')

        def delayed_price(symbol):
            self.set_clock('2026-12-28T17:00:00')
            return self.price(symbol)

        with patch.object(app,'price9',side_effect=delayed_price):
            self.assertEqual(app.collect_optimizer12()['status'],'incomplete')
        self.assertEqual(self.study()['marks'],[])

    def test_previous_close_can_change_outside_the_optimizer_study_only(self):
        self.register()
        self.set_clock('2026-12-24T14:05:00')
        self.assertEqual(app.collect_optimizer12()['status'],'observed')
        for ticker in app.CIK9:self.history[ticker]={'2026-12-24':100}
        self.history['ON']['2026-12-24']=101
        self.set_clock('2026-12-28T17:05:00')
        self.assertEqual(app.collect_optimizer12()['status'],'incomplete')
        self.assertIn('ON close missing or revised',self.study()['reason'])
        self.assertEqual(len(self.study()['marks']),1)

    def test_ten_stock_fallback_preserves_the_locked_comparison(self):
        initial=self.register()
        self.set_clock('2026-12-24T14:05:00')
        self.assertEqual(app.collect_optimizer12()['status'],'observed')
        self.failed.add('AMD')  # AMD carries zero optimizer weight and is still needed for equal weight.
        self.set_clock('2026-12-28T17:00:00')
        backup_calls=[]
        def backup(symbol,day):
            backup_calls.append(symbol)
            price=110 if symbol=='NVDA' else 100
            return self.backup_frame(day,price,{'2026-12-24':100,day:price})
        with patch.object(app,'optimizer_backup_enabled12',return_value=True), patch.object(app,'backup_price12',side_effect=backup):
            state=app.collect_optimizer12()
        self.assertEqual(state['status'],'observed')
        self.assertEqual(state['provider'],app.OPTIMIZER_BACKUP_SOURCE12)
        self.assertTrue(state['fallback'])
        self.assertEqual(state['primary_missing'],['AMD'])
        self.assertCountEqual(backup_calls,app.CIK9)
        record=self.study()
        self.assertEqual(record['hash'],initial['hash'])
        self.assertEqual(record['config'],initial['config'])
        self.assertEqual([row['source'] for row in record['marks']],
                         [app.OPTIMIZER_PRIMARY_SOURCE12,app.OPTIMIZER_BACKUP_SOURCE12])
        close=record['marks'][-1]
        self.assertEqual(close['reference_session'],'2026-12-29')
        net=100000/1.0005
        self.assertAlmostEqual(close['basket'],net*(1+.10*initial['config']['allocation']['NVDA']))
        self.assertAlmostEqual(close['benchmark'],net*1.01)

    def test_partial_batches_are_not_combined(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.add('AMD')
        def backup(symbol,day):
            if symbol=='NVDA':raise app.PriceFailure125('Expected completed close unavailable.')
            return self.backup_frame(day,110,{day:110})
        with patch.object(app,'optimizer_backup_enabled12',return_value=True), patch.object(app,'backup_price12',side_effect=backup):
            state=app.collect_optimizer12()
        self.assertEqual(state['status'],'retry')
        self.assertEqual(state['primary_missing'],['AMD'])
        self.assertEqual(state['missing'],['NVDA'])
        self.assertEqual(self.study()['marks'],[])

    def test_provider_access_limit_does_not_trigger_the_same_vendor_backup(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        def primary(symbol):
            if symbol=='AMD':raise app.PriceFailure125('Latest completed session missing / HTTP 429')
            return self.price(symbol)
        with patch.object(app,'optimizer_backup_enabled12',return_value=True), \
             patch.object(app,'price9',side_effect=primary), patch.object(app,'backup_price12') as backup:
            state=app.collect_optimizer12()
        backup.assert_not_called()
        self.assertIn('429',state['detail'])
        self.assertEqual(state['status'],'retry')
        self.assertFalse(state['fallback'])
        self.assertEqual(self.study()['marks'],[])

    def test_independent_feed_covers_all_ten_during_a_yahoo_outage(self):
        initial=self.register()
        self.set_clock('2026-12-24T14:05:00')
        self.assertEqual(app.collect_optimizer12()['status'],'observed')
        first=self.study()['marks'][0]
        self.set_clock('2026-12-28T17:00:00')
        auction_at='2026-12-28T21:00:01.123Z'

        def unavailable(symbol):
            codes=(401,403,429,503)
            raise app.PriceFailure125('HTTP '+str(codes[list(app.CIK9).index(symbol)%len(codes)]))

        def independent(symbols,day,from_day):
            quotes={}
            for symbol in symbols:
                price={'NVDA':110,'AMD':90}.get(symbol,100)
                quotes[symbol]={'day':day,'price':price,'bars':{from_day:100,day:price},'splits':{},'auction_at':auction_at}
            return quotes

        with patch.object(app,'optimizer_independent_enabled12',return_value=True), \
             patch.object(app,'optimizer_backup_enabled12',return_value=True), \
             patch.object(app,'price9',side_effect=unavailable) as primary, \
             patch.object(app,'backup_price12') as yahoo_backup, \
             patch.object(app,'independent_prices12',side_effect=independent) as fetch:
            state=app.collect_optimizer12()
            yahoo_backup.assert_not_called()
            self.assertCountEqual([entry.args[0] for entry in primary.call_args_list],app.CIK9)
            self.assertEqual(app.collect_optimizer12()['status'],'scheduled')
            fetch.assert_called_once_with(tuple(app.CIK9),'2026-12-28',first['day'])
        self.assertEqual(state['status'],'observed')
        self.assertEqual(state['provider'],app.OPTIMIZER_INDEPENDENT_SOURCE12)
        self.assertEqual(state['independent']['state'],'ready')
        self.assertEqual(state['independent']['verified_session'],'2026-12-28')
        self.assertEqual(state['independent']['verified_count'],len(app.CIK9))
        self.assertCountEqual(state['primary_missing'],app.CIK9)
        record=self.study()
        self.assertEqual(record['config'],initial['config'])
        self.assertEqual(record['hash'],initial['hash'])
        self.assertEqual(len(record['marks']),2)
        self.assertEqual(record['marks'][0],first)
        close=record['marks'][-1]
        self.assertEqual(close['source'],app.OPTIMIZER_INDEPENDENT_SOURCE12)
        self.assertNotIn('reference_session',close)
        self.assertEqual(close['auction_times'],dict.fromkeys(app.CIK9,auction_at))
        self.assertAlmostEqual(close['basket'],first['basket']*(1+.10*initial['config']['allocation']['NVDA']-.10*initial['config']['allocation']['AMD']))
        self.assertAlmostEqual(close['benchmark'],first['benchmark'])

    def test_independent_feed_never_fills_an_incomplete_batch_with_yahoo_prices(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.add('AMD')

        def independent(symbols,day,from_day):
            return {symbol:{'day':day,'price':110,'bars':{day:110},'splits':{}} for symbol in symbols if symbol!='NVDA'}

        with patch.object(app,'optimizer_independent_enabled12',return_value=True), \
             patch.object(app,'independent_prices12',side_effect=independent):
            state=app.collect_optimizer12()
        self.assertEqual(state['status'],'retry')
        self.assertEqual(state['primary_missing'],['AMD'])
        self.assertEqual(state['missing'],['NVDA'])
        self.assertEqual(state['independent']['state'],'unavailable')
        self.assertEqual(self.study()['marks'],[])

    def test_duplicate_polls_share_one_independent_batch(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.update(app.CIK9)
        started,release=threading.Event(),threading.Event()

        def independent(symbols,day,from_day):
            started.set()
            if not release.wait(timeout=5):raise TimeoutError()
            return {symbol:{'day':day,'price':100,'bars':{day:100},'splits':{}} for symbol in symbols}

        with patch.object(app,'optimizer_independent_enabled12',return_value=True), \
             patch.object(app,'independent_prices12',side_effect=independent) as fetch:
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                active=pool.submit(app.collect_optimizer12)
                try:
                    self.assertTrue(started.wait(timeout=2))
                    self.assertEqual(app.collect_optimizer12()['status'],'fetching')
                finally:
                    release.set()
                self.assertEqual(active.result(timeout=5)['status'],'observed')
            fetch.assert_called_once_with(tuple(app.CIK9),'2026-12-24','2026-12-24')
        self.assertCountEqual(self.calls,app.CIK9)
        self.assertEqual(len(self.study()['marks']),1)

    def test_expired_independent_fetch_cannot_overwrite_the_replacement(self):
        initial=self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.update(app.CIK9)
        started,release=threading.Event(),threading.Event()

        def independent(symbols,day,from_day):
            price=100
            if not started.is_set():
                started.set()
                if not release.wait(timeout=5):raise TimeoutError()
                price=99
            return {symbol:{'day':day,'price':price,'bars':{day:price},'splits':{}} for symbol in symbols}

        with patch.object(app,'optimizer_independent_enabled12',return_value=True), \
             patch.object(app,'independent_prices12',side_effect=independent):
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                old=pool.submit(app.collect_optimizer12)
                try:
                    self.assertTrue(started.wait(timeout=2))
                    self.clock+=app.dt.timedelta(seconds=app.OPTIMIZER_FETCH_LEASE12+1)
                    fresh=app.collect_optimizer12()
                    self.assertEqual(fresh['status'],'observed')
                finally:
                    release.set()
                self.assertEqual(old.result(timeout=5),fresh)
        study=self.study()
        self.assertEqual(study['hash'],initial['hash'])
        self.assertEqual(len(study['marks']),1)
        self.assertEqual(study['marks'][0]['prices'],dict.fromkeys(app.CIK9,100))

    def test_independent_recovery_checks_saved_price_basis_in_both_directions(self):
        self.register()
        self.set_clock('2026-12-24T14:10:00')
        self.assertEqual(app.collect_optimizer12()['status'],'observed')
        first=self.study()['marks'][0]
        self.set_clock('2026-12-28T17:10:00')
        self.failed.add('AMD')
        conflicting=True

        def independent(symbols,day,from_day):
            return {symbol:{'day':day,'price':100,'bars':{from_day:101 if conflicting and symbol=='TXN' else 100,day:100},
                            'splits':{}} for symbol in symbols}

        with patch.object(app,'optimizer_independent_enabled12',return_value=True), \
             patch.object(app,'independent_prices12',side_effect=independent):
            state=app.collect_optimizer12()
            self.assertEqual(state['status'],'retry')
            self.assertEqual(state['missing'],['TXN'])
            self.assertEqual(self.study()['marks'],[first])
            conflicting=False
            self.set_clock('2026-12-28T17:20:00')
            self.assertEqual(app.collect_optimizer12()['provider'],app.OPTIMIZER_INDEPENDENT_SOURCE12)

        mark=self.study()['marks'][-1]
        self.set_clock('2026-12-29T17:00:00')
        self.failed.clear()
        for symbol in app.CIK9:self.history[symbol]={first['day']:100,mark['day']:100}
        self.history['TXN'][mark['day']]=101
        state=app.collect_optimizer12()
        self.assertEqual(state['status'],'retry')
        self.assertEqual(state['missing'],['TXN'])
        self.assertEqual(self.study()['marks'],[first,mark])
        self.set_clock('2026-12-29T17:10:00')
        self.history['TXN'][mark['day']]=100
        self.assertEqual(app.collect_optimizer12()['provider'],app.OPTIMIZER_PRIMARY_SOURCE12)
        self.assertEqual(len(self.study()['marks']),3)

    def test_independent_feed_requires_older_saved_observations(self):
        self.register()
        first,latest='2026-12-24','2026-12-28'
        for stamp in (first+'T14:00:00',latest+'T17:00:00'):
            self.set_clock(stamp)
            self.assertEqual(app.collect_optimizer12()['status'],'observed')
            for symbol in app.CIK9:self.history.setdefault(symbol,{})[app.expected9()]=100
        saved=self.study()['marks']
        self.failed.update(app.CIK9)
        self.set_clock('2026-12-29T17:00:00')

        def independent(symbols,day,from_day):
            return {symbol:{'day':day,'price':100,'bars':{latest:100,day:100} if symbol=='AMD' else
                            {from_day:100,latest:100,day:100},'splits':{}} for symbol in symbols}

        with patch.object(app,'optimizer_independent_enabled12',return_value=True), \
             patch.object(app,'independent_prices12',side_effect=independent) as fetch:
            state=app.collect_optimizer12()
            fetch.assert_called_once_with(tuple(app.CIK9),'2026-12-29',first)
        self.assertEqual(state['status'],'retry')
        self.assertEqual(state['missing'],['AMD'])
        self.assertEqual(self.study()['marks'],saved)

    def test_fallback_requires_previous_and_every_overlapping_close_to_match(self):
        initial=self.register()
        for date in ('2026-12-24','2026-12-28'):
            self.set_clock(date+('T14:10:00' if date.endswith('24') else 'T17:10:00'))
            self.assertEqual(app.collect_optimizer12()['status'],'observed')
            for symbol in app.CIK9:self.history.setdefault(symbol,{})[date]=100
        saved=self.study()['marks']
        self.set_clock('2026-12-29T17:10:00')
        self.failed.add('AMD')
        def backup(symbol,day):
            bars={'2026-12-24':101 if symbol=='TXN' else 100,'2026-12-28':100,day:100}
            if symbol=='LRCX':del bars['2026-12-24']
            return self.backup_frame(day,100,bars)
        with patch.object(app,'optimizer_backup_enabled12',return_value=True), patch.object(app,'backup_price12',side_effect=backup):
            state=app.collect_optimizer12()
        self.assertEqual(state['status'],'retry')
        self.assertEqual(state['missing'],['TXN'])
        self.assertIn('2026-12-24',state['detail'])
        self.assertEqual(self.study()['marks'],saved)
        self.assertEqual(self.study()['hash'],initial['hash'])

    def test_primary_recovery_reconciles_first_fallback_close(self):
        initial=self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.add('AMD')
        backup_calls=[]
        def backup(symbol,day):
            backup_calls.append((symbol,day))
            return self.backup_frame(day,100,{'2026-12-24':100,day:100})
        with patch.object(app,'optimizer_backup_enabled12',return_value=True), patch.object(app,'backup_price12',side_effect=backup):
            self.assertEqual(app.collect_optimizer12()['provider'],app.OPTIMIZER_BACKUP_SOURCE12)
            self.failed.clear()
            for symbol in app.CIK9:self.history[symbol]={'2026-12-24':100}
            self.history['MU']['2026-12-24']=101
            self.set_clock('2026-12-28T17:00:00')
            state=app.collect_optimizer12()
            self.assertEqual(state['provider'],app.OPTIMIZER_BACKUP_SOURCE12)
            self.assertEqual(state['primary_missing'],['MU'])
            self.assertEqual(state['status'],'observed')
            for symbol in app.CIK9:self.history[symbol]={'2026-12-24':100,'2026-12-28':100}
            del self.history['MU']['2026-12-24']  # Older primary bar can be outside the overlap window.
            self.set_clock('2026-12-29T17:00:00')
            state=app.collect_optimizer12()
            self.assertEqual(state['provider'],app.OPTIMIZER_PRIMARY_SOURCE12)
            self.assertFalse(state['fallback'])
        self.assertEqual(len(backup_calls),20)
        self.assertEqual(len(self.study()['marks']),3)
        self.assertEqual(self.study()['config'],initial['config'])

    def test_consecutive_fallback_cannot_invalidate_an_earlier_observation(self):
        initial=self.register()
        self.failed.add('AMD')
        self.set_clock('2026-12-24T14:00:00')
        def backup_without_overlap(symbol,day):
            return self.backup_frame(day,100,{day:100})
        with patch.object(app,'optimizer_backup_enabled12',return_value=True), \
             patch.object(app,'backup_price12',side_effect=backup_without_overlap):
            self.assertEqual(app.collect_optimizer12()['status'],'observed')
            saved=self.study()['marks']
            self.set_clock('2026-12-28T17:00:00')
            state=app.collect_optimizer12()
        self.assertEqual(state['status'],'retry')
        self.assertCountEqual(state['missing'],app.CIK9)
        self.assertEqual(self.study()['status'],'observing')
        self.assertEqual(self.study()['marks'],saved)
        self.assertEqual(self.study()['hash'],initial['hash'])

    def test_fallback_rejects_one_inconsistent_reference_session(self):
        self.register()
        self.failed.add('AMD')
        self.set_clock('2026-12-24T14:00:00')
        def backup(symbol,day):
            quote=self.backup_frame(day,100,{day:100})
            if symbol=='NVDA':quote['reference_session']='2026-12-24'
            return quote
        with patch.object(app,'optimizer_backup_enabled12',return_value=True), patch.object(app,'backup_price12',side_effect=backup):
            state=app.collect_optimizer12()
        self.assertEqual(state['status'],'retry')
        self.assertEqual(state['missing'],['NVDA'])
        self.assertEqual(self.study()['marks'],[])

    def test_duplicate_ticks_share_one_fallback_batch(self):
        self.register()
        self.set_clock('2026-12-24T14:00:00')
        self.failed.add('AMD')
        started,release=threading.Event(),threading.Event()
        backup_calls=[]
        def backup(symbol,day):
            started.set()
            if not release.wait(timeout=5):raise TimeoutError()
            backup_calls.append(symbol)
            return self.backup_frame(day,100,{day:100})
        with patch.object(app,'optimizer_backup_enabled12',return_value=True), patch.object(app,'backup_price12',side_effect=backup):
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                active=pool.submit(app.collect_optimizer12)
                try:
                    self.assertTrue(started.wait(timeout=2))
                    self.assertEqual(app.collect_optimizer12()['status'],'fetching')
                finally:
                    release.set()
                self.assertEqual(active.result(timeout=5)['status'],'observed')
        self.assertCountEqual(self.calls,app.CIK9)
        self.assertCountEqual(backup_calls,app.CIK9)
        self.assertEqual(len(self.study()['marks']),1)


if __name__=='__main__':
    unittest.main()
