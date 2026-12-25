"""Offline tests of the secondary quote path and its price-date anchors."""
import datetime as dt
import json
import unittest
import urllib.error
from unittest.mock import patch

import Axiom_125 as app


class OptimizerBackup(unittest.TestCase):
    def setUp(self):
        self.due='2026-12-24'
        self.reference='2026-12-28'
        self.previous='2026-12-23'
        self.now=self.stamp(self.reference,10,30)
        clock=patch.object(app,'now9',lambda:self.now)
        clock.start()
        self.addCleanup(clock.stop)

    @staticmethod
    def stamp(day,hour,minute=0):
        return dt.datetime.combine(dt.date.fromisoformat(day),dt.time(hour,minute),app.NY)

    @staticmethod
    def encode(frame):
        return json.dumps({'chart':{'result':[frame]}}).encode()

    def quotation(self,symbol):
        return {'meta':{'symbol':symbol,'currency':'USD','exchangeTimezoneName':'America/New_York',
                         'regularMarketTime':self.stamp(self.reference,10,10).timestamp(),
                         'previousClose':100,'chartPreviousClose':100,'regularMarketPrice':130,
                         'currentTradingPeriod':{'regular':{
                             'start':self.stamp(self.reference,9,30).timestamp(),
                             'end':self.stamp(self.reference,13 if self.reference in app.EARLY9 else 16).timestamp(),
                         }}}}

    def history(self,symbol,closed=None):
        return {'meta':{'symbol':symbol,'currency':'USD'},
                'timestamp':[self.stamp(d,9,30).timestamp() for d in (self.previous,self.due,self.reference)],
                'indicators':{'quote':[{'close':[90,closed,130]}]}}

    def price(self,symbol,quote=None,history=None):
        fixtures=[self.encode(quote or self.quotation(symbol)), self.encode(history or self.history(symbol))]
        with patch.object(app,'fetch9',side_effect=fixtures):
            return app.backup_price12(symbol,self.due)

    def test_all_ten_recover_the_due_close_and_ignore_the_next_intraday_trade(self):
        for symbol in app.CIK9:
            with self.subTest(symbol=symbol):
                value=self.price(symbol)
                self.assertEqual(value['day'],self.due)
                self.assertEqual(value['reference_session'],self.reference)
                self.assertEqual(value['bars'],{self.previous:90,self.due:100})
                self.assertEqual(value['price'],100)
                self.assertTrue(app.valid_quote123(value))

    def test_early_close_reference_and_holiday_jump(self):
        self.assertEqual(app.next_session9(self.due),self.reference)
        self.due,self.reference,self.previous='2026-12-23','2026-12-24','2026-12-22'
        self.now=self.stamp(self.reference,10,30)
        self.assertEqual(self.price('AMD')['day'],self.due)
        quote=self.quotation('AMD')
        quote['meta']['currentTradingPeriod']['regular']['end']=self.stamp(self.reference,16).timestamp()
        with self.assertRaisesRegex(app.PriceFailure125,'next regular session'):
            self.price('AMD',quote)

    def test_unavailable_before_the_next_open_or_after_rollover(self):
        for clock in (self.stamp(self.due,16),self.stamp(self.reference,9,29),self.stamp(self.reference,17)):
            with self.subTest(clock=clock), patch.object(app,'fetch9') as fetch:
                self.now=clock
                with self.assertRaisesRegex(app.PriceFailure125,'waits for the next regular session'):
                    app.backup_price12('AMD',self.due)
                fetch.assert_not_called()

    def test_stale_future_mismatched_or_unconfirmed_reference_is_rejected(self):
        cases=[('symbol','NVDA'),('currency','CAD'),('exchangeTimezoneName','UTC'),
               ('regularMarketTime',self.stamp(self.due,13).timestamp()),
               ('regularMarketTime',self.stamp(self.reference,10,40).timestamp()),
               ('previousClose',True),('chartPreviousClose',101)]
        for field,value in cases:
            with self.subTest(field=field,value=value):
                quote=self.quotation('AMD')
                quote['meta'][field]=value
                with self.assertRaises(app.PriceFailure125):self.price('AMD',quote)

    def test_next_day_split_and_dividend_make_the_backup_ineligible(self):
        for kind,details in [('splits',{'numerator':2,'denominator':1}),('dividends',{'amount':.05})]:
            for location in ('quote','history'):
                with self.subTest(kind=kind,location=location):
                    quote,history=self.quotation('AMD'),self.history('AMD')
                    frame=quote if location=='quote' else history
                    frame['events']={kind:{'event':dict(details,date=self.stamp(self.reference,9,30).timestamp())}}
                    with self.assertRaisesRegex(app.PriceFailure125,'next-session corporate action'):
                        self.price('AMD',quote,history)

    def test_incompatible_daily_history_is_not_used(self):
        with self.assertRaisesRegex(app.PriceFailure125,'Published daily close disagrees'):
            self.price('AMD',history=self.history('AMD',closed=101))
        history=self.history('AMD')
        history['timestamp'][0]=self.stamp('2026-12-22',9,30).timestamp()
        with self.assertRaisesRegex(app.PriceFailure125,'lacks the preceding'):
            self.price('AMD',history=history)

    def test_denied_provider_response_does_not_use_another_request(self):
        blocked=urllib.error.HTTPError('https://query1.finance.yahoo.com',429,'Too many requests',None,None)
        with patch.object(app,'fetch9',side_effect=blocked) as fetch:
            with self.assertRaisesRegex(app.PriceFailure125,'HTTP 429'):
                app.backup_price12('AMD',self.due)
            fetch.assert_called_once()


if __name__=='__main__':
    unittest.main()
