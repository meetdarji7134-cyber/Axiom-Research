"""Actual loopback HTTP handler check, isolated no-network database fixture."""
import Axiom_125 as a, tempfile, threading, json
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
tmp=tempfile.TemporaryDirectory();a.DB9=Path(tmp.name)/'test.sqlite'
a.now9=lambda:a.dt.datetime(2026,12,21,13,tzinfo=a.NY)
srv=a.ThreadingHTTPServer(('127.0.0.1',0),a.Handler);a.HOST='127.0.0.1:'+str(srv.server_port)
threading.Thread(target=srv.serve_forever,daemon=True).start()
base='http://'+a.HOST
def post(path,data,origin=base):
 req=Request(base+path,json.dumps(data).encode(),{'Content-Type':'application/json','Origin':origin})
 with urlopen(req,timeout=10) as r:return json.load(r)
with urlopen(base,timeout=10) as res:
 page=res.read().decode()
 assert 'Company explorer' in page and 'Research validation' in page and '12.0' in page
for t in a.CIK9:
 d=post('/explore',{'ticker':t,'op':'read'});assert d['ticker']==t and d['annual']
assert post('/explore',{'ticker':'INVALID','op':'read'})['annual']==[]
assert post('/explore',{'ticker':'../','op':'read'})['error']
assert post('/forward',{'op':'read'})['studies']==[]
assert post('/forward',{'op':'register'})['studies'][0]['status']=='waiting'
assert post('/forward',{'op':'register'})['error']
assert post('/optimizer-feed',{'op':'connect'})['error']=='Enter the Alpaca key ID and secret.'
for route in ('/draft','/committee','/monitor','/history','/explore','/forward','/optimizer-feed'):
 for invalid in (None, []):
  assert post(route,invalid)['error']=='Invalid request or incompatible data. Check inputs and retry.', route
for route,body in (('/forward',{'op':'read'}),('/optimizer-feed',{'op':'connect'})):
 try:post(route,body,'https://external.example')
 except HTTPError as ex:assert ex.code==403
 else:raise AssertionError('Cross-origin request accepted: '+route)
srv.shutdown()
print('PASS actual HTTP: launch page, 10 explorer tickers, unknown symbol, input validation, prospective registration, duplicate registration, independent connection route and cross-origin rejection.')
