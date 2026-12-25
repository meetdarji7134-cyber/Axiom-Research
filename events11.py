"""Conservative event extraction and deterministic dollar calculations.
Do not interpret disclosure leads as confirmed financial facts.
"""
from decimal import Decimal, ROUND_FLOOR
_AMOUNT11=r'\$\s*(?P<num>\d[\d,]*(?:\.\d+)?)\s*(?P<unit>million|billion|thousand)\b'
_CASH11=r'(?:for|of|paid)\s+(?:approximately\s+|about\s+)?'+_AMOUNT11+r'\s+in cash\b'
_CAP11=r'\b(?:plus|including|and)\s+up to\s+'+_AMOUNT11+r'\s+in\s+(?:additional\s+)?(?:contingent consideration|earn.out payments?)\b'
# Match a single explicitly dated or undated acquisition statement in the same sentence.
_DEAL11=r'\b(?P<action>completed the acquisition of|completed its acquisition of|acquired|entered into (?:a|an) (?:definitive )?(?:agreement|merger agreement) to acquire|agreed to acquire)\s+(?P<target>[^$;:!?\n]{2,140}?)\s+(?P<terms>for\s+(?:approximately\s+|about\s+)?\$)'
def usd11(m):
    return float(Decimal(m['num'].replace(',',''))*{'million':1000000,'billion':1000000000,'thousand':1000}[m['unit'].lower()])
def extract11(text):
    """Only return structured deal terms when an explicit, single assertion supports them."""
    text=' '.join(text.split())
    deals=[]
    for m in re.finditer(_DEAL11,text,re.I):
        # Do not turn negated, prospective, conditional or quoted examples into completed deals.
        prefix=text[max(0,m.start()-100):m.start()]
        if re.search(r'\b(?:not|never|may|would|could|if|expected to|expects to|will|subject to|previously)\b[^.!?;]{0,65}$',prefix,re.I):continue
        target=m['target'].strip()
        if re.search(r'\b(?:and|or|assets|interest|stake|share|business of|subsidiar(?:y|ies))\b',target,re.I):continue
        # End at sentence punctuation followed by capital letter or end, excluding abbreviations.
        tail=text[m.start():m.end()+580]
        end=re.search(r'(?<!Inc)(?<!Ltd)(?<!Corp)(?<!Co)\.(?:\s+(?=[A-Z])|$)',tail)
        if end and end.start()>m.end()-m.start():tail=tail[:end.start()+1]
        cash=re.match(_CASH11,tail[m.start('terms')-m.start():],re.I)
        if not cash:continue
        cap=re.match(r'[ ,]*'+_CAP11,tail[m.start('terms')-m.start()+cash.end():],re.I)
        # The cap is only comparable with initial cash if explicitly additional ("plus").
        cap=cap if cap and cap.group(0).strip(' ,').lower().startswith('plus') else None
        status='Completed' if m['action'].lower().startswith(('completed','acquired')) else 'Agreed / announced'
        ev=dict(kind='Acquisition',status=status,target=target,cash=usd11(cash),contingent=usd11(cap) if cap else None,
                excerpt=tail[:650],cashApprox=bool(re.search(r'\b(?:approximately|about)\b',cash.group(0),re.I)),cashQuote=cash.group(0),contingentQuote=cap.group(0) if cap else None)
        # Clarify potential maximum of these disclosed components, never assume an entire price.
        if cap:ev['componentsCap']=ev['cash']+ev['contingent']
        # Only label dates explicitly located before the acquisition assertion (filing date remains separate).
        when=re.search(r'\bOn ([A-Z][a-z]+ \d{1,2}, \d{4}), [^.!?;]{1,90}$',prefix)
        if when:
            try:ev['eventDate']=dt.datetime.strptime(when[1],'%B %d, %Y').date().isoformat()
            except ValueError:pass
        deals.append(ev)
    unique={(x['target'].casefold(),x['status'],x['cash'],x['contingent']):x for x in deals}
    return next(iter(unique.values())) if len(unique)==1 else None

_ITEM11={'1.01':'Material agreement','1.02':'Agreement termination','2.01':'Acquisition or disposition','2.02':'Financial results','2.03':'Financing / obligation','2.04':'Debt acceleration','2.05':'Exit or disposal costs','2.06':'Impairment','3.02':'Unregistered equity sales','4.01':'Auditor change','4.02':'Financial statement reliability','5.02':'Executive or director change','7.01':'Regulation FD disclosure','8.01':'Other events'}
def event11(row):
    if not row.get('title','').startswith('8-K'):return None
    analysis=row.get('analysis') or {}
    # Legacy cache migration only joins excerpts when a sentence was visibly cut mid-amount.
    snippets=analysis.get('excerpts') or []
    candidate=analysis.get('event11')
    if candidate is None and not analysis.get('eventScan11'):
        joined=list(snippets)
        for i,x in enumerate(snippets[:-1]):
            if re.search(r'\bplus up to\s*$',x,re.I) and re.match(r'\$\s*\d',snippets[i+1]):joined.append(x+' '+snippets[i+1])
        deals=[extract11(x) for x in joined]
        # Prefer documented additional consideration only when the target and initial cash agree.
        certain=[x for x in deals if x]
        if len({(x['target'],x['status'],x['cash']) for x in certain})==1 and certain:
            candidate=max(certain,key=lambda x:x['contingent'] is not None)
    items=re.findall(r'\b\d\.\d\d\b',row['title'])
    tags=[_ITEM11[x] for x in items if x in _ITEM11] or ['8-K disclosure']
    common=dict(id=row['id'],filed=row['day'],title=row['title'],url=analysis.get('url') or row['url'],tags=tags)
    if candidate:
        return dict(common,**candidate,coverage='Primary text' if analysis.get('eventScan11') else 'Cached excerpt')
    return dict(common,kind='Disclosure lead',status='Review required',coverage='Primary text scanned' if analysis else 'Metadata only',
                excerpt=(snippets[0] if snippets else ''),target=None)
