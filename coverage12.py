"""On-demand SEC company research. Missing/ambiguous facts stay missing."""
import datetime as dt
import hashlib
import math
import threading
EXPL_LOCK12=threading.Lock()
TAG12={
 'revenue':('RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet'),
 'operating_income':('OperatingIncomeLoss',),
 'net_income':('NetIncomeLoss','ProfitLoss'),
 'operating_cash_flow':('NetCashProvidedByUsedInOperatingActivities',),
 'capex':('PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets'),
 'assets':('Assets',),
 'cash':('CashAndCashEquivalentsAtCarryingValue',),
 'equity':('StockholdersEquity',),
 'diluted_eps':('EarningsPerShareDiluted',)
}
LABEL12={'revenue':'Revenue','operating_income':'Operating income','net_income':'Net income','operating_cash_flow':'Operating cash flow','capex':'Capital expenditures','assets':'Assets','cash':'Cash and equivalents','equity':'Common + preferred book equity','diluted_eps':'Diluted EPS','operating_margin':'Operating margin','revenue_growth':'Revenue growth','fcf':'Operating cash flow less capex'}
def url12(cik,acc):
    return f'https://www.sec.gov/Archives/edgar/data/{int(cik)}/{acc.replace("-","")}/{acc}-index.htm'
def ratio12(x,y):
    return x/y if y is not None and y>0 and x is not None else None
def annual12(sub,facts,cut):
    """Original annual filings only, fiscal period + accession + unit + duration.
    Later comparisons/amendments never replace the original observed value.
    """
    cik=int(sub['cik'])
    if int(facts['cik'])!=cik:raise ValueError('Issuer mismatch')
    gaap=facts['facts'].get('us-gaap',{})
    r=sub['filings']['recent']
    rows=[];seen=set()
    for i in sorted(range(len(r['form'])),key=lambda i:r['filingDate'][i]):
        form,acc,end,filed=(r[k][i] for k in ('form','accessionNumber','reportDate','filingDate'))
        if form!='10-K' or not re.fullmatch(r'\d{10}-\d{2}-\d{6}',acc) or not end or not filed or not end<=filed<=cut or end in seen:continue
        try:dt.date.fromisoformat(end);dt.date.fromisoformat(filed)
        except ValueError:continue
        seen.add(end)
        row=dict(period=end,filed=filed,accession=acc,url=url12(cik,acc),metrics={})
        for metric,tags in TAG12.items():
            unit='USD/shares' if metric=='diluted_eps' else 'USD'
            # SEC denotes EPS USD/shares. Require exact unit; do not currency convert.
            candidates=[]
            for tag in tags:
                entries=gaap.get(tag,{}).get('units',{}).get(unit,[])
                vals=set()
                for e in entries:
                    if e.get('accn')!=acc or e.get('end')!=end or e.get('filed')!=filed or e.get('form')!='10-K':continue
                    if metric in ('assets','cash','equity'):
                        if e.get('start'):continue
                    else:
                        try:days=(dt.date.fromisoformat(end)-dt.date.fromisoformat(e['start'])).days
                        except (ValueError,KeyError,TypeError):continue
                        if not 335<=days<=395:continue
                    v=e.get('val')
                    if isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v):vals.add(v)
                if len(vals)>1:
                    candidates=[];break
                if vals:candidates.append((tag,next(iter(vals))))
            # Multiple alternative tags with different magnitudes are ambiguous; withhold.
            if candidates and len({x[1] for x in candidates})==1:
                tag,v=candidates[0]
                if metric!='capex' or v>=0:row['metrics'][metric]=dict(value=v,unit=unit,tag=tag)
        rows.append(row)
    return derived12(rows[-6:])
def derived12(rows):
    for i,r in enumerate(rows):
        m=r['metrics']
        def val(k):return m.get(k,{}).get('value')
        def insert(k,v,unit,tag):
            if v is not None and math.isfinite(v):m[k]=dict(value=v,unit=unit,tag=tag)
        insert('operating_margin',ratio12(val('operating_income'),val('revenue')),'ratio','Operating income / revenue')
        if i and 335<=(dt.date.fromisoformat(r['period'])-dt.date.fromisoformat(rows[i-1]['period'])).days<=395:
            prev=rows[i-1]['metrics'].get('revenue',{}).get('value')
            rv=ratio12(val('revenue'),prev)
            insert('revenue_growth',rv-1 if rv is not None else None,'ratio','Revenue / previous original annual revenue − 1')
        if val('operating_cash_flow') is not None and val('capex') is not None:insert('fcf',val('operating_cash_flow')-val('capex'),'USD','Operating cash flow − capital expenditures')
    return rows
