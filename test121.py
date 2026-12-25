"""Regression tests for the real live-session defects (all model and feed responses mocked)."""
import io,json,tempfile,time,copy
from pathlib import Path
from unittest.mock import patch
import Axiom_125 as a
tmp=tempfile.TemporaryDirectory();a.DB9=Path(tmp.name)/'test.sqlite'
a.now9=lambda:a.dt.datetime.fromisoformat('2026-12-21T12:30:00').replace(tzinfo=a.NY)
calls=[]
def response(out):
    return io.BytesIO(json.dumps({'message':{'content':json.dumps(out)}}).encode())
def mock(req,timeout):
    calls.append(json.loads(req.data))
    return response({'choices':[{'source':'1','topic':'drivers'},{'source':'2','topic':'risk'}]})
for t in ('AMD','NVDA','INTC','MU','ON'):
    body=dict(ticker=t,refs=[['10-K',0],['10-Q',1]],query='What is driving performance?')
    with patch('urllib.request.urlopen',side_effect=mock):
        result=a.generate(body)
    assert result.startswith('Local model-selected research questions')
    assert all(e in result for e in a.sources(body))
    assert a.REVIEW121['drivers'] in result and a.REVIEW121['risk'] in result
    assert 'question' in json.loads(calls[-1]['messages'][1]['content'])
# All malformed, duplicate, extra-field and out-of-scope selections fail closed.
for out in [{'choices':[{'source':'0','topic':'drivers'}]},{'choices':[{'source':'1','topic':'bogus'}]},
            {'choices':[{'source':'1','topic':'drivers','text':'unsupported claim'}]},
            {'choices':[{'source':'1','topic':'drivers'},{'source':'1','topic':'risk'}]},
            {'choices':[{'source':1,'topic':'drivers'}]}, {'choices':[]}, {'choices':[{'source':'2','topic':'risk'}]}]:
    with patch('urllib.request.urlopen',side_effect=lambda *x,**kw:response(out)):
        assert not a.choice121({'1':'Exact excerpt'},('drivers','risk'),'test',2)
# Reporting period and SEC publication date are distinct. An explicit date/form scope gates inputs.
assert 'report period ended 2025-12-27' in a.sources(dict(ticker='AMD',refs=[['10-K',0]],filed_by='2026-02-04'))[0]
for scope in ({'filed_by':'2026-02-03'}, {'filing_type':'10-Q'}, {'filed_by':'2026-02-31'}):
    try:
        a.sources(dict(ticker='AMD',refs=[['10-K',0]],**scope))
    except ValueError:
        pass
    else:
        raise AssertionError(f'Invalid filing scope passed: {scope!r}')
# The second model uses its own loopback endpoint and may explicitly decline to select evidence.
from types import SimpleNamespace
def second_response(req, timeout):
    assert req.full_url == 'http://127.0.0.1:38082/v1/chat/completions'
    assert req.get_header('Authorization') == 'Bearer fixture-review-key'
    payload = json.loads(req.data)
    assert payload['model'] == 'neutrino-2' and payload['reasoning_effort'] == 'none'
    schema = payload['response_format']['json_schema']['schema']
    assert schema['properties']['choices']['minItems'] == 0
    return io.BytesIO(json.dumps({'choices':[{'message':{'content':'{"choices":[]}'}}]}).encode())

assert a.FilingReviewerRedirect121().redirect_request(None,None,302,'Found',{},'https://example.com') is None
filing = dict(ticker='AMD', refs=[['10-K', 0], ['10-Q', 1]], query='What drives performance?')
with patch.dict(a.os.environ, AXIOM_NEUTRINO_PORT='38082', AXIOM_NEUTRINO_API_KEY='fixture-review-key'):
    with patch('urllib.request.urlopen', side_effect=mock):
        assert a.generate(filing).startswith('Local model-selected research questions')
        assert calls[-1]['model'] == a.MODEL and calls[-1]['keep_alive'] == 0
        primary_context = calls[-1]['messages'][1]['content']
    with patch.object(a.urllib.request, 'build_opener', return_value=SimpleNamespace(open=second_response)):
        assert a.generate(dict(ticker='AMD',refs=[['10-K',0]],query='Unknown guidance',reviewer='second')).startswith(
            'Neutrino-2 did not select a supporting passage.')
with patch.dict(a.os.environ, AXIOM_NEUTRINO_PORT='bad', AXIOM_NEUTRINO_API_KEY=''):
    with patch('urllib.request.urlopen', side_effect=mock):
        assert a.generate(filing).startswith('Local model-selected research questions')
        assert calls[-1]['model'] == a.MODEL and 'keep_alive' not in calls[-1]
        assert calls[-1]['messages'][1]['content'] == primary_context
    assert a.generate(dict(ticker='AMD',refs=[['10-K',0]],query='Unknown guidance',reviewer='second')).startswith(
        'Configure the second local reviewer')

