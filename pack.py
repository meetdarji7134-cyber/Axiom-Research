from pathlib import Path
import gzip,base64,json
from subprocess import check_output
import Axiom_43 as legacy
from coverage12 import derived12
p=Path('Axiom_43.py').read_text()
raw=gzip.decompress(base64.b64decode(p.split("gzip.decompress(base64.b64decode(b'")[1].split("'")[0])).decode()
raw=raw.replace('<style>', '<link rel="icon" href="data:,"><style>', 1)
# Prevent stale per-issuer URLs from leaking into valuation, CSV and evidence links.
start=raw.index('const data=')+len('const data=')
records,size=json.JSONDecoder().raw_decode(raw[start:])
snapshot=json.loads(Path('snapshot.json').read_text())
data_fixture=snapshot.get('data_fixture')
for r in records:
    group=snapshot['filings'][snapshot['names'].index(r['ticker'])]
    f=next(x for x in group if x['acc']==r['accession'])
    assert (r['filed'],r['end'],r['fy'])==(f['filed'],f['end'],f['fy'])
    acc=f['acc']
    r['source']=f"https://www.sec.gov/Archives/edgar/data/{f['cik']}/{acc.replace('-','')}/{acc}-index.htm"
assert len({r['source'] for r in records})==len(records)==25
raw=raw[:start]+json.dumps(records)+raw[start+size:]
choices={'AMD':[330,230,122,98],'NVDA':[377,378,192,179],'INTC':[207,198,185,184],'MU':[109,355,83,84],'ON':[302,305,149,143]}
packs={}
for t,indices in choices.items():
    packs[t]={}
    for key,idx in zip('ABCD',indices):
        d=legacy.DOCS[t,'10-K' if key<'C' else '10-Q']
        packs[t][key]=dict(form=d['form'],date=d['date'],end=d['end'],url=d['url'],no=idx+1,text=d['lines'][idx])
def read(f):return Path(f).read_text()
rev=json.loads(read('revenue.json'))
baseline={}
for t,group in zip(snapshot['names'],snapshot['filings']):
    baseline[t]=[dict(end=f['end'],filed=f['filed'],revenue=rev[f['acc']][0],cf=f['cf'],url=f"https://www.sec.gov/Archives/edgar/data/{f['cik']}/{f['acc'].replace('-','')}/{f['acc']}-index.htm") for f in group if f.get('acc') in rev and f.get('cf') is not None]

names121={'AMD':'Advanced Micro Devices','NVDA':'NVIDIA','INTC':'Intel','MU':'Micron Technology','ON':'onsemi','TXN':'Texas Instruments','QCOM':'Qualcomm','ADI':'Analog Devices','AMAT':'Applied Materials','LRCX':'Lam Research'}
supplement=json.loads(read('supplement.json'))
offline={}
for t,group in zip(snapshot['names'][:10],snapshot['filings']):
    annual=[]
    for f in group[-6:]:
        acc=f['acc'];url=f"https://www.sec.gov/Archives/edgar/data/{f['cik']}/{acc.replace('-','')}/{acc}-index.htm"
        m={k:dict(value=f[x],unit='USD/shares' if x=='eps' else 'USD',tag=f.get(x+'Tag',x)) for k,x in [('assets','assets'),('operating_income','op'),('net_income','net'),('operating_cash_flow','cf'),('diluted_eps','eps')] if f.get(x) is not None}
        if acc in rev:m['revenue']=dict(value=rev[acc][0],unit='USD',tag=rev[acc][1])
        r=next((r for r in records if r['accession']==acc),None)
        if r:
            for k,x,tag in [('capex','capex','capex_tag'),('equity','equity','equity_tag'),('cash','cash_balance',None)]:
                if r.get(x) is not None:m[k]=dict(value=r[x],unit='USD',tag=r.get(tag,'Historical balance-sheet cash'))
        for key,value in supplement.get(acc,{}).items():m.setdefault(key,value)
        annual.append(dict(period=f['end'],filed=f['filed'],accession=acc,url=url,metrics=m))
    offline[t]=dict(ticker=t,name=names121[t],cik=group[-1]['cik'],status='Bundled original annual filing snapshot. Refresh for current SEC evidence.',cut='2026-12-19',annual=derived12(annual),filings=[dict(form='10-K',filed=r['filed'],period=r['period'],url=r['url']) for r in annual[::-1]])
