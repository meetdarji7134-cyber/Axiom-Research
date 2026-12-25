"""Local market monitor. A separate database preserves the historical experiments."""
import datetime as dt,sqlite3,time,math,concurrent.futures,contextlib,ssl
from zoneinfo import ZoneInfo
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit
NY=ZoneInfo('America/New_York')
CIK9=dict(AMD=2488,NVDA=1045810,INTC=50863,MU=723125,ON=1097864,TXN=97476,QCOM=804328,ADI=6281,AMAT=6951,LRCX=707549)
T9=list(CIK9)+['SOXX']
ledger_dir = '.axiom-fixture' if DATA_FIXTURE12 else '.axiom'
DB9=Path(os.getenv('AXIOM_DB',str(Path.home()/ledger_dir/'monitor.sqlite')))
NET9=threading.Lock()
def now9():return dt.datetime.now(NY)
# Published NYSE regular-session schedule 2026–2028. Nasdaq regular sessions
# use the same holiday dates. Early closes retain a conservative one-hour data lag.
# https://www.nyse.com/trade/hours-calendars
# Emergency closures and holidays beyond this published window require a refresh.
HOLIDAYS9=set("""
2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25
2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24
2028-01-17 2028-02-21 2028-04-14 2028-05-29 2028-06-19 2028-07-04 2028-09-04 2028-11-23 2028-12-25
""".split())
EARLY9=set("2026-11-27 2026-12-24 2027-11-26 2028-07-03 2028-11-24".split())
def session9(d):
    if d==dt.date(2025,12,31):return True
    if not 2026<=d.year<=2028:return False
    return d.weekday()<5 and str(d) not in HOLIDAYS9
def expected9():
    n=now9()
    if not 2026<=n.year<=2028:return 'Calendar unavailable'
    d=n.date()
    if n.hour<(14 if str(d) in EARLY9 else 17):d-=dt.timedelta(days=1)
    while not session9(d):d-=dt.timedelta(days=1)
    return str(d)
def next_session9(s):
    d=dt.date.fromisoformat(s)+dt.timedelta(days=1)
    while d.year<=2028:
        if session9(d):return str(d)
        d+=dt.timedelta(days=1)
    return None
@contextlib.contextmanager
def db9():
    DB9.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    with contextlib.closing(sqlite3.connect(DB9,timeout=10)) as c:
        with c:
            c.execute('create table if not exists store (key text primary key, val text)')
            c.execute('begin immediate')
            yield c
def read9(c,k,default=None):
    r=c.execute('select val from store where key=?',(k,)).fetchone()
    return json.loads(r[0]) if r else default
def put9(c,k,v):c.execute('insert or replace into store values(?,?)',(k,json.dumps(v,allow_nan=False)))
def fetch9(url,contact=''):
    if contact and not re.fullmatch(r'https://(?:data\.sec\.gov/(?:submissions|api/xbrl/companyfacts)/CIK[0-9]{10}\.json|www\.sec\.gov/files/company_tickers\.json|www\.sec\.gov/Archives/edgar/data/[0-9]+/[0-9]{18}/[a-zA-Z0-9_][a-zA-Z0-9_.-]*\.html?)',url,re.I):
        raise ValueError('Unexpected SEC endpoint')
    ua='Axiom personal research '+contact if contact else 'Mozilla/5.0 Axiom personal study'
    req=urllib.request.Request(url,headers={'User-Agent':ua,'Accept':'*/*'})
    ctx=ssl.create_default_context()
    if Path('/etc/ssl/cert.pem').exists():ctx.load_verify_locations('/etc/ssl/cert.pem')
    if contact:
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self,*args):return None
        response=urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=ctx)).open(req,timeout=12)
    else:response=urllib.request.urlopen(req,timeout=10,context=ctx)
    with response as f:
        if contact and f.geturl()!=url:raise ValueError()
        return f.read(20000000 if contact else 5000000)
