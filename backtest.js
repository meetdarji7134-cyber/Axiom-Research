const $=id=>document.getElementById(id),usd=v=>v.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}),pc=v=>v==null?'—':(100*v).toFixed(2)+'%',dec=v=>v==null?'—':v.toFixed(2);
const palette=['#007e70','#4367b2','#b35814','#706784'],m=prepare(history5);
let c,result,b,dd=false;
const options=a=>a.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('');
for(const id of ['start','end'])$(id).innerHTML=[2020,2021,2022,2023,2024,2025].map(v=>'<option>'+v+'</option>').join('');
$('inspect').innerHTML=options(labels);
$('legend').innerHTML=labels.map((v,i)=>'<span class=key><i style="background:'+palette[i]+'"></i>'+v+'</span>').join('');
$('provenance').textContent=history5.length.toLocaleString('en-US')+' shared sessions · '+m.dates[0]+' to '+m.dates.at(-1)+' · '+tickers.join(', ')+'. Fixed research snapshot. No orders are transmitted.';
function matrix(id,h,rows,selected=-1){
 $(id).innerHTML='<table><thead><tr>'+h.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr class="'+(i===selected?'sel':'')+'">'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function draw(){
 if(!result||!$('lines').clientWidth)return;
 let w=$('lines').clientWidth,h=$('lines').clientHeight;
 let series=result.books.map(book=>{let peak=0;return book.nav.map(v=>{peak=Math.max(v,peak);return dd?v/peak-1:v})});
 let low=dd?Math.min(...series.flat()):0,high=dd?0:Math.max(...series.flat());
 let X=i=>55+(w-65)*i/(result.dates.length-1),Y=v=>10+(high-v)/(high-low||1)*(h-40),out='';
 for(let i=0;i<=4;i++){
  let v=low+(high-low)*i/4,y=Y(v);
  out+='<path d="M54 '+y+'H'+w+'" stroke="#dce5e1"/><text x="49" y="'+(y+4)+'" font-size="11" text-anchor="end" fill="#536866">'+(dd?Math.round(v*100)+'%':v.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1}))+'</text>';
 }
 for(let j=0;j<=3;j++){let i=Math.round((result.dates.length-1)*j/3);out+='<text x="'+X(i)+'" y="'+(h-6)+'" text-anchor="'+(j===0?'start':j===3?'end':'middle')+'" font-size="11" fill="#536866">'+result.dates[i].slice(0,7)+'</text>'}
 series.forEach((vs,k)=>out+='<polyline fill="none" stroke="'+palette[k]+'" stroke-width="'+(result.books[k]===b?2.6:1.4)+'" points="'+vs.map((v,i)=>X(i).toFixed(1)+','+Y(v).toFixed(1)).join(' ')+'"/>');
 $('lines').innerHTML=out;
 $('curveInfo').textContent=(dd?'Loss from each prior high':'Portfolio value in USD')+' · '+(result.dates.length-1)+' sessions · thicker line shows '+b.name+'.';
}
function replay(){
 const s=b.steps[+$('month').value],f=s.f;
 const rank=b.key==='ridge'?'Model rank':b.key==='momentum'?'Momentum rank':'Fixed allocation';
 $('story').textContent='Signals through '+m.dates[f.t]+' → traded at close on '+m.dates[f.i]+'. Target '+s.chosen.map(k=>tickers[k]+' '+pc(1/s.chosen.length)).join(', ')+'. Traded '+usd(s.traded)+' and paid '+usd(s.paid)+'.';
 const score=b.key==='ridge'?f.pred:f.raw.map(x=>x[1]),order=[...ids].sort((i,j)=>score[j]-score[i]);
 if(b.key==='spy'||b.key==='equal'){
  matrix('signals',['Holding','Target','Net order'],s.chosen.map(k=>[tickers[k],pc(1/s.chosen.length),usd(s.changes[k])]));
  $('math').textContent=b.key==='spy'?'SPY holds a single position from the initial purchase.':'Rebalancing restores each stock to 20%. Positive orders buy and negative orders sell.';return
 }
 matrix('signals',[rank,'21 days','126 days','Volatility','Score','Net order'],order.map(k=>[(s.chosen.includes(k)?'✓ ':'')+tickers[k],...f.raw[k].map(pc),pc(score[k]),usd(s.changes[k])]));
 const k=order[0];
 $('math').textContent=b.key==='ridge'?'Last training outcome ended '+f.last+'. For '+tickers[k]+', multiply each standardized input by its learned weight and add them. '+f.x[k].map((v,j)=>'('+v.toFixed(3)+' × '+pc(f.coef[j])+')').join(' + ')+' ≈ '+pc(score[k])+'. Positive orders buy and negative orders sell.':'The six-month winner was '+tickers[k]+' with a trailing return of '+pc(score[k])+'. This is a historical return, not a forecast.';
}
function refresh(){
 const {books,dates}=result;b=books[+$('inspect').value];
 $('period5').textContent=c.start+'–'+c.end+' · '+b.name;
 $('kpis').innerHTML=[['Ending value',usd(b.nav.at(-1))],['Total return',pc(b.stats.total)],['Worst drawdown',pc(b.stats.dd)],['Trading costs',usd(b.cost)]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('');
 const diff=books[0].nav.at(-1)-books[2].nav.at(-1);
 $('lesson5').textContent=(Math.abs(diff)<.01?'Rolling ML and equal weight finished together.':'Rolling ML finished '+usd(Math.abs(diff))+(diff>0?' ahead of ':' behind ')+'equal weight.')+' '+b.name+' reached its deepest drawdown on '+b.stats.trough+'.';
 matrix('metrics',['Strategy','CAGR','Volatility','Sharpe','Sortino','Drawdown','Alpha','Beta','Fees + slip','Ending value'],books.map(x=>{let s=x.stats;return [x.name,pc(s.cagr),pc(s.vol),dec(s.sharpe),dec(s.sortino),pc(s.dd),pc(s.alpha),dec(s.beta),usd(x.cost),usd(x.nav.at(-1))]}),books.indexOf(b));
 const years=[];let before=0;
 for(let y=c.start;y<=c.end;y++){let idx=dates.findLastIndex(d=>d.startsWith(''+y));years.push([y,...books.map(x=>pc(x.nav[idx]/x.nav[before]-1))]);before=idx}
 matrix('annual5',['Year',...labels],years);
 $('month').innerHTML=options(b.steps.map(s=>m.dates[s.f.i].slice(0,7)));replay();draw();
}
function run(){
 c=Object.fromEntries(['start','end','seed','top','fee','slip'].map(k=>[k,+$(k==='seed'?'seed5':k).value]));
 $('msg').textContent='';$('output').hidden=true;
 try{result=simulate(m,c);$('output').hidden=false;refresh()}catch(e){$('msg').textContent=e.message}
}
function reset(){
 $('config').reset();$('start').value=2021;$('end').value=2025;$('inspect').value=0;dd=false;$('chartType').textContent='Show drawdowns';run();
}
$('config').onsubmit=e=>{e.preventDefault();run()};
$('config').oninput=()=>{$('output').hidden=true;$('msg').textContent='Run backtest to apply changes.'};
$('defaults').onclick=reset;$('month').onchange=replay;$('inspect').onchange=refresh;
$('chartType').onclick=()=>{dd=!dd;$('chartType').textContent=dd?'Show values':'Show drawdowns';draw()};
function save(name,text){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='Axiom-'+c.start+'-'+c.end+'-'+name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
const csv=rows=>rows.map(row=>row.join(',')).join('\r\n');
$('trades').onclick=()=>save('trades.csv',csv([['strategy','signal_date','fill_date','symbol','side','USD','fee_USD','slippage_USD','target_weight'],...result.books.flatMap(x=>x.orders.map(row=>[x.name,...row]))]));
$('daily').onclick=()=>save('values.csv',csv([['date',...labels],...result.dates.map((d,i)=>[d,...result.books.map(x=>x.nav[i].toFixed(4))])]));
$('report').onclick=()=>save('study.txt',['Axiom 5 • Historical simulation',JSON.stringify(c),'Fees and slippage in basis points. No live performance.',...['provenance','metrics','annual5','story','math'].map(id=>$(id).innerText),...Array.from(document.querySelectorAll('#bt details'),x=>x.textContent),'Fixed five-stock universe. Survivorship bias applies.'].join('\n\n'));
window.addEventListener('resize',draw);
const bar=$('switch'),tab=document.createElement('button');tab.textContent='Backtest';bar.append(tab);
const old=bar.onclick;
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 const active=e.target===tab;old(e);
 $('bt').hidden=!active;
 document.querySelector('nav').hidden=active;
 document.querySelector('nav').style.display=active?'none':'';
 $('period').parentNode.style.display=active?'none':'';
 document.querySelector('footer').hidden=active;
 if(active)draw();
};
tab.click();reset();
