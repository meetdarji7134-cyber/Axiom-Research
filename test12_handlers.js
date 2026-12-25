// Node-only handler test. Fake DOM elements and fetch, not a browser rendering test.
const fs=require('fs'),assert=require('assert').strict;
const m=new Map(),el=(id='')=>({id,tagName:'BUTTON',dataset:{},style:{},hidden:false,disabled:false,value:'',textContent:'',innerHTML:'',children:[],setAttribute(k,v){this[k]=v},append(...xs){this.children.push(...xs)},click(){this.onclick?.({target:this});if(this.parent)this.parent.onclick({target:this})}});
const $=id=>{if(!m.has(id))m.set(id,el(id));return m.get(id)};
const bar=el('switch'),old=el('old');old.parent=bar;bar.children=[old];const oldappend=bar.append.bind(bar);bar.append=(...xs)=>{oldappend(...xs);xs.forEach(x=>x.parent=bar)};
bar.onclick=()=>{$('coverage105').hidden=true};
const nav=el(),footer=el(),document={createElement:()=>el(),querySelector:x=>x==='nav'?nav:footer},freshEl=el(),head=el();
$('period').parentNode=el();for(const [k,v] of Object.entries({growth12:3,rate12:10,term12:2,symbol12:'AMD'}))$(k).value=String(v);
const tick=['AMD','NVDA','INTC','MU','ON','TXN','QCOM','ADI','AMAT','LRCX'],t='AMD';
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const packet={ticker:'AMD',name:'Fixture',cik:1,status:'Test only',annual:[{period:'2025-12-31',filed:'2026-02-01',url:'https://www.sec.gov/test',metrics:{revenue:{value:1e9,unit:'USD',tag:'Revenue'},fcf:{value:2e8,unit:'USD',tag:'FCF'}}}],filings:[],news:[]};
const cfg={start:'2026-12-22',registered:'2026-12-21',seed:100000,sessions:21,method:'test',allocation:{AMD:1}};
const reply={studies:[{config:cfg,hash:'test',marks:[],status:'waiting'}]};
const fetch=async(path,options)=>({ok:true,json:async()=>path==='/forward'?reply:JSON.parse(options.body).op==='question'?{draft:{text:'Review the evidence.',sources:['A']},evidence:{A:'Fixture facts'}}:{...packet,ticker:JSON.parse(options.body).ticker}});
const E=new Function(['engine.js','factors.js','book.js','research.js'].map(x=>fs.readFileSync(x,'utf8')).join('\n')+'\nreturn {data55,study8,names8}')();
const source55=require('./snapshot.json'),revenue8=require('./revenue.json'),fm=E.data55(source55);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const src=fs.readFileSync('coverage12.js','utf8');
new Function('$','bar','document','freshEl','head','t','tick','esc','pc','money','output','fetch','fm','source55','revenue8','study8','names8','setInterval','confirm','location',src)($,bar,document,freshEl,head,t,tick,escape,x=>(x*100).toFixed(2)+'%',x=>'$'+x.toFixed(2),()=>{},fetch,fm,source55,revenue8,E.study8,E.names8,()=>{},()=>true,{protocol:'http:',hostname:'127.0.0.1'});
(async()=>{
 const exp=bar.children[1],val=bar.children[2];exp.click();await sleep(20);
 assert.equal($('explore12').hidden,false);assert.equal($('validation12').hidden,true);
 assert.equal($('company12').textContent,'AMD · Fixture');assert($('annual12').innerHTML.includes('Revenue'));
 assert($('value12').textContent.includes('discounted cash-flow total'));
 for(const k of ['growth12','term12','rate12']){const saved=$(k).value;$(k).value='';$(k).oninput();assert($('value12').textContent.includes('unavailable'));$(k).value=saved;$(k).oninput()}

 $('question12').value='What should I review?';await $('askexplore12').onclick();assert($('replyexplore12').textContent.includes('Unverified qualitative hypothesis'));
 for(const ticker of tick){$('symbol12').value=ticker;$('load12').onclick();await sleep(1);assert.equal($('company12').textContent,ticker+' · Fixture')}
 val.click();await sleep(20);assert.equal($('validation12').hidden,false);assert($('forwardstate12').textContent.includes('WAITING'));
 $('walk12').onclick();await sleep(300);
 const synthetic = source55.data_fixture === 'synthetic-market-v1';
 assert($('walknote12').textContent.includes(synthetic ? '133.12%' : '105.53%'),$('walknote12').textContent);
 assert($('walkout12').innerHTML.includes(synthetic ? 'Equal sizing' : 'Sales growth'));
 const dates=source55.history.slice(0,3),csv='date,ticker,adjusted_close\n'+dates.map(row=>row[0]+',AMD,'+row[1]).join('\n');
 $('comparefile12').files=[{size:csv.length,text:async()=>csv}];await $('comparefile12').onchange();assert($('comparestatus12').textContent.includes('2 consecutive matching'));
 $('comparefile12').files=[{size:csv.length+40,text:async()=>csv+'\n'+dates[0][0]+',AMD,100'}];await $('comparefile12').onchange();assert($('comparestatus12').textContent.includes('Duplicate'));
 old.click();assert.equal($('explore12').hidden,true);assert.equal($('validation12').hidden,true);
 console.log('PASS frontend handler harness: navigation, 10 ticker fixtures, exact financial tiles, sensitivity, AI evidence display, walk-forward and forward state. NOT a real browser test.');
})().catch(e=>{console.error(e);process.exit(1)})