def price9(t):
    expected=expected9()
    if expected=='Calendar unavailable':raise ValueError('Calendar unavailable')
    url='https://query1.finance.yahoo.com/v8/finance/chart/'+t+'?range=1mo&interval=1d&events=splits'
    errors=[]
    for source in (url,url.replace('query1','query2').replace('range=1mo','range=3mo')):
        try:
            data=parse_price125(fetch9(source),t,expected)
            if data['day']!=expected:raise ValueError('Latest completed session missing')
            if not valid_quote123(data):raise ValueError('Inconsistent closing prices')
            return data
        except urllib.error.HTTPError as e:
            errors.append('HTTP '+str(e.code))
            e.close()
            if e.code in (401,403,429):break
        except (KeyError,IndexError,TypeError,ArithmeticError,json.JSONDecodeError):errors.append('Malformed response')
        except ValueError as e:errors.append(str(e) if str(e) in ('Latest completed session missing','Inconsistent closing prices','Missing preceding regular session','Issuer or currency mismatch','Insufficient history','Malformed response','Conflicting closes for the same session') else 'Invalid data')
        except OSError as e:errors.append('Timeout' if 'timed out' in str(e).lower() else 'TLS failure' if 'CERTIFICATE' in str(e) else 'Network failure')
    raise PriceFailure125(' / '.join(dict.fromkeys(errors)))
class PriceFailure125(ValueError):pass
def yahoo_chart125(raw,t):
    r=json.loads(raw)['chart']['result'][0]
    if r['meta']['symbol']!=t or r['meta']['currency']!='USD':raise ValueError('Issuer or currency mismatch')
    return r
def yahoo_bars125(r,expected):
    stamps=r['timestamp'];closes=r['indicators']['quote'][0]['close']
    if not isinstance(stamps,list) or not isinstance(closes,list) or len(stamps)!=len(closes):
        raise ValueError('Malformed response')
    bars={}
    for ts,p in zip(stamps,closes):
        if p is None:continue
        if type(p) not in (int,float) or not positive123(ts):raise ValueError('Malformed response')
        if not positive123(p):continue
        day=str(dt.datetime.fromtimestamp(ts,NY).date())
        if day>expected or (day>='2026-01-01' and not session9(dt.date.fromisoformat(day))):continue
        if day in bars and bars[day]!=p:raise ValueError('Conflicting closes for the same session')
        bars[day]=p
    return {day:round(price,6) for day,price in bars.items()}
def yahoo_action_dates125(r,kind):
    events=r.get('events',{})
    if not isinstance(events,dict):raise ValueError('Malformed corporate action')
    actions=events.get(kind,{})
    if not isinstance(actions,dict):raise ValueError('Malformed corporate action')
    result={}
    for value in actions.values():
        stamp=value['date']
        if not positive123(stamp):raise ValueError('Malformed corporate action')
        day=str(dt.datetime.fromtimestamp(stamp,NY).date())
        if day in result and result[day]!=value:raise ValueError('Conflicting corporate actions for the same session')
        result[day]=value
    return result
def yahoo_splits125(r):
    splits={}
    for day,value in yahoo_action_dates125(r,'splits').items():
        if not positive123(value['numerator']) or not positive123(value['denominator']):raise ValueError('Malformed corporate action')
        ratio=value['numerator']/value['denominator']
        if not positive123(ratio):raise ValueError('Malformed corporate action')
        splits[day]=ratio
    return splits
def parse_price125(raw,t,expected):
    r=yahoo_chart125(raw,t)
    bars=yahoo_bars125(r,expected)
    ds=sorted(bars)
    if len(ds)<2:raise ValueError('Insufficient history')
    if ds[-2]>='2025-12-31' and next_session9(ds[-2])!=ds[-1]:raise ValueError('Missing preceding regular session')
    splits=yahoo_splits125(r)
    return dict(day=ds[-1],price=bars[ds[-1]],change=bars[ds[-1]]/bars[ds[-2]]-1,bars=bars,splits=splits)
def news9(t):
    blob=fetch9('https://feeds.finance.yahoo.com/rss/2.0/headline?s='+t+'&region=US&lang=en-US')
    if b'<!ENTITY' in blob:raise ValueError()
    rows=[];seen=set()
    for x in ET.fromstring(blob).findall('./channel/item'):
        try:
            u=x.findtext('link','').strip();title=x.findtext('title','').strip()[:230]
            day=parsedate_to_datetime(x.findtext('pubDate')).astimezone(NY).date()
            if day<=now9().date() and urlsplit(u).scheme=='https' and title and title not in seen:
                rows.append(dict(day=str(day),title=title,url=u));seen.add(title)
        except (ValueError,TypeError,AttributeError):pass
    if not rows:raise ValueError()
    return sorted(rows,key=lambda x:x['day'],reverse=True)[:5]
