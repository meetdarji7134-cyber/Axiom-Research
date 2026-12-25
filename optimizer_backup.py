"""An alternate Yahoo path for a missing daily bar in the optimizer study."""

OPTIMIZER_BACKUP_SOURCE12='Yahoo Finance next-session reference'

def optimizer_backup_enabled12():
    return True

def optimizer_reference12(chart,session,received):
    """Accept only the prior close carried by the following regular session."""
    next_day=next_session9(session)
    if not next_day:raise PriceFailure125('No next market session is available.')
    meta=chart['meta']
    if meta.get('exchangeTimezoneName')!='America/New_York':
        raise PriceFailure125('Backup exchange timezone is unavailable.')
    regular=meta['currentTradingPeriod']['regular']
    stamps=(regular['start'],regular['end'],meta['regularMarketTime'])
    if not all(positive123(value) for value in stamps):
        raise PriceFailure125('Backup regular-session timestamps are invalid.')
    opens,closes,quote=(dt.datetime.fromtimestamp(value,NY) for value in stamps)
    schedule_date=dt.date.fromisoformat(next_day)
    close_hour=13 if next_day in EARLY9 else 16
    if (opens!=dt.datetime.combine(schedule_date,dt.time(9,30),NY)
            or closes!=dt.datetime.combine(schedule_date,dt.time(close_hour),NY)
            or not opens<=quote<=min(closes,received)):
        raise PriceFailure125('Backup has no verified quote from the next regular session.')
    previous,chart_previous=meta.get('previousClose'),meta.get('chartPreviousClose')
    if not (positive123(previous) and positive123(chart_previous)
            and round(previous,6)==round(chart_previous,6)):
        raise PriceFailure125('Backup previous-close fields disagree or are missing.')
    return next_day,round(previous,6)

def backup_price12(symbol,session):
    if symbol not in CIK9:raise PriceFailure125('Backup instrument is outside the optimizer study.')
    next_day=next_session9(session)
    now=now9()
    if not next_day or str(now.date())!=next_day or now.time()<dt.time(9,30) or expected9()!=session:
        raise PriceFailure125('Backup waits for the next regular session to open.')
    root='https://query1.finance.yahoo.com/v8/finance/chart/'+symbol
    try:
        intraday=yahoo_chart125(fetch9(root+'?range=1d&interval=1m&includePrePost=false&events=div%2Csplits'),symbol)
        reference_day,price=optimizer_reference12(intraday,session,now9())
        history=yahoo_chart125(fetch9(root+'?range=3mo&interval=1d&events=div%2Csplits'),symbol)
        if str(now9().date())!=reference_day or expected9()!=session:
            raise PriceFailure125('The backup reference window closed during collection.')
        splits=yahoo_splits125(history)
        for day,ratio in yahoo_splits125(intraday).items():
            if day in splits and splits[day]!=ratio:
                raise PriceFailure125('Backup split records disagree.')
            splits[day]=ratio
        if reference_day in splits or any(reference_day in yahoo_action_dates125(chart,'dividends') for chart in (history,intraday)):
            raise PriceFailure125('Backup reference may reflect a next-session corporate action.')
        bars=yahoo_bars125(history,session)
        if session in bars and not math.isclose(bars[session],price,rel_tol=1e-7,abs_tol=1e-5):
            raise PriceFailure125('Published daily close disagrees with the backup reference.')
        prior=max((day for day in bars if day<session),default='')
        if not prior or next_session9(prior)!=session:
            raise PriceFailure125('Backup lacks the preceding regular-session close.')
        bars[session]=price
        return dict(day=session,price=price,change=price/bars[prior]-1,bars=bars,splits=splits,
                    reference_session=reference_day,reference_at=intraday['meta']['regularMarketTime'])
    except PriceFailure125:
        raise
    except urllib.error.HTTPError as error:
        error.close()
        raise PriceFailure125('Backup provider responded with HTTP '+str(error.code)) from None
    except OSError:
        raise PriceFailure125('Backup provider unavailable.') from None
    except (ValueError,LookupError,AttributeError,TypeError,ArithmeticError):
        raise PriceFailure125('Backup response could not be validated.') from None
