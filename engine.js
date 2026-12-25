// The six series are adjusted-close indexes. Ratios preserve total returns.
const tickers=['AMD','NVDA','INTC','MU','ON','SPY'];
const sum=a=>a.reduce((x,y)=>x+y,0),avg=a=>sum(a)/a.length;
const dot=(a,b)=>sum(a.map((x,i)=>x*b[i]));
const sd=a=>{let u=avg(a);return Math.sqrt(sum(a.map(x=>(x-u)**2))/(a.length-1))};
const ids=[0,1,2,3,4],zero=()=>Array(6).fill(0);
const keys=['ridge','momentum','equal','spy'];
const labels=['Rolling ML','Momentum','Equal weight','SPY'];
// Ridge regression on cross-sectionally standardized inputs. Solve three normal equations.
function fit(samples){
 const M=[0,1,2].map(i=>[0,1,2,3].map(j=>sum(samples.map(s=>s.x[i]*(j===3?s.y:s.x[j])))+(i===j?10:0)));
 for(let i=0;i<3;i++){
  const pivot=M[i][i]; M[i]=M[i].map(v=>v/pivot);
  for(let j=0;j<3;j++)if(j!==i){const factor=M[j][i];M[j]=M[j].map((v,k)=>v-factor*M[i][k])}
 }
 return M.map(r=>r[3]);
}
function prepare(prices){
 const dates=prices.map(r=>r[0]),P=prices.map(r=>r.slice(1));
 const R=P.map((row,i)=>row.map((v,k)=>i?v/P[i-1][k]-1:0));
 // A decision at month-end executes at the next common session's close.
 const starts=dates.flatMap((d,i)=>i&&d.slice(0,7)!==dates[i-1].slice(0,7)&&i>=127?[i]:[]);
 const frames=starts.map(i=>{
  const t=i-1;
  const raw=ids.map(k=>[P[t][k]/P[t-21][k]-1,P[t][k]/P[t-126][k]-1,sd(R.slice(t-62,t+1).map(r=>r[k]))*Math.sqrt(252)]);
  const x=raw.map(row=>row.map((v,j)=>{const a=raw.map(r=>r[j]);return (v-avg(a))/(sd(a)||1)}));
  return {i,t,raw,x};
 });
 const plan=new Map();
 for(let n=25;n<frames.length;n++){
  const f=frames[n], samples=[];
  // Skip the most recent interval: its exit close is still in the future.
  for(let j=n-25;j<n-1;j++){
   const a=frames[j],b=frames[j+1];
   if(b.i>f.t)throw Error('Future training label');
   let rets=ids.map(k=>P[b.i][k]/P[a.i][k]-1);
   ids.forEach(k=>samples.push({x:a.x[k],y:rets[k]-avg(rets)}));
  }
  const coef=fit(samples);
  plan.set(f.i,{...f,coef,last:dates[frames[n-1].i],pred:f.x.map(x=>dot(x,coef))});
 }
 return {dates,R,plan};
}
function stats(nav,ref,dates){
 const returns=nav.slice(1).map((v,i)=>v/nav[i]-1),bench=ref.slice(1).map((v,i)=>v/ref[i]-1);
 let peak=nav[0],dd=0,low=0;
 nav.forEach((v,i)=>{peak=Math.max(peak,v);if(v/peak-1<dd){dd=v/peak-1;low=i}});
 const a=avg(returns),b=avg(bench),sigma=sd(returns);
 const beta=sum(returns.map((x,i)=>(x-a)*(bench[i]-b)))/sum(bench.map(x=>(x-b)**2));
 const down=Math.sqrt(avg(returns.map(x=>Math.min(0,x)**2)));
 return {total:nav.at(-1)/nav[0]-1,cagr:(nav.at(-1)/nav[0])**(252/returns.length)-1,
 vol:sigma*Math.sqrt(252),sharpe:sigma?a/sigma*Math.sqrt(252):null,sortino:down?a/down*Math.sqrt(252):null,
 dd,trough:dates[low],beta,alpha:(1+a-beta*b)**252-1};
}
function simulate(m,c){
 let first=m.dates.findIndex(d=>d>=c.start+'-01-01'),last=m.dates.findLastIndex(d=>d<=c.end+'-12-31');
 if(first<1||!m.plan.has(first)||last<=first)throw Error('Choose a supported time window.');
 const dates=m.dates.slice(first-1,last+1),rate=(c.fee+c.slip)/10000;
 const books=keys.map((key,j)=>({key,name:labels[j],pos:zero(),nav:[c.seed],cost:0,volume:0,orders:[],steps:[]}));
 for(let i=first;i<=last;i++)for(const b of books){
  // Existing holdings earn today's return before any close orders.
  let pre=b.pos.map((v,k)=>v*(1+m.R[i][k]));
  let wealth=i===first?c.seed:sum(pre),f=m.plan.get(i);
  if(f&&(b.key!=='spy'||i===first)){
   const scores=b.key==='ridge'?f.pred:f.raw.map(a=>a[1]);
   const chosen=b.key==='spy'?[5]:b.key==='equal'?ids:[...ids].sort((k,l)=>scores[l]-scores[k]).slice(0,c.top);
   const w=zero();chosen.forEach(k=>w[k]=1/chosen.length);
   // Solve net wealth = pretrade wealth - one-way rate × dollars traded.
   let net=wealth;
   for(let j=0;j<15;j++)net=wealth-rate*sum(w.map((v,k)=>Math.abs(v*net-pre[k])));
   b.pos=w.map(v=>v*net);
   const changes=b.pos.map((v,k)=>v-pre[k]);
   const traded=sum(changes.map(Math.abs)),paid=traded*rate;
   if(Math.abs(sum(b.pos)+paid-wealth)>.0001)throw Error('Cash mismatch');
   changes.forEach((change,k)=>{if(Math.abs(change)>.00001)b.orders.push([m.dates[i-1],m.dates[i],tickers[k],change>0?'BUY':'SELL',Math.abs(change),Math.abs(change)*c.fee/10000,Math.abs(change)*c.slip/10000,w[k]])});
   b.volume+=traded;b.cost+=paid;
   b.steps.push({f,chosen,paid,traded,net,changes});
  }else b.pos=pre;
  b.nav.push(sum(b.pos));
 }
 books.forEach(b=>b.stats=stats(b.nav,books[3].nav,dates));
 return {books,dates};
}
if(typeof module!=='undefined')module.exports={simulate,prepare,stats};