# The optional single-filing profile stays warm and maps weights without changing the app's default model.
single_profile = 'qwen2.5:7b-instruct-q3_K_M'
with patch.dict(a.os.environ, AXIOM_NEUTRINO_PORT='38082', AXIOM_NEUTRINO_API_KEY='fixture-review-key',
                AXIOM_FILING_SINGLE_MODEL=single_profile):
    with patch('urllib.request.urlopen', side_effect=mock):
        result = a.filing_request121(filing)
    payload = calls[-1]
    assert result['primary_model'] == payload['model'] == single_profile
    assert payload['keep_alive'] == '2m' and payload['options']['use_mmap'] is True
    assert payload['messages'][1]['content'] == primary_context
    with patch.object(a.urllib.request, 'build_opener', return_value=SimpleNamespace(open=second_response)):
        assert a.filing_request121(dict(filing, reviewer='second'))['draft'].startswith(
            'Neutrino-2 did not select a supporting passage.')
with patch.dict(a.os.environ, AXIOM_NEUTRINO_PORT='', AXIOM_NEUTRINO_API_KEY='', AXIOM_FILING_SINGLE_MODEL=single_profile):
    with patch('urllib.request.urlopen', side_effect=mock):
        assert a.filing_request121(filing)['primary_model'] == a.MODEL
        assert 'use_mmap' not in calls[-1]['options'] and 'keep_alive' not in calls[-1]

# A filing may cite the same relevant source twice. Keep the first valid question and avoid a needless retry.
repeated_source = {'choices':[{'source':'1','topic':'drivers'},{'source':'1','topic':'comparison'}]}
with patch('urllib.request.urlopen',side_effect=lambda *x,**kw:response(repeated_source)) as duplicate_call:
    duplicate_draft = a.generate(filing)
    assert a.REVIEW121['drivers'] in duplicate_draft and a.REVIEW121['comparison'] not in duplicate_draft
    assert a.sources(filing)[0] in duplicate_draft and duplicate_call.call_count == 1
invalid_repeated_source = {'choices':[{'source':'1','topic':'drivers'},{'source':'1','topic':'invented'}]}
with patch('urllib.request.urlopen',side_effect=lambda *x,**kw:response(invalid_repeated_source)):
    assert a.generate(filing).startswith('Source excerpts only')

# Queue processing validates every snapshot first, keeps Qwen warm, and releases it once before Neutrino.
queue = [dict(ticker='NVDA', refs=[['10-Q', 192]], query='What drove gross margin?',
              filing_type='10-Q', filed_by='2026-12-19'),
         dict(ticker='INTC', refs=[['10-Q', 185]], query='What drove server revenue?',
              filing_type='10-Q', filed_by='2026-12-19')]
events = []
def primary_batch_reply(req, timeout):
    body = json.loads(req.data)
    assert body['model'] == a.MODEL and body['keep_alive'] == '2m'
    packet = json.loads(body['messages'][1]['content'])
    events.append(('primary', packet))
    return response({'choices':[{'source':'1','topic':'drivers'}]})

def release_once():
    events.append(('release', None))
    return True

def secondary_batch_reply(req, timeout):
    body = json.loads(req.data)
    assert body['model'] == 'neutrino-2'
    events.append(('second', json.loads(body['messages'][1]['content'])))
    return io.BytesIO(json.dumps({'choices':[{'message':{'content':'{"choices":[{"source":"1","topic":"drivers"}]}'}}]}).encode())

with patch.dict(a.os.environ, AXIOM_NEUTRINO_PORT='38082', AXIOM_NEUTRINO_API_KEY='fixture-review-key'), \
        patch('urllib.request.urlopen',side_effect=primary_batch_reply), \
        patch.object(a, 'release_batch_primary121', side_effect=release_once), \
        patch.object(a.urllib.request, 'build_opener', return_value=SimpleNamespace(open=secondary_batch_reply)):
    for invalid in (queue + [queue[0]] * 3, [queue[0], dict(queue[1], filed_by='2020-01-01')]):
        try:
            a.filing_review_batch121(invalid)
        except ValueError:
            pass
        else:
            raise AssertionError('Invalid batch should fail before any model call')
    assert not events
    a.COMMITTEE_LOCK.acquire()
    try:
        assert 'busy' in a.filing_review_batch121(queue)['error'] and not events
    finally:
        a.COMMITTEE_LOCK.release()
    reviews = a.filing_request121({'op':'batch','items':queue})['results']
    assert [key for key,_ in events] == ['primary','primary','release','second','second']
    assert events[:2][0][1] == events[3][1] and events[1][1] == events[4][1]
    for item, result in zip(queue, reviews):
        assert (result['ticker'], result['query']) == (item['ticker'], item['query'])
        assert all(a.sources(item)[0] in result[key] for key in ('primary','secondary'))
    events.clear()
    with patch.object(a, 'release_batch_primary121', return_value=False):
        assert all('could not start' in row['secondary'] for row in a.filing_review_batch121(queue)['results'])
    assert [key for key,_ in events] == ['primary','primary']
    events.clear()
    def release_between_profiles(model=None, *, only_if_loaded=False):
        events.append(('release', (model, only_if_loaded)))
        return True

    with patch.dict(a.os.environ, AXIOM_FILING_SINGLE_MODEL=single_profile), \
            patch.object(a, 'release_batch_primary121', side_effect=release_between_profiles):
        assert len(a.filing_review_batch121(queue)['results']) == 2
    assert events[0] == ('release', (single_profile, True))
    assert [key for key,_ in events] == ['release','primary','primary','release','second','second']