bundled_companies='\nconst bundledCompanies12='+json.dumps(offline,separators=(',',':'),allow_nan=False).replace('<',r'\u003c')+';\n'
stress_engine=read('simulation.js')
stress_worker=stress_engine+'''
self.onmessage = ({data}) => {
  try { self.postMessage({summary: self.AxiomStress.run(data)}); }
  catch (error) { self.postMessage({error: error.message}); }
};
'''
stress_script=';\n'+stress_engine+'\nconst stressWorkerSource='+json.dumps(stress_worker).replace('<',r'\u003c')+';\n'+read('stress-page.js')
stress_view='<style>'+read('stress.css')+'</style>'+read('stress.htm')
optimizer_plan_json=check_output(['node','optimizer-plan.cjs'],text=True)
optimizer_plan=json.loads(optimizer_plan_json)
optimizer_view='<style>'+read('optimizer-workspace.css')+'</style>'+read('optimizer-workspace.htm')
coverage_view=read('coverage12.htm').replace('<!-- optimizer-workspace -->',optimizer_view,1)
optimizer_script='\nconst optimizerForwardPlan='+optimizer_plan_json+';\n'+read('optimizer-validation.js')+read('optimizer-view.js')
script="(()=>{const history5="+read('history.json')+";\n"+read('engine.js')+read('backtest.js')+';const source55='+read('snapshot.json')+';'+read('optimizer.js')+read('factors.js')+read('lab55.js')+';const passages6='+json.dumps(packs).replace('<',r'\u003c')+';'+read('committee.js')+read('book.js')+read('portfolio.js')+';const revenue8='+read('revenue.json')+';'+read('research.js')+read('study.js')+read('monitor.js').replace('tab.click();', 'tab.click();\n'+read('team.js')+read('events11.js')+read('sync105.js')+bundled_companies+read('coverage12.js')+'\n')+stress_script+optimizer_script+read('workspace.js')+"})();"
# Bundle the pinned browser release so the interactive chart works from a local file.
anime_bundle = read('vendor/animejs/anime.umd.min.js')
anime_license = read('vendor/animejs/LICENSE.md')
assert '</script' not in anime_bundle.lower() and '*/' not in anime_license
anime_script = '<script>/*\n' + anime_license + '\n*/\n' + anime_bundle + '</script>'
raw=raw.replace('Draft cited analysis','Select cited research questions').replace('Use your installed Ollama model to analyze the first four passages. Check each citation.','Use local Ollama to select research questions tied to original passages. Verify the evidence.').replace('<div id=lab>',stress_view+read('team.htm')+coverage_view+read('monitor.htm')+read('study.htm')+read('portfolio.htm')+read('committee.htm')+read('factor.htm')+read('panel.htm')+'<div id=lab>').replace('</html>',anime_script+'<script>'+script+'</script></html>')
# Keep the bundled filing search and replace its model request and stale-response handling.
filing_review_start=raw.index("el('generate').onclick=async()=>{")
filing_review_end=raw.index("el('saveBrief').onclick",filing_review_start)
raw=raw[:filing_review_start]+read('filing-review.js')+raw[filing_review_end:]
legacy_filing_review='<section><h2>Local AI</h2><p id=localinfo></p><button id=generate hidden>Select cited research questions</button><pre id=reply></pre></section>'
filing_review_section='''<style>
#filing-review-grid, .filing-review-columns {
  display:grid;
  grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr));
  gap:14px;
}
#filing-review-grid > div, .filing-review-columns > div {
  min-width:0;
  padding:14px;
  border:1px solid var(--axiom-rule,#d8e2e0);
  border-radius:6px;
}
#filing-review-grid h3, .filing-review-columns h4 { margin:0 0 10px; }
#filing-review-grid pre, .filing-review-columns pre { overflow-wrap:anywhere; white-space:pre-wrap; }
#filing-review-grid pre:empty { margin:0; }
#filing-review-queue { margin-top:16px; padding-top:12px; border-top:1px solid var(--axiom-rule,#d8e2e0); }
#filing-review-queue-list { margin:0 0 10px; padding:0; list-style:none; }
#filing-review-queue-list li {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:12px;
  padding:8px 0;
  border-bottom:1px solid var(--axiom-rule,#d8e2e0);
}
#filing-review-queue-list li p { margin:3px 0 0; overflow-wrap:anywhere; }
#filing-review-queue-list li div { min-width:0; }
#filing-review-queue-status { margin:8px 0; }
#filing-review-results article { margin-top:14px; }
#filing-review-results article h3 { margin-bottom:4px; }
#filing-review-results article > p { margin-top:0; overflow-wrap:anywhere; }
</style>
<section id=filing-review aria-labelledby=filing-review-heading>
  <h2 id=filing-review-heading>Local filing review</h2>
  <p id=localinfo></p>
  <div id=filing-review-grid>
    <div id=filing-review-primary>
      <h3 id=filing-primary-heading>Primary review &middot; Ollama</h3>
      <button id=generate hidden>Select cited research questions</button>
      <button id=queue-filing-review type=button hidden>Queue filing review</button>
      <pre id=reply role=status aria-labelledby=filing-primary-heading></pre>
    </div>
    <div id=filing-review-secondary hidden>
      <h3 id=filing-secondary-heading>Second review &middot; Neutrino-2</h3>
      <button id=review-secondary>Check with local Neutrino-2</button>
      <pre id=reply-secondary role=status aria-labelledby=filing-secondary-heading></pre>
    </div>
  </div>
  <div id=filing-review-queue hidden role=region aria-labelledby=filing-review-queue-heading>
    <h3 id=filing-review-queue-heading>Queued filing reviews</h3>
    <ul id=filing-review-queue-list></ul>
    <button id=run-queued-reviews type=button disabled>Run queued reviews</button>
    <p id=filing-review-queue-status role=status></p>
    <div id=filing-review-results></div>
  </div>
</section>
'''
assert raw.count(legacy_filing_review) == 1 and raw.count('<div id=work>') == 1
raw=raw.replace(legacy_filing_review,'',1).replace('<div id=work>',filing_review_section+'<div id=work>',1)
raw=raw.replace("serial++;hits=[];query=el('query').value.trim();el('reply').textContent='';", "serial++;hits=[];query=el('query').value.trim();el('reply').textContent='';clearSecondFilingReview();",1)
raw=raw.replace("el('generate').disabled=!hits.length;el('saveBrief').disabled=!hits.length;", "filingScopeReady=Boolean(hits.length);updateFilingReviewControls();el('saveBrief').disabled=!hits.length;",1)
raw=raw.replace("el('query').oninput=()=>{el('generate').disabled=el('saveBrief').disabled=true};", "el('query').oninput=()=>{serial++;filingScopeReady=false;el('reply').textContent='';clearSecondFilingReview();updateFilingReviewControls();el('saveBrief').disabled=true};",1)
assert raw.count('<div id=switch>') == 1
fixture_notice='<p role="note"><strong>Synthetic market data.</strong> Prices and results in this build are for testing.</p>' if data_fixture else ''
raw=raw.replace('<div id=switch>',fixture_notice+read('workspace.htm')+'<div id=switch>',1)
p=p[:p.index('PAGE=gzip')]+'PAGE=gzip.decompress(base64.b64decode('+repr(base64.b64encode(gzip.compress(raw.encode(),mtime=0)))+'))\n'+p[p.index('PAGE=PAGE'):]
# The guided Filing Analyst owns filing evidence and model selection in this build.
p=p[:p.index('\ndef sources(')]+p[p.index('\nclass Handler('):]
p=p.replace('4.3','12.5').replace('class Handler(',read('integrity.py')+read('committee.py')+read('guided121.py')+'\nDATA_FIXTURE12='+repr(data_fixture)+'\n'+read('monitor.py')+read('filings105.py')+'\nBASE11='+repr(baseline)+'\n'+read('events11.py')+read('coverage12.py')+'\nOFFLINE12='+repr(offline)+'\nOPTIMIZER_FORWARD_PLAN12='+repr(optimizer_plan)+'\n'+read('forward12.py')+'\nclass Handler(')
p=p.replace("self.path!='/draft'","self.path not in ('/draft','/committee','/monitor','/history','/explore','/forward','/optimizer-feed')")
p=p.replace("if not 0<n<8000","if not 0<n<(1024 if self.path=='/optimizer-feed' else 95000)")
p=p.replace("result={'draft':generate(json.loads(self.rfile.read(n)))}","""body=json.loads(self.rfile.read(n))
            if not isinstance(body,dict):raise ValueError('JSON object required')
            if self.path=='/optimizer-feed':
                result=optimizer_independent_connect12(body)
            else:
                result=explore12(body) if self.path=='/explore' else forward12(body) if self.path=='/forward' else history105(body) if self.path=='/history' else monitor9(body) if self.path=='/monitor' else committee(body) if self.path=='/committee' else filing_request121(body)""")
