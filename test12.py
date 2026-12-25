"""Offline fixtures for arbitrary ticker identity, annual extraction, safety, forward math and UI."""
import os,time, tempfile,json, threading, math, copy
from pathlib import Path
from unittest.mock import patch
from collections import Counter
import Axiom_125 as a
tmp=tempfile.TemporaryDirectory();a.DB9=Path(tmp.name)/'db.sqlite'
stamp=['2026-12-21T13:00:00']
a.now9=lambda:a.dt.datetime.fromisoformat(stamp[0]).replace(tzinfo=a.NY)
assert all(len(a.OFFLINE12[t]['annual'])>=5 for t in a.CIK9)
for t, data in a.OFFLINE12.items():
    m=data['annual'][-1]['metrics'];assert 'revenue' in m and 'operating_margin' in m and 'revenue_growth' in m
    assert math.isclose(m['operating_margin']['value'],m['operating_income']['value']/m['revenue']['value'])
    assert data['annual'][-1]['url'].startswith('https://www.sec.gov/Archives/edgar/data/'+str(a.CIK9[t])+'/')
# Explicit sample test issuer, no real-company numbers claimed.
cik=999999
accs=['0000999999-25-000001','0000999999-26-000002','0000999999-26-000003']
sub={'cik':cik,'name':'Fixture Corporation','tickers':['TEST'],'filings':{'recent':{'form':['10-K/A','10-K','10-K'],'accessionNumber':accs[::-1],'reportDate':['2025-12-31','2025-12-31','2024-12-31'],'filingDate':['2026-04-01','2026-02-01','2025-02-01'],'primaryDocument':['test.htm']*3}}}
def entries(v1,v2):
 return [dict(accn=accs[0],filed='2025-02-01',form='10-K',start='2024-01-01',end='2024-12-31',val=v1),dict(accn=accs[1],filed='2026-02-01',form='10-K',start='2025-01-01',end='2025-12-31',val=v2),
         dict(accn=accs[2],filed='2026-04-01',form='10-K/A',start='2025-01-01',end='2025-12-31',val=999999),
         dict(accn=accs[1],filed='2026-02-01',form='10-K',start='2025-10-01',end='2025-12-31',val=555)]
f={'cik':cik,'facts':{'us-gaap':{tag:{'units':{unit:entries(v1,v2)}} for tag,unit,v1,v2 in [('Revenues','USD',100,120),('OperatingIncomeLoss','USD',10,24),('NetCashProvidedByUsedInOperatingActivities','USD',30,40),('PaymentsToAcquirePropertyPlantAndEquipment','USD',5,8),('EarningsPerShareDiluted','USD/shares',1,2)]}}}
rows=a.annual12(sub,f,'2026-12-21')
assert len(rows)==2 and rows[-1]['metrics']['revenue']['value']==120
assert abs(rows[-1]['metrics']['revenue_growth']['value']-.2)<1e-12
assert rows[-1]['metrics']['operating_margin']['value']==.2
assert rows[-1]['metrics']['fcf']['value']==32
assert rows[-1]['metrics']['diluted_eps']['value']==2
assert len(a.annual12(sub,f,'2025-12-31'))==1
amb=copy.deepcopy(f);amb['facts']['us-gaap']['RevenueFromContractWithCustomerExcludingAssessedTax']={'units':{'USD':entries(200,400)}}
assert 'revenue' not in a.annual12(sub,amb,'2026-12-21')[-1]['metrics']
wrong=copy.deepcopy(f);wrong['cik']=1
try:a.annual12(sub,wrong,'2026-12-21')
except ValueError:pass
else:raise AssertionError('Cross-issuer facts accepted')
for s in ['Revenue growth was 1.40% and margin was -15.35%.','Revenue grew twenty percent.','A loss of ２０ percent.','The company has a Ⅳ rating.','Three hundred dollars in cash.']:
 assert not a.qualitative12(s),s
assert a.qualitative12('Review the dated filing before interpreting profitability.')
# Artificial SEC response path checks dynamic stock without actual outside network or user credentials.
requested=[]
def fetch(url,email=''):
 requested.append((url,email))
 if url.endswith('company_tickers.json'):return json.dumps({'0':{'ticker':'TEST','cik_str':cik}}).encode()
 if '/submissions/' in url:return json.dumps(sub).encode()
 if '/companyfacts/' in url:return json.dumps(f).encode()
 if url.endswith('test.htm'):return b'<p>Fixture company operating income and revenue are discussed in this original report excerpt for validation only.</p>'
 raise AssertionError(url)
def quote(t):
 return dict(day='2026-12-18',price=100,change=.01,bars={'2026-12-17':99,'2026-12-18':100},splits={})
a.price9=quote;a.news9=lambda t:[dict(day='2026-12-18',title=t+' fixture news',url='https://example.com')]
with patch.object(a,'fetch9',side_effect=fetch):
 x=a.explore12({'ticker':'TEST','op':'refresh','email':'fixture@example.com'})
 assert x['cik']==cik and x['annual'][-1]['metrics']['fcf']['value']==32
 assert x['filings'][0]['excerpt'];assert x['news'][0]['title']=='TEST fixture news'
 assert all('sec.gov/' in u and c=='fixture@example.com' for u,c in requested)
 assert 'fixture@example.com' not in json.dumps(x)
 assert a.explore12({'ticker':'NOPE','op':'refresh','email':'fixture@example.com'})['status'].startswith('Refresh failed')
 assert a.explore12({'ticker':'../../','op':'refresh','email':'fixture@example.com'})['error']
 assert a.explore12({'ticker':'TEST','op':'read'})['cik']==cik
