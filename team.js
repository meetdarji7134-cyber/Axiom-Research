const desk=document.createElement('button'),legacy10=bar.onclick;
desk.textContent='Research desk';bar.append(desk);
[...bar.children].forEach((el,i)=>el.dataset.index=String(i===9?1:i===8?2:i+3).padStart(2,'0'));
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 legacy10(e);const on=e.target===desk;$('team10').hidden=!on;
 if(on){document.querySelector('nav').style.display='none';$('period').parentNode.style.display='none';document.querySelector('footer').hidden=true;head.textContent='Research desk · Simulated trading';teamControls()}
};
$('t10').innerHTML=$('ticker9').innerHTML;
const names10=['Fundamental analyst','News analyst','Quantitative analyst','Risk manager','Portfolio manager','Investment committee'];
const ids10=['business','events','signal','guard','manager','panel'];
const sets10=['ABIK','CDIK','EF','GJH','HGJ','ABCDEFGHIJK'];
const calculated11=['guard','manager'],ai11=ids10.filter(x=>!calculated11.includes(x));let computed11={};
let evidence10={},links10={},base10=[],draft10={},errors10={},generation=0,stream10=null,signature10='',budget10=0,mode10='price',lastRun10='',ready10=false;
$('query10').oninput=()=>{reset10('Question changed. Run again for a new response.')};
function teamControls(){
 const wait=busy||!ready10;
 for(const id of ['refresh10','t10','target10','floor10','run10','ask10','query10'])$(id).disabled=wait||!!stream10;
 $('review10').disabled=wait||!!stream10||!budget10;
 $('save10').disabled=!ready10||!!stream10;
 for(const btn of document.querySelectorAll('[data-retry]'))btn.disabled=wait||!!stream10;
 $('stop10').hidden=!stream10;
 $('eventList11').disabled=wait||!!stream10||!state?.events11?.length||state?.paper11?.ticker!==t;
}
function chart10(){
 if(!state)return;
 const stock=mode10==='price',a=state.prices[t].data?.bars||{},b=state.prices.SOXX.data?.bars||{},m=state.marks||{};
 const values=stock?Object.keys(a).filter(d=>b[d]).sort().map(d=>[d,a[d],b[d]]):Object.keys(m).sort().map(d=>[d,...m[d]]);
 const label=stock?t:'Paper account';
 update('title10',label+' vs SOXX');
 $('price10').setAttribute('aria-pressed',stock);$('account10').setAttribute('aria-pressed',!stock);
 const box=$('chart10');box.innerHTML='';box.removeAttribute('tabindex');box.onpointermove=box.onkeydown=box.onpointerleave=null;
 update('legend10',stock?'Recent common closing dates':'Observed account marks · since Phase 10');
 update('read10','');
 if(values.length<2){
  box.innerHTML='<p class=memo10>'+(stock?'Waiting for overlapping price history.':'Performance begins with two recorded sessions. '+(values.length?'First mark · '+values[0][0]+' · '+money(values[0][1]):'Refresh to record the first mark.'))+'</p>';return
 }
 const rows=values.map(r=>[r[0],r[1]/values[0][1]-1,r[2]/values[0][2]-1]),end=rows.at(-1);
 const lo=Math.min(-.001,...rows.flatMap(r=>r.slice(1))),hi=Math.max(.001,...rows.flatMap(r=>r.slice(1)));
 const x=i=>66+480*i/(rows.length-1),y=v=>167-146*(v-lo)/(hi-lo);
 $('legend10').innerHTML='<b style="color:#007461">● '+label+' '+pc(end[1])+'</b>　　 <b style="color:#b65b26">● SOXX '+pc(end[2])+'</b>　 ·　 '+rows.length+' closes';
 let v='<svg viewBox="0 0 556 195" aria-label="Rebased percentage changes. Use left or right arrows to inspect." role="img">';
 for(const n of [hi,(hi+lo)/2,lo])v+='<path d="M66 '+y(n)+'H546" stroke="#d9e5e0"/><text font-size="12" fill="#536e67" x="1" y="'+(y(n)+4)+'">'+pc(n)+'</text>';
 for(const k of [2,1])v+='<polyline fill="none" stroke="'+(k===1?'#087964':'#c47238')+'" stroke-width="2.4" points="'+rows.map((r,i)=>x(i)+','+y(r[k])).join(' ')+'"/>';
 box.innerHTML=v+'<g font-size="12" fill="#526962"><text x="66" y="190">'+rows[0][0]+'</text><text x="546" y="190" text-anchor="end">'+end[0]+'</text></g><path id=pointer10 stroke="#516d66" stroke-dasharray="4 4"/></svg>';
 box.tabIndex=0;let idx=rows.length-1;
 const show=i=>{idx=Math.max(0,Math.min(rows.length-1,i));$('pointer10').setAttribute('d','M'+x(idx)+' 12V170');const r=values[idx];update('read10',r[0]+'　'+label+' '+money(r[1])+'　 SOXX '+money(r[2]))};
 show(idx);box.onpointermove=e=>{const rect=box.querySelector('svg').getBoundingClientRect();show(Math.round(((e.clientX-rect.left)*556/rect.width-66)*(rows.length-1)/480))};
 box.onpointerleave=()=>show(rows.length-1);
 box.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();show(idx+(e.key==='ArrowLeft'?-1:1))}};
}
function roles10(){
 $('roles10').innerHTML=ids10.map((id,i)=>{
 const x=draft10[id],err=errors10[id];
 return '<div class="role10 '+(x?'done10':err?'wait10':'')+'"><div class=label10>0'+(i+1)+'　'+(x?.model==='Python calculation'?'Calculated review':x?.mode==='guided'?'Model-selected question · review':x?'AI hypothesis · review':err?'Needs review':'Data summary')+'</div><h4>'+names10[i]+'</h4><p>'+esc(x?x.text:base10[i])+'</p>'+(x&&x.model!=='Python calculation'?'<div class=memo10><small>Dated evidence · not AI-generated</small><p>'+esc(base10[i])+'</p></div>':'')+(err?'<p class=sub10>'+esc(err)+'</p>':'')+(x?x.sources:[...sets10[i]].filter(key=>evidence10[key])).map(key=>'<button class=link10 data-evidence="'+key+'">['+key+']</button>').join(' ')+(calculated11.includes(id)?'':' <button class=link10 data-retry="'+id+'">'+(x?'Rerun':'Retry')+'</button>')+'</div>'
 }).join('')
}
function reset10(msg){
 generation++;if(stream10)stream10.abort();stream10=null;draft10={...computed11};errors10={};$('answer10').hidden=true;update('answer10','');update('progress10',msg);roles10();teamControls()
}
function teamUpdate(){
 const {book,prices:p,today,filings,news}=state,orders=book.orders.filter(o=>o.status==='pending'),pending=orders.find(o=>o.ticker===t);
 const available=book.cash-sum(orders.map(o=>o.amount)),positions=Object.entries(book.hold);
 const valid=positions.every(([s,h])=>!h.blocked&&eligible(p[s]));
 const nav=valid?book.cash+sum(positions.map(([s,h])=>p[s].data.price*h.qty)):null;
 const q=p[t].data,held=book.hold[t],current=held&&q?held.qty*q.price:0;
 const target=parseFloat($('target10').value)/100,floor=parseFloat($('floor10').value)/100;
 let calc=state.paper11?.ticker===t?state.paper11.scenarios[parseInt($('target10').value)+'/'+parseInt($('floor10').value)]:null;
 if(calc&&calc.budget&&!eligible(p[t]))calc={...calc,budget:0,postCash:calc.available,headroom:calc.headroomNoAdd,conditionalShock:calc.conditionalShockNoAdd};
 const usable=calc?.valid&&valid,reason=calc?(pending?calc.reason:!usable?'Account marks unavailable.':!eligible(p[t])?'A current closing price is required.':calc.reason):'Waiting for calculation.';
 budget10=usable&&eligible(p[t])?calc.budget:0;
 eventUpdate11();
 const ev=chosenEvent11();
 $('t10').value=t;
 $('metrics10').innerHTML=[['Paper equity',valid?money(nav):'Unavailable'],['Cash available',money(available)],['Open orders',orders.length+' pending'],[t+' · '+(q?.day||'quote'),q?money(q.price):'—']].map(([a,v])=>'<div class=panel10><small>'+a+'</small><strong>'+v+'</strong></div>').join('');
 update('status10',today+' NY · '+tick.filter(s=>eligible(p[s])).length+' of 10 current · '+(q&&eligible(p[t])?'Daily closes':'Check Monitor for feed status')+' · local paper account');
 update('plan10',t+' · '+(valid?'Current exposure '+money(current):'Exposure unavailable')+' · Simulated addition '+money(budget10));
 $('gate10').className=budget10?'memo10':'notice10';update('gate10',reason);
 const k=sym.indexOf(t),annual=source55.filings[k],f=annual.at(-1),prev=annual.at(-2),sales=revenue8[f.acc][0],growth=sales/revenue8[prev.acc][0]-1;
 const index=x=>'https://www.sec.gov/Archives/edgar/data/'+x.cik+'/'+x.acc.replaceAll('-','')+'/'+x.acc+'-index.htm';
 const ref=p.SOXX.data;const aligned=q&&ref&&q.day===ref.day&&eligible(p[t])&&eligible(p.SOXX);
 const bars=q?Object.keys(q.bars).sort():[],first=q?.bars[bars[0]],delta=aligned?dec(100*(q.change-ref.change))+' percentage points':null;
 const availableNews=news.data||[],recent=filings.data||[];
 const latest=recent.find(x=>x.analysis?.excerpts?.length);
 const risks=valid?positions.map(([s,h])=>s+' '+pc(h.qty*p[s].data.price/nav)).join(', ')||'No filled positions':'Unknown';
 evidence10={
 A:t+' fiscal year ended '+f.end+', filed '+f.filed+'. Revenue '+money(sales/1e6)+' million. Prior year ended '+prev.end+' revenue '+money(revenue8[prev.acc][0]/1e6)+' million. Annual change '+pc(growth)+'. Historical snapshot.',
 B:'FY'+f.fy+' annual filing. Operating margin '+pc(f.op/sales)+', operating cash flow '+money(f.cf/1e6)+' million, net income '+money(f.net/1e6)+' million.',
 C:availableNews.length?'RSS headline leads only · '+stamp(news)+' '+(news.error?'cached ':'')+availableNews.slice(0,3).map(x=>x.day+' '+x.title).join(' / '):'No headlines available.',
 D:recent.length?'SEC metadata · '+stamp(filings)+' '+(filings.error?'cached ':'')+recent.slice(0,4).map(x=>x.day+' '+x.title).join(' / '):'No company SEC update loaded. Enable checks in Monitor.',
 E:q?t+' '+q.day+' close '+money(q.price)+' · daily move '+pc(q.change)+' · price change from '+bars[0]+' '+pc(q.price/first-1)+(eligible(p[t])?'':' · stale quote'):'Price unavailable.',
 F:aligned?'SOXX daily move '+pc(ref.change)+' on '+ref.day+' · '+t+' daily return minus SOXX '+delta+'.':'No current matching benchmark close.',
 G:'Paper equity '+(valid?money(nav):'unavailable')+' · available cash '+money(available)+' · existing holdings '+risks+' · pending '+(orders.map(o=>o.ticker+' '+o.side+' '+money(o.amount)).join(', ')||'none')+'.',
 I:ev?(ev.excerpt?'Selected event source · '+ev.filed+' · '+ev.excerpt:'Selected event has metadata only.'):latest?'Primary filing excerpt · '+latest.day+' '+latest.title+' · '+latest.analysis.excerpts.join(' … '):'No primary document text available. Treat metadata as leads only.',
 J:usable?'Python shock calculation · filled holdings 20% fall loss '+money(calc.filledShock)+'. Conditional loss including all pending buys and proposed addition '+money(calc.conditionalShock)+'. Cash available after reservations and proposed addition '+money(calc.postCash)+'. Current equity cash floor amount '+money(calc.floorCash)+'. Cash above floor '+money(calc.headroom)+'. This stress estimate defines no loss limit; a stock-price fall is not a cash withdrawal.':'No reliable stress estimate.',
 K:eventEvidence11(ev),
 H:'Hypothetical '+t+' target '+pc(target)+' · cash floor '+pc(floor)+' · addition '+money(budget10)+' including fees · '+reason
 };
 links10={K:ev?[[ev.title,ev.url],...(ev.baseline?[['Historical filing',ev.baseline.url]]:[])]:[],I:ev?[[ev.title,ev.url]]:latest?[[latest.title,latest.analysis.url]]:[],A:[['Annual filing',index(f)],['Prior filing',index(prev)]],B:[['Annual filing',index(f)]],C:availableNews.slice(0,3).map((x,i)=>['Headline '+(i+1),x.url]),D:recent.slice(0,4).map(x=>[x.day+' '+x.title,x.url]),E:[[t+' history','https://finance.yahoo.com/quote/'+t+'/history/']],F:[['SOXX history','https://finance.yahoo.com/quote/SOXX/history/']]};
 computed11=calc?{
 guard:{model:'Python calculation',text:usable?'20% shock: '+money(calc.filledShock)+' on filled holdings; '+money(calc.conditionalShock)+' including all pending buys and this addition. Cash after reserves/addition '+money(calc.postCash)+'; required cash floor '+money(calc.floorCash)+'. '+(calc.headroom>=0?'Cash floor satisfied by '+money(calc.headroom)+'.':'Cash below floor by '+money(-calc.headroom)+'.')+' No loss threshold is defined.':'Risk unavailable until holdings have current marks.',sources:['G','J','H']},
 manager:{model:'Python calculation',text:'Target '+pc(target)+'; cash floor '+pc(floor)+'. Simulated addition '+money(budget10)+'. '+reason+' Human review required.',sources:['H','G']}
 }:{};
 base10=[f.end+' · sales growth '+pc(growth)+' with '+pc(f.op/sales)+' operating margin.',ev?eventEvidence11(ev):availableNews.length?availableNews[0].day+' · '+availableNews[0].title:evidence10.D,aligned?t+' minus SOXX on '+q.day+' was '+delta+'.':evidence10.F,computed11.guard?.text||'Waiting for calculation.',computed11.manager?.text||evidence10.H,budget10?'Check whether newer disclosures contradict the annual figures before considering the scenario.':reason];
 $('source10').innerHTML=Object.entries(evidence10).map(([k,v])=>'<p id=ev10'+k+'><b>['+k+']</b> '+esc(v)+' '+(links10[k]||[]).map(([title,url])=>'<a rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+esc(title)+' ↗</a>').join(' · ')+'</p>').join('');
 chart10();ready10=true;
 fresh105();
 const sig=JSON.stringify([t,ev?.id||null,links10,...Object.values(evidence10).map((x,i)=>i===2||i===3?x.replace(stamp(i===2?news:filings),''):x)]);
 if(sig!==signature10){signature10=sig;reset10('Calculated summaries ready. Model drafts require local Ollama.')}
 teamControls()
}
async function runTeam10(single,only=''){
 if(busy||stream10||!ready10)return;
 if(single){$('answer10').hidden=true;update('answer10','')}
 if(!single&&!only)reset10('Starting research…');
 if(only){
  // A changed upstream argument invalidates downstream conclusions.
  for(const r of [only,...(only==='panel'?[]:['panel'])]){
   delete draft10[r];delete errors10[r];
   if(r!==only)errors10[r]='Upstream analysis changed. Retry to update.';
  }
  $('answer10').hidden=true;update('answer10','');roles10()
 }
 const gen=++generation,question=$('query10').value.trim()||defaultQuestion105(),snapshot={...evidence10};
 stream10=new AbortController();teamControls();
 const jobs=single?['assistant']:only?[only]:ai11;
 let issue='';
 if(!single)lastRun10=signature10;
 try{
 for(const role of jobs){
  const i=ids10.indexOf(role);
  update('progress10',single?'Reading evidence…':'Running '+names10[i]+' · '+(ai11.indexOf(role)+1)+' of 4');
  const keys=single?'ABCDEFGHIJK':sets10[i],evidence=Object.fromEntries([...keys].map(key=>[key,snapshot[key]]));
  const prior=single||i>=3?Object.fromEntries(Object.entries(draft10).filter(([k])=>single||ids10.indexOf(k)<i).map(([k,x])=>[k,{text:x.text,sources:x.sources}])):{};

  const res=await fetch('/committee',{method:'POST',headers:{'Content-Type':'application/json'},signal:stream10.signal,body:JSON.stringify({role,ticker:t,evidence,prior,question})});
  const x=await res.json();if(gen!==generation)return;
  if(x.error){if(!single){errors10[role]=x.error;roles10()}if(single||!x.recoverable)throw Error(x.error);continue}
  if(single){$('answer10').hidden=false;update('answer10',(x.mode==='guided'?'Model-selected question · ':'')+x.model+' · '+x.text+' ['+x.sources.join(', ')+']')}
  else{draft10[role]=x;delete errors10[role];roles10()}
 }
 }catch(e){issue=e.message}
 finally{if(gen===generation){stream10=null;teamControls();update('progress10',issue?'Paused · '+issue:single?'Answer ready. Verify against the evidence.':ai11.filter(r=>draft10[r]&&draft10[r].mode!=='guided').length+' qualitative drafts · '+ai11.filter(r=>draft10[r]?.mode==='guided').length+' model-selected questions · '+calculated11.filter(r=>draft10[r]).length+' calculated reviews. Verify meaning and dates.');archive105(single?'Question':only?'Retry · '+only:'Team run',question)}}
}
$('run10').onclick=()=>runTeam10(false);$('ask10').onclick=()=>runTeam10(true);
$('stop10').onclick=()=>{generation++;stream10?.abort();stream10=null;teamControls();update('progress10','Stopped. Earlier drafts remain. Ollama may need time to finish the active call.')};
$('roles10').onclick=e=>{if(e.target.dataset.retry){runTeam10(false,e.target.dataset.retry);return}const key=e.target.dataset.evidence;if(key){$('details10').open=true;$('ev10'+key).scrollIntoView({block:'center'})}};
$('t10').onchange=e=>{$('query10').value='';choose(e.target.value)};
$('refresh10').onclick=()=>request('refresh');
$('target10').onchange=$('floor10').onchange=teamUpdate;
$('price10').onclick=()=>{mode10='price';chart10()};$('account10').onclick=()=>{mode10='account';chart10()};
$('review10').onclick=()=>{teamUpdate();if(!budget10)return;tab.click();$('amount9').value=budget10.toFixed(2);$('buy9').scrollIntoView({block:'center'});update('order9','Scenario copied for review. Nothing submitted. Check ticker and budget before queuing.')};
$('save10').onclick=()=>output(t+'-research-'+state.today+'.txt',memo105($('query10').value||defaultQuestion105()));
setInterval(()=>{if(ready10&&!busy&&!stream10&&$('auto10').checked&&!$('team10').hidden&&signature10!==lastRun10)runTeam10(false)},5000);
