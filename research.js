// Each score is calculated from the dated input frame alone.
const names8=['Axiom 7','Equal sizing','Momentum','Sales growth','Five factors','All ten','SOXX'];
function signals8(src,rev,i,f){
 const rank=(a,x)=>(a.filter(v=>v<x).length+(a.filter(v=>v===x).length-1)/2)/9;
 const rows=rankFactors(f,all10);
 for(const r of rows){
  const k=r.k,g=src.filings[k],j=g.findIndex(x=>x.acc===r.f.acc);
  r.prev=g[j-1];
  if(!r.prev||r.prev.filed>=r.f.filed||r.f.filed>=f.signal||r.prev.fy+1!==r.f.fy)throw Error('Check annual sequence '+src.names[k]+' '+f.signal);
  r.growth=rev[r.f.acc][0]/rev[r.prev.acc][0]-1;
  r.mom=src.history[i-1-21][k+1]/src.history[i-1-252][k+1]-1;
 }
 for(const r of rows){
  r.mRank=rank(rows.map(x=>x.mom),r.mom);
  r.gRank=rank(rows.map(x=>x.growth),r.growth);
  r.blend=(3*r.score+r.mRank+r.gRank)/5;
 }
 return rows;
}
function summary8(curve){
 let peak=0,dd=0;
 for(const v of curve){peak=Math.max(peak,v);dd=Math.min(dd,v/peak-1)}
 return {value:curve.at(-1),dd,vol:sd(curve.slice(1).map((v,i)=>v/curve[i]-1))*Math.sqrt(252)};
}
function study8(m,src,rev,from,to){
 const ids=[...m.plan.keys()].filter(i=>m.dates[i].slice(0,7)>=from&&m.dates[i].slice(0,7)<=to);
 if(!ids.length)throw Error('Choose a valid interval');
 const frames=ids.map(i=>signals8(src,rev,i,m.plan.get(i)));
 const run=(key,mode='risk',count=5,cash=5)=>{
  const b=account7(m,ids[0]),plan=new Map(m.plan),local={...m,plan};
  ids.forEach((i,j)=>{
   const f=m.plan.get(i);
   plan.set(i,{...f,scores8:frames[j].map(r=>r[key])});
   step7(local,b,{mode,count,cash,cap:25},'','');
   const x=b.log.at(-1),prev=b.log.at(-2)?.nav??100000;
   if(Math.abs(sum(x.pnl)-x.fee-(x.nav-prev))>1e-5)throw Error('Contribution mismatch');
  });
  b.stats=summary8(b.curve.map(r=>r[1]));
  b.pnl=all10.map(k=>sum(b.log.map(x=>x.pnl[k])));
  return b;
 };
 const books=[run('score'),run('score','equal'),run('mRank'),run('gRank'),run('blend'),run('score','equal',10,0)];
 const benchmark=summary8(books[0].curve.map(r=>r[2]));
 const gap=books[0].stats.value-benchmark.value;
 const levels=[benchmark.value,books[5].stats.value,run('score','equal',5,0).stats.value,books[1].stats.value,books[0].stats.value];
 const bridge=levels.slice(1).map((v,i)=>v-levels[i]);
 if(Math.abs(sum(bridge)-gap)>1e-6)throw Error('Bridge mismatch');
 return {books,benchmark,frames,gap,bridge,ids};
}

const researchPeriods8=[['2021-01','2026-11'],['2021-01','2024-12'],['2025-01','2026-11'],
 ...[2021,2022,2023,2024,2025,2026].map(y=>[y+'-01',y===2026?'2026-11':y+'-12'])];
const historicalReplays8=new Map();
function historicalReplay8(index){
 const period=researchPeriods8[index];
 if(!period)throw Error('Choose an available reference period.');
 if(!historicalReplays8.has(index))historicalReplays8.set(index,study8(fm,source55,revenue8,...period));
 return historicalReplays8.get(index);
}
