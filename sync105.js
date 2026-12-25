;const nav105=document.querySelector('nav'),covered105=Object.keys(names);
const freshEl=document.createElement('div'),coverage=document.createElement('div');
freshEl.id='fresh105';coverage.id='coverage105';coverage.hidden=true;
bar.after(freshEl,coverage);
let tab105=desk,detail105='',historySeq105=0;
const original105=bar.onclick,legacy105=[0,1,2,5];
function when105(){
 const idx=[...bar.children].indexOf(tab105),f=source55.filings[sym.indexOf(t)].at(-1);
 const fydate=covered105.includes(t)?data.filter(x=>x.ticker===t).at(-1)?.filed:null;
 const filingDates=covered105.includes(t)?[...new Set(Object.values(passages6[t]).map(x=>x.date))].sort():[];
 const current=state?.prices[t];
 const dates=[
 'Filing search · '+t+' · bundled filings '+filingDates.join(' and ')+' · filter through '+$('cut').value,
 'Valuation · '+t+' · annual inputs filed '+fydate+' · illustrative assumptions',
 'Financials · '+t+' · latest bundled annual filing '+fydate+' · historical figures',
 'Backtest · 2017–2025 price history · simulated fills through December 2025',
 'Factor lab · annual filings and prices through November 2026 · historical simulations',
 'Committee · '+t+' · bundled filings '+filingDates.join(' and ')+' · price study follows Factor lab',
 'Portfolio · historical replay through November 2026 · separate from the Monitor account',
 'Attribution · January 2021 to November 2026 · retrospective sample',
 'Monitor · '+t+' · '+(current?.data?.day||'checking daily close')+' · SEC checks require a contact email',
 'Research desk · '+t+' · annual snapshot filed '+f.filed
 ];
 freshEl.hidden=tab105===desk||!dates[idx];
 freshEl.textContent=legacy105.includes(idx)&&!covered105.includes(t)?t+' · limited company coverage':dates[idx]||'';
}
function current105(){
 const idx=[...bar.children].indexOf(tab105);
 if(legacy105.includes(idx)&&!covered105.includes(t)){
  coverage.hidden=false;
  coverage.innerHTML='<h2>'+t+' · '+esc(tab105.textContent)+'</h2><p>The five-company filing and valuation dataset does not cover '+t+'. Research desk and Monitor still support it. Choose a covered company to continue here.</p><div>'+covered105.map(x=>'<button data-company="'+x+'">'+x+'</button>').join(' ')+'</div>';
  for(const id of ['research','lab','desk','c6'])$(id).hidden=true;
  nav105.style.display='none';$('period').parentNode.style.display='none';document.querySelector('footer').hidden=true;
 }else coverage.hidden=true;
 when105();
}
bar.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 tab105=e.target;original105(e);current105()
};
function align105(){
 if(covered105.includes(t)&&ticker!==t){
  ticker=t;fy=null;show();
  if(!$('desk').hidden)$('ask').dispatchEvent(new Event('submit',{cancelable:true}));
 }
 $('stock55').value=String(sym.indexOf(t));if(sim55)explain55();
 $('t10').value=$('ticker9').value=$('trade9').value=t;
}
function select105(v,load=true){
 if(!tick.includes(v))return;
 const changed=v!==t;
 if(changed){
  t=v;eventSelected11='';computed11={};seq++;packet={};signature10='';lastRun10='';ready10=false;budget10=0;
  $('query10').value='';update('reply9','');
  reset10('Loading '+t+'…');
  if(state){state={...state,news:{},filings:{}};paint();teamUpdate();ready10=false}
  clearHist105();list105();
 }
 align105();current105();
 if(load&&!busy)load105()
}
function load105(){
 if(!localMonitor9)return;
 const selected=t;
 request('read').then(()=>{if(t===selected&&$('auto9').checked)request('refresh')})
}
nav105.addEventListener('click',e=>{if(e.target.tagName==='BUTTON'&&t!==ticker)select105(ticker)});
$('compare').addEventListener('click',e=>{if(e.target.dataset.fy&&t!==ticker)select105(ticker)});
$('stock55').addEventListener('change',()=>select105(tick[+$('stock55').value]));
$('cut').addEventListener('change',when105);
coverage.onclick=e=>{if(e.target.dataset.company){select105(e.target.dataset.company);tab105.click()}};
function fresh105(){
 const {prices,news,filings}=state,f=source55.filings[sym.indexOf(t)].at(-1),x=prices[t],r=filings.data||[],scan=r.find(v=>v.analysis);
 const tag=(s,late=false)=>'<span class="'+(late?'late105':'')+'">'+esc(s)+'</span>';
 $('strip105').innerHTML=tag('Annual filed '+f.filed)+tag('Price '+(x.data?.day||'missing'),!eligible(x))+tag('News '+(news.data?.[0]?.day||'missing'),!!news.error||!news.data)+tag('SEC '+(r[0]?.day||'not loaded'),!!filings.error||!r.length)+tag('Primary text '+(scan?.day||'unavailable'),!scan||scan!==r[0]);
 const scanned=r.filter(v=>v.analysis||v.scanError);
 $('scan105').innerHTML='<h3>Primary filing review</h3><p class=sub9>Scans the latest and recently unparsed 8-Ks, up to four documents per check. Exhibits are excluded.</p>'+(
 scanned.length?scanned.map(v=>'<details><summary>'+esc(v.day+' · '+v.title+' · '+(v.analysis?(v.analysis.topics.join(', ')||'Excerpt'):'Metadata only'))+'</summary>'+(v.analysis?v.analysis.excerpts.map(x=>'<p>'+esc(x)+'</p>').join('')+'<a rel="noopener noreferrer" target="_blank" href="'+esc(v.analysis.url)+'">Primary document ↗</a>':'<p>'+esc(v.scanError)+'</p>')+'</details>').join(''):'<p>Enable Check SEC in Monitor to retrieve available primary text.</p>');
 when105()
}
function defaultQuestion105(){return 'What has changed for '+t+' and what evidence should we verify next?'}
function memo105(question){
 return ['Axiom research desk · '+t+' · '+state.today+' NY · paper research',question,$('progress10').textContent,
 ...ids10.map((id,i)=>{const x=draft10[id];return names10[i]+' · '+(x?(x.mode==='guided'?'Model-selected question · ':'')+x.model+' · '+x.text+' ['+x.sources.join(', ')+']':'Calculated fallback · '+base10[i]+' '+(errors10[id]||''))}),
 $('answer10').textContent,fundingMemo11(),...Object.entries(evidence10).map(([k,v])=>'['+k+'] '+v+'\n'+(links10[k]||[]).map(x=>x.join(' ')).join('\n')),'Verify interpretations and dates. No order authorization.'].join('\n\n')
}
async function api105(body){
 const r=await fetch('/history',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const x=await r.json();if(x.error)throw Error(x.error);return x
}
function clearHist105(){
 update('past105','');detail105='';$('download105').disabled=true;
 $('archive105').innerHTML='';$('open105').disabled=true;update('count105',t);update('historyStatus105','')
}
async function list105(save){
 if(!localMonitor9)return;
 const n=++historySeq105,company=t;
 try{
 const x=await api105({ticker:t,op:save?'save':'list',...save});
 if(company!==t||n!==historySeq105)return;
 clearHist105();
 update('count105',t+' · '+x.items.length);
 $('archive105').innerHTML=x.items.map((v,i)=>'<option value="'+v.key+'">'+esc(v.time.slice(0,19).replace('T',' ')+' NY · '+v.kind)+'</option>').join('');
 $('open105').disabled=!x.items.length;
 update('historyStatus105',save?'Saved locally.':x.items.length?'Select an entry to inspect its original evidence.':'No saved runs for this company.')
 }catch{if(company===t)update('historyStatus105','History unavailable. Export the current memo before closing.')}
}
function archive105(kind,question){list105({kind,text:memo105(question)})}
$('open105').onclick=async()=>{
 const company=t,n=historySeq105;
 try{
 const x=await api105({ticker:t,op:'detail',key:$('archive105').value});
 if(company!==t||n!==historySeq105)return;
 detail105=x.text;update('past105',detail105);$('download105').disabled=false
 }catch{update('historyStatus105','Could not read this entry.')}
};
$('download105').onclick=()=>output(t+'-saved-memo.txt',detail105);
$('archive105').onchange=()=>{update('past105','');$('download105').disabled=true};
desk.click();align105();clearHist105();list105();
