"""No-browser, no-network cross-ticker backend and calendar checks."""
import json, io, tempfile, time, math, re
from pathlib import Path
from unittest.mock import patch
from collections import Counter
from html.parser import HTMLParser
import Axiom_125 as a
bundled = re.search(rb'const bundledCompanies12=(\{[^\n]+\});\n', a.PAGE)
assert bundled and json.loads(bundled.group(1)) == a.OFFLINE12
assert set(a.OFFLINE12) == set(a.CIK9)
tmp=tempfile.TemporaryDirectory();a.DB9=Path(tmp.name)/'db.sqlite'
date=['2026-12-19T19:30:00']
a.now9=lambda:a.dt.datetime.fromisoformat(date[0]).replace(tzinfo=a.NY)
for stamp,day in [('2026-12-19T19:30:00','2026-12-18'),('2026-12-24T13:59:00','2026-12-23'),('2026-12-24T14:00:00','2026-12-24'),('2026-12-25T19:00:00','2026-12-24'),('2026-12-28T08:00:00','2026-12-24'),('2026-12-28T17:00:00','2026-12-28'),('2027-01-01T19:00:00','2026-12-31'),('2027-03-26T19:00:00','2027-03-25'),('2029-01-02T19:00:00','Calendar unavailable')]:
 date[0]=stamp;assert a.expected9()==day,(stamp,a.expected9())
assert a.next_session9('2026-12-24')=='2026-12-28'
date[0]='2026-12-19T19:30:00'
def quote(t,d='2026-12-18'):
 v=100+10*a.T9.index(t)
 return dict(day=d,price=v,change=.05,bars={'2026-12-16':v-3,'2026-12-17':v-2,'2026-12-18':v,d:v},splits={})
with a.db9() as c:
 for t in a.T9:a.put9(c,'p'+t,dict(data=quote(t),ok=time.time()))
 for t,cik in a.CIK9.items():
  acc=f'{cik:010d}-26-000001'
  url=f'https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace("-","")}/test.htm'
  a.put9(c,'f'+t,dict(data=[dict(id=acc,day='2026-12-18',title='8-K · Items 5.02',primary='test.htm',url=url,analysis=dict(topics=['Governance'],excerpts=[t+' unique filing text describes an executive change.'],url=url,eventScan11=True))],ok=time.time()))
  a.put9(c,'n'+t,dict(data=[dict(day='2026-12-18',title=t+' unique news',url='https://example.org')],ok=time.time()))
roles={'business':'A','events':'I','signal':'E','panel':'K'}
calls=[]
def stub(req,timeout):
 ctx=json.loads(json.loads(req.data)['messages'][1]['content']);calls.append(ctx)
 key=next(iter(ctx['evidence']))
 return io.BytesIO(json.dumps({'message':{'content':json.dumps({'text':'Review the dated source before drawing a conclusion.','sources':[key]})}}).encode())
for t in a.CIK9:
 x=a.monitor9({'ticker':t,'op':'read'})
 assert x['paper11']['ticker']==t
 assert x['news']['data'][0]['title']==t+' unique news'
 assert x['events11'][0]['excerpt']==t+' unique filing text describes an executive change.'
 assert x['paper11']['scenarios']['1/5']['budget']==1000
 assert x['paper11']['scenarios']['1/5']['conditionalShock']==200
 for role,key in roles.items():
  with patch('urllib.request.urlopen',side_effect=stub):
   draft=a.committee({'role':role,'ticker':t,'evidence':{key:t+' dated test evidence'},'question':'Test data routing'})
  assert draft['sources']==[key] and calls[-1]['company']==t
 assert len(x['book']['orders'])==0
 # Queue and cancel the paper test in the isolated, temporary database
 q=a.monitor9({'ticker':t,'op':'buy','amount':1000})
 assert q['book']['orders'][-1]['status']=='pending'
 assert q['paper11']['scenarios']['1/5']['budget']==0
 duplicate=a.monitor9({'ticker':t,'op':'buy','amount':1000})
 assert duplicate['msg']=='One pending order per company.'
 a.monitor9({'ticker':t,'op':'cancel','key':q['book']['orders'][-1]['key']})
 print(t,'API source isolation, scenario, 4 fixture model calls, duplicate rejection and cancel PASS')
 # clear cancelled orders for next ticker's zero-order assertion
 with a.db9() as c:a.put9(c,'book',dict(cash=100000,hold={},orders=[]))
# Test one failed market-session fill and one ordinary fill for each ticker.
for t in a.CIK9:
 def book(d):return dict(cash=100000,hold={},orders=[dict(ticker=t,date=d,amount=1000,status='pending',side='buy')])
 b=book('2026-12-24')
 a.settle9(b,{t:dict(data=dict(day='2026-12-29',price=100,bars={'2026-12-24':99,'2026-12-29':100},splits={}))})
 assert b['orders'][0]['status']=='expired' and b['cash']==100000
 b=book('2026-12-19')
 a.settle9(b,{t:dict(data=quote(t,'2026-12-21'))})
 assert b['orders'][0]['status']=='filled' and b['cash']==99000
 assert math.isclose(b['hold'][t]['qty']*quote(t)['price'],1000/1.0005)
class IDs(HTMLParser):
 def __init__(self):super().__init__();self.ids=[]
 def handle_starttag(self,t,attrs):
  d=dict(attrs)
  if 'id' in d:self.ids.append(d['id'])
p=IDs();p.feed(a.PAGE.decode());assert not [k for k,v in Counter(p.ids).items() if v>1]
# Demonstrate known semantic loophole, even though tokens and citations match.
e={'A':'Fiscal year annual change -15.35%.','B':'Operating margin 1.40%.'}
bad='Annual revenue growth was 1.40% and operating margin was -15.35%.'
try:a.parse_role(json.dumps(dict(text=bad,sources=['A','B'])),e,{},'business')
except ValueError:pass
else:raise AssertionError('Swapped metric accepted')
print('Swapped metric regression rejected by numeric prose gate.')
print('PASS: 10 tickers, 40 mocked model calls, 20 fill path checks, 9 calendar examples; no duplicate HTML IDs.')
