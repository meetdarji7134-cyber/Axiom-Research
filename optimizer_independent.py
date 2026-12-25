"""Alpaca SIP official closing auctions for the locked Nasdaq study."""
import stat
import tempfile
from urllib.parse import urlencode

OPTIMIZER_INDEPENDENT_SOURCE12 = 'alpaca-sip-closing-auction'
ALPACA_ACTIONS12 = ('forward_split', 'reverse_split')
ALPACA_CONNECT12 = threading.Lock()
ALPACA_CLOSE_WINDOW12 = dt.timedelta(minutes=30)


def alpaca_settings_path12():
    return DB9.with_name(DB9.name + '.alpaca.json')


def alpaca_key12(value):
    return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9_\-]{8,128}', value) is not None


def alpaca_settings12():
    try:
        path = alpaca_settings_path12()
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o077 or info.st_size > 8192:
            return {}
        settings = json.loads(path.read_bytes())
        if (alpaca_key12(settings['key_id']) and alpaca_key12(settings['secret'])
                and settings['verified_count'] == len(CIK9)
                and positive123(settings['checked_at'])
                and dt.date.fromisoformat(settings['verified_session']).isoformat() == settings['verified_session']):
            return settings
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return {}


def optimizer_independent_enabled12():
    return bool(alpaca_settings12())


def optimizer_independent_setup12():
    settings = alpaca_settings12()
    status = {'provider': OPTIMIZER_INDEPENDENT_SOURCE12, 'state': 'not_configured'}
    if settings:
        status.update(state='ready', checked_at=settings['checked_at'],
                      verified_session=settings['verified_session'], verified_count=settings['verified_count'])
    return status


