;(()=>{
const button=document.createElement('button'),old8=bar.onclick;
button.textContent='Attribution';bar.append(button);
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 old8(e);const on=e.target===button;$('s8').hidden=!on;
 if(on){
  document.querySelector('nav').style.display='none';$('period').parentNode.style.display='none';document.querySelector('footer').hidden=true;
  if(!s)run();
 }
};
const periods=researchPeriods8,get=historicalReplay8;
const signed=v=>(v>0?'+':'')+usd(v),tone=v=>'<span class="'+(v<0?'dn8':'up8')+'">'+signed(v)+'</span>';
const table=(heads,rows,hi=-1)=>'<table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr class="'+(hi===i?'active8':'')+'">'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const allstats=s=>[...s.books.map(b=>b.stats),s.benchmark];
const fmt=x=>x.toLocaleString('en-US',{style:'currency',currency:'USD'});
let s,b,k,packet,serial=0;
$('window8').innerHTML=options(periods.map(x=>x.join(' → ')));
$('which8').innerHTML=options(names8.slice(0,6));
function run(){
 s=get(+$('window8').value);
 const d=s.bridge,largest=Math.max(...d.map(Math.abs))||1;
 const labels=['All ten vs SOXX','Select five','Reserve cash','Size by risk'];
 $('bridge8').innerHTML=d.map((v,i)=>{
 const w=49*Math.abs(v)/largest;
 return '<div class=row8><span>'+labels[i]+'</span><div><i style="background:'+(v<0?'#c37346':'#08816c')+';width:'+w+'%;margin-left:'+(v<0?50-w:50)+'%"></i></div><b>'+tone(v)+'</b></div>'}).join('');
 $('check8').textContent='Net change '+signed(sum(d))+' · reconciled before rounding.';
 $('period8').innerHTML=options(s.books[0].log.map(x=>x.date.slice(0,7)));$('period8').value=s.ids.length-1;
 view()
}
function view(){
 k=+$('which8').value;b=s.books[k];
 const gap=b.stats.value-s.benchmark.value;
 $('head8').textContent=names8[k]+(gap<0?' trailed':' beat')+' SOXX by '+usd(Math.abs(gap));
 $('lead8').textContent='Selected strategy · '+names8[k]+' · The breakdown below explains the original Axiom 7 comparison.';
 $('kpi8').innerHTML=cards55([[names8[k],usd(b.stats.value)],['SOXX',usd(s.benchmark.value)],['Return gap',dec(gap/1000)+' pp']]);
 const stats=allstats(s);
 $('table8').innerHTML=table(['Rule','Ending value','Return','Gap vs SOXX','Worst drawdown','Annual volatility','Costs'],stats.map((x,i)=>[names8[i],usd(x.value),pc(x.value/1e5-1),tone(x.value-s.benchmark.value),pc(x.dd),pc(x.vol),fmt(i===6?1e5-1e5/1.0005:s.books[i].cost)]),k);
 $('split8').innerHTML=table(['Rule','2021–24','2025–Nov 2026','Beat SOXX in both?'],names8.map((name,i)=>{
 const pair=[get(1),get(2)];return [name,...pair.map(x=>pc(allstats(x)[i].value/1e5-1)),i===6?'Benchmark':pair.every(x=>allstats(x)[i].value>x.benchmark.value)?'Yes':'No']}),k);
 const points=b.curve,vals=points.flatMap(x=>x.slice(1)),lo=Math.min(...vals),hi=Math.max(...vals),y=v=>184-164*(v-lo)/(hi-lo||1);
 let svg='<svg viewBox="0 0 460 214" width="100%" role="img" aria-label="Daily account values">';
 for(const v of [lo,(lo+hi)/2,hi])svg+='<text x="1" y="'+(y(v)+4)+'" fill="#526866" font-size="12">'+usd(v)+'</text><path d="M70 '+y(v)+'H458" stroke="#d5dfdc"/>';
 for(const z of [2,1])svg+='<polyline stroke="'+(z===1?'#087561':'#b6612e')+'" stroke-width="1.8" fill="none" points="'+points.map((r,i)=>(71+385*i/(points.length-1)).toFixed(2)+','+y(r[z]).toFixed(2)).join(' ')+'"/>';
 $('legend8').innerHTML='<b class=up8>● '+names8[k]+' '+usd(b.stats.value)+'</b>　<b class=dn8>● SOXX '+usd(s.benchmark.value)+'</b>';
 $('curve8').innerHTML=svg+'<g fill="#526866" font-size="12"><text x="71" y="207">'+points[0][0]+'</text><text text-anchor="end" x="458" y="207">'+points.at(-1)[0]+'</text></g></svg>';
 $('hint8').textContent='Worst peak-to-trough loss was '+pc(b.stats.dd)+' versus '+pc(s.benchmark.dd)+' for SOXX.';
 const base=s.books[5],diff=i=>b.pnl[i]-base.pnl[i],order=[...all10].sort((i,j)=>diff(i)-diff(j)),worst=order[0];
 $('stocktitle8').textContent=names8[k]+' · stock contributions';
 $('miss8').textContent=k===5?'This is the equal-weight reference portfolio.':diff(worst)<0?sym[worst]+' contributed '+usd(-diff(worst))+' less than in the all-ten account. This was the largest shortfall.':'Every stock matched or exceeded its reference contribution.';
 $('stocks8').innerHTML=table(['Ticker','Months selected','Gross P&L','All-ten P&L','Difference'],order.map(i=>[sym[i],b.log.filter(x=>x.w[i]>0).length+' / '+b.log.length,tone(b.pnl[i]),tone(base.pnl[i]),tone(diff(i))]));
 $('net8').textContent='Gross stock P&L '+fmt(sum(b.pnl))+' less costs '+fmt(b.cost)+' gives '+fmt(b.stats.value-1e5)+' net P&L. Rounded rows may differ by a cent.';
 monthly();
}
function link(f){
 return '<a target="_blank" rel="noopener" href="https://www.sec.gov/Archives/edgar/data/'+f.cik+'/'+f.acc.replaceAll('-','')+'/'+f.acc+'-index.htm">'+dec(revenue8[f.acc][0]/1e6)+'</a>'
}
function monthly(){
 serial++;$('reply8').textContent='';$('ask8').disabled=location.protocol!=='http:'||location.hostname!=='127.0.0.1';
 const n=+$('period8').value,x=b.log[n],rows=s.frames[n],order=[...all10].sort((i,j)=>x.pnl[j]-x.pnl[i]),bm=x.soxx/(b.log[n-1]?.soxx??1e5)-1;
 const describe=i=>sym[i]+' '+fmt(x.pnl[i]);
 packet={A:names8[k]+' · month ended '+x.date+' · return '+pc(x.monthly)+' vs SOXX '+pc(bm)+' · gap '+dec((x.monthly-bm)*100)+' percentage points.',
 B:'Largest gross contribution '+describe(order[0])+'. Smallest '+describe(order.at(-1))+'.',
 C:'Gross P&L '+fmt(sum(x.pnl))+' · costs '+fmt(x.fee)+' · net change '+fmt(sum(x.pnl)-x.fee)+' · ending value '+fmt(x.nav)+'.',
 D:'Targets at '+x.fill+' close · '+order.filter(i=>x.w[i]).map(i=>sym[i]+' '+pc(x.w[i])).join(' · ')+' · cash '+pc(x.cash)+'. Trades use the previous signal. Prior holdings earn the move through the fill.'};
 $('report8').innerHTML=Object.entries(packet).map(([a,v])=>'<p>['+a+'] '+v+'</p>').join('');
 $('time8').textContent='Signal '+x.signal+' · simulated fill '+x.fill+' · sales in USD millions. Momentum skips the most recent 21 sessions.';
 $('facts8').innerHTML=table(['Stock','Score','10-K filed','Prior sales','Sales','Growth','Momentum','Target'],rows.map(r=>[sym[r.k],k===5?'—':dec(100*[r.score,r.score,r.mRank,r.gRank,r.blend][k]),r.f.filed,link(r.prev),link(r.f),pc(r.growth),pc(r.mom),pc(x.w[r.k])]));
}
$('ask8').onclick=async()=>{
 const id=++serial;$('ask8').disabled=true;$('reply8').textContent='Drafting locally…';
 try{
 const res=await fetch('/committee',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'letter',ticker:'PORTFOLIO',question:'Explain this month using only the report.',evidence:packet})});
 const x=await res.json();if(id!==serial)return;
 if(x.error)throw Error(x.error);
 $('reply8').textContent='Local draft · '+(x.mode==='guided'?'Model-selected question · ':'')+x.model+' · '+x.text+' ['+x.sources.join(', ')+'] Verify against the figures above.';
 }catch(e){if(id===serial)$('reply8').textContent='Draft unavailable. '+e.message+' The calculated report remains available.'}
 finally{if(id===serial)$('ask8').disabled=false}
};
function download(label,text){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='Axiom8-'+label;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
$('save8').onclick=()=>download(b.log[+$('period8').value].date+'-report.txt',['Axiom 8 · historical simulation · '+$('window8').selectedOptions[0].text,$('report8').innerText,$('reply8').textContent,$('time8').textContent,$('facts8').textContent?Array.from($('facts8').querySelectorAll('tr')).map(tr=>[...tr.cells].map(c=>c.textContent).join('\t')).join('\n'):'',...Array.from($('facts8').querySelectorAll('a')).map(a=>a.href),'Fixed retrospective sample. Verify model claims.'].join('\n\n'));
$('export8').onclick=()=>download('monthly.csv',csv([['strategy','signal','fill','date','value','SOXX','net_return','cost',...sym.slice(0,10).map(t=>t+'_gross_usd')],...s.books.flatMap((v,i)=>v.log.map(x=>[names8[i],x.signal,x.fill,x.date,x.nav,x.soxx,x.monthly,x.fee,...x.pnl.slice(0,10)]))]));
$('window8').onchange=run;$('which8').onchange=view;$('period8').onchange=monthly;
})();
