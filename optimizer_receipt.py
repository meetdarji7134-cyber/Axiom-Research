"""Read-only audit of the saved forward optimizer study and exported receipts."""
from decimal import Decimal, localcontext

OPTIMIZER_RECEIPT_SCHEMA12 = 'axiom-optimizer-receipt-v1'


class OptimizerReceiptError12(ValueError):
    pass


def receipt_number12(value):
    if type(value) not in (int, float):
        raise OptimizerReceiptError12('A saved number has an invalid type.')
    number = Decimal(str(value))
    if not number.is_finite() or abs(number) > Decimal('1.7976931348623157e308'):
        raise OptimizerReceiptError12('A saved number is outside the supported range.')
    return number


def receipt_source12(mark, day, next_day, fetched):
    source = mark.get('source')
    if source == OPTIMIZER_PRIMARY_SOURCE12:
        return {}
    if source == OPTIMIZER_BACKUP_SOURCE12:
        if not next_day or mark.get('reference_session') != next_day:
            raise OptimizerReceiptError12('The Yahoo reference session does not match the exchange calendar.')
        opens = dt.datetime.combine(dt.date.fromisoformat(next_day), dt.time(9, 30), NY)
        if fetched < opens.timestamp():
            raise OptimizerReceiptError12('The Yahoo reference was fetched before its regular session opened.')
        return {'reference_session': next_day}
    if source == OPTIMIZER_INDEPENDENT_SOURCE12:
        timestamps = mark.get('auction_times')
        if not isinstance(timestamps, dict) or timestamps.keys() != CIK9.keys():
            raise OptimizerReceiptError12('Alpaca provenance requires an auction timestamp for every ticker.')
        market_close = optimizer_close_time12(day)
        latest = market_close + ALPACA_CLOSE_WINDOW12
        for value in timestamps.values():
            auction = dt.datetime.fromisoformat(value.replace('Z', '+00:00')) if isinstance(value, str) else None
            if not auction or auction.tzinfo is None or not market_close <= auction <= latest:
                raise OptimizerReceiptError12('An Alpaca auction timestamp is outside the closing window.')
        return {'auction_times': dict(timestamps)}
    raise OptimizerReceiptError12('The saved mark has no recognized price feed.')


