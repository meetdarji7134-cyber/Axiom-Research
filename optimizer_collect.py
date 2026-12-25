"""Collect the current eligible market close for a registered optimizer study."""

OPTIMIZER_FETCH_LEASE12=300
OPTIMIZER_RETRY12=600
OPTIMIZER_MAX_RETRY12=3600
OPTIMIZER_PRIMARY_SOURCE12='Yahoo Finance daily closing prices'

def optimizer_eligible_time12(day):
    if not day:return None
    hour=14 if day in EARLY9 else 17
    return dt.datetime.combine(dt.date.fromisoformat(day),dt.time(hour),NY).timestamp()

def optimizer_collection_state12(study,status,now,session,detail,**extra):
    prior=study.get('collector',{})
    next_day=next_observation12(study) if study['status'] in ('waiting','observing') else None
    state={'status':status,'checked_at':now,'heartbeat_at':now,'session':session,'detail':detail,
           'next_session':next_day,'next_eligible_at':optimizer_eligible_time12(next_day)}
    if optimizer_backup_enabled12():
        state.update(backup_provider=OPTIMIZER_BACKUP_SOURCE12,
                     backup_window='The backup checks the prior close after the next regular session opens and before its close becomes eligible.')
    independent=prior.get('independent',{})
    if not optimizer_independent_enabled12():
        independent={'provider':OPTIMIZER_INDEPENDENT_SOURCE12,'state':'not_configured'}
    elif independent.get('provider')!=OPTIMIZER_INDEPENDENT_SOURCE12 or independent.get('state')=='not_configured':
        independent={'provider':OPTIMIZER_INDEPENDENT_SOURCE12,'state':'unverified'}
    state['independent']=independent
    if 'attempted_at' in prior:state['attempted_at']=prior['attempted_at']
    state.update(extra)
    study['collector']=state
    return state

def optimizer_quote12(symbol,session,earliest,fetch_quote):
    try:
        quote=fetch_quote(symbol,session)
        return optimizer_received_quote12(symbol,quote,session,earliest,time.time())
    except PriceFailure125 as error:
        return symbol,{},str(error)
    except (OSError,ValueError):
        return symbol,{},'Quote feed unavailable.'

def optimizer_received_quote12(symbol,quote,session,earliest,received):
    if not valid_quote123(quote) or quote['day']!=session or received<earliest:
        return symbol,{},'Expected completed close unavailable.'
    return symbol,{'data':quote,'ok':received},''

def optimizer_batch12(study,source,session,earliest,fetch_quote=None):
    marks=study['marks']
    if source==OPTIMIZER_INDEPENDENT_SOURCE12:
        from_day=marks[0]['day'] if marks else session
        try:
            quotes=independent_prices12(tuple(CIK9),session,from_day)
        except PriceFailure125 as error:
            return {},dict.fromkeys(CIK9,str(error))
        except (OSError,ValueError):
            return {},dict.fromkeys(CIK9,'Independent quote feed unavailable.')
        if not isinstance(quotes,dict):return {},dict.fromkeys(CIK9,'Independent quote feed unavailable.')
        received=time.time()
        batch=[optimizer_received_quote12(symbol,quotes.get(symbol),session,earliest,received) for symbol in CIK9]
    else:
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            batch=list(pool.map(lambda symbol:optimizer_quote12(symbol,session,earliest,fetch_quote),CIK9))
    prices={symbol:entry for symbol,entry,_ in batch if entry}
    failures={symbol:reason for symbol,_,reason in batch if reason}
    previous_source=(marks[-1].get('source') or OPTIMIZER_PRIMARY_SOURCE12) if marks else None
    fallback=source!=OPTIMIZER_PRIMARY_SOURCE12
    if source==OPTIMIZER_BACKUP_SOURCE12 and not failures:
        reference=next_session9(session)
        for symbol,entry in prices.items():
            if not reference or entry['data'].get('reference_session')!=reference:
                failures[symbol]='Backup quote does not name the next regular session.'
    if not failures and previous_source and (previous_source!=source or fallback):
        # Alpaca can request the full study history. Yahoo's shorter windows
        # still have to match the latest saved close and all available overlap.
        for symbol,entry in prices.items():
            bars=entry['data']['bars']
            for mark in marks:
                prior=bars.get(mark['day'])
                if prior is None and mark is not marks[-1] and source!=OPTIMIZER_INDEPENDENT_SOURCE12:continue
                if prior is None or not math.isclose(prior,mark['prices'][symbol],rel_tol=1e-7,abs_tol=1e-5):
                    failures[symbol]='Provider history did not match the saved close on '+mark['day']+'.'
                    break
    return prices,failures