def events11(c,t,rows):
    key='events11:'+t
    saved={x['id']:x for x in read9(c,key,[])}
    for row in rows:
        ev=event11(row)
        if not ev:continue
        # Preserve already extracted text if a subsequent refresh only has metadata.
        prior=saved.get(ev['id'])
        if prior and prior.get('coverage')!='Metadata only' and ev['coverage']=='Metadata only':continue
        saved[ev['id']]=ev
    records=sorted(saved.values(),key=lambda x:(x['filed'],x['id']),reverse=True)[:80]
    if records!=read9(c,key,[]):put9(c,key,records)
    # Pick the last FY known by the filing date, not the current snapshot if unavailable then.
    for ev in records:
        if ev['kind']!='Acquisition':continue
        ev['fundingCases']={f'{share}/{rate}':dict(debt=round(ev['cash']*share/100,2),interest=round(ev['cash']*share/100*rate/100,2)) for share in (0,25,50,75,100) for rate in (4,6,8,10)}
        base=next((x for x in reversed(BASE11[t]) if x['filed']<ev['filed']),None)
        if not base:continue
        ev['baseline']={k:base[k] for k in ('end','filed','revenue','cf','url')}
        for k in ('cash','componentsCap'):
            if ev.get(k) is not None:
                ev[k+'RevenuePct']=round(100*ev[k]/base['revenue'],2) if base['revenue']>0 else None
                ev[k+'OCFPct']=round(100*ev[k]/base['cf'],2) if base['cf']>0 else None
    return records
def paper11(t,b,prices,expected,now):
    """Return all allowed UI scenarios from the same snapshot; no orders are sent."""
    valid=all(not h.get('blocked') and prices.get(s,{}).get('data',{}).get('day')==expected
              and not prices[s].get('error') and 0<=now-prices[s].get('ok',0)<=3600 for s,h in b['hold'].items())
    d=lambda x:Decimal(str(x))
    cash=d(b['cash']);pending=[x for x in b['orders'] if x['status']=='pending']
    reserve=sum((d(o['amount']) for o in pending if o['side']=='buy'),Decimal(0))
    available=cash-reserve
    held=sum((d(h['qty'])*d(prices[s]['data']['price']) for s,h in b['hold'].items()),Decimal(0)) if valid else None
    nav=cash+held if valid else None
    current=d(b['hold'][t]['qty'])*d(prices[t]['data']['price']) if valid and t in b['hold'] else Decimal(0) if valid else None
    q=prices[t]
    eligible=bool(next_session9(str(now9().date()))) and q.get('data',{}).get('day')==expected and not q.get('error') and 0<=now-q.get('ok',0)<=3600
    duplicate=next((x for x in pending if x['ticker']==t),None)
    result={}
    for target in (1,2,5,10):
        for floor in (5,10,20):
            minimum=nav*d(floor)/100 if valid else None
            room=available-minimum if valid else None
            amt=max(Decimal(0),min(nav*d(target)/100-current,room)).quantize(Decimal('0.01'),rounding=ROUND_FLOOR) if valid and nav>0 else Decimal(0)
            if duplicate or not valid or not eligible or amt<1:amt=Decimal(0)
            reason=('Existing '+duplicate['side']+' pending for '+t+'. No duplicate order.' if duplicate else 'Account marks unavailable.' if not valid else 'A current closing price is required.' if not eligible else 'No room under the target or cash floor.' if not amt else 'Scenario available for manual review.')
            f=lambda x:float(x) if x is not None else None
            result[f'{target}/{floor}']=dict(budget=f(amt),nav=f(nav),available=f(available),reserve=f(reserve),current=f(current),
                floorCash=f(minimum),postCash=f(available-amt),headroom=f(room-amt if room is not None else None),headroomNoAdd=f(room),valid=valid,
                filledShock=f(held*d('.2') if valid else None),conditionalShock=f((held+reserve+amt)*d('.2') if valid else None),conditionalShockNoAdd=f((held+reserve)*d('.2') if valid else None),reason=reason)
    return dict(ticker=t,scenarios=result)