def audit_optimizer_study12(study, expected_hash=None):
    """Verify the local lock, chronological receipts, and independent share balances."""
    checked_at = time.time()
    config = study['config']
    if config['version'] != OPTIMIZER_FORWARD_VERSION12 or config['benchmark'] != 'Same ten, equal weight':
        raise OptimizerReceiptError12('The record is not an Axiom optimizer study.')
    lock = study['hash']
    if lock != hash12(config) or (expected_hash is not None and lock != expected_hash):
        raise OptimizerReceiptError12('The study configuration does not match its expected lock.')

    marks = study['marks']
    planned = config['sessions']
    status = study['status']
    if type(planned) is not int or planned != 21 or not isinstance(marks, list):
        raise OptimizerReceiptError12('The saved session count is invalid.')
    valid_counts = {'waiting': range(1), 'observing': range(1, planned),
                    'complete': range(planned, planned + 1), 'incomplete': range(planned)}
    if status not in valid_counts or len(marks) not in valid_counts[status]:
        raise OptimizerReceiptError12('The saved observation count does not match the study status.')

    day = config['start']
    registered = dt.datetime.fromisoformat(config['registered'])
    if registered.tzinfo is None:
        raise OptimizerReceiptError12('The optimizer registration timestamp requires a timezone.')
    registered_day = registered.astimezone(NY).date()
    if not day or not 2026 <= registered_day.year <= 2028 or day != next_session9(str(registered_day)):
        raise OptimizerReceiptError12('The registered entry session does not match the exchange calendar.')
    registered_at = registered.timestamp()
    if registered_at > checked_at:
        raise OptimizerReceiptError12('The optimizer lock is dated in the future.')
    weight_day = alpaca_day12(config['weight_date'])
    if (not session9(weight_day) or str(weight_day) >= day
            or optimizer_eligible_time12(str(weight_day)) > registered_at):
        raise OptimizerReceiptError12('The optimizer weight date was unavailable when the study was registered.')

    if not isinstance(config['allocation'], dict) or config['allocation'].keys() != CIK9.keys():
        raise OptimizerReceiptError12('The study lock does not contain the required ten ticker weights.')
    allocation = {ticker: receipt_number12(config['allocation'][ticker]) for ticker in CIK9}
    cap = receipt_number12(config['cap'])
    seed = receipt_number12(config['seed'])
    cost_bp = receipt_number12(config['cost_bp'])
    with localcontext() as arithmetic:
        arithmetic.prec = 40
        weight_tolerance = Decimal('1e-12')
        if (seed <= 0 or cost_bp < 0 or not 0 < cap <= 1
                or any(not -weight_tolerance <= weight <= cap + weight_tolerance
                       for weight in allocation.values())
                or abs(sum(allocation.values()) - 1) > 2 * weight_tolerance):
            raise OptimizerReceiptError12('The locked allocation or starting capital is invalid.')
        net = seed / (1 + cost_bp / Decimal('10000'))
        receipts = []
        for mark in marks:
            if not day or mark['day'] != day:
                raise OptimizerReceiptError12('The saved closes are not consecutive exchange sessions.')
            raw_prices = mark['prices']
            if not isinstance(raw_prices, dict) or raw_prices.keys() != CIK9.keys():
                raise OptimizerReceiptError12('A saved close must contain exactly the ten study tickers.')
            prices = {ticker: receipt_number12(raw_prices[ticker]) for ticker in CIK9}
            if any(price <= 0 for price in prices.values()):
                raise OptimizerReceiptError12('A saved closing price must be positive.')

            start, fetched, recorded = (receipt_number12(mark[key]) for key in (
                'fetch_started_at', 'fetch_finished_at', 'observed_at'))
            eligible = max(optimizer_eligible_time12(day), registered_at)
            next_day = next_session9(day)
            if (not eligible <= start <= fetched <= recorded <= checked_at
                    or (next_day and recorded >= optimizer_eligible_time12(next_day))):
                raise OptimizerReceiptError12('A receipt has invalid collection timestamps.')
            provenance = receipt_source12(mark, day, next_day, fetched)

            if not receipts:
                optimizer_shares = {ticker: net * weight / prices[ticker]
                                    for ticker, weight in allocation.items()}
                equal_shares = {ticker: net / len(CIK9) / price for ticker, price in prices.items()}
            optimizer = sum(optimizer_shares[ticker] * price for ticker, price in prices.items())
            equal = sum(equal_shares[ticker] * price for ticker, price in prices.items())
            for stored, calculated in ((mark['basket'], optimizer), (mark['benchmark'], equal)):
                saved = receipt_number12(stored)
                tolerance = max(abs(calculated) * Decimal('1e-10'), Decimal('1e-7'))
                if saved <= 0 or abs(saved - calculated) > tolerance:
                    raise OptimizerReceiptError12('A portfolio balance does not match the locked shares.')

            gap = float((optimizer - equal) * 100 / seed)
            if not math.isfinite(gap):
                raise OptimizerReceiptError12('The return gap is outside the supported range.')
            receipts.append({
                'day': day, 'prices': {ticker: raw_prices[ticker] for ticker in CIK9},
                'feed': mark['source'], 'fetch_started_at': mark['fetch_started_at'],
                'fetch_finished_at': mark['fetch_finished_at'], 'observed_at': mark['observed_at'],
                'optimizer_value': mark['basket'], 'equal_weight_value': mark['benchmark'],
                'gap_percentage_points': round(gap, 8), **provenance,
            })
            day = next_day

    verdict = 'incomplete' if status == 'incomplete' else 'verified' if receipts else 'pending'
    return {
        'schema': OPTIMIZER_RECEIPT_SCHEMA12, 'status': verdict, 'study_hash': lock,
        'study_status': status, 'benchmark': config['benchmark'], 'entry_day': config['start'],
        'planned_closes': planned, 'verified_closes': len(receipts), 'receipts': receipts,
    }


