function usdEvent11(v){return v==null?'Not disclosed':(v===0?'$0':v>=1e9?'$'+(v/1e9).toLocaleString('en-US',{maximumFractionDigits:3})+'B':'$'+(v/1e6).toLocaleString('en-US',{maximumFractionDigits:3})+'M')}
function eventEvidence11(ev){
 if(!ev)return 'No structured event facts available. Review original filings.';
 const baseline=ev.baseline;
 return ev.kind==='Acquisition'?'Structured acquisition facts · '+ev.status+' · '+ev.target+' · '+ev.coverage+' · filed '+ev.filed+
  (ev.eventDate?' · event '+ev.eventDate:'')+'. Disclosed cash '+money(ev.cash)+'; '+(ev.contingent==null?'additional contingent cap not established by parser':'additional contingent consideration up to '+money(ev.contingent)+' subject to stated conditions')+
  (ev.componentsCap==null?'':'. Sum of disclosed components at cap '+money(ev.componentsCap))+
  '. '+(baseline?'Historical FY ended '+baseline.end+' · operating cash flow '+money(baseline.cf)+' · cash consideration / historical OCF '+(ev.cashOCFPct==null?'unavailable':dec(ev.cashOCFPct)+'%')+'. ':'')+
  'Contingent payment conditions are distinct from the acquisition closing. No current funding, cash balance or earnings impact inferred.':
  'Disclosure lead · '+ev.filed+' · '+ev.tags.join(', ')+' · '+ev.coverage+'. Review the primary document; no transaction terms verified.';
}
let eventSelected11='',fundShare11='50',fundRate11='6';
function eventUpdate11(){
 const records=state?.events11||[],matches=state?.paper11?.ticker===t?records:[];
 const pane=$('eventDetail11'),fundOpen=$('fundDetails11')?.open;
 $('eventList11').innerHTML=matches.length?matches.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.filed+' · '+(x.kind==='Acquisition'?x.target:x.tags.join(' / ')))+'</option>').join(''):'<option>No filings loaded</option>';
 $('eventList11').disabled=!matches.length;
 if(!matches.some(x=>x.id===eventSelected11))eventSelected11=matches[0]?.id||'';
 $('eventList11').value=eventSelected11;
 const ev=matches.find(x=>x.id===eventSelected11);
 update('eventCoverage11',matches.length?matches.length+' saved 8-K disclosures · '+matches.filter(x=>x.kind==='Acquisition').length+' structured acquisition records. '+(ev!==matches[0]?'Newer filings are available in the selector. ':'')+'Older disclosures may be incomplete.':'No 8-K disclosures cached for '+t+'. Enable Check SEC in Monitor.');
 if(!ev){pane.innerHTML='';return}
 const link=(title,url)=>url&&url.startsWith('https://www.sec.gov/Archives/edgar/data/')?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(title)+' ↗</a>':'';
 const info=(label,value)=>'<div><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';
 pane.innerHTML='<div class="flex10 sp10"><h3>'+esc(ev.kind==='Acquisition'?ev.target+' acquisition':ev.tags.join(' · '))+'</h3><span class="pill10">'+esc(ev.status)+'</span></div><p class=sub10>Filed '+esc(ev.filed)+(ev.eventDate?' · Event '+esc(ev.eventDate):'')+' · '+esc(ev.coverage)+' · '+link('SEC source',ev.url)+'</p>'+
 (ev.kind==='Acquisition'?'<div class=eventMetrics11>'+info('Disclosed cash consideration',(ev.cashApprox?'~':'')+usdEvent11(ev.cash))+info('Additional contingent cap',usdEvent11(ev.contingent))+info('Sum at contingent cap',ev.componentsCap==null?'Not established':usdEvent11(ev.componentsCap))+'</div>'+
 (ev.baseline?'<div class=eventMetrics11>'+info('Cash / annual revenue',ev.cashRevenuePct==null?'Unavailable':dec(ev.cashRevenuePct)+'%')+info('Cash / annual operating cash flow',ev.cashOCFPct==null?'Unavailable':dec(ev.cashOCFPct)+'%')+info('At cap / annual operating cash flow',ev.componentsCapOCFPct==null?'Unavailable':dec(ev.componentsCapOCFPct)+'%')+'</div><p class=sub10>Compared with annual results ended '+esc(ev.baseline.end)+' · '+link('Historical filing',ev.baseline.url)+'. Operating cash flow is a historical scale comparison. It is distinct from cash available to fund the acquisition.</p>':'<p class=sub10>No eligible historical baseline.</p>')+
 (ev.fundingCases?'<details id=fundDetails11><summary>Illustrative financing sensitivity</summary><p class=sub10>Choose assumptions for the initial disclosed cash consideration only. This does not describe actual financing, and excludes fees, contingent payments and timing.</p><div class=flex10><label>Debt share <select id=fundShare11>'+[0,25,50,75,100].map(x=>'<option value="'+x+'">'+x+'%</option>').join('')+'</select></label><label>Annual interest rate <select id=fundRate11>'+[4,6,8,10].map(x=>'<option value="'+x+'">'+x+'%</option>').join('')+'</select></label></div><div class=eventMetrics11 id=fundResults11></div></details>':'')+
 '<div class=eventChecks11><b>Research questions</b><ul><li>Which source of financing is disclosed, and what is the latest cash and debt balance?</li><li>What revenue milestones trigger additional payments?</li><li>What are the integration costs, purchase accounting and expected cash flows?</li></ul><p class=sub10>No current liquidity, valuation or earnings impact calculated from these terms alone.</p></div>':
 '<p class=memo10>This filing is a review lead. Axiom does not infer transaction amounts or conclusions from item codes.</p>')+
 (ev.excerpt?'<details><summary>Source passage</summary><p>'+esc(ev.excerpt)+'</p></details>':'<p class=sub10>Primary text unavailable for this record.</p>');
 if(ev.fundingCases){
  $('fundDetails11').open=!!fundOpen;
  $('fundShare11').value=fundShare11;$('fundRate11').value=fundRate11;
  function funding(){fundShare11=$('fundShare11').value;fundRate11=$('fundRate11').value;const x=ev.fundingCases[fundShare11+'/'+fundRate11];$('fundResults11').innerHTML=info('Assumed debt raised',usdEvent11(x.debt))+info('Illustrative annual interest',usdEvent11(x.interest))+info('Assumed non-debt portion',usdEvent11(ev.cash-x.debt))}
  $('fundShare11').onchange=$('fundRate11').onchange=funding;funding();
 }
}
$('eventList11').onchange=()=>{eventSelected11=$('eventList11').value;eventUpdate11();teamUpdate()};
$('eventSec11').onclick=()=>{tab.click();$('sectitle9').scrollIntoView({block:'center'})};
function fundingMemo11(){const ev=chosenEvent11(),x=ev?.fundingCases?.[fundShare11+'/'+fundRate11];return x?'Illustrative financing scenario only · '+fundShare11+'% debt share at '+fundRate11+'% interest · assumed debt '+money(x.debt)+' · annual pretax interest '+money(x.interest)+'. Initial cash only; actual financing unknown.':''}
function chosenEvent11(){return (state?.paper11?.ticker===t?state.events11||[]:[]).find(x=>x.id===eventSelected11)}