def latestfilings12(sub,cut):
    r=sub['filings']['recent'];cik=int(sub['cik']);out=[]
    for i,form in enumerate(r['form']):
        acc=r['accessionNumber'][i];filed=r['filingDate'][i]
        if form not in ('10-K','10-Q','8-K','20-F','40-F','6-K') or filed>cut or not re.fullmatch(r'\d{10}-\d{2}-\d{6}',acc):continue
        out.append(dict(form=form,filed=filed,period=r['reportDate'][i],acc=acc,url=url12(cik,acc),primary=r['primaryDocument'][i]))
    return sorted(out,key=lambda x:x['filed'],reverse=True)[:12]
def lookup12(t,contact):
    with db9() as c:cache=read9(c,'secmap12',{})
    if time.time()-cache.get('at',0)>86400:
        raw=json.loads(fetch9('https://www.sec.gov/files/company_tickers.json',contact))
        mapping={str(v['ticker']).upper():int(v['cik_str']) for v in raw.values()}
        cache={'at':time.time(),'map':mapping}
        with db9() as c:put9(c,'secmap12',cache)
    if t not in cache.get('map',{}):raise ValueError('No exact match in SEC ticker directory')
    return cache['map'][t]
def linked_cache121(t,old):
    """Read-only join of issuer-matched monitor data, with explicit provenance."""
    if not old:return old
    old=dict(old)
    expected=expected9()
    def usable(q,stamp):
        if not isinstance(q,dict) or expected=='Calendar unavailable':return False
        if type(stamp) not in (float,int) or not 0<stamp<=time.time():return False
        try:day=dt.date.fromisoformat(q['day'])
        except (KeyError,ValueError,TypeError):return False
        return (day.isoformat()==q['day'] and q['day']<=expected and session9(day)
                and all(type(q.get(k)) in (int,float) and math.isfinite(q[k]) for k in ('price','change')) and q['price']>0)
    stamp=old.get('price_fetched_at',old.get('checked'))
    if old.get('price') and not usable(old['price'],stamp):
        for k in ('price','price_source','price_fetched_at','price_current_now','price_current_at_fetch'):old.pop(k,None)
        old['status']=old.get('status','')+' Invalid cached quote withheld. Check the clock and refresh.'
    if t in CIK9:
        with db9() as c:
            pc=read9(c,'p'+t,{})
            nc=read9(c,'n'+t,{})
        q=pc.get('data')
        if usable(q,pc.get('ok')) and (not old.get('price') or (q['day'],pc['ok'])>(old['price']['day'],stamp)):
            old.pop('price_current_at_fetch',None)
            old['price']=q
            old['price_source']='Monitor cache'
            old['price_fetched_at']=pc.get('ok')
            old['price_feed_warning']=pc.get('error','')
        n=nc.get('data') or []
        if n and (not old.get('news') or max(x['day'] for x in n)>max(x['day'] for x in old['news'])):
            old['news']=n
            old['news_source']='Monitor cache'
            old['news_fetched_at']=nc.get('ok')
            old['news_feed_warning']=nc.get('error','')
    if old.get('price'):
        old.setdefault('price_source','Company explorer cache')
        old.setdefault('price_fetched_at',old.get('checked'))
        old['price_current_now']=old['price']['day']==expected9()
    if old.get('news'):old.setdefault('news_source','Company explorer cache')
    return old

