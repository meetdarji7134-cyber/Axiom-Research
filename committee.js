(()=>{
const tab6=document.createElement('button');tab6.textContent='Committee';bar.append(tab6);
const before=bar.onclick,local6=location.hostname==='127.0.0.1'&&location.protocol==='http:';
const escape6=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const signed=x=>(x>0?'+':'')+x.toFixed(2);
const money=x=>(x<0?'−$':'$')+(Math.abs(x)/1e6).toLocaleString('en-US',{maximumFractionDigits:1})+'M';
const notes={},answers={},ids6=['bull','bear','review','chair'];
const themes={
 AMD:['Can data center growth sustain margin gains once the export-charge comparison rolls off?',
 'A richer mix of data center sales could sustain higher gross margins even after the inventory comparison normalizes.',
 'Some of the nine-month improvement comes from the absence of earlier charges. A repeat of licensing constraints could raise inventory costs again.',
 'Separate data center mix from inventory charges in the next year-over-year gross margin comparison.'],
 NVDA:['Will improved product mix offset the cost of the next platform transition?',
 'A higher contribution from Blackwell Ultra could cushion the cost of new product launches.',
 'A sequential margin decline during the Rubin ramp and prior inventory charges make a smooth transition uncertain.',
 'Compare sequential gross margin and inventory provisions during the next launch.'],
 INTC:['Can server economics improve consolidated operating income?',
 'Higher server pricing and lower corporate expenses could help operating leverage if volume holds.',
 'A richer mix can reverse. The improvement in data center revenue also has to offset weaker client demand.',
 'Track client volumes and server pricing separately, then reconcile those trends with consolidated operating income.'],
 MU:['How much of the memory recovery depends on higher selling prices?',
 'Continuing DRAM and NAND growth could support operating leverage if bit shipments expand alongside pricing.',
 'Historically volatile memory prices make extrapolating peak margins risky. A price decline could offset volume gains.',
 'Compare DRAM selling prices with bit shipments and check whether gains persist when prices flatten.'],
 ON:['Can better factory utilization restore margins without another inventory charge?',
 'Improved utilization and product mix could lift profitability if demand remains strong enough to absorb fixed costs.',
 'Inventory write-downs and weaker end markets hurt the prior full year. A quarter of better utilization may not be durable.',
 'Look for another quarter of margin recovery and test whether cash flow holds up when capital spending rises.']
};
let report,token=0,controller=null,activeKey='',savedTicker='';
const ref=k=>'<a class=ref6 href="#ev6'+k+'">['+k+']</a>';
const cite=arr=>arr.map(ref).join('');
const card6=(a,b)=>'<div><small>'+a+'</small><strong>'+b+'</strong></div>';
function status6(s,warn=false){$('state6').textContent=s;$('state6').className=warn?'issue':''}
function halt(){token++;if(controller)controller.abort();controller=null;$('stop6').hidden=true;$('debate6').disabled=!local6}
function build6(){
 halt();
 const rows=data.filter(x=>x.ticker===ticker),r=rows.at(-1),prev=rows.at(-2),k=sym.indexOf(ticker);
 const pack=passages6[ticker],ev={};
 const add=(key,title,text,url='')=>ev[key]={title,text,url};
 for(const [key,d] of Object.entries(pack))add(key,d.form+' · '+d.end+' · filed '+d.date+' · passage '+d.no,d.text,d.url+'#:~:text='+encodeURIComponent(d.text.slice(0,85)).replaceAll('-','%2D'));
 const p={...base};for(const [id] of fields)p[id]=$(id).valueAsNumber;
 const v=fields.every(([id])=>$(id).validity.valid)?value(p):null;
 const c=settings55,bks=sim55.books,dates=sim55.dates;
 const series=source55.history.slice(fm.dates.indexOf(dates[0]),fm.dates.indexOf(dates.at(-1))+1);
 const wealth=j=>series.map(row=>row[j+1]/series[0][j+1]);
 const perf=stats(wealth(k),wealth(10),dates),soxx=wealth(11).at(-1)-1;
 const last=sim55.steps.at(-1),factor=last.rows[k],rank=1+last.rows.filter(x=>x.score>factor.score).length;
 const fcfChange=r.fcf-prev.fcf,cfo=r.cash-prev.cash,cap=r.capex-prev.capex;
 const annual='FY'+r.fy+' ended '+r.end+'. Revenue '+money(r.sales)+' ('+pct(r.growth_pct)+' YoY), gross margin '+pct(r.margin_pct)+', operating margin '+pct(base.start)+', operating cash flow '+money(r.cash)+', capital spending '+money(r.capex)+', free cash flow '+money(r.fcf)+'.';
 add('E','Annual financials · filed '+r.filed,annual,r.source);
 add('F','Previous financials · filed '+prev.filed,'FY'+prev.fy+' operating cash flow '+money(prev.cash)+', capital spending '+money(prev.capex)+', FCF '+money(prev.fcf)+'.',prev.source);
 add('G','Price history · '+dates[0]+' to '+dates.at(-1),ticker+' adjusted-close return '+pc(perf.total)+' vs SOXX '+pc(soxx)+'. Annualized volatility '+pc(perf.vol)+', beta vs SPY '+dec(perf.beta)+', maximum drawdown '+pc(perf.dd)+' on '+perf.trough+'. These are gross close-to-close returns before trading costs.','https://finance.yahoo.com/quote/'+ticker+'/history/');
 add('H','Factor lab · '+c.from+' to '+c.to,'Composite portfolio returned '+pc(bks[0].stats.total)+' vs '+pc(bks[6].stats.total)+' for SOXX after '+c.bp+' bp per side. Top '+c.n+' stocks of ten. '+ticker+' ranked '+rank+' at '+last.signal+' based on a filing dated '+factor.f.filed+' and '+(last.weights[0][k]?'was':'was not')+' selected at '+last.fill+'. Fixed sample selected retrospectively.');
 let range,stress,share,delta;
 if(v){
  const shifted=i=>value({...p,growth:p.growth+3*i,margin:Math.max(.1,p.margin+4*i)});
  range=[shifted(-1).price,v.price,shifted(1).price];
  stress=value({...p,margin:Math.max(.1,p.margin-3)}).price;
  delta=p.margin-base.start;share=v.ev>0?100*v.tail/v.ev:null;
  add('I','Valuation lab · modeled at '+r.end,'Assumed sales growth '+pct(p.growth)+', year-five operating margin '+pct(p.margin)+', WACC '+pct(cost(p))+', perpetual growth '+pct(p.g)+'. Scenario values per share '+range.map(dollar).join(' / ')+'. A lower margin of '+pct(Math.max(.1,p.margin-3))+' gives '+dollar(stress)+'. Terminal PV as a share of enterprise value '+pct(share)+'.');
 }
 const checks=[['Gross profit ties to revenue less cost of sales',r.sales-r.cost===r.gross],['FCF movement ties to operating cash flow less spending changes',Math.abs(cfo-cap-fcfChange)<1],['Annual filing was public before the replay signal',factor.f.filed<last.signal&&last.signal<last.fill],['Valuation inputs pass the rate and share-count checks',!!v]];
 if(ticker==='AMD'){
  const nums=(s)=>[...s.matchAll(/\$([\d,.]+) million/g)].map(x=>Number(x[1].replaceAll(',','')));
  const [charge,reversal]=nums(ev.B.text),net=nums(ev.A.text)[0];
  checks.push(['AMD charge and reversal reconcile to the annual net amount',charge-reversal===net&&reversal>0]);
  add('J','Reconciliation · annual notes A and B','Q2 gross charge $'+charge+'M − Q4 reversal $'+reversal+'M = FY2025 net charge $'+net+'M. Amounts are approximate. The gross and net charges must not be added together.',pack.B.url);
 }
 const key=JSON.stringify([ticker,p,c,$('cquestion').value]);activeKey=key;
 report={ticker,key,ev,p,c,range,checks,theme:themes[ticker],blocked:checks.some(x=>!x[1])};
 $('ctitle').textContent=report.theme[0];
 $('ctiming').textContent='Full year ended '+r.end+' · Quarterly update '+pack.C.end+' · Price study '+c.from+' through '+c.to;
 $('financial6').innerHTML='<h2>Fundamental analyst</h2><div class=metrics6>'+card6('Revenue growth',pct(r.growth_pct))+card6('Operating margin',pct(base.start))+card6('Free cash flow',money(r.fcf))+'</div><p>Free cash flow '+(fcfChange>=0?'rose':'fell')+' by '+money(Math.abs(fcfChange))+'. Operating cash flow changed by '+money(cfo)+' and capital spending changed by '+money(cap)+'. '+cite(['E','F'])+'</p>'+(fcfChange>0&&cfo<0?'<p class=paper6>Lower spending more than offset a decline in operating cash flow. Test whether this gain survives a return to normal investment.</p>':'')+(ev.J?'<p class=line6>'+ev.J.text+' '+cite(['A','B','J'])+'</p>':'');
 $('quant6').innerHTML='<small>QUANTITATIVE ANALYST</small><h3>Rank '+rank+' of 10</h3><p>'+ev.H.text+' '+ref('H')+'</p><button id=openFactors>Inspect factor lab</button>';
 $('risk6').innerHTML='<small>RISK REVIEW</small><h3>'+pc(perf.dd)+' peak to trough</h3><p>'+ev.G.text+' '+ref('G')+'</p><small>The stock comparison includes the first trading session. The simulated portfolio starts in cash and incurs trading costs.</small>';
 $('valuation6').innerHTML='<div class=row><h2>Valuation analyst</h2><button id=editDCF>Change assumptions</button></div>'+(v?'<div class=metrics6>'+range.map((x,i)=>card6(['Bear','Base','Bull'][i]+' · per share',dollar(x))).join('')+'</div><p>Year-five operating margin moves from '+pct(base.start)+' to '+pct(p.margin)+' ('+signed(delta)+' percentage points). Holding other inputs fixed, a target of '+pct(Math.max(.1,p.margin-3))+' changes the model value to '+dollar(stress)+'. '+cite(['E','I'])+'</p><p class=fact6>Bear and bull vary growth by ±3 points and target margin by ±4 points with a 0.1% floor. Historical fiscal year-end model, no live quote. Negative values indicate an equity shortfall.</p>'+(share==null||share>=75?'<p class=paper6>'+(share==null?'Enterprise value is nonpositive.':'Terminal value accounts for '+pct(share)+' of enterprise value.')+' Review the sensitivity grid before relying on this estimate.</p>':''):'<p class=paper6>Resolve invalid inputs in Valuation lab. Review paused.</p>');
 if(v&&delta>=10)$('valuation6').innerHTML+='<p class=paper6>Large margin recovery assumed. What evidence supports a gain of '+dec(delta)+' percentage points? Test a slower recovery before accepting this valuation.</p>';
 $('openFactors').onclick=()=>lab55.click();$('editDCF').onclick=()=>bar.children[1].click();
 $('evidence6').innerHTML=Object.entries(ev).map(([key,x])=>'<div id=ev6'+key+' class=cite6><b>['+key+'] '+escape6(x.title)+'</b><p>'+escape6(x.text)+'</p>'+(x.url?'<a href="'+x.url+'" target=_blank rel=noopener>Open source ↗</a>':'')+'</div>').join('');
 $('checks6').innerHTML='<h2>Verification</h2>'+checks.map(([label,pass])=>'<p>'+(pass?'✓ ':'Review required · ')+label+'</p>').join('')+'<p class=fact6>Checks cover these calculations and dates. Model arguments still require a human reading of the cited passage. No quarterly information enters earlier backtests.</p><details><summary>How this committee works</summary><p>Financials, risk, ranking and DCF are computed directly. The initial investment cases are written research prompts for each issuer. In local mode, Qwen receives the evidence twice in separate calls for independent bull and bear roles. A reviewer and chair receive only accepted drafts. A rejected reply gets one retry. Axiom checks source letters and matches figures against the cited text. Verify the meaning and time period yourself. One model plays all four roles, so agreement is not independent confirmation.</p></details>';
 paint6();
}
function paint6(){
 const r=report,a=answers[activeKey]||{};
 const argument=(role,alt,refs)=>{const x=a[role];return '<small>'+(x?(x.mode==='guided'?'MODEL-SELECTED QUESTION · ':'LOCAL MODEL · ')+escape6(x.model):'PREWRITTEN RESEARCH PROMPT'+(a.issues?.[role]?' · '+escape6(a.issues[role]):''))+'</small><p>'+escape6(x?x.text:alt)+' '+cite(x?x.sources:refs)+'</p>'};
 $('chair6').innerHTML='<div class=row><h2>Chair’s review</h2><small>'+(r.blocked?'CHECKS FAILED':a.chair?'DRAFT · REVIEW REQUIRED':'OPEN QUESTION')+'</small></div>'+argument('chair',r.theme[3],['A','C'])+'<div class=line6><b>Challenge</b><br>'+argument('review','Would your conclusion change if the latest quarterly improvement or weakness reversed? Compare the annual baseline with the later filing before changing the model.',['E','C'])+'</div>';
 $('cases6').innerHTML=['bull','bear'].map((role,i)=>'<article class="'+role+'"><h3>'+(i?'Bear case':'Bull case')+'</h3>'+argument(role,r.theme[i+1],ticker==='INTC'?(i?['B','D']:['A','C']):i?['A','B']:['C','D'])+'</article>').join('');
 $('debate6').disabled=!local6||r.blocked||!!controller;
 const completed=ids6.filter(k=>a[k]).length;
 if(!controller&&a.issues){
   status6(completed+' of 4 roles returned review material. Prepared prompts remain for '+Object.entries(a.issues).map(([k,v])=>k+' ('+v+')').join(', ')+'.',true);return
 }
 if(!controller)status6(r.blocked?'Resolve the verification issue before requesting local drafts.':completed===4?'Four roles returned review material. Distinguish local hypotheses from model-selected questions; verify evidence before recording a decision.':local6?'Prepared brief ready. Run four sequential Qwen roles on this Mac.':'Offline report. Run Axiom_8.py to enable the local debate.',r.blocked);
}
function enter6(){
 if(savedTicker!==ticker){
  savedTicker=ticker;const n=notes[ticker]||{};
  $('cquestion').value=n.question??themes[ticker][0];$('note6').value=n.note||'';$('decision6').value=n.decision||'Open question';
 }
 build6();
}
function remember6(){notes[ticker]={note:$('note6').value,decision:$('decision6').value,question:$('cquestion').value}}
$('note6').oninput=$('decision6').onchange=remember6;
$('cquestion').oninput=()=>{remember6();build6()};
$('stop6').onclick=()=>{halt();paint6();status6('Stopped. Completed roles remain visible. The current model call may need time to finish.')};
$('debate6').onclick=async()=>{
 const id=++token,key=activeKey,r=report,a=answers[key]={};
 controller=new AbortController();$('stop6').hidden=false;paint6();
 const evidence=Object.fromEntries(Object.entries(r.ev).map(([k,v])=>[k,v.title+' · '+v.text]));
 try{
  for(const [i,role] of ids6.entries()){
   status6('Running '+['bull case','bear case','evidence review','chair’s synthesis'][i]+' · '+(i+1)+' of 4');
   const resp=await fetch('/committee',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({role,ticker:r.ticker,question:$('cquestion').value,evidence,prior:i>=2?Object.fromEntries(ids6.filter(k=>a[k]).map(k=>[k,a[k]])):{}})});
   if(id!==token)return;
   if(!resp.ok)throw Error('Local server returned '+resp.status);
   const item=await resp.json();if(id!==token)return;
   if(item.error&&item.recoverable){(a.issues??={})[role]=item.error;paint6();continue}
   if(item.error)throw Error(item.error);
   if(!item.sources?.length||item.sources.some(k=>!evidence[k]))throw Error('Invalid evidence key');
   a[role]=item;paint6();
  }
  halt();paint6()
 }catch(e){if(id===token){halt();paint6();status6('Debate paused. '+e.message+' Any unfinished role shows its prepared prompt.',true)}}
};
$('download6').onclick=()=>{
 const text=['Axiom 7 | '+ticker+' | '+new Date().toISOString(),$('ctiming').innerText,$('cquestion').value,$('state6').innerText,...['chair6','cases6','financial6','quant6','risk6','valuation6','checks6'].map(x=>$(x).innerText),'Research decision · '+$('decision6').value,$('note6').value,'Model assumptions',JSON.stringify(report.p,null,2),'Backtest settings',JSON.stringify(report.c),...Object.entries(report.ev).map(([k,x])=>'['+k+'] '+x.title+'\n'+x.text+'\n'+x.url),'Historical analysis only. Verify all model interpretations.'].join('\n\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='Axiom6-'+ticker+'-committee.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
};
$('print6').onclick=()=>window.print();
window.addEventListener('beforeprint',()=>{
 if($('c6').hidden)return;
 const copy=document.createElement('p');copy.id='printNote6';copy.style.whiteSpace='pre-wrap';copy.textContent=$('decision6').value+' · '+$('note6').value;
 $('note6').after(copy);$('note6').hidden=true;
});
window.addEventListener('afterprint',()=>{$('printNote6')?.remove();$('note6').hidden=false});
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 before(e);const open=e.target===tab6;$('c6').hidden=!open;
 if(open)enter6();else halt();
};
document.querySelector('nav').addEventListener('click',()=>{if(!$('c6').hidden)enter6()});
tab6.click();
})();
