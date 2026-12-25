"""Private research build. Explicit refresh only. No downloads at app startup."""
import datetime as dt,xml.etree.ElementTree as ET,json,os,time,urllib.request,sys
from pathlib import Path
root=Path(os.getenv('AXIOM_CACHE','cache'))
root.mkdir(exist_ok=True)
ciks=dict(AMD=2488,NVDA=1045810,INTC=50863,MU=723125,ON=1097864,TXN=97476,QCOM=804328,ADI=6281,AMAT=6951,LRCX=707549)
names=list(ciks)+['SPY','SOXX']
if '--refresh' in sys.argv:
    contact=os.environ['SEC_CONTACT']
    if '@' not in contact:raise ValueError('Use your contact email')
    def get(url,name):
        ua='Axiom personal research '+contact if 'data.sec.gov/' in url else 'Mozilla/5.0 Axiom personal study'
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':ua}),timeout=60) as r:
            blob=r.read()
        if name.endswith('csv'): ET.fromstring(blob)
        else:json.loads(blob)
        (root/name).write_bytes(blob)
        print(name);time.sleep(1)
    for t,c in ciks.items():get(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{c:010d}.json',t+'.json')
    for t in names:get(f'https://query1.finance.yahoo.com/v8/finance/chart/{t}?range=10y&interval=1d',t+'.px')
    for y in range(2019,2027):get(f'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value={y}',str(y)+'.csv')
def annual(t):
    d=json.loads((root/(t+'.json')).read_text())
    if int(d['cik'])!=ciks[t]:raise ValueError(t)
    tags=dict(eps='EarningsPerShareDiluted IncomeLossFromContinuingOperationsPerDilutedShare',assets='Assets',cf='NetCashProvidedByUsedInOperatingActivities NetCashProvidedByUsedInOperatingActivitiesContinuingOperations',op='OperatingIncomeLoss',net='NetIncomeLoss')
    rows={}
    for k,options in tags.items():
        for tag in options.split():
            for x in d['facts']['us-gaap'].get(tag,{}).get('units',{}).get('USD/shares' if k=='eps' else 'USD',[]):
                if x['form']!='10-K' or x['fp']!='FY' or not '2018'<=x['end']<'2027' or x['filed']>'2026-11-30':continue
                end=dt.date.fromisoformat(x['end'])
                if not 0<(dt.date.fromisoformat(x['filed'])-end).days<150:continue
                if k!='assets' and not 358<=(end-dt.date.fromisoformat(x['start'])).days<=372:continue
                r=rows.setdefault(x['accn'],dict(acc=x['accn'],end=x['end'],filed=x['filed'],fy=x['fy'],cik=ciks[t]))
                if k in r and r[k+'Tag']!=tag:continue
                if k in r and r[k]!=x['val']:raise ValueError((t,k,r,x))
                r[k]=x['val'];r[k+'Tag']=tag
    result=sorted(rows.values(),key=lambda r:r['filed'])
    for r in result:
        if tags.keys()-r.keys():raise ValueError((t,r['fy'],tags.keys()-r.keys()))
        r['factor']=(40 if r['end']<'2021-07-20' else 10 if r['end']<'2024-06-10' else 1) if t=='NVDA' else (10 if t=='LRCX' and r['end']<'2024-10-03' else 1)
    print(t,[(r['fy'],r['eps']) for r in result])
    return result
filings=[annual(t) for t in ciks]
rates={}
for year in range(2019,2027):
    for prop in ET.parse(root/(str(year)+'.csv')).findall('.//{*}properties'):
        r={x.tag.split('}')[-1]:x.text for x in prop}
        if r.get('BC_10YEAR') and r.get('BC_2YEAR'):rates[r['NEW_DATE'][:10]]=[float(r['BC_2YEAR']),float(r['BC_10YEAR'])]
prices=[]
for t in names:
    d=json.loads((root/(t+'.px')).read_text())['chart']['result'][0]
    assert d['meta']['symbol']==t and d['meta']['currency']=='USD'
    prices.append({dt.datetime.fromtimestamp(ts,dt.timezone.utc).date().isoformat():(p,c) for ts,p,c in zip(d['timestamp'],d['indicators']['adjclose'][0]['adjclose'],d['indicators']['quote'][0]['close']) if p and c and p>0 and c>0})
days=[d for d in sorted(set.intersection(*(set(s) for s in prices))) if '2017'<=d<'2026-12']
if days[0]!='2017-01-03' or days[-1]!='2026-11-30' or len(days)!=2491:raise ValueError('Shared calendar changed. Check archived history.')
hist=[[d]+[round(100*s[d][0]/s[days[0]][0],9) for s in prices] for d in days]
monthly={}
for day,nxt in zip(days,days[1:]):
    if day[:7]==nxt[:7] or nxt<'2020':continue
    y=max(x for x in rates if x<day)
    assert (dt.date.fromisoformat(day)-dt.date.fromisoformat(y)).days<=7
    monthly[day]=dict(ydate=y,rates=rates[y],close=[round(s[day][1],6) for s in prices[:10]])
out=dict(names=names,filings=filings,months=monthly,history=hist)
print(len(monthly),len(hist))
Path('snapshot.json').write_text(json.dumps(out,separators=(',',':')))