def sec9(t,email):
    cik=CIK9[t]
    r=json.loads(fetch9(f'https://data.sec.gov/submissions/CIK{cik:010d}.json',email))
    if int(r['cik'])!=cik:raise ValueError()
    a=r['filings']['recent'];out=[]
    for i,form in enumerate(a['form']):
        acc=a['accessionNumber'][i];day=a['filingDate'][i]
        if form.split('/')[0] not in ('8-K','10-K','10-Q') or not re.fullmatch(r'\d{10}-\d{2}-\d{6}',acc) or day>str(now9().date()):continue
        items=a['items'][i]
        out.append(dict(primary=a['primaryDocument'][i],day=day,title=form+(' · Items '+items if items else ''),id=acc,url=f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-','')}/{acc}-index.htm"))
        if len(out)>=10:break
    if not out:raise ValueError()
    return out
def refresh9(t,contact):
    if contact and not re.fullmatch(r'[A-Za-z0-9_+.%-]{1,80}@[A-Za-z0-9.-]{1,100}\.[A-Za-z]{2,20}',contact):return 'Check your SEC contact email.'
    if not NET9.acquire(False):return 'Another refresh is running.'
    try:
        tasks=[('p'+s,price9,(s,)) for s in T9]+[('n'+t,news9,(t,))]
        if contact:tasks.append(('f'+t,sec9,(t,contact)))
        def work(task):
            key,fn,args=task
            with db9() as c:old=read9(c,key,{})
            if 0<=time.time()-old.get('attempt',0)<120:return
            new={**old,'attempt':time.time()}
            try:
                data=fn(*args)
                last=old.get('data')
                if key[0]=='p' and last and last['day']<=expected9() and last['day']>data['day']:raise ValueError()
                if key[0]=='f':
                    data=scan105(t,data,last,contact)
                    prev={v['id'] for v in last or []}
                    new['new']=[v['id'] for v in data if prev and v['id'] not in prev] if data!=last else old.get('new',[])
                new.update(data=data,ok=time.time(),error='')
            except PriceFailure125 as exc:
                new['error']=str(exc)
            except Exception as exc:
                new['error']='HTTP '+str(exc.code) if isinstance(exc,urllib.error.HTTPError) else ('TLS certificate error' if 'CERTIFICATE' in str(exc) else 'Feed unavailable')
            with db9() as c:put9(c,key,new)
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:list(ex.map(work,tasks))
        with db9() as c:quotes=[read9(c,'p'+sym,{}) for sym in T9]
        errors=list(dict.fromkeys(x['error'] for x in quotes if x.get('error')))
        if errors:
            failed=sum(bool(x.get('error')) for x in quotes)
            return f'{failed} of {len(T9)} quote feeds failed including benchmark in count. '+', '.join(errors)[:170]+'. Cached values may be stale. Retry after two minutes.'
        return ('Calendar unavailable. Update the published market calendar before paper trading.' if expected9()=='Calendar unavailable' else 'Feed check complete. Requests within two minutes reuse the cache.')
    finally:NET9.release()
def positive123(x):
    return type(x) in (int,float) and 0<x<1e100 and math.isfinite(x)
def valid_quote123(q):
    if not isinstance(q,dict) or not positive123(q.get('price')):return False
    day=q.get('day')
    bars=q.get('bars')
    splits=q.get('splits',{})
    if not isinstance(day,str) or not isinstance(bars,dict) or not isinstance(splits,dict):return False
    if q['price']!=bars.get(day) or not all(positive123(v) and isinstance(d,str) and d<=day for d,v in bars.items()):return False
    if not all(positive123(v) and isinstance(d,str) for d,v in splits.items()):return False
    try:
        return all(dt.date.fromisoformat(d).isoformat()==d for d in [*bars,*splits])
    except ValueError:return False
def settle9(book,prices):
    for t,h in book['hold'].items():
        p=prices.get(t,{}).get('data')
        if prices.get(t,{}).get('error') or not valid_quote123(p) or h['day']>=p['day'] or h.get('blocked'):continue
        if h['day']<min(p['bars']):
            h['blocked']=True;continue
        for day,factor in p.get('splits',{}).items():
            if h['day']<day<=p['day']:h['qty']*=factor
        h['day']=p['day']
    for order in book['orders']:
        if order['status']!='pending':continue
        t=order['ticker'];entry=prices.get(t,{})
        p=entry.get('data')
        if not valid_quote123(p) or entry.get('error'):continue
        if p['day']<=order['date']:continue
        ds=sorted(d for d in p['bars'] if d>order['date'])
        scheduled=next_session9(order['date'])
        if not ds or ds[0]!=scheduled or min(p['bars'])>order['date'] or any(ds[0]<d<=p['day'] for d in p.get('splits',{})):
            order['status']='expired';continue
        price=p['bars'][ds[0]]
        h=book['hold'].get(t,dict(qty=0,cost=0,day=p['day']))
        if h.get('blocked'):order['status']='blocked';continue
        if order['side']=='buy':
            amt=order['amount'];qty=amt/(1.0005*price)
            book['cash']-=amt;h['qty']+=qty;h['cost']+=amt
            book['hold'][t]=h
        else:
            qty=h['qty'];amt=qty*price*.9995
            book['cash']+=amt;del book['hold'][t]
        order.update(status='filled',fill=ds[0],price=price,qty=qty,amount=amt,fee=price*qty*.0005)
def monitor9(body):
    t=body.get('ticker');op=body.get('op')
    if t not in CIK9 or op not in ('read','refresh','buy','sell','cancel'):raise ValueError()
    msg=refresh9(t,body.get('email','').strip()) if op=='refresh' else ''
    with db9() as c:
        prices={s:read9(c,'p'+s,{}) for s in T9}
        b=read9(c,'book',dict(cash=100000,hold={},orders=[]))
        # Reject observations from a later clock or session before any ledger mutation.
        expected=expected9()
        for key,entry in prices.items():
            quote=entry.get('data') or {}
            if 'data' in entry and not valid_quote123(quote):
                prices[key]={'error':'Invalid market bars. Refresh prices.'}
            elif quote and (entry.get('ok',0)>time.time() or expected=='Calendar unavailable' or quote.get('day','')>expected):
                prices[key]={'error':'Check clock and refresh prices.'}
        settle9(b,prices)
        pending={x['ticker']:x for x in b['orders'] if x['status']=='pending'}
        available=b['cash']-sum(x['amount'] for x in pending.values())
        q=prices[t];d=q.get('data',{})
        if op=='cancel':
            if t in pending and pending[t]['key']==body.get('key'):
                pending[t]['status']='cancelled';msg='Order cancelled.'
            else:msg='Order is no longer pending.'
        if op in ('buy','sell'):
            if op=='buy' and type(body.get('amount')) not in (float,int,str):raise ValueError('Invalid budget')
            amount=round(float(body.get('amount',0)),2) if op=='buy' else 0
            if not math.isfinite(amount):raise ValueError('Invalid budget')
            if t in pending:msg='One pending order per company.'
            elif not next_session9(str(now9().date())):msg='No next session in market calendar.'
            elif q.get('error') or d.get('day')!=expected9() or not 0<=time.time()-q.get('ok',0)<=3600:msg='Refresh required. Only current completed closes qualify.'
            elif b['hold'].get(t,{}).get('blocked'):msg='Check split history before trading.'
            elif op=='buy' and not 1<=amount<=available:msg='Enter at least $1 within unreserved cash.'
            elif op=='sell' and t not in b['hold']:msg='No open position.'
            else:
                b['orders'].append(dict(ticker=t,side=op,amount=amount,status='pending',date=str(now9().date()),key=os.urandom(8).hex()))
                msg='Paper order queued for the next scheduled regular-session close after today in New York.'
        put9(c,'book',b)
        # Mark only observed sessions with aligned prices. Leave the existing book schema intact.
        marks=read9(c,'marks10',{})
        day=expected9()
        def fresh(s):
            x=prices[s]
            return not x.get('error') and x.get('data',{}).get('day')==day and 0<=time.time()-x.get('ok',0)<=3600
        if fresh('SOXX') and all(fresh(s) and not h.get('blocked') for s,h in b['hold'].items()):
            nav=b['cash']+sum(h['qty']*prices[s]['data']['price'] for s,h in b['hold'].items())
            marks[day]=[nav,prices['SOXX']['data']['price']]
            put9(c,'marks10',marks)
        advance_saved_studies12(c,prices,time.time(),day)
        filings=read9(c,'f'+t,{})
        return dict(nextSession=next_session9(str(now9().date())),events11=events11(c,t,filings.get('data') or []),paper11=paper11(t,b,prices,expected9(),time.time()),marks=marks,prices=prices,book=b,news=read9(c,'n'+t,{}),filings=filings,expected=expected9(),today=str(now9().date()),msg=msg)
