const fm=data55(source55),sym=source55.names;
const ms=[...fm.plan.keys()].map(i=>fm.dates[i].slice(0,7));
for(const k of ['from55','to55'])$(k).innerHTML=ms.map(v=>'<option>'+v+'</option>').join('');
$('n55').innerHTML=all10.map(i=>'<option>'+(i+1)+'</option>').join('');
$('strategy55').innerHTML=options(strategies);
$('stock55').innerHTML=options(sym.slice(0,10));
let sim55,settings55,removed55;
const terminal=b=>b.nav.at(-1);
const cards55=pairs=>pairs.map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('');
function fig55(){
 if(!sim55||!$('chart55').clientWidth)return;
 const w=$('chart55').clientWidth,h=232,colors=['#006d60','#bd5615','#4e62a2','#85648f'];
 const list=[...new Set([+$('strategy55').value,5,6,7])],books=list.map(j=>sim55.books[j]);
 const hi=Math.max(...books.flatMap(x=>x.nav))*1.02;
 let out='';
 for(let i=0;i<=4;i++){
  const y=205-48*i;
  out+='<path d="M52 '+y+' H'+w+'" stroke="#dae4e2"/><text x="47" y="'+(y+4)+'" font-size="11" fill="#49625f" text-anchor="end">'+(i*hi/4).toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1})+'</text>';
 }
 const x=i=>52+i/(sim55.dates.length-1)*(w-64);
 for(let j=0;j<=3;j++){
  const i=Math.round(j*(sim55.dates.length-1)/3);
  out+='<text x="'+x(i)+'" y="226" font-size="11" fill="#49625f" text-anchor="'+(j===0?'start':j===3?'end':'middle')+'">'+sim55.dates[i].slice(0,7)+'</text>';
 }
 books.forEach((b,j)=>{out+='<polyline stroke="'+colors[j]+'" fill="none" stroke-width="'+(j===0?2.6:1.3)+'" points="'+b.nav.map((n,i)=>x(i).toFixed(2)+','+(205-192*n/hi).toFixed(2)).join(' ')+'"/>'});
 $('legend55').innerHTML=books.map((b,j)=>'<span style="border-color:'+colors[j]+'">'+b.name+'</span>').join('');
 $('chart55').innerHTML=out;
}
function explain55(){
 const r=sim55.steps[+$('pick55').value].rows[+$('stock55').value],f=r.f;
 const mn=x=>(x/1e6).toLocaleString('en-US',{maximumFractionDigits:2});
 const url='https://www.sec.gov/Archives/edgar/data/'+f.cik+'/'+f.acc.replaceAll('-','')+'/'+f.acc+'-index.htm';
 $('explain55').innerHTML='<p><a target="_blank" rel="noopener" href="'+url+'">'+sym[r.k]+' 10-K ↗</a> · year ended '+f.end+' · filed '+f.filed+'</p>'+
 '<p><b>Value</b> &nbsp; '+(f.epsTag.startsWith('Income')?'Continuing operations EPS':'Diluted EPS')+' $'+f.eps.toFixed(2)+(f.factor>1?' ÷ '+f.factor+' for splits':'')+' ÷ $'+r.price.toFixed(3)+' closing price = '+pc(r.v)+'</p>'+
 '<p><b>Cash quality</b> &nbsp; ('+mn(f.cf)+' cash flow − '+mn(f.net)+' earnings) ÷ '+mn(f.assets)+' assets = '+pc(r.q)+'</p>'+
 '<p><b>Profitability</b> &nbsp; '+mn(f.op)+' operating income ÷ '+mn(f.assets)+' assets = '+pc(r.p)+'</p>'+
 '<p><b>Composite</b> &nbsp; ('+[r.vRank,r.qRank,r.pRank].map(x=>(x*100).toFixed(1)).join(' + ')+') ÷ 3 = '+(r.score*100).toFixed(1)+' points</p><small>Financial amounts in USD millions except per-share figures. Calculations use unrounded inputs.</small>';
}
function frame55(){
 const j=+$('strategy55').value,i=+$('pick55').value,s=sim55.steps[i],w=s.weights[j];
 const sortKey=['score','v','q','p'][j];
 const sorted=[...s.rows].sort((a,b)=>sortKey?b[sortKey]-a[sortKey]:w[b.k]-w[a.k]);
 $('timeline55').textContent='Signal '+s.signal+' → '+(j>=6&&i?'hold through ':'trade at close ')+s.fill+' · '+usd(s.fees[j]||0)+' in costs.';
 $('weights55').textContent=strategies[j]+' · '+w.map((v,k)=>v>.00001?sym[k]+' '+pc(v):'').filter(Boolean).join('  /  ');
 if(j===4){
  const ids=s.rows.map(r=>r.k),cov=ids.map(k=>ids.map(l=>s.cov[k][l]));
  const proof=AxiomOptimizer.explain(cov,ids.map(k=>w[k]));
  $('weights55').textContent+=' · Estimated annual volatility '+pc(proof.annualizedVolatility)+'. Risk share uses the joint price movements through the signal close.';
  matrix('rank55',['Ticker','Target','Risk share','Stock volatility','Correlation with portfolio','Why this weight?'],sorted.map(r=>{
   const asset=proof.assets[ids.indexOf(r.k)];
   return [sym[r.k],pc(asset.weight),pc(asset.riskShare),pc(asset.annualizedVolatility),dec(asset.portfolioCorrelation),optimizerWeightReason(asset,.35)];
  }));
 }else{
  matrix('rank55',['Ticker','Filed','Earnings yield','Cash quality','Profitability','Score / 100','Target'],sorted.map(r=>[sym[r.k],r.f.filed,pc(r.v),pc(r.q),pc(r.p),(r.score*100).toFixed(1),w[r.k]>.00001?'<span class=badge>'+pc(w[r.k])+'</span>':'—']));
 }
 explain55();
 const [short,long]=s.market.rates;
 $('rates55').innerHTML=cards55([['2-year yield',dec(short)+'%'],['10-year yield',dec(long)+'%'],['10Y minus 2Y',Math.round((long-short)*100)+' bp']]);
 $('ratetext55').textContent='Treasury observation on '+s.market.ydate+' · '+(short>long?'inverted curve':short===long?'flat curve':'positive slope')+'. The selected portfolio returned '+pc(s.after[j]/s.before[j]-1)+' in '+s.fill.slice(0,7)+'.';
}
function view55(){
 const {books,steps}=sim55,j=+$('strategy55').value,b=books[j],c=settings55;
 $('heading55').textContent=c.from+' to '+c.to;
 $('cards55').innerHTML=cards55([['Ending wealth',usd(terminal(b))],['Total return',pc(b.stats.total)],['Worst drawdown',pc(b.stats.dd)]]);
 const gap=k=>{const d=terminal(b)-terminal(books[k]);return Math.abs(d)<.01?'matched '+books[k].name:usd(Math.abs(d))+(d<0?' behind ':' ahead of ')+books[k].name};
 $('takeaway55').textContent=b.name+' · '+(j===5?gap(7):gap(5))+' · '+(j===6?gap(7):gap(6))+'. Drawdown trough on '+b.stats.trough+'.';
 const max=Math.max(...books.map(terminal));
 matrix('scores55',['Portfolio','Ending wealth','CAGR','Drawdown','Sharpe','Costs','Volatility','Sortino','Alpha','Beta'],books.map(x=>[x.name,usd(terminal(x))+'<span class=bar55 style="width:'+100*terminal(x)/max+'%"></span>',pc(x.stats.cagr),pc(x.stats.dd),dec(x.stats.sharpe),usd(x.cost),pc(x.stats.vol),dec(x.stats.sortino),pc(x.stats.alpha),dec(x.stats.beta)]),j);
 fig55();frame55();
 matrix('regime55',['Curve','Months',strategies[j]+' avg','SOXX avg','SPY avg'],[false,true].map(inverted=>{
   const group=steps.filter(s=>(s.market.rates[1]<s.market.rates[0])===inverted);
   return [inverted?'Inverted':'Non-inverted',group.length,...[j,6,7].map(k=>group.length?pc(avg(group.map(s=>s.after[k]/s.before[k]-1))):'—')];
 }));
 const k=j<6?j:0;
 const diffs=removed55.map(x=>x[k]-x[6]);
 $('robust55').textContent='Remove one stock, repeat the whole test and compare '+strategies[k]+' with SOXX. It finished ahead in '+diffs.filter(x=>x>0).length+' of 10 tests. '+(c.n===10?'The remaining nine are all held by ranked strategies.':'')+(j>=6?' ETF selections show the composite test.':'');
 matrix('drop55',['Excluded',strategies[k],'Difference vs SOXX','Equal weight'],removed55.map((x,i)=>[sym[i],usd(x[k]),usd(diffs[i]),usd(x[5])]));
}
function execute55(){
 $('results55').hidden=true;
 const c={from:$('from55').value,to:$('to55').value,seed:+$('seed55').value,n:+$('n55').value,bp:+$('bp55').value};
 if(c.from>c.to){$('hint55').textContent='Choose an end month on or after the start.';return}
 $('hint55').textContent='Replaying portfolios and ten exclusion tests…';
 try{
  settings55=c;sim55=run55(fm,c);
  removed55=all10.map(omit=>run55(fm,{...c,omit,n:Math.min(c.n,9)}).books.map(terminal));
  $('pick55').innerHTML=options(sim55.steps.map(s=>s.fill.slice(0,7)));
  $('hint55').textContent=sim55.steps.length+' months · '+c.bp+' bp per side · top '+c.n+' for ranked strategies';
  $('results55').hidden=false;view55();
 }catch(error){$('hint55').textContent=error.message}
}
function defaults55(){
 $('inputs55').reset();$('strategy55').value='0';$('from55').value='2021-01';$('to55').value='2025-12';$('n55').value='3';execute55();
}
function file55(name,text){
 const a=document.createElement('a');a.download='Axiom55-'+settings55.from+'-'+settings55.to+'-'+name;
 a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$('export55').onclick=()=>file55('decisions.csv',csv([['signal','execution','ticker','filed','accession','eps_tag','eps','split_factor','price','cash_flow','net_income','assets','operating_profit','value','quality','profitability','score','yield_date','2y_pct','10y_pct',...strategies.slice(0,6)],...sim55.steps.flatMap(s=>s.rows.map(r=>[s.signal,s.fill,sym[r.k],r.f.filed,r.f.acc,r.f.epsTag,r.f.eps,r.f.factor,r.price,r.f.cf,r.f.net,r.f.assets,r.f.op,r.v,r.q,r.p,r.score,s.market.ydate,...s.market.rates,...s.weights.slice(0,6).map(w=>w[r.k])]))]));
$('values55').onclick=()=>file55('wealth.csv',csv([['date',...strategies],...sim55.dates.map((d,i)=>[d,...sim55.books.map(x=>x.nav[i].toFixed(6))])]));
$('notes55').onclick=()=>file55('notes.txt',['Axiom 5.5 • Historical research',JSON.stringify(settings55),...['takeaway55','scores55','timeline55','weights55','explain55','ratetext55','regime55','robust55','drop55'].map(x=>$(x).innerText),...Array.from(document.querySelectorAll('#f55 details'),x=>x.textContent),'Fixed ten-stock sample chosen in hindsight. No live trading.'].join('\n\n'));
$('pick55').onchange=frame55;$('stock55').onchange=explain55;$('strategy55').onchange=view55;
$('inputs55').oninput=()=>{$('results55').hidden=true;$('hint55').textContent='Run the comparison to update results.'};
$('inputs55').onsubmit=e=>{e.preventDefault();execute55()};$('restore55').onclick=defaults55;
const lab55=document.createElement('button');lab55.textContent='Factor lab';bar.append(lab55);
const original55=bar.onclick;
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 original55(e);const active=e.target===lab55;
 $('f55').hidden=!active;
 if(active){
  document.querySelector('nav').style.display='none';
  $('period').parentNode.style.display='none';
  document.querySelector('footer').hidden=true;
  if(!sim55)defaults55();else fig55();
 }
};
window.addEventListener('resize',fig55);lab55.click();