def collect_optimizer12():
    """Run one poll using only the optimizer ledger and provider closing prices."""
    key=FORWARD_STORES12['optimizer']
    with db9() as c:
        now=time.time()
        session=expected9()
        studies=read9(c,key,[])
        if not studies:
            return {'status':'idle','checked_at':now,'session':session,'next_session':None}
        study=studies[0]
        if study['status'] not in ('waiting','observing'):
            return optimizer_collection_state12(study,study['status'],now,session,study['reason'])
        config=study['config']
        if study['hash']!=hash12(config) or config['version']!=OPTIMIZER_FORWARD_VERSION12:
            raise ValueError('Optimizer study specification failed its integrity check.')
        due=next_observation12(study)
        if session=='Calendar unavailable':
            state=optimizer_collection_state12(study,'retry',now,session,'Market calendar unavailable.')
        elif not due or session>due:
            advance12(study,{},now,session)
            state=optimizer_collection_state12(study,study['status'],now,session,study['reason'])
        else:
            eligible=optimizer_eligible_time12(due)
            registered=dt.datetime.fromisoformat(config['registered']).timestamp()
            earliest=max(eligible,registered)
            if session<due or now<earliest:
                state=optimizer_collection_state12(study,'scheduled',now,session,'Waiting for the next eligible close.')
            else:
                previous=study.get('collector',{})
                if previous.get('session')==session and now<previous.get('retry_at',0):
                    previous['heartbeat_at']=now
                    put9(c,key,studies)
                    return previous
                prior_failures=previous.get('consecutive_failures',0) if previous.get('session')==session else 0
                state=optimizer_collection_state12(study,'fetching',now,session,'Checking the ten closing prices.',
                                                   attempted_at=now,retry_at=now+OPTIMIZER_FETCH_LEASE12,
                                                   consecutive_failures=prior_failures,
                                                   provider=OPTIMIZER_PRIMARY_SOURCE12,fallback=False)
        put9(c,key,studies)
        if state['status']!='fetching':return state
        claim=(study['hash'],now,len(study['marks']))

    provider=OPTIMIZER_PRIMARY_SOURCE12
    prices,failures=optimizer_batch12(study,provider,session,earliest,lambda symbol,_:price9(symbol))
    primary_missing=list(failures)
    access_limited=any(code in reason.split(' / ') for reason in failures.values()
                       for code in ('HTTP 401','HTTP 403','HTTP 429'))
    independent=None
    if failures and optimizer_independent_enabled12() and expected9()==session:
        provider=OPTIMIZER_INDEPENDENT_SOURCE12
        prices,failures=optimizer_batch12(study,provider,session,earliest)
        independent={'provider':provider,'state':'unavailable' if failures else 'ready','checked_at':time.time()}
        if failures:
            independent['detail']=' / '.join(dict.fromkeys(failures.values()))
        else:
            independent.update(verified_session=session,verified_count=len(prices))
    if failures and not access_limited and optimizer_backup_enabled12() and expected9()==session:
        provider=OPTIMIZER_BACKUP_SOURCE12
        prices,failures=optimizer_batch12(study,provider,session,earliest,backup_price12)
    provenance={'provider':provider,'fallback':provider!=OPTIMIZER_PRIMARY_SOURCE12}
    if provenance['fallback']:provenance['primary_missing']=primary_missing
    if independent is not None:provenance['independent']=independent

    with db9() as c:
        now=time.time()
        studies=read9(c,key,[])
        if not studies:return {'status':'idle','checked_at':now,'session':expected9(),'next_session':None}
        study=studies[0]
        current=study.get('collector',{})
        if (study['hash'],current.get('attempted_at'),len(study['marks']))!=claim or current.get('status')!='fetching':
            return current or {'status':study['status'],'checked_at':now,'session':expected9(),
                               'next_session':next_observation12(study)}
        expected=expected9()
        advance12(study,prices if expected==session and not failures else {},now,expected)
        if len(study['marks'])>claim[2]:
            study['marks'][-1].update(source=provider,
                                      fetch_started_at=claim[1],
                                      fetch_finished_at=max(entry['ok'] for entry in prices.values()))
            if provider==OPTIMIZER_BACKUP_SOURCE12:
                study['marks'][-1]['reference_session']=next_session9(session)
            if provider==OPTIMIZER_INDEPENDENT_SOURCE12:
                auction_times={symbol:entry['data'].get('auction_at') for symbol,entry in prices.items()}
                if all(isinstance(moment,str) and moment for moment in auction_times.values()):
                    study['marks'][-1]['auction_times']=auction_times
        if study['status'] in ('incomplete','complete'):
            detail=study['reason'] or 'All planned closes recorded.'
            state=optimizer_collection_state12(study,study['status'],now,expected,detail,**provenance)
        elif len(study['marks'])>claim[2]:
            state=optimizer_collection_state12(study,'observed',now,expected,'Closing prices recorded for both portfolios.',**provenance)
        else:
            detail='Waiting for validated closing prices.'
            if failures:detail+=' '+' / '.join(dict.fromkeys(failures.values()))
            failure_count=current['consecutive_failures']+1
            delay=min(OPTIMIZER_MAX_RETRY12,OPTIMIZER_RETRY12*2**min(failure_count-1,3))
            state=optimizer_collection_state12(study,'retry',now,expected,detail,missing=list(failures),
                                               retry_at=now+delay,consecutive_failures=failure_count,**provenance)
        put9(c,key,studies)
        return state
