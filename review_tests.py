"""Independent release checks. Run AXIOM_TEST_MODULE=Axiom_125 python3 review_tests.py."""
import importlib,os,tempfile,time,unittest,math
from pathlib import Path
from unittest.mock import patch
a=importlib.import_module(os.getenv('AXIOM_TEST_MODULE','Axiom_125'))
class Review(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.date='2026-12-21'
        for key,value in [('DB9',Path(tmp.name)/'isolated.sqlite'),('now9',lambda:a.dt.datetime.fromisoformat(self.date+'T18:30:00').replace(tzinfo=a.NY))]:
            p=patch.object(a,key,value);p.start();self.addCleanup(p.stop)
    def register(self):
        return a.forward12({'op':'register'})['studies'][0]
    def feed(self,day,history=None):
        return {t:dict(ok=time.time(),data=dict(price=100,day=day,change=0,bars={**(history or {}),day:100},splits={})) for t in a.T9}
    def step(self,study,day,history=None):
        a.advance12(study,self.feed(day,history),time.time(),day)
    def test_entry_restatement(self):
        s=self.register()
        self.step(s,'2026-12-22')
        self.step(s,'2026-12-23',{'2026-12-22':100})
        self.assertEqual(len(s['marks']),2)
        self.step(s,'2026-12-24',{'2026-12-22':75,'2026-12-23':100})
        self.assertEqual(s['status'],'incomplete')
        self.assertEqual(len(s['marks']),2)
    def test_same_session_restatement(self):
        s=self.register()
        day='2026-12-22'
        self.step(s,day)
        f=self.feed(day)
        f['AMD']['data']['price']=f['AMD']['data']['bars'][day]=75
        a.advance12(s,f,time.time(),day)
        self.assertEqual(s['status'],'incomplete')
    def test_bad_bars(self):
        day='2026-12-22'
        s=self.register()
        for val in [0,-1,True,99,math.nan]:
            with self.subTest(price=val):
                f=self.feed(day)
                f['AMD']['data']['bars'][day]=val
                a.advance12(s,f,time.time(),day)
                self.assertFalse(s['marks'])
    def test_calendar_end(self):
        self.date='2028-12-28'
        self.assertIn('error',a.forward12({'op':'register'}))
    def test_full_study(self):
        optimizer=a.forward12({'op':'register','study':'optimizer'})['studies'][0]
        for s in (self.register(),optimizer):
            day=s['config']['start']
            history={}
            for n in range(21):
                self.step(s,day,history)
                history[day]=100
                self.assertEqual(len(s['marks']),n+1)
                self.assertAlmostEqual(s['marks'][-1]['basket'],100000/1.0005)
                self.assertAlmostEqual(s['marks'][-1]['benchmark'],100000/1.0005)
                day=a.next_session9(day)
            self.assertEqual(s['status'],'complete')
    def test_optimizer_study_locks_weights_and_marks_only_future_closes(self):
        regular=self.register()
        plan=a.OPTIMIZER_FORWARD_PLAN12
        reply=a.forward12({'op':'register','study':'optimizer','allocation':{'AMD':1}})
        s=reply['studies'][0]
        self.assertEqual(s['config']['allocation'],plan['allocation'])
        self.assertEqual(s['config']['weight_date'],plan['weight_date'])
        self.assertLess(s['config']['weight_date'],s['config']['start'])
        self.assertIn('error',a.forward12({'op':'register','study':'optimizer'}))
        self.assertEqual(a.forward12({'op':'read'})['studies'][0]['hash'],regular['hash'])
        entry=s['config']['start']
        self.step(s,self.date)
        self.assertFalse(s['marks'])
        first=self.feed(entry)
        del first['SOXX']
        a.advance12(s,first,time.time(),entry)
        self.assertEqual(len(s['marks']),1)
        nxt=a.next_session9(entry)
        quotes=self.feed(nxt,{entry:100})
        quotes['NVDA']['data']['price']=quotes['NVDA']['data']['bars'][nxt]=110
        a.advance12(s,quotes,time.time(),nxt)
        net=100000/1.0005
        self.assertAlmostEqual(s['marks'][-1]['basket'],net*(1+.1*plan['allocation']['NVDA']))
        self.assertAlmostEqual(s['marks'][-1]['benchmark'],net*1.01)
        self.assertEqual(a.hash12(s['config']),s['hash'])

    def test_optimizer_study_ignores_monitor_cache(self):
        s=a.forward12({'op':'register','study':'optimizer'})['studies'][0]
        self.date=s['config']['start']
        with a.db9() as c:
            for symbol, quote in self.feed(self.date).items():
                a.put9(c,'p'+symbol,quote)
        a.monitor9({'ticker':'AMD','op':'read'})
        with a.db9() as c:
            self.assertEqual(a.read9(c,a.FORWARD_STORES12['optimizer'])[0]['marks'],[])
        self.assertEqual(a.forward12({'op':'read','study':'optimizer'})['studies'][0]['marks'],[])

    def test_optimizer_study_rejects_future_training_snapshot(self):
        self.date='2026-11-27'
        self.assertIn('error',a.forward12({'op':'register','study':'optimizer'}))
    def test_ledger_bad_bar(self):
        f=self.feed(self.date,{'2026-12-18':100})
        f['ON']['data']['bars'][self.date]=-100
        with a.db9() as c:
            a.put9(c,'pON',f['ON'])
            a.put9(c,'book',dict(cash=100000,hold={},orders=[dict(ticker='ON',side='buy',date='2026-12-19',amount=1000,status='pending')]))
        b=a.monitor9({'ticker':'ON','op':'read'})['book']
        self.assertEqual(b['cash'],100000)
        self.assertFalse(b['hold'])
    def test_explorer_future(self):
        for day,delay in [('2026-12-22',0),('2026-12-21',5000)]:
            with self.subTest(day=day,delay=delay):
                f=self.feed(day,{'2026-12-18':100})['AMD']
                f['ok']+=delay
                with a.db9() as c:a.put9(c,'pAMD',f)
                self.assertFalse(a.explore12({'ticker':'AMD','op':'read'}).get('price'))
                with patch.object(a,'committee',return_value={}):
                    self.assertNotIn('E',a.explore12({'ticker':'AMD','op':'question','question':'Price?'})['evidence'])
    def test_explorer_newer_same_close(self):
        f=self.feed(self.date,{'2026-12-18':100})['AMD']
        old=dict(a.OFFLINE12['AMD'],checked=f['ok']-3600,price=dict(day=self.date,price=90,change=-.1,bars={'2026-12-18':100,self.date:90},splits={}))
        with a.db9() as c:
            a.put9(c,'pAMD',f)
            a.put9(c,'company12:AMD',old)
        r=a.explore12({'ticker':'AMD','op':'read'})
        self.assertEqual(r['price']['price'],100)
        self.assertEqual(r['price_source'],'Monitor cache')
if __name__=='__main__':unittest.main(verbosity=2)