# Two bad numeric model responses, then a valid role-scoped guided selection.
def bad_then_good(req,timeout):
    p=json.loads(req.data)
    assert 'keep_alive' not in p
    if 'choices' in p['format'].get('properties',{}):
        ctx=json.loads(p['messages'][1]['content'])
        assert set(ctx['evidence'])=={'C','D'}
        return response({'choices':[{'source':'C','topic':'headlines'}]})
    return response({'text':'Sales increased 300% in a single day.', 'sources':['C']})
with patch.dict(a.os.environ, AXIOM_NEUTRINO_PORT='38082', AXIOM_NEUTRINO_API_KEY='fixture-review-key'), \
        patch('urllib.request.urlopen',side_effect=bad_then_good):
    result=a.committee({'role':'events','ticker':'AMD','question':'News?','evidence':{'C':'Unverified headline','D':'Filing metadata only','A':'Irrelevant annual facts'}})
assert result['mode']=='guided' and result['sources']==['C'] and result['text']==a.REVIEW121['headlines']
assert a.qualitative12(result['text']) and result['text'].endswith('?')
# Completed acquisition selects only I/K, and no fabricated acquisition terms.
with patch('urllib.request.urlopen',side_effect=lambda *x,**kw:response({'choices':[{'source':'C','topic':'event'}]})):
    assert a.guided_role121('events',{'C':'headline','K':'Structured acquisition facts · completed'}, {}, 'test') is None
# The old bundled data stays unchanged; quote/news joins are isolated and date-stamped.
frozen=copy.deepcopy(a.OFFLINE12)
with a.db9() as c:
    for i,t in enumerate(a.CIK9):
        quote={'day':'2026-12-18','price':100+i,'change':.01}
        a.put9(c,'p'+t,{'data':quote,'ok':time.time()})
        a.put9(c,'n'+t,{'data':[{'day':'2026-12-18','title':t+' mock headline','url':'https://example.org'}],'ok':time.time()})
for i,t in enumerate(a.CIK9):
    r=a.explore12({'op':'read','ticker':t})
    assert r['price']['price']==100+i and r['price_source']=='Monitor cache' and r['price_current_now']
    assert r['news'][0]['title']==t+' mock headline' and r['news_source']=='Monitor cache'
    assert r['name']!=t
assert frozen==a.OFFLINE12
assert not a.explore12({'op':'read','ticker':'ZZZZ'}).get('price')
a.now9=lambda:a.dt.datetime.fromisoformat('2026-12-22T12:30:00').replace(tzinfo=a.NY)
assert not a.explore12({'op':'read','ticker':'AMD'})['price_current_now']
# Model offline, no hidden claim of success.
with patch('urllib.request.urlopen',side_effect=OSError('offline')):
    result=a.generate(dict(ticker='AMD',refs=[['10-K',0]],query='test'))
assert result.startswith('Source excerpts only')
print('PASS: 5 filing workflows, 7 malformed selection classes, role fallback, acquisition source constraint, 10 ticker cache isolation, stale quote flag, no model false-success.')
with a.db9() as c:a.put9(c,'company12:AMD',a.OFFLINE12['ON'])
assert a.explore12(dict(op='read',ticker='AMD'))['ticker']=='AMD'
print('Cross-issuer cache mismatch rejected')
with a.db9() as c:
 a.put9(c,'pAMD',dict(ok=time.time()+7200,data=dict(day='2026-12-21',bars={'2026-12-18':90,'2026-12-21':100},price=100,splits={})))
 a.put9(c,'book',dict(cash=100000,hold={},orders=[dict(ticker='AMD',side='buy',date='2026-12-19',amount=1000,status='pending')]))
result=a.monitor9(dict(ticker='AMD',op='read'))
assert result['book']['cash']==100000 and result['book']['orders'][0]['status']=='pending'
assert sum('capex' in row['metrics'] for x in a.OFFLINE12.values() for row in x['annual'])==29
print('Future timestamp settlement rejected, 29 capex rows accounted for')
