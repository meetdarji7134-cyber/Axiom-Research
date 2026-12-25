def selfcheck124():
    """Offline release checks. No network, ledger reads or writes."""
    def require(ok,label):
        if not ok:raise ValueError('Check failed: '+label)
    snap=json.JSONDecoder().raw_decode(PAGE.decode().split('const source55=',1)[1])[0]
    require(snap['names']==list(CIK9)+['SPY','SOXX'],'ticker order')
    rows=snap['history']
    require(len(rows)==2491,'price coverage')
    prev=''
    for row in rows:
        require(len(row)==13 and prev<row[0] and dt.date.fromisoformat(row[0]).weekday()<5,'price dates')
        require(all(type(x) in (float,int) and math.isfinite(x) and x>0 for x in row[1:]),'prices')
        prev=row[0]
    seen=set();cash=0
    for t,cik in CIK9.items():
        data=OFFLINE12[t];prev=''
        require(int(data['cik'])==cik and len(data['annual'])==6,t+' issuer')
        for r in data['annual']:
            key=r['accession'];m=r['metrics']
            require(key not in seen and r['url']==url12(cik,key),t+' original filing')
            seen.add(key)
            require(prev<r['period']<=r['filed']<=data['cut'],t+' dates')
            prev=r['period']
            if 'fcf' in m:
                require(m['fcf']['value']==m['operating_cash_flow']['value']-m['capex']['value'],t+' cash flow')
                cash+=1
            if 'operating_margin' in m:require(math.isclose(m['operating_margin']['value'],m['operating_income']['value']/m['revenue']['value']),t+' margin')
    require(len(DOCS)==10 and all(x['lines'] for x in DOCS.values()),'filing passages')
    plan=json.JSONDecoder().raw_decode(PAGE.decode().split('const optimizerForwardPlan=',1)[1])[0]
    require(plan==OPTIMIZER_FORWARD_PLAN12 and plan['weight_date']==rows[-1][0],'optimizer registration plan matches bundled prices')
    weights=plan['allocation']
    require(list(weights)==list(CIK9) and math.isclose(sum(weights.values()),1,abs_tol=1e-12) and all(0<=w<=plan['cap']+1e-12 for w in weights.values()),'optimizer allocation constraints')
    print(f'Offline checks passed: {len(rows)} price dates, {len(seen)} annual records, {cash} cash flow reconciliations, {len(DOCS)} filing documents. Live feeds and Ollama excluded.')