# Verify forward sessions: cannot start today, idempotence, unchanged rules, mark only fresh aligned futures.
x=a.forward12({'op':'register'})['studies'][0]
assert x['config']['start']=='2026-12-22' and not x['marks'] and x['status']=='waiting'
assert a.forward12({'op':'register'})['error']
def prices(day,prior=None,v=100):
 return {t:dict(ok=time.time(),data=dict(day=day,price=v,bars={day:v,**({prior:100} if prior else {})},splits={})) for t in a.T9}
base=copy.deepcopy(x)
a.advance12(x,prices('2026-12-21'),time.time(),'2026-12-21');assert not x['marks']
a.advance12(x,prices('2026-12-22'),time.time(),'2026-12-22')
assert len(x['marks'])==1 and x['status']=='observing' and math.isclose(x['marks'][0]['basket'],100000/1.0005)
a.advance12(x,prices('2026-12-22'),time.time(),'2026-12-22');assert len(x['marks'])==1
p=prices('2026-12-23','2026-12-22',110);p['SOXX']['data']['price']=105;p['SOXX']['data']['bars']['2026-12-23']=105
a.advance12(x,p,time.time(),'2026-12-23')
assert len(x['marks'])==2 and math.isclose(x['marks'][1]['basket']/(100000/1.0005),1.1)
assert math.isclose(x['marks'][1]['benchmark']/(100000/1.0005),1.05)
b=copy.deepcopy(base);a.advance12(b,prices('2026-12-23'),time.time(),'2026-12-23');assert b['status']=='incomplete' and not b['marks']
b=copy.deepcopy(base);p=prices('2026-12-22');p['AMD']['ok']=0;a.advance12(b,p,time.time(),'2026-12-22');assert not b['marks']
b=copy.deepcopy(x);p=prices('2026-12-24','2026-12-23',100);p['AMD']['data']['splits']={'2026-12-24':2};a.advance12(b,p,time.time(),'2026-12-24');assert b['status']=='incomplete' and 'Split' in b['reason']
b=copy.deepcopy(x);b['config']['seed']=123
try:a.advance12(b,prices('2026-12-24'),time.time(),'2026-12-24')
except ValueError:pass
else:raise AssertionError('Modified spec accepted')
print('PASS 10 offline issuers; dynamic fixture, CIK + unit + accession + date, ambiguous tag rejection, numeric prose, prospective registration + missing/split/duplicate/stale/future marks')
# Test question uses only matching issuer's server-canonical evidence.
with patch.object(a,'committee',return_value=dict(text='Review dated profitability.',sources=['A'],model='fixture')) as model:
    q=a.explore12({'ticker':'TEST','op':'question','question':'What happened?', 'evidence':{'A':'untrusted browser supplied data'}})
    assert q['draft']['sources']==['A'] and 'Revenue 120 USD' in q['evidence']['A']
    assert 'untrusted browser supplied' not in str(model.call_args)
# Browser uses fixtures, not live SEC or live Ollama; no real account state.
if '--api-only' in __import__('sys').argv:raise SystemExit(0)
from playwright.sync_api import sync_playwright
with a.db9() as c:
 for t in a.T9:a.put9(c,'p'+t,dict(data=quote(t),ok=time.time(),attempt=time.time()))
server=a.ThreadingHTTPServer(('127.0.0.1',0),a.Handler);a.HOST='127.0.0.1:'+str(server.server_port)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('TEST_BROWSER') or None,args=['--no-sandbox','--disable-gpu'])
 page=b.new_page(viewport=dict(width=1440,height=1000));page.set_default_timeout(25000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def nav(label):
  button=page.locator('#workspace-nav').get_by_role('button',name=label,exact=True)
  if not button.is_visible():page.click('#workspace-advanced-toggle')
  button.click()
 page.goto('http://'+a.HOST);page.wait_for_function("document.querySelector('#status10').textContent.includes('10 of 10')")
 nav('Company explorer')
 page.wait_for_function("document.querySelector('#company12').textContent.includes('AMD')")
 for t in a.CIK9:
  page.locator('#quick12').get_by_role('button',name=t,exact=True).click()
  page.wait_for_function("t=>document.querySelector('#company12').textContent.startsWith(t+' ·')",arg=t)
  assert 'Revenue' in page.inner_text('#annual12')
  assert page.locator('#results12').is_visible()
  assert 'Original filing' in page.inner_text('#annual12')
 page.fill('#symbol12','TEST');page.click('#load12')
 page.wait_for_function("document.querySelector('#company12').textContent.includes('Fixture Corporation')")
 assert 'Fixture Corporation' in page.inner_text('#company12')
 nav('Validation')
 page.click('#walk12')
 page.wait_for_function("document.querySelector('#walknote12').textContent.includes('Chained fresh-account returns')")
 print(page.inner_text('#walkout12'));print(page.inner_text('#walknote12'))
 page.wait_for_function("document.querySelector('#forwardstate12').textContent.includes('WAITING')")
 assert '2026-12-22' in page.inner_text('#forwardstate12')
 nav('Research desk')
 assert page.locator('#team10').is_visible() and not page.locator('#validation12').is_visible()
 assert not errors,errors
 print('PASS browser: all ten explorer tickers, arbitrary cached fixture, annual walk-forward, forward read, return to desk; no uncaught JS errors')
 b.close()
server.shutdown()
