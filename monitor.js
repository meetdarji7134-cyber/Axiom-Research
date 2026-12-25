;(()=>{
const tab=document.createElement('button'),prior=bar.onclick,head=document.querySelector('header small'),original=head.textContent;
const localMonitor9=location.protocol==='http:'&&location.hostname==='127.0.0.1';
tab.textContent='Monitor';bar.append(tab);
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 prior(e);const on=e.target===tab;$('desk9').hidden=!on;
 head.textContent=on?'Daily monitor · New York sessions':original;
 if(on){document.querySelector('nav').style.display='none';$('period').parentNode.style.display='none';document.querySelector('footer').hidden=true}
};
const tick=sym.slice(0,10),esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=x=>x.toLocaleString('en-US',{style:'currency',currency:'USD'});
const update=(id,s)=>$(id).textContent=s;
const table=(cols,rows)=>'<table><thead><tr>'+cols.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const stamp=x=>x.ok?new Date(x.ok*1000).toLocaleString():'Never';
const signed=x=>'<span class="'+(x<0?'down9':'up9')+'">'+(x>0?'+':'')+pc(x)+'</span>';
const output=(file,data)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/plain'}));a.download='Axiom9-'+file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)};
function line(q){
 const a=Object.keys(q.bars).sort().map(d=>q.bars[d]),lo=Math.min(...a),hi=Math.max(...a);
 return '<svg width="68" height="24" viewBox="0 0 68 24"><polyline stroke="'+(a.at(-1)>=a[0]?'#11806c':'#b6612e')+'" stroke-width="1.7" fill="none" points="'+a.map((v,i)=>(1+66*i/(a.length-1))+','+(22-20*(v-lo)/(hi-lo||1))).join(' ')+'"/></svg>'
}
let contact='',t='AMD',state,packet={},busy=false,seq=0,asking=false;
for(const id of ['ticker9','trade9'])$(id).innerHTML=tick.map(x=>'<option>'+x+'</option>').join('');
function eligible(x){return x?.data?.day===state.expected&&!x.error&&x.ok*1000<=Date.now()&&Date.now()-x.ok*1000<=3600000}
function controls(){
 for(const id of ['refresh9','ticker9','trade9','sec9','buy9','sell9','amount9'])$(id).disabled=busy;
 for(const el of document.querySelectorAll('#desk9 [data-symbol],#desk9 [data-cancel]'))el.disabled=busy;
 $('ask9').disabled=asking||busy||!Object.keys(packet).length;
 $('save9').disabled=$('ledger9').disabled=!state||busy;
 const pending=state?.book.orders.some(x=>x.ticker===t&&x.status==='pending');
 $('buy9').disabled=busy||pending||!state?.nextSession||!eligible(state?.prices[t])||state?.book.hold[t]?.blocked===true;
 $('sell9').disabled=$('buy9').disabled||!state?.book.hold[t];
}
function feeds(x,limit){
 return '<p class=sub9>Last success · '+stamp(x)+(x.error?' · '+esc(x.error)+' · cached only':'')+'</p>'+(x.data||[]).slice(0,limit).map(r=>'<p class=item9>'+esc(r.day)+(r.id&&x.new?.includes(r.id)?' · NEW SINCE PRIOR UPDATE':'')+'<a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.title)+' ↗</a></p>').join('');
}
function paint(){
 seq++;asking=false;update('reply9','');
 const {book:b,prices:p,news,filings,expected,today}=state;
 const stocks=Object.entries(b.hold),orders=b.orders,open=orders.filter(o=>o.status==='pending'),reserve=sum(open.map(o=>o.amount));
 const holdings=stocks.map(([s,h])=>[s,h,h.blocked?null:p[s]?.data?.price*h.qty]);
 const valid=holdings.every(([s,h,v])=>v!=null&&Number.isFinite(v)&&eligible(p[s]));
 const nav=b.cash+sum(holdings.map(x=>x[2]||0)),active=tick.filter(s=>eligible(p[s])),alerts=active.filter(s=>Math.abs(p[s].data.change)>=.05);
 const weights=valid?holdings.filter(([s,h,v])=>v>nav*.25).map(x=>x[0]):[];
 $('metrics9').innerHTML=cards55([['Paper value',valid?money(nav):'Pending marks'],['Available cash',money(b.cash-reserve)],['Current stocks',active.length+' / 10'],['Moves ≥ 5%',alerts.length+' / '+active.length]]);
 update('asof9','Expected '+expected);
 $('watch9').innerHTML=table(['Stock','Close','1 day','Trend','As of'],[...tick,'SOXX'].map(s=>{
  const x=p[s],q=x.data;
  return [s==='SOXX'?'SOXX':'<button class="tick9 '+(t===s?'sel9':'')+'" data-symbol="'+s+'">'+s+'</button>',q?money(q.price):'—',q?signed(q.change):'—',q?line(q):'—',q?esc(q.day)+(eligible(x)?'':' · cached'):x.error?'Unavailable':'—']
 }));
 $('health9').innerHTML=Object.entries(p).map(([s,x])=>'<p>'+s+' · '+stamp(x)+' '+esc(x.error||'')+'</p>').join('');
 $('ticker9').value=$('trade9').value=t;
 update('focus9',t+' · daily brief');update('sectitle9',t+' · SEC filings');
 const q=p[t].data,ref=p.SOXX.data;
 packet={};
 if(q)packet.A=t+' · '+q.day+' close '+money(q.price)+' · daily change '+pc(q.change)+(eligible(p[t])?'':' · cached');
 if(ref&&eligible(p.SOXX))packet.B='SOXX · '+ref.day+' · daily change '+pc(ref.change);
 if(active.length)packet.C=active.filter(s=>p[s].data.change>0).length+' of '+active.length+' current stocks rose on '+expected+'. Absolute moves of 5% or more · '+(alerts.map(s=>s+' '+pc(p[s].data.change)).join(', ')||'none')+'.';
 if(news.data)packet.D='RSS headlines only · '+news.data.slice(0,3).map(x=>x.day+' '+x.title).join(' / ')+(news.error?' · cached':'');
 if(filings.data)packet.E='SEC filing metadata only · '+filings.data.slice(0,4).map(x=>x.day+' '+x.title).join(' / ')+(filings.error?' · cached':'');
 if(stocks.length&&valid)packet.F='Simulated positions · '+holdings.map(([s,h,v])=>s+' '+pc(v/nav)).join(', ');
 $('brief9').innerHTML='<p class=lead9>'+esc(packet.A||'Waiting for a completed daily close.')+'</p><p>'+esc(packet.B||'No current SOXX comparison.')+'</p><p>'+esc(packet.C||'No current stock quotes.')+'</p>'+(weights.length?'<p class=alert9>Exposure above 25% · '+weights.join(', ')+'</p>':'');
 $('inputs9').innerHTML=Object.entries(packet).map(([k,v])=>'<p>['+k+'] '+esc(v)+'</p>').join('');
 $('news9').innerHTML=feeds(news,3);
 $('secfeed9').innerHTML=filings.data||filings.error?feeds(filings,5):'<p>Enter an email to start tracking 10-K, 10-Q and 8-K filings. The first successful check sets a baseline.</p>';
 $('cash9').innerHTML='Cash '+money(b.cash)+' · Reserved '+money(reserve)+' · '+open.length+' pending · '+t+(!state.nextSession?' · Update market calendar before submitting orders':eligible(p[t])?' ready for simulation':' needs a current close')+(!valid?'<p class=alert9>Missing or stale holdings. Total value withheld.</p>':'');
 $('hold9').innerHTML=holdings.length?table(['Holding','Shares','Cost','Mark','P&L','Weight'],holdings.map(([s,h,v])=>[s,h.qty.toFixed(5),money(h.cost),h.blocked?'Split history missing':eligible(p[s])?money(v):'Stale',eligible(p[s])&&!h.blocked?money(v-h.cost):'—',valid?pc(v/nav):'—'])):'';
 $('trades9').innerHTML=orders.length?table(['Date','Ticker','Side','Budget / proceeds','Status','Fill','Price'],[...orders].reverse().map(o=>[o.date,o.ticker,o.side,o.amount?money(o.amount):'—',o.status==='pending'?'<button data-symbol="'+o.ticker+'" data-cancel="'+o.key+'">Cancel pending</button>':o.status,o.fill||'—',o.price?money(o.price):'—'])):'<p class=sub9>No orders yet. A simulated order waits for a later closing price.</p>';
 controls()
}
async function request(op,extra={}){
 if(busy)return;
 const requested=t;
 busy=true;controls();teamControls();
 if(op==='refresh'){update('status10','Checking prices and '+t+' feeds…');update('status9','Checking daily prices and '+t+' feeds…');}
 try{
 const res=await fetch('/monitor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,ticker:t,...extra,...(op==='refresh'?{email:contact}:{})})});
 const x=await res.json();if(x.error)throw Error(x.error);
 if(requested!==t)return;state=x;paint();teamUpdate();
 update('status9',op==='refresh'?x.msg:'Stored locally · '+x.today+' NY · personal research');
 update('order9',['buy','sell','cancel'].includes(op)?x.msg:'');
 }catch(e){ready10=false;update('status10','Monitor unavailable. '+e.message);update('status9','Monitor unavailable. '+e.message)}
 finally{busy=false;controls();teamControls();if(requested!==t)load105()}
}
function choose(v){
 select105(v);
}
$('watch9').onclick=e=>{if(e.target.dataset.symbol)choose(e.target.dataset.symbol)};
$('ticker9').onchange=$('trade9').onchange=e=>choose(e.target.value);
$('refresh9').onclick=()=>request('refresh');
$('email9').oninput=()=>{contact=''};
$('sec9').onclick=()=>{if(!$('email9').value||!$('email9').checkValidity()){update('status9','Enter your SEC contact email first.');return}contact=$('email9').value.trim();request('refresh')};
$('trades9').onclick=e=>{if(e.target.dataset.cancel){if(t!==e.target.dataset.symbol)select105(e.target.dataset.symbol,false);request('cancel',{key:e.target.dataset.cancel})}};
$('buy9').onclick=()=>{const amount=$('amount9').valueAsNumber;if(!(amount>=1))return update('order9','Enter a positive buy budget.');if(confirm('Queue a simulated '+money(amount)+' purchase of '+t+' for a later close?'))request('buy',{amount})};
$('sell9').onclick=()=>{if(confirm('Queue a simulated sale of all '+t+' shares?'))request('sell')};
$('ledger9').onclick=()=>{const cols=['date','ticker','side','status','amount','fill','price','qty','fee'];output('ledger.csv',csv([cols,...state.book.orders.map(o=>cols.map(k=>o[k]??''))]))};
$('save9').onclick=()=>output(t+'-'+state.today+'.txt',['Axiom 9 · '+state.today+' · '+t,$('inputs9').innerText||Object.entries(packet).map(([k,v])=>'['+k+'] '+v).join('\n'),$('reply9').innerText,...[state.news,state.filings].flatMap(x=>(x.data||[]).map(d=>d.day+' '+d.title+' '+d.url)),'Daily closes and headlines. Verify sources.'].join('\n\n'));
$('ask9').onclick=async()=>{
 const n=++seq;asking=true;controls();update('reply9','Reviewing locally…');
 try{
 const res=await fetch('/committee',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticker:'PORTFOLIO',role:'monitor',question:'What should I verify about '+t+'?',evidence:packet})});
 const x=await res.json();if(n!==seq)return;if(x.error)throw Error(x.error);
 update('reply9',(x.mode==='guided'?'Model-selected question · ':'')+x.model+' · '+x.text+' ['+x.sources.join(', ')+'] · Check AI inputs below.')
 }catch(e){if(n===seq)update('reply9','Local draft unavailable. '+e.message)}
 finally{if(n===seq){asking=false;controls()}}
};
tab.click();
if(localMonitor9){
 const forwardService=!!document.querySelector('meta[name="axiom-live-study"]');
 if(forwardService){
  bar.addEventListener('click',e=>{if(e.target===tab&&!state&&!busy)load105()});
 }else load105();
 setInterval(()=>{if((!forwardService||!$('desk9').hidden)&&$('auto9').checked&&!busy&&!asking&&!stream10)request('refresh')},1800000)
}else{update('status9','Open Axiom with the Python launcher to enable feeds and paper orders.');busy=true;controls()}
})();
