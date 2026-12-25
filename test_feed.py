import Axiom_125 as a,json,tempfile,time
from unittest.mock import patch
from pathlib import Path
a.now9=lambda:a.dt.datetime(2026,12,21,19,tzinfo=a.NY)
def data(sym='AMD',days=(18,21),closes=(10,11)):
 return json.dumps(dict(chart=dict(result=[dict(meta=dict(symbol=sym,currency='USD'),timestamp=[a.dt.datetime(2026,12,d,12,tzinfo=a.NY).timestamp() for d in days],indicators=dict(quote=[dict(close=closes)]))]))).encode()
for bad in (b'bad',data('ON'),data(days=(17,18)),TimeoutError()):
 with patch.object(a,'fetch9',side_effect=[bad,data()]) as f:
  assert a.price9('AMD')['price']==11 and f.call_count==2
for invalid,reason in [(data(closes=(10,True)),'Malformed response'),
                       (data(closes=(10,11,12)),'Malformed response'),
                       (data(days=(18,21,21),closes=(10,11,12)),'Conflicting closes for the same session')]:
 try:a.parse_price125(invalid,'AMD','2026-12-21')
 except ValueError as error:assert str(error)==reason
 else:raise AssertionError('Malformed daily prices were accepted')
assert a.parse_price125(data(days=(18,21,21),closes=(10,11,11)),'AMD','2026-12-21')['price']==11
latest_null=data(days=(17,18,21),closes=(9,10,None))
assert a.parse_price125(latest_null,'AMD','2026-12-21')['day']=='2026-12-18'
with patch.object(a,'fetch9',return_value=latest_null):
 try:a.price9('AMD')
 except a.PriceFailure125 as error:assert str(error)=='Latest completed session missing'
 else:raise AssertionError('A missing completed close was accepted')
with tempfile.TemporaryDirectory() as tmp:
 a.DB9=Path(tmp)/'test.db'
 with a.db9() as c:a.put9(c,'pAMD',dict(data=a.parse_price125(data(),'AMD','2026-12-21'),ok=time.time()))
 with patch.object(a,'fetch9',side_effect=TimeoutError('timed out')):
  r=a.monitor9(dict(ticker='AMD',op='refresh'))
  assert '11 of 11' in r['msg'] and 'Timeout' in r['msg'] and r['prices']['AMD']['data']['price']==11
print('Quote fallback and failure diagnostics passed')