def load_optimizer_study12(expected_hash=None):
    """Find a saved study by lock without opening a write transaction."""
    if not DB9.is_file():
        return None
    uri = DB9.resolve().as_uri() + '?mode=ro'
    with contextlib.closing(sqlite3.connect(uri, uri=True, timeout=5)) as conn:
        studies = read9(conn, FORWARD_STORES12['optimizer'], [])
    if not isinstance(studies, list):
        raise OptimizerReceiptError12('The local optimizer study archive is invalid.')
    if expected_hash is None or not studies:
        return studies[0] if studies else None
    matches = [saved for saved in studies
               if isinstance(saved, dict) and saved.get('hash') == expected_hash]
    if not matches:
        raise OptimizerReceiptError12('No saved optimizer study matches the requested lock.')
    if len(matches) > 1:
        raise OptimizerReceiptError12('More than one saved optimizer study matches the requested lock.')
    return matches[0]


def optimizer_report_audit12(lock):
    """Return just the verification verdict for the requested report."""
    if not isinstance(lock, str) or re.fullmatch(r'[0-9a-f]{64}', lock) is None:
        return {'status': 'invalid', 'error': 'A full locked study ID is required.'}
    try:
        study = load_optimizer_study12(lock)
        if study is None:
            raise OptimizerReceiptError12('No saved optimizer study matches the requested lock.')
        result = audit_optimizer_study12(study, lock)
        return {key: result[key] for key in ('status', 'study_hash', 'verified_closes', 'study_status')}
    except OptimizerReceiptError12 as error:
        return {'status': 'invalid', 'error': str(error)}
    except (OSError, sqlite3.Error, ValueError, TypeError, KeyError, ArithmeticError):
        return {'status': 'invalid', 'error': 'The optimizer study could not be read or verified.'}


def optimizer_receipt_cli12(argv):
    import argparse
    import sys

    parser = argparse.ArgumentParser(prog=Path(sys.argv[0]).name + ' --verify-optimizer',
                                     description='Verify recorded Axiom optimizer closes.')
    parser.add_argument('export', nargs='?', type=Path, help='Browser export to check. The default reads the local ledger.')
    parser.add_argument('--study-hash', help='Select a saved study by its exact SHA-256 lock or require that lock in an export.')
    args = parser.parse_args(argv)
    expected_hash = args.study_hash.lower() if args.study_hash is not None else None
    if expected_hash is not None and re.fullmatch(r'[a-f0-9]{64}', expected_hash) is None:
        parser.error('The study hash must have 64 hexadecimal characters.')

    try:
        if args.export is not None:
            study = json.loads(args.export.read_text(encoding='utf-8'))
        else:
            study = load_optimizer_study12(expected_hash)
        if study is None and args.export is None:
            result = {'schema': OPTIMIZER_RECEIPT_SCHEMA12, 'status': 'pending',
                      'message': 'No optimizer study has been saved.'}
        else:
            result = audit_optimizer_study12(study, expected_hash)
        code = {'verified': 0, 'pending': 2, 'incomplete': 1}[result['status']]
    except OptimizerReceiptError12 as error:
        result = {'schema': OPTIMIZER_RECEIPT_SCHEMA12, 'status': 'invalid', 'error': str(error)}
        code = 1
    except (OSError, sqlite3.Error, ValueError, TypeError, KeyError, ArithmeticError):
        result = {'schema': OPTIMIZER_RECEIPT_SCHEMA12, 'status': 'invalid',
                  'error': 'The optimizer study could not be read or verified.'}
        code = 1
    print(json.dumps(result, allow_nan=False, indent=2))
    return code