p=p.replace("        self.send_header('Content-Length'", "        if self.path=='/optimizer-feed':self.send_header('Cache-Control','no-store')\n        self.send_header('Content-Length'")
p=p.replace("except OSError:\n            result=", "except (OSError,sqlite3.Error):\n            if self.path=='/monitor':return self.send_body(json.dumps({'error':'Local account storage unavailable. Check folder permissions.'}).encode())\n            result=")
p=p.replace('        self.wfile.write(b)','        try:self.wfile.write(b)\n        except (BrokenPipeError,ConnectionResetError):pass')
p=p.replace("            result={'error':'Invalid filing selection. Refresh this page and run Search again.'}","            result={'error':'Invalid request or incompatible data. Check inputs and retry.'}")
p=p.replace("        self.send_body(json.dumps(result).encode())","        self.send_body(json.dumps(result,allow_nan=False).encode())")
p=p.replace("if __name__=='__main__':",read('optimizer_backup.py')+'\n'+read('optimizer_independent.py')+'\n'+read('optimizer_collect.py')+'\n'+read('optimizer_receipt.py')+'\n'+read('optimizer_service.py')+'\n'+read('selfcheck.py')+"""
if __name__=='__main__':
    import sys
    args=sys.argv[1:]
    if args==['--self-check']:
        selfcheck124()
        raise SystemExit(0)
    if args==['--collect-optimizer']:
        print(json.dumps(collect_optimizer12(),allow_nan=False))
        raise SystemExit(0)
    if args and args[0]=='--verify-optimizer':
        raise SystemExit(optimizer_receipt_cli12(args[1:]))
    if len(args)==2 and args[0]=='--serve-optimizer':
        port=int(args[1])
        if not 1024<=port<=65535:raise SystemExit('Choose a loopback port from 1024 to 65535.')
        serve_optimizer12(port)
        raise SystemExit(0)
""")
Path('Axiom_125.py').write_text(p)
import Axiom_125
Path('Axiom_125.html').write_bytes(Axiom_125.PAGE)
