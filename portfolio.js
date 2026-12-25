;(()=>{
const tab7=document.createElement('button'),prev=bar.onclick;
tab7.textContent='Portfolio';bar.append(tab7);
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 prev(e);const on=e.target===tab7;$('pm7').hidden=!on;
 if(on){document.querySelector('nav').style.display='none';$('period').parentNode.style.display='none';document.querySelector('footer').hidden=true}
};
const months=[...fm.plan.keys()],month=i=>fm.dates[i].slice(0,7);
$('start7').innerHTML=months.map(i=>'<option value="'+i+'">'+month(i)+'</option>').join('');
const keys=['count','mode','cap','cash'];
for(const k of ['cap','cash'])for(const o of $(k+'7').options){o.value=o.text;o.text+='%'}
const rule=()=>Object.fromEntries(keys.map(k=>[k,k==='mode'?$('mode7').value:+$(k+'7').value]));
let start=months.find(i=>month(i)==='2025-01'),book=account7(fm,start),rev='',version=0,inputs={};
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const say=t=>$('msg7').textContent=t;
const cashFmt=x=>x.toLocaleString('en-US',{style:'currency',currency:'USD'});
const label=r=>r.count+' stocks · '+(r.mode==='risk'?'Score ÷ risk':'Equal')+' · '+r.cap+'% cap · '+r.cash+'% cash floor';
function chart(){
 const a=book.curve;
 if(a.length===1){$('plot7').innerHTML='<p>Advance one month to see your portfolio and SOXX side by side.</p>';return}
 const vals=a.flatMap(r=>r.slice(1)),lo=Math.min(...vals),hi=Math.max(...vals);
 const y=v=>158-140*(v-lo)/(hi-lo||1);
 let svg='<svg viewBox="0 0 800 185" width="100%" role="img" aria-label="Simulated portfolio and SOXX daily wealth">';
 for(const v of [lo,(lo+hi)/2,hi])svg+='<text x="1" y="'+(y(v)+4)+'" fill="#556b69" font-size="13">'+usd(v)+'</text><path d="M90 '+y(v)+'H796" stroke="#d9e6e2"/>';
 for(const k of [2,1])svg+='<polyline fill="none" stroke="'+(k===1?'#007564':'#b66322')+'" stroke-width="2.4" points="'+a.map((r,i)=>(90+704*i/(a.length-1)).toFixed(1)+','+y(r[k]).toFixed(2)).join(' ')+'"/>';
 let high=0,dd=0;for(const r of a){high=Math.max(high,r[1]);dd=Math.min(dd,r[1]/high-1)}
 $('plot7').innerHTML='<p><b style="color:#007564">● Portfolio '+pc(a.at(-1)[1]/1e5-1)+'</b>　<b style="color:#b66322">● SOXX '+pc(book.bench/1e5-1)+'</b>　 Worst drawdown '+pc(dd)+'　 Costs '+cashFmt(book.cost)+'</p>'+svg+'<text x="90" y="181">'+a[0][0]+'</text><text x="794" text-anchor="end" y="181">'+a.at(-1)[0]+'</text></svg>';
}
function archive7(x){
 if(!x.review)return '';
 const frame=fm.plan.get(fm.dates.indexOf(x.fill)),p=proposal7(frame,x.rule);
 return '<details><summary>Review evidence at decision time</summary>'+p.rows.map((r,i)=>'<p>['+'ABCDEFGHIJ'[i]+'] '+sym[r.k]+' · score '+dec(100*r.score)+' · yield '+pc(r.v)+' · cash quality '+pc(r.q)+' · profitability '+pc(r.p)+' · volatility '+pc(r.vol)+' · target '+pc(p.w[r.k])+' · filed '+r.f.filed+'</p>').join('')+'<p>[K] '+label(x.rule)+' · top three combined '+pc(sum([...p.w].sort((a,b)=>b-a).slice(0,3)))+' · cash '+pc(p.cash)+' · estimated volatility '+pc(p.vol)+' · one sector</p></details>';
}
function preview(){
 version++;rev='';$('response7').textContent='';$('ai7').disabled=location.protocol!=='http:'||location.hostname!=='127.0.0.1';
 const f=fm.plan.get(book.i);$('next7').hidden=!f;if(!f)return;
 const r=rule(),p=proposal7(f,r),nav=book.curve.at(-1)[1];
 $('title7').textContent='Proposed weights · '+f.signal+' → fill '+f.fill;
 $('risk7').textContent='Target cash '+pc(p.cash)+'  ·  Estimated annual volatility '+pc(p.vol)+'  ·  '+p.w.filter(x=>x>0).length+' stocks';
 inputs={};
 $('targets7').innerHTML=p.rows.filter(x=>p.w[x.k]>0).map(x=>'<span><b>'+sym[x.k]+'</b> '+usd(nav*p.w[x.k])+'</span>').join('')+'<span><b>Cash</b> '+usd(nav*p.cash)+'</span>';
 $('rows7').innerHTML=p.rows.map((x,j)=>{
  const k=x.k,w=p.w[k],code='ABCDEFGHIJ'[j],score=dec(100*x.score);
  inputs[code]=sym[k]+' · score '+score+' · yield '+pc(x.v)+' · cash quality '+pc(x.q)+' · profitability '+pc(x.p)+' · volatility '+pc(x.vol)+' · target '+pc(w)+' · filed '+x.f.filed;
  return '<tr class="'+(w?'pick7':'')+'"><td><b>'+sym[k]+'</b></td><td><span class=meter7><i style="width:'+score+'%"></i></span>'+score+'</td>'+[x.v,x.q,x.p,x.vol,book.pos[k]/nav,w].map(v=>'<td>'+pc(v)+'</td>').join('')+'<td>'+usd(w*nav)+'</td></tr>';
 }).join('');
 $('filings7').innerHTML=p.rows.map(x=>'<p><a target="_blank" rel="noopener" href="https://www.sec.gov/Archives/edgar/data/'+Number(x.f.cik)+'/'+x.f.acc.replaceAll('-','')+'/'+x.f.acc+'-index.htm">'+sym[x.k]+' · filed '+x.f.filed+'</a>　Signal price '+cashFmt(x.price)+' · ranks '+[x.vRank,x.qRank,x.pRank].map(v=>Math.round(100*v)).join(' / ')+'</p>').join('');
 const top=[...p.w].sort((a,b)=>b-a).slice(0,3),extra=p.cash-r.cash/100;
 inputs.K=f.signal+' · '+label(r)+' · top three combined '+pc(sum(top))+' · cash '+pc(p.cash)+' · estimated volatility '+pc(p.vol)+' · one sector';
 $('inputs7').innerHTML=Object.entries(inputs).map(([k,v])=>'<p>['+k+'] '+esc(v)+'</p>').join('');
 $('flags7').innerHTML='<p>Largest three positions represent '+pc(sum(top))+'. A simultaneous 20% drop across all stocks would cost about '+usd(.2*nav*(1-p.cash))+', assuming cash is unchanged.</p>'+(extra>1e-8?'<p class=warn7>The cap leaves an extra '+pc(extra)+' in cash.</p>':'')+'<p>All stocks share semiconductor industry risk. Check the largest positions before advancing.</p>';
}
function render(){
 const [d,v]=book.curve.at(-1);
 $('start7').value=start;$('date7').textContent=month(start)+' start  /  Through '+d+'  /  '+(fm.plan.has(book.i)?(months.length-months.indexOf(book.i))+(book.i===months.at(-1)?' month remaining':' months remaining'):'Replay complete');
 $('kpi7').innerHTML=cards55([['Portfolio value',usd(v)],['SOXX value',usd(book.bench)],['Return gap',dec((v-book.bench)/1000)+' pp'],['Cash balance',usd(book.cash)]]);
 $('csv7').disabled=!book.log.length;
 $('log7').innerHTML=[...book.log].reverse().map(x=>'<details><summary>'+x.date+'　'+usd(x.nav)+'　'+pc(x.monthly)+' this month</summary><p>'+x.signal+' → '+x.fill+' · '+label(x.rule)+' · costs '+cashFmt(x.fee)+' · SOXX '+usd(x.soxx)+'</p><p>'+all10.filter(k=>x.w[k]||x.changes[k]).map(k=>sym[k]+' '+pc(x.w[k])+' ('+cashFmt(x.changes[k])+')').join(' · ')+' · Cash '+pc(x.cash)+'</p><p>'+esc(x.note||'No note recorded')+'</p><p>'+esc(x.review)+'</p>'+archive7(x)+'</details>').join('')||'<p>No decisions yet. Each month records your settings, trades and performance.</p>';
 chart();preview();
}
for(const k of keys)$(k+'7').onchange=preview;
$('ai7').onclick=async()=>{
 const n=++version;$('ai7').disabled=true;rev='';$('response7').textContent='Reviewing proposed weights locally…';
 try{
 const res=await fetch('/committee',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticker:'PORTFOLIO',role:'risk',question:'Which assumption most threatens this allocation?',evidence:inputs})});
 const x=await res.json();if(n!==version)return;
 if(x.error)throw Error(x.error);
 rev=(x.mode==='guided'?'Model-selected question · ':'')+x.model+' · '+x.text+' ['+x.sources.join(', ')+']';
 $('response7').textContent=rev;
 }catch(e){if(n===version)$('response7').textContent='Review unavailable. '+e.message}
 finally{if(n===version)$('ai7').disabled=false}
};
function advance(all){
 const r=rule();
 do{step7(fm,book,r,$('note7').value,rev);$('note7').value='';rev=''}while(all&&fm.plan.has(book.i));
 render();say(book.log.length+' decisions recorded. Save your session before closing.');
}
$('step7').onclick=()=>advance(false);
$('run7').onclick=()=>{if(confirm('Apply this rule through November 2026 and reveal all remaining results?'))advance(true)};
const replace=()=>!(book.log.length||$('note7').value||rev)||confirm('Replace the current replay? Save first to keep it.');
let sessionRead=0;
$('new7').onclick=()=>{if(!replace())return;sessionRead++;start=+$('start7').value;book=account7(fm,start);$('note7').value='';render();say('New replay started.')};
function download(name,content){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:'text/plain'}));a.download='Axiom7-'+name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
$('save7').onclick=()=>download('session.json',JSON.stringify({format:'Axiom7-v1',start,rule:rule(),note:$('note7').value,review:rev,steps:book.log.map(({rule,note,review})=>({rule,note,review}))},null,2));
$('csv7').onclick=()=>download('trades.csv',csv([['signal','fill','symbol','target_weight','signed_trade_usd','cost_usd','month_end','portfolio_usd','soxx_usd'],...book.log.flatMap(x=>[...all10,10].map(k=>[x.signal,x.fill,k===10?'CASH':sym[k],k===10?x.cash:x.w[k],k===10?'':x.changes[k],k===10?'':Math.abs(x.changes[k])*.0005,x.date,x.nav,x.soxx]))]));
$('load7').onclick=()=>$('file7').click();
$('file7').onchange=async e=>{
 const read=++sessionRead;
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
 if(file.size>1e6)throw Error();
 const contents=await file.text();if(read!==sessionRead)return;
 const s=JSON.parse(contents);
 if(s.format!=='Axiom7-v1'||!months.includes(s.start)||!Array.isArray(s.steps)||s.steps.length>months.length)throw Error();
 const tmp=account7(fm,s.start);
 for(const d of [...s.steps,s]){
 if(!keys.every(k=>[...$(k+'7').options].some(o=>d.rule[k]===(k==='mode'?o.value:+o.value)))||typeof d.note!=='string'||d.note.length>800||typeof d.review!=='string'||d.review.length>1500)throw Error();
 if(d!==s)step7(fm,tmp,d.rule,d.note,d.review);
 }
 if(!replace())return;
 start=s.start;book=tmp;for(const k of keys)$(k+'7').value=s.rule[k];$('note7').value=s.note;render();rev=s.review;$('response7').textContent=rev;say('Session restored. Results recalculated from the bundled snapshot. Imported notes and reviews are unverified.');
 }catch{if(read===sessionRead)say('Could not open this file. Choose an Axiom 7 session JSON.')}
};
render();tab7.click();
})();
