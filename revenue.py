"""Match original annual revenue to each frozen accession. Use the same raw Company Facts cache as ingest.py."""
import os,json,datetime as dt
from pathlib import Path
src=json.loads(Path('snapshot.json').read_text())
out={}
for name,group in zip(src['names'],src['filings']):
 raw=json.loads((Path(os.getenv('AXIOM_CACHE','cache'))/(name+'.json')).read_text())
 assert int(raw['cik'])==group[0]['cik']
 facts=raw['facts']['us-gaap']
 for r in group:
  for tag in ('RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet','RevenueFromContractWithCustomerIncludingAssessedTax'):
   values={x['val'] for x in facts.get(tag,{}).get('units',{}).get('USD',[]) if x['accn']==r['acc'] and x['end']==r['end'] and x['filed']==r['filed'] and x['form']=='10-K' and 358<=(dt.date.fromisoformat(x['end'])-dt.date.fromisoformat(x['start'])).days<=372}
   if values:
    assert len(values)==1 and min(values)>0
    out[r['acc']]=[values.pop(),tag]
    break
  else: print('missing',name,r['fy'],r['acc'])
 print(name,[out.get(r['acc'],[0])[0]/1e6 for r in group])
assert len(out)==sum(map(len,src['filings']))
Path('revenue.json').write_text(json.dumps(out))
