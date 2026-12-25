"""Prospective fixed-weight-at-entry paper observation; no orders or retrospective fills."""
FORWARD_STORES12={'equal':'forward12','optimizer':'optimizerForward12'}
OPTIMIZER_FORWARD_VERSION12='Axiom12-optimizer-forward-v1'
OPTIMIZER_CLOSE_ALERT_GRACE12=15*60

def hash12(config):
    return hashlib.sha256(json.dumps(config,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()

def next_observation12(study):
    marks=study['marks']
    return next_session9(marks[-1]['day']) if marks else study['config']['start']

def missed_observation_reason12(day):
    return f'A scheduled observation was missed: {day}. No retrospective fill or mark.'

def optimizer_close_alert12(study,collector,expected,now):
    """Report an overdue receipt without changing collector or study state."""
    if study['config']['version']!=OPTIMIZER_FORWARD_VERSION12:return None
    status=study['status']
    if status not in ('waiting','observing','incomplete'):return None
    day=next_observation12(study)
    if not day:return None
    eligible=optimizer_eligible_time12(day)
    deadline=optimizer_eligible_time12(next_session9(day))
    alert={'session':day,'eligible_at':eligible}
    if deadline is not None:alert['deadline_at']=deadline
    if status=='incomplete':
        if study.get('reason')!=missed_observation_reason12(day):return None
        return dict(alert,state='missed')
    if expected=='Calendar unavailable':return None
    if deadline is not None and now>=deadline:return dict(alert,state='missed')
    if now<eligible+OPTIMIZER_CLOSE_ALERT_GRACE12:return None

    alert['state']='delayed'
    collector=collector or {}
    if collector.get('status')=='retry' and collector.get('session')==day:
        missing=collector.get('missing',[])
        if isinstance(missing,list):
            tickers=[ticker for ticker in CIK9 if ticker in missing]
            if tickers:alert['missing']=tickers
        retry=collector.get('retry_at')
        if type(retry) in (int,float) and now<retry and (deadline is None or retry<deadline):
            alert['retry_at']=retry
    return alert

def advance12(study,prices,now,expected):
    if study['status'] not in ('waiting','observing'):return study
    cfg=study['config']
    if hash12(cfg)!=study['hash']:raise ValueError('Study specification failed integrity check')
    if expected=='Calendar unavailable':return study
    optimized=cfg['version']==OPTIMIZER_FORWARD_VERSION12
    symbols=tuple(CIK9) if optimized else T9
    marks=study['marks']
    day=next_observation12(study)
    if not day:
        study.update(status='incomplete',reason='No next session in market calendar.')
        return study
    if expected<day and (not marks or expected!=marks[-1]['day']):return study
    if expected>day:
        study.update(status='incomplete',reason=missed_observation_reason12(day))
        return study
    # Check every overlapping stored session, even on same-day rechecks.
    observed={}
    for t in symbols:
        entry=prices.get(t,{})
        p=entry.get('data',{})
        if entry.get('error') or not valid_quote123(p) or p['day']!=expected or not 0<=now-entry.get('ok',0)<=3600:continue
        if marks:
            if any(cfg['start']<d<=expected for d in p.get('splits',{})):
                study.update(status='incomplete',reason='Split detected; needs independent corporate-action reconciliation.')
                return study
            for mark in marks:
                prior=p['bars'].get(mark['day'])
                if prior is None and mark is not marks[-1]:continue
                if prior is None or not math.isclose(prior,mark['prices'][t],rel_tol=1e-7,abs_tol=1e-5):
                    study.update(status='incomplete',reason=t+' close missing or revised on '+mark['day']+'. No silent return adjustment.')
                    return study
        observed[t]=p['price']
    if expected<day or len(observed)!=len(symbols):return study
    initial=marks[0]['prices'] if marks else observed
    net=cfg['seed']/(1+cfg['cost_bp']/10000)
    equal=net*sum(observed[t]/initial[t]/len(CIK9) for t in CIK9)
    if optimized:
        basket=net*sum(observed[t]/initial[t]*cfg['allocation'][t] for t in CIK9)
        benchmark=equal
    else:
        basket=equal
        benchmark=net*observed['SOXX']/initial['SOXX']
    if not all(math.isfinite(v) and v>0 for v in (basket,benchmark)):
        study.update(status='incomplete',reason='The observed price ratios could not be valued.')
        return study
    marks.append(dict(day=day,observed_at=now,prices=observed,basket=basket,benchmark=benchmark))
    study['status']='complete' if len(marks)==cfg['sessions'] else 'observing'
    study['reason']=''
    return study

def advance_saved_studies12(c,prices,now,expected):
    # The optimizer uses its own ten-symbol post-close collector. Monitor's
    # paper-account feed remains responsible for the original equal study.
    key=FORWARD_STORES12['equal']
    studies=read9(c,key,[])
    if not studies:return
    try:
        advance12(studies[0],prices,now,expected)
        put9(c,key,studies)
    except (ValueError,KeyError,TypeError):
        pass  # A damaged study cannot interrupt paper-account reads.

def forward12(body):
    op=body.get('op')
    kind=body.get('study','equal')
    if op=='verify' and kind=='optimizer':
        return optimizer_report_audit12(body.get('study_hash'))
    if op not in ('read','register') or kind not in FORWARD_STORES12:raise ValueError('Unknown forward study operation')
    key=FORWARD_STORES12[kind]
    with db9() as c:
        studies=read9(c,key,[])
        if op=='register':
            if studies and studies[0]['status'] in ('waiting','observing'):return {'error':'A study is already active; cannot change its rules.'}
            if len(studies)>=100:return {'error':'Local study archive is full; export before starting a new study.'}
            registered=now9()
            start=next_session9(str(registered.date()))
            expected=expected9()
            if expected=='Calendar unavailable' or not start:return {'error':'Market calendar unavailable.'}
            last=start
            for _ in range(20):
                last=next_session9(last)
                if not last:return {'error':'Calendar does not cover all 21 sessions.'}
            cfg={'version':'Axiom12-forward-v1','registered':registered.isoformat(timespec='seconds'),'start':start,'seed':100000,'sessions':21,'cost_bp':5,'allocation':{t:1/len(CIK9) for t in CIK9},'benchmark':'SOXX','method':'Equal weight at first future observed close; buy and hold, price return only, 5 bp entry fee each side comparison, no exit assumed.'}
            if kind=='optimizer':
                plan=OPTIMIZER_FORWARD_PLAN12
                if plan['weight_date']>=start or plan['weight_date']>expected:
                    return {'error':'The bundled estimate must predate registration and the first observation.'}
                cfg.update(version=OPTIMIZER_FORWARD_VERSION12,benchmark='Same ten, equal weight',
                           method='Freeze minimum-variance and equal weights at entry, then hold. Price returns, 5 bp entry fee for each account, no exit assumed.',
                           weight_date=plan['weight_date'],estimate_start=plan['estimate_start'],
                           training_sessions=plan['training_sessions'],shrinkage=plan['shrinkage'],
                           cap=plan['cap'],allocation=dict(plan['allocation']))
            studies.insert(0,dict(config=cfg,hash=hash12(cfg),status='waiting',reason='',marks=[]))
        if studies:
            if kind=='optimizer' and studies[0]['hash']!=hash12(studies[0]['config']):
                return {'error':'The saved optimizer specification failed its integrity check.'}
            if kind=='equal':
                advance12(studies[0],{s:read9(c,'p'+s,{}) for s in T9},time.time(),expected9())
            if op=='register' or kind=='equal':put9(c,key,studies)
        result={'studies':studies,'expected':expected9()}
        if kind=='optimizer':
            collector=studies[0].get('collector') if studies else None
            if studies and studies[0]['status'] in ('waiting','observing'):
                collector=dict(collector or {})
                next_day=next_observation12(studies[0])
                collector.update(next_session=next_day,next_eligible_at=optimizer_eligible_time12(next_day))
                setup=optimizer_independent_setup12()
                latest=collector.get('independent',{})
                if (setup['state']=='ready' and latest.get('provider')==setup['provider']
                        and latest.get('checked_at',0)>setup['checked_at']):
                    setup.update(latest)
                collector['independent']=setup
            if studies:
                alert=optimizer_close_alert12(studies[0],collector,result['expected'],now9().timestamp())
                if alert:collector={**(collector or {}),'close_alert':alert}
            result['collector']=collector
        return result
