;(()=>{
const exp=document.createElement('button'),val=document.createElement('button'),old=bar.onclick;
exp.id='explorer-tab';exp.textContent='Company explorer';exp.dataset.index='11';val.id='validation-tab';val.textContent='Validation';val.dataset.index='12';bar.append(exp,val);
let result=null,forward=null,busy12=false,requestNo=0;
const localService=location.protocol==='http:'&&location.hostname==='127.0.0.1';
if(!localService){
 for(const id of ['liveexplore12','askpanel12','forwardcontrols12','forwardrun12','forwarddetail12'])$(id).hidden=true;
 $('load12').textContent='Open filing snapshot';
 $('exploreabout12').textContent='This file can open the bundled annual filings for the ten companies below. Open Axiom with its Python launcher for SEC refreshes, local AI and additional issuers.';
 $('filingsnote12').textContent='Use the source links to open the original filings.';
 $('forwardstate12').textContent='Use the local Python app to register or read an observed study.';
}
const e12=esc,table12=(heads,rows)=>'<table><thead><tr>'+heads.map(x=>'<th>'+e12(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const labels={revenue:'Revenue',operating_income:'Operating income',net_income:'Net income',operating_cash_flow:'Operating cash flow',capex:'Capital expenditures',fcf:'OCF less capex',assets:'Assets',cash:'Cash and equivalents',equity:'Book equity',diluted_eps:'Diluted EPS',operating_margin:'Operating margin',revenue_growth:'Annual revenue growth'};
const fmt12=x=>!x?'—':x.unit==='ratio'?pc(x.value):x.unit==='USD/shares'?money(x.value):(x.value/1e6).toLocaleString('en-US',{maximumFractionDigits:2});
const link12=(url,title)=>'<a target="_blank" rel="noopener noreferrer" href="'+e12(url)+'">'+e12(title)+' ↗</a>';
async function api12(path,b){const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});if(!res.ok)throw Error('HTTP '+res.status);let j=await res.json();if(j.error)throw Error(j.error);return j}
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 old(e);const a=e.target===exp,b=e.target===val;
 $('explore12').hidden=!a;$('validation12').hidden=!b;
 if(a||b){for(const id of ['research','lab','desk','bt','f55','c6','pm7','s8','desk9','team10','coverage105'])$(id).hidden=true;
 document.querySelector('nav').style.display='none';$('period').parentNode.style.display='none';document.querySelector('footer').hidden=true;freshEl.hidden=true;head.textContent=a?'Company explorer · SEC research':'Validation · Historical and forward studies';
 for(const el of bar.children)el.setAttribute('aria-pressed',el===e.target);
 if(a&&!result){$('symbol12').value=t;load(false)}if(b&&localService)readForward(false)
 }else if(!$('coverage105').hidden){const btn=document.createElement('button');btn.textContent='Open '+t+' in Company explorer';btn.onclick=()=>{exp.click();$('symbol12').value=t;load(false)};$('coverage105').append(btn)}
};
$('quick12').innerHTML=tick.map(x=>'<button data-explore="'+x+'">'+x+'</button>').join('');
$('quick12').onclick=e=>{if(e.target.dataset.explore){$('symbol12').value=e.target.dataset.explore;load(false)}};
async function load(refresh){
 const previous=result?.ticker; const id=++requestNo,ticker=$('symbol12').value.trim().toUpperCase();$('symbol12').value=ticker;
 if(previous!==ticker)$('question12').value='';
 $('state12').textContent=refresh?'Fetching public SEC data; this may take a moment…':'Reading local evidence…';
 $('fetch12').disabled=$('load12').disabled=true;$('results12').hidden=true;
 try{
 const x=localService?await api12('/explore',{ticker,op:refresh?'refresh':'read',email:refresh?$('email12').value:''}):bundledCompanies12[ticker];
 if(id!==requestNo)return;
 if(!x)throw Error('Choose one of the ten bundled tickers. The local app can look up more companies.');
 result=x;paint12()
 }
 catch(e){if(id===requestNo){result=null;$('state12').textContent=e.message}}
 finally{if(id===requestNo){$('fetch12').disabled=$('load12').disabled=false}}
}
$('load12').onclick=()=>load(false);$('fetch12').onclick=()=>load(true);
$('symbol12').oninput=()=>{++requestNo;result=null;$('results12').hidden=true;$('state12').textContent=localService?'Open cached or fetch the selected ticker.':'Open a bundled filing snapshot.';$('fetch12').disabled=$('load12').disabled=false};
$('symbol12').onkeydown=e=>{if(e.key==='Enter')load(false)};
function paint12(){
 const x=result,r=x.annual||[],last=r.at(-1),m=last?.metrics||{};
 $('replyexplore12').textContent='';$('aiinputs12').hidden=true;$('packet12').textContent='';$('state12').textContent=localService?x.status:'Bundled original annual filings · snapshot '+x.cut;$('results12').hidden=!x.cik;if(!x.cik)return;
 $('company12').textContent=x.ticker+' · '+x.name;
 $('source12').textContent='CIK '+x.cik+' · '+(last?'Latest annual period '+last.period+' · filed '+last.filed:'No compatible original annual data')+' · '+(x.checked?'Fetched '+new Date(x.checked*1000).toLocaleString():'Bundled snapshot');
 const tiles=[['Revenue ($M)',fmt12(m.revenue)],['Revenue growth',fmt12(m.revenue_growth)],['Operating margin',fmt12(m.operating_margin)],['Operating cash flow ($M)',fmt12(m.operating_cash_flow)],['OCF less capex ($M)',fmt12(m.fcf)]];
 if(x.price)tiles.push(['Market close',money(x.price.price)+' · '+x.price.day]);
 $('tiles12').innerHTML=tiles.map(([l,v])=>'<div><small>'+e12(l)+'</small><strong>'+e12(v)+'</strong></div>').join('');
 $('priceprovenance121').textContent=x.price?x.price_source+' · '+(x.price_current_now?'Matches expected completed session':'Stale or unavailable session calendar')+(x.price_feed_warning?' · Last refresh: '+x.price_feed_warning:'')+(x.news?' · Headlines: '+x.news_source:''):x.news?'Headlines: '+x.news_source:'';
 $('annual12').innerHTML=r.length?table12(['Metric',...r.map(x=>x.period)],Object.entries(labels).map(([k,label])=>[e12(label),...r.map(x=>e12(fmt12(x.metrics[k])))]).concat([['Original filing',...r.map(x=>link12(x.url,x.filed))]])):'No compatible 10-K data. Review filings directly.';
 $('provenance12').innerHTML=r.slice().reverse().map(y=>'<details><summary>'+e12(y.period)+' · '+e12(y.filed)+'</summary>'+Object.entries(y.metrics).map(([k,v])=>'<p>'+e12(labels[k]||k)+' · '+e12(fmt12(v))+' · '+e12(v.tag)+' · '+e12(v.unit)+'</p>').join('')+'</details>').join('');
 $('filings12').innerHTML=(x.filings||[]).map(y=>'<details><summary>'+e12(y.filed+' · '+y.form+' · '+(y.period||''))+'</summary><p>'+link12(y.url,'Original filing index')+'</p>'+(y.excerpt||[]).map(z=>'<p>'+e12(z)+'</p>').join('')+(y.primary_url?link12(y.primary_url,'Primary document'):'<p class=s12>'+e12(y.scan_status||'Metadata / source link only')+'</p>')+'</details>').join('')||'No filings available.';
 $('newspanel12').hidden=!x.news?.length;
 $('news12').innerHTML=(x.news||[]).map(y=>'<p>'+e12(y.day)+' · '+link12(y.url,y.title)+'</p>').join('');
 value12()
}
function value12(){
 const f=result?.annual?.at(-1)?.metrics?.fcf?.value,g=Number($('growth12').value)/100,r=Number($('rate12').value)/100,h=Number($('term12').value)/100;
 const ok=['growth12','term12','rate12'].every(id=>String($(id).value).trim()!=='' )&&Number.isFinite(f)&&f>0&&[g,r,h].every(Number.isFinite)&&g>=-.25&&g<=.25&&r>=.05&&r<=.3&&h>=0&&h<=.04&&r>h;
 if(!ok){$('value12').textContent='Sensitivity unavailable: requires positive observed FCF and valid growth / discount assumptions.';return}
 let pv=0;for(let i=1;i<=5;i++)pv+=f*(1+g)**i/(1+r)**i;
 const terminal=f*(1+g)**5*(1+h)/(r-h)/(1+r)**5;
 $('value12').textContent='Illustrative discounted cash-flow total '+money((pv+terminal)/1e6)+' million · '+pc(terminal/(pv+terminal))+' from terminal value. Not a price target.'
}
for(const id of ['growth12','rate12','term12'])$(id).oninput=value12;
$('askexplore12').onclick=async()=>{
 if(!result||!$('question12').value.trim()){$('replyexplore12').textContent='Enter a research question.';return}
 const ticker=result.ticker,id=requestNo;$('askexplore12').disabled=true;$('replyexplore12').textContent='Local model reviewing cached evidence…';
 try{
 const x=await api12('/explore',{ticker,op:'question',question:$('question12').value});
 if(id!==requestNo||ticker!==result?.ticker)return;
 const d=x.draft;$('replyexplore12').textContent=d.error?'Draft withheld: '+d.error:(d.mode==='guided'?'Model-selected research question · ':'Unverified qualitative hypothesis · ')+d.text+' ['+d.sources.join(', ')+']';
 $('packet12').innerHTML=Object.entries(x.evidence).map(([k,v])=>'<p>['+e12(k)+'] '+e12(v)+'</p>').join('');$('aiinputs12').hidden=false
 }catch(e){if(id===requestNo)$('replyexplore12').textContent=e.message}
 finally{$('askexplore12').disabled=false}
};
$('export12').onclick=()=>{if(result)output(result.ticker+'-company-evidence.json',JSON.stringify(result,null,2))};
$('walk12').onclick=()=>{
 $('walk12').disabled=true;$('walknote12').textContent='Computing…';
 setTimeout(()=>{try{
 const windows=[2021,2022,2023,2024,2025,2026].map(y=>study8(fm,source55,revenue8,y+'-01',y===2026?'2026-11':y+'-12'));
 let compound=1,base=1,benchmark=1,rows=[];
 for(let i=1;i<windows.length;i++){
 const prior=windows[i-1],next=windows[i],sel=prior.books.reduce((best,x,k)=>x.stats.value>prior.books[best].stats.value?k:best,0);
 const out=next.books[sel].stats.value/1e5-1,b=next.books[5].stats.value/1e5-1,s=next.benchmark.value/1e5-1;
 compound*=1+out;base*=1+b;benchmark*=1+s;
 rows.push([String(2020+i),names8[sel],pc(prior.books[sel].stats.value/1e5-1),i===5?'2026 Jan–Nov':String(2021+i),pc(out),pc(b),pc(s)].map(e12))
 }
 $('walkout12').innerHTML=table12(['Train year','Prior winner','Train return','Next test','Selected rule','All ten','SOXX'],rows);
 $('walknote12').textContent='Chained fresh-account returns: selected '+pc(compound-1)+' · all ten '+pc(base-1)+' · SOXX '+pc(benchmark-1)+'. This is not a continuous account or independent holdout. Costs at entry/rebalancing; no future claim.';
 }catch(e){$('walknote12').textContent='Validation unavailable: '+e.message}finally{$('walk12').disabled=false}},30)
};
async function readForward(register){
 if(!localService||busy12)return;busy12=true;$('register12').disabled=$('readforward12').disabled=true;
 try{forward=await api12('/forward',{op:register?'register':'read'});showForward()}
 catch(e){$('forwardstate12').textContent=e.message}
 finally{busy12=false;$('readforward12').disabled=false;$('register12').disabled=!!forward?.studies?.length&&['waiting','observing'].includes(forward.studies[0].status)}
}
function showForward(){
 const study=forward.studies?.[0];$('exportforward12').disabled=!study;
 if(!study){$('forwardstate12').textContent='No registered study. Register before a future close.';return}
 const c=study.config,m=study.marks,r=m.at(-1);
 $('forwardstate12').textContent=study.status.toUpperCase()+' · Entry session '+c.start+' · '+m.length+'/'+c.sessions+' observed · '+(study.reason||'Refresh monitor after each completed close.');
 $('forwardstats12').innerHTML=[['All-ten value',r?money(r.basket):'Not started'],['SOXX value',r?money(r.benchmark):'Not started'],['Return gap',r?pc((r.basket-r.benchmark)/c.seed):'Not started']].map(([a,b])=>'<div><small>'+e12(a)+'</small><strong>'+e12(b)+'</strong></div>').join('');
 $('hash12').textContent='Registered '+c.registered+' · SHA-256 '+study.hash+' · '+c.method+' · '+Object.keys(c.allocation).join(', ')+' · Local integrity only, not independently notarized.';
 $('forwardtable12').innerHTML=m.length?table12(['Observed session','All ten','SOXX','Observation time'],m.map(x=>[e12(x.day),money(x.basket),money(x.benchmark),e12(new Date(x.observed_at*1000).toISOString())])):'No outcomes yet.';
}
// Local independent price import: compare one-session returns, not vendor price levels.
let comparisonRequest=0;
$('comparefile12').onchange=async()=>{
 const request=++comparisonRequest;
 const file=$('comparefile12').files?.[0];$('compareresults12').textContent='';$('comparestatus12').textContent='';
 if(!file)return;
 try{
 if(file.size>2e6)throw Error('CSV exceeds the 2 MB import limit.');
 const text=await file.text();
 if(request!==comparisonRequest)return;
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 if(lines.shift().trim().toLowerCase()!=='date,ticker,adjusted_close')throw Error('Expected header date,ticker,adjusted_close');
 const symbols=source55.names,lookup=new Map(source55.history.map((r,i)=>[r[0],i])),map=new Map(symbols.map(t=>[t,new Map()]));
 let count=0,outside=0;
 for(const line of lines){if(!line.trim())continue;const fields=line.split(',').map(v=>v.trim());if(fields.length!==3)throw Error('Expected exactly three CSV fields per row.');
 const [d,t,v]=fields,n=Number(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d||!map.has(t)||!/^\d+(?:\.\d+)?$/.test(v)||!Number.isFinite(n)||n<=0)throw Error('Invalid date, symbol or adjusted close.');
 const by=map.get(t);if(by.has(d))throw Error('Duplicate date/ticker rows detected.');
 by.set(d,n);count++;if(!lookup.has(d))outside++;
 }
 let total=0,rows=[];
 for(const [ticker,prices] of map){
 const k=symbols.indexOf(ticker)+1;let n=0,largest=0,day='—',sum=0,over=0;
 for(const [d,v] of prices){const i=lookup.get(d);if(!i)continue;const prev=source55.history[i-1];if(!prices.has(prev[0]))continue;
 const a=v/prices.get(prev[0])-1,b=source55.history[i][k]/prev[k]-1,diff=Math.abs(a-b);if(!Number.isFinite(diff))throw Error('Invalid return ratio.');
 n++;sum+=diff;if(diff>largest){largest=diff;day=d}if(diff>.0005)over++;
 }
 total+=n;if(prices.size)rows.push([ticker,String(prices.size),String(n),n?(sum/n*10000).toFixed(2):'—',n?(largest*10000).toFixed(2):'—',day,String(over)].map(e12))
 }
 $('compareresults12').innerHTML=table12(['Ticker','Imported rows','Matched daily returns','Mean abs. gap (bp)','Largest gap (bp)','Date of max','Gaps >5 bp'],rows);
 $('comparestatus12').textContent=count+' rows · '+outside+' dates outside snapshot · '+total+' consecutive matching return comparisons. '+(total?'Differences are review leads, not automatic corrections.':'Insufficient overlap: no independent check performed.');
 }catch(e){if(request===comparisonRequest)$('comparestatus12').textContent=e.message}
};
$('register12').onclick=()=>{if(confirm('Register immutable rules for a future 21-session paper observation? No orders will be placed.'))readForward(true)};
$('readforward12').onclick=()=>readForward(false);
$('exportforward12').onclick=()=>{if(forward)output('forward-study.json',JSON.stringify(forward,null,2))};
$('from-attribution-validation').onclick=()=>{val.click();$('validation-title12').focus()};
if(localService)setInterval(()=>{if(!$('validation12').hidden&&!busy12)readForward(false)},30000);
})();