class AlpacaNoRedirect12(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def alpaca_request12(path, params, settings):
    url = 'https://data.alpaca.markets/' + path + '?' + urlencode(params)
    request = urllib.request.Request(url, headers={
        'Accept': 'application/json',
        'APCA-API-KEY-ID': settings['key_id'],
        'APCA-API-SECRET-KEY': settings['secret'],
    })
    try:
        context = ssl.create_default_context()
        if Path('/etc/ssl/cert.pem').exists():
            context.load_verify_locations('/etc/ssl/cert.pem')
        opener = urllib.request.build_opener(AlpacaNoRedirect12(), urllib.request.HTTPSHandler(context=context))
        with opener.open(request, timeout=8) as response:
            data = response.read(2_000_001)
        if len(data) <= 2_000_000:
            result = json.loads(data)
            if isinstance(result, dict):
                return result
    except urllib.error.HTTPError as error:
        code = error.code
        error.close()
        reason = {
            401: 'Alpaca rejected the credentials.',
            403: 'Alpaca denied access to the requested market data.',
            429: 'Alpaca rate limit reached.',
        }.get(code, 'Alpaca returned HTTP ' + str(code) + '.')
        raise PriceFailure125(reason) from None
    except OSError:
        raise PriceFailure125('Alpaca network request failed.') from None
    except ValueError:
        pass
    raise PriceFailure125('Alpaca returned an unreadable response.')


def alpaca_pages12(path, params, settings):
    seen = set()
    for _ in range(4):
        payload = alpaca_request12(path, params, settings)
        yield payload
        token = payload.get('next_page_token')
        if token is None:
            return
        if not isinstance(token, str) or not 0 < len(token) <= 4096 or token in seen:
            break
        seen.add(token)
        params = dict(params, page_token=token)
    raise PriceFailure125('Alpaca did not return all market data pages.')


def alpaca_day12(value):
    day = dt.date.fromisoformat(value)
    if str(day) != value:
        raise ValueError('Invalid session date.')
    return day


def optimizer_close_time12(day):
    return dt.datetime.combine(alpaca_day12(day), dt.time(13 if day in EARLY9 else 16), NY)


def alpaca_auction_rows12(pages, symbols, start, end):
    closes = {symbol: {} for symbol in symbols}
    for page in pages:
        batch = page['auctions']
        if not isinstance(batch, dict) or batch.keys() - closes.keys() or page.get('currency', 'USD') != 'USD':
            raise ValueError('Invalid ticker set.')
        for symbol, rows in batch.items():
            if not isinstance(rows, list):
                raise ValueError('Invalid auction rows.')
            for row in rows:
                day = row['d']
                if not session9(alpaca_day12(day)) or not start <= day <= end:
                    continue
                auction = row.get('c') or []
                if not isinstance(auction, list):
                    raise ValueError('Invalid closing auctions.')
                for trade in auction:
                    # Q is Nasdaq. Other venues can publish a different close.
                    if trade['x'] != 'Q' or trade['c'] not in ('6', 'M', '9'):
                        continue
                    timestamp = trade['t']
                    stamp = dt.datetime.fromisoformat(timestamp.replace('Z', '+00:00'))
                    close_time = optimizer_close_time12(day)
                    price = trade['p']
                    if (stamp.tzinfo is None or not close_time <= stamp <= close_time + ALPACA_CLOSE_WINDOW12
                            or not positive123(price)):
                        raise ValueError('Invalid Nasdaq auction print.')
                    entries = closes[symbol].setdefault(day, {})
                    # Separate corrected closes. Conflicting same-class prices
                    # cannot be reconciled without an authoritative revision.
                    kind = 'corrected' if trade['c'] == '9' else 'official'
                    previous = entries.get(kind)
                    if previous is not None and previous[0] != price:
                        raise PriceFailure125('Conflicting Nasdaq auction prices for ' + symbol + ' on ' + day + '.')
                    entries[kind] = (price, timestamp)
    return {
        symbol: {day: records.get('corrected') or records['official'] for day, records in days.items()}
        for symbol, days in closes.items()
    }


def alpaca_split_rows12(pages, symbols, start, end):
    splits = {symbol: {} for symbol in symbols}
    kinds = {action + 's' for action in ALPACA_ACTIONS12}
    for page in pages:
        rows = page['corporate_actions']
        if not isinstance(rows, dict):
            raise ValueError('Invalid corporate actions.')
        for kind, actions in rows.items():
            if not isinstance(actions, list) or (kind not in kinds and actions):
                raise ValueError('Invalid split rows.')
            for action in actions:
                day = str(alpaca_day12(action['ex_date']))
                if not start <= day <= end:
                    continue
                symbol = action['symbol']
                if symbol not in splits or not positive123(action['new_rate']) or not positive123(action['old_rate']):
                    raise ValueError('Incomplete split record.')
                ratio = action['new_rate'] / action['old_rate']
                if not positive123(ratio) or splits[symbol].get(day, ratio) != ratio:
                    raise ValueError('Inconsistent split ratio.')
                splits[symbol][day] = ratio
    return splits


def independent_prices12(symbols, session, from_day, settings=None):
    if settings is None:
        settings = alpaca_settings12()
    if not settings:
        raise PriceFailure125('Connect Alpaca credentials in Axiom.')
    if not symbols or len(set(symbols)) != len(symbols) or set(symbols) - set(CIK9):
        raise PriceFailure125('Alpaca closing auctions are supported for the ten study tickers.')
    try:
        first_day = alpaca_day12(from_day)
        close_time = optimizer_close_time12(session)
        if not dt.timedelta() <= close_time.date() - first_day <= dt.timedelta(days=60):
            raise ValueError('Invalid overlap period.')
        auction_start = str(first_day - dt.timedelta(days=10))
        ticker_param = ','.join(symbols)
        auctions = alpaca_pages12('v2/stocks/auctions', {
            'symbols': ticker_param,
            'start': auction_start,
            'end': (close_time + ALPACA_CLOSE_WINDOW12).isoformat(),
            'asof': '-', 'feed': 'sip', 'currency': 'USD', 'limit': 10000,
        }, settings)
        closes = alpaca_auction_rows12(auctions, symbols, auction_start, session)
        quotes = {}
        for symbol, series in closes.items():
            days = sorted(series)
            if len(days) < 2 or days[-1] != session or next_session9(days[-2]) != session:
                raise PriceFailure125('Alpaca official close or preceding session missing for ' + symbol + '.')
            current, timestamp = series[session]
            quotes[symbol] = dict(day=session, price=current, auction_at=timestamp,
                                  change=current / series[days[-2]][0] - 1,
                                  bars={day: series[day][0] for day in days})
        actions = alpaca_pages12('v1/corporate-actions', {
            'symbols': ticker_param, 'types': ','.join(ALPACA_ACTIONS12), 'region': 'us',
            'start': str(first_day - dt.timedelta(days=60)),
            'end': str(close_time.date() + dt.timedelta(days=60)),
            'data_quality': 'all', 'limit': 1000,
        }, settings)
        splits = alpaca_split_rows12(actions, symbols, auction_start, session)
        for symbol, quote in quotes.items():
            quote['splits'] = splits[symbol]
        return quotes
    except PriceFailure125:
        raise
    except (ValueError, TypeError, KeyError, AttributeError, ArithmeticError):
        raise PriceFailure125('Alpaca returned invalid auction or corporate-action data.') from None


def optimizer_independent_connect12(body):
    if (not isinstance(body, dict) or set(body) != {'op', 'key_id', 'secret'} or body['op'] != 'connect'
            or not alpaca_key12(body['key_id']) or not alpaca_key12(body['secret'])):
        return {'error': 'Enter the Alpaca key ID and secret.'}
    if not ALPACA_CONNECT12.acquire(blocking=False):
        return {'error': 'A connection check is already running.'}
    try:
        with db9() as conn:
            studies = read9(conn, FORWARD_STORES12['optimizer'], [])
        if not studies or studies[0]['status'] not in ('waiting', 'observing'):
            return {'error': 'An active optimizer study is required.'}
        session = expected9()
        if session == 'Calendar unavailable':
            return {'error': 'The market calendar is unavailable.'}
        study = studies[0]
        if study['hash'] != hash12(study['config']):
            return {'error': 'The saved study specification failed its integrity check.'}
        marks = study['marks']
        since = marks[0]['day'] if marks else session
        settings = {'key_id': body['key_id'], 'secret': body['secret']}
        quotes = independent_prices12(tuple(CIK9), session, since, settings)
        for mark in marks:
            for symbol, quote in quotes.items():
                prior = quote['bars'].get(mark['day'])
                if prior is None or not math.isclose(prior, mark['prices'][symbol], rel_tol=1e-7, abs_tol=1e-5):
                    return {'error': 'Alpaca history differs from a locked close for ' + symbol + ' on ' + mark['day'] + '.'}
        settings.update(verified_count=len(quotes), verified_session=session, checked_at=time.time())
        path = alpaca_settings_path12()
        with tempfile.NamedTemporaryFile(mode='w', dir=path.parent, prefix='.alpaca-', delete=False) as handle:
            staged = Path(handle.name)
            try:
                json.dump(settings, handle)
                handle.flush()
                os.fsync(handle.fileno())
                os.replace(staged, path)
            finally:
                staged.unlink(missing_ok=True)
        return {'independent': optimizer_independent_setup12()}
    except PriceFailure125 as error:
        return {'error': str(error)}
    except (OSError, sqlite3.Error):
        return {'error': 'Axiom could not save the verified connection locally.'}
    finally:
        ALPACA_CONNECT12.release()