def explore12(body):
    t=str(body.get('ticker','')).strip().upper();op=body.get('op')
    if not re.fullmatch(r'[A-Z][A-Z0-9.-]{0,11}',t) or op not in ('read','refresh','question'):return {'error':'Enter an exact US SEC ticker (e.g. AMD, MSFT).'}
    key='company12:'+t
    with db9() as c:old=read9(c,key)
    if old and (old.get('ticker')!=t or (t in CIK9 and str(old.get('cik'))!=str(CIK9[t]))):old=None
    if not old and t in OFFLINE12:old=OFFLINE12[t]
    old=linked_cache121(t,old)
    if op=='question':
        if not old:return {'error':'Load company evidence first.'}
        question=str(body.get('question','')).strip()[:300]
        if not question:return {'error':'Enter a research question.'}
        evidence={}
        annual=old.get('annual',[])
        if annual:
            row=annual[-1]
            def metric_packet(keys):
                return t+' · annual period ended '+row['period']+' · filed '+row['filed']+' · '+ '; '.join(LABEL12[k]+' '+str(row['metrics'][k]['value'])+' '+row['metrics'][k]['unit'] for k in keys if k in row['metrics'])
            if any(k in row['metrics'] for k in ('revenue','revenue_growth','operating_income','operating_margin','net_income')):evidence['A']=metric_packet(['revenue','revenue_growth','operating_income','operating_margin','net_income'])
            if any(k in row['metrics'] for k in ('operating_cash_flow','capex','fcf','assets','cash','equity')):evidence['B']=metric_packet(['operating_cash_flow','capex','fcf','assets','cash','equity'])
        doc=next((r for r in old.get('filings',[]) if r.get('excerpt')),None)
        if doc:evidence['C']=t+' · original primary excerpt · '+doc['filed']+' · '+doc['form']+' · '+' / '.join(doc['excerpt'])[:1400]
        elif old.get('filings'):evidence['C']=t+' · filing metadata only · '+' / '.join(r['filed']+' '+r['form'] for r in old['filings'][:4])
        if old.get('news'):evidence['D']=t+' · unverified headline leads only · '+' / '.join(x['day']+' '+x['title'] for x in old['news'][:3])
        if old.get('price'):
            q=old['price'];evidence['E']=t+' · observed at fetch close '+q['day']+' USD '+str(q['price'])+' change '+str(q['change'])+' ratio. '+old.get('price_source','Local cache')+'; '+('matches expected completed session' if old.get('price_current_now') else 'stale or unverified session')+'.'
        if not evidence:return {'error':'No usable evidence for a local draft yet.'}
        # Only the server chooses facts; browser-supplied evidence fields are ignored.
        draft=committee(dict(role='explorer',ticker=t,question=question,evidence=evidence))
        return dict(draft=draft,evidence=evidence,ticker=t)
    if op=='read':return old or {'ticker':t,'annual':[],'filings':[],'status':'No cached company. Enter a contact email, then fetch public SEC data.'}
    email=str(body.get('email','')).strip()
    if not re.fullmatch(r'[A-Za-z0-9_+.%-]{1,80}@[A-Za-z0-9.-]{1,100}\.[A-Za-z]{2,20}',email):return {'error':'SEC checks require a contact email.'}
    if old and 0<=time.time()-old.get('checked',0)<120:return old
    if not EXPL_LOCK12.acquire(False):return {'error':'Another company refresh is running.'}
    if not NET9.acquire(False):
        EXPL_LOCK12.release();return {'error':'Monitor refresh is running; retry shortly.'}
    try:
        cik=CIK9[t] if t in CIK9 else lookup12(t,email)
        sub=json.loads(fetch9(f'https://data.sec.gov/submissions/CIK{cik:010d}.json',email))
        if int(sub['cik'])!=cik or t not in [str(x).upper() for x in sub.get('tickers',[])]:raise ValueError('Ticker-to-issuer verification failed')
        cut=str(now9().date())
        filings=latestfilings12(sub,cut);annual=[];warning=''
        try:
            f=json.loads(fetch9(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json',email))
            annual=annual12(sub,f,cut)
        except (ValueError,KeyError,TypeError,OSError) as e:warning='Annual facts unavailable; no figures fabricated.'
        new=dict(ticker=t,cik=cik,name=sub['name'],status='SEC fetch completed. '+warning,checked=time.time(),cut=cut,annual=annual,filings=filings)
        # Scan the latest primary report and latest event, metadata survives failures.
        selected=[]
        for forms in (('10-K','10-Q','20-F','40-F'),('8-K','6-K')):
            doc=next((x for x in filings if x['form'] in forms),None)
            if doc:selected.append(doc)
        for doc in selected:
            if not re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*\.html?',doc['primary'],re.I):continue
            link=doc['url'].rsplit('/',1)[0]+'/'+doc['primary']
            try:
                raw=fetch9(link,email)
                if len(raw)>=20000000:raise ValueError()
                doc['excerpt']=filingAnalysis105(raw)['excerpts']
                doc['primary_url']=link
            except urllib.error.HTTPError as exc:
                doc['scan_status']='Primary text unavailable (HTTP '+str(exc.code)+'); open original filing.'
            except OSError:
                doc['scan_status']='Primary request unavailable or timed out; open original filing.'
            except (ValueError,TypeError,KeyError):
                doc['scan_status']='Primary text could not be extracted within limits; open original filing.'
        # Do not silently discard original cached annual evidence on a partial fetch.
        if not annual and old and str(old.get('cik'))==str(cik) and old.get('annual'):
            new['annual']=old['annual'];new['status']+=' Showing older cached annual facts, not refreshed.'
        # News and market sources get only the requested ticker, not the SEC contact.
        p=new['price']=None
        try:new['price']=price9(t);new['price_current_at_fetch']=new['price']['day']==expected9()
        except Exception:new['status']+=' Price unavailable.'
        try:new['news']=news9(t)
        except Exception:new['news']=[]
        with db9() as c:put9(c,key,new)
        return linked_cache121(t,new)
    except (ValueError,KeyError,TypeError,OSError) as e:
        reason=str(e) if isinstance(e,ValueError) and not isinstance(e,json.JSONDecodeError) else 'SEC or network response unavailable'
        return dict(old or {'ticker':t,'annual':[],'filings':[]},status='Refresh failed: '+reason[:180]+'. Existing evidence not refreshed.')
    finally:NET9.release();EXPL_LOCK12.release()
