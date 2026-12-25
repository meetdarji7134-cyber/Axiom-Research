// The standalone lab reuses stats() and the trading-cost convention from engine.js.
const strategies=['Composite','Value','Cash quality','Profitability','Min variance','Equal weight','SOXX','SPY'];
const all10=Array.from({length:10},(_,i)=>i);
const blank=()=>Array(12).fill(0);
function minRisk(cov,ids){
 const key=ids.join(',');if(!cov.memo)cov.memo=new Map();if(cov.memo.has(key))return cov.memo.get(key);
 const {weights}=AxiomOptimizer.solve(ids.map(i=>ids.map(j=>cov[i][j])),{cap:.35});
 const out=blank();ids.forEach((k,i)=>out[k]=weights[i]);cov.memo.set(key,out);return out;
}
function data55(src){
 const {history,months,filings}=src,dates=history.map(x=>x[0]);
 const R=history.map((r,i)=>r.slice(1).map((p,k)=>i?p/history[i-1][k+1]-1:0));
 const plan=new Map();
 for(let i=1;i<dates.length;i++){
   const signal=dates[i-1],market=months[signal];if(!market)continue;
   const rows=filings.map((a,k)=>{
    const f=a.filter(x=>x.filed<signal).at(-1);
    if(!f||!f.assets||Date.parse(signal)-Date.parse(f.filed)>550*86400000)throw Error('Missing or stale annual filing');
    const price=market.close[k],v=f.eps/f.factor/price,q=(f.cf-f.net)/f.assets,p=f.op/f.assets;
    return {k,f,price,v,q,p};
   });
   const cols=all10.map(k=>R.slice(i-126,i).map(r=>r[k]));
   const centered=cols.map(a=>{const m=avg(a);return a.map(x=>x-m)});
   const cov=centered.map((a,j)=>centered.map((b,k)=>dot(a,b)/125*(j===k?1:.8)));
   if(market.ydate>=signal)throw Error('Rate lag');
   plan.set(i,{signal,fill:dates[i],market,rows,cov});
 }
 return {dates,R,plan};
}
function rankFactors(frame,ids){
 const rows=ids.map(k=>({...frame.rows[k]}));
 for(const key of ['v','q','p']){
  const vals=rows.map(r=>r[key]);
  for(const r of rows)r[key+'Rank']=(vals.filter(x=>x<r[key]).length+(vals.filter(x=>x===r[key]).length-1)/2)/(ids.length-1);
 }
 for(const r of rows)r.score=(r.vRank+r.qRank+r.pRank)/3;
 return rows;
}
function allocate(frame,ids,n){
 const rows=rankFactors(frame,ids);
 const basket=arr=>{const w=blank();arr.forEach(k=>w[k]=1/arr.length);return w};
 const ranked=key=>basket([...rows].sort((a,b)=>b[key]-a[key]||a.k-b.k).slice(0,n).map(r=>r.k));
 return {rows,weights:[...['score','v','q','p'].map(ranked),minRisk(frame.cov,ids),basket(ids),basket([11]),basket([10])]};
}
// Solve for investable wealth after paying the one-way rate on all traded dollars.
function fundAllocation55(pre,wealth,weights,bp){
 let net=wealth;
 for(let i=0;i<12;i++)net=wealth-sum(weights.map((weight,k)=>Math.abs(weight*net-pre[k])))*bp/10000;
 const positions=weights.map(weight=>weight*net);
 const traded=sum(positions.map((position,k)=>Math.abs(position-pre[k]))),fee=traded*bp/10000;
 if(Math.abs(net+fee-wealth)>.0001)throw Error('Funding error');
 return {positions,traded,fee};
}
function run55(m,c){
 const ids=all10.filter(i=>i!==c.omit);
 const first=m.dates.findIndex(d=>d.slice(0,7)===c.from),last=m.dates.findLastIndex(d=>d.slice(0,7)===c.to);
 if(!m.plan.has(first)||last<=first||c.n>ids.length)throw Error('Check the selected period or number of stocks.');
 const dates=m.dates.slice(first-1,last+1),books=strategies.map(name=>({name,pos:blank(),nav:[c.seed],cost:0})),steps=[];
 let current;
 for(let i=first;i<=last;i++){
   const frame=m.plan.get(i);
   if(frame){
     current={...frame,...allocate(frame,ids,c.n),fees:[],before:books.map(b=>b.nav.at(-1)),after:[]};
     steps.push(current);
   }
   books.forEach((b,j)=>{
     b.pos=b.pos.map((v,k)=>v*(1+m.R[i][k]));
     const wealth=i===first?c.seed:sum(b.pos);
     if(frame&&(j<6||i===first)){
       const {positions,fee}=fundAllocation55(b.pos,wealth,current.weights[j],c.bp);
       b.pos=positions;b.cost+=fee;current.fees[j]=fee;
     }
     b.nav.push(sum(b.pos));current.after[j]=b.nav.at(-1);
   });
 }
 books.forEach(b=>b.stats=stats(b.nav,books[7].nav,dates));
 return {dates,books,steps};
}
