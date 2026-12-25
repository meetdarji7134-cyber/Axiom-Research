// Decisions use only the signal frame. The next session's return accrues to the old holdings.
function proposal7(frame,rule){
 const rows=rankFactors(frame,all10);
 for(const r of rows)r.vol=Math.sqrt(frame.cov[r.k][r.k]*252);
 if(frame.scores8)for(const r of rows)r.score=frame.scores8[r.k];
 rows.sort((a,b)=>b.score-a.score||a.k-b.k);
 const w=blank(),cap=rule.cap/100;
 let left=1-rule.cash/100, pool=rows.slice(0,rule.count);
 const strength=r=>rule.mode==='equal'?1:(.1+r.score)/Math.max(.01,r.vol);
 while(pool.length&&left>1e-10){
  const total=sum(pool.map(strength)),over=pool.filter(r=>left*strength(r)/total>cap);
  if(!over.length){for(const r of pool)w[r.k]=left*strength(r)/total;break}
  for(const r of over){w[r.k]=cap;left-=cap}
  pool=pool.filter(r=>!over.includes(r));
 }
 return {rows,w,cash:Math.max(0,1-sum(w)),vol:Math.sqrt(252*dot(w.slice(0,10),frame.cov.map(row=>dot(row,w))))};
}
function account7(m,start){
 return {i:start,pos:blank(),cash:100000,bench:100000,cost:0,log:[],curve:[[m.dates[start-1],100000,100000]]};
}
function step7(m,b,rule,note,review){
 const i=b.i,f=m.plan.get(i),p=proposal7(f,rule),before=b.curve.at(-1)[1];
 const end=[...m.plan.keys()].find(x=>x>i)??m.dates.length;
 const pnl=blank();
 let fee=0,changes=[],base=0;
 for(let j=i;j<end;j++){
  for(const k of all10)pnl[k]+=b.pos[k]*m.R[j][k];
  b.pos=b.pos.map((x,k)=>x*(1+m.R[j][k]));
  if(j===i){
   base=sum(b.pos)+b.cash;
   let net=base;
   for(let n=0;n<12;n++)net=base-.0005*sum(p.w.map((x,k)=>Math.abs(net*x-b.pos[k])));
   changes=p.w.map((x,k)=>net*x-b.pos[k]);
   fee=.0005*sum(changes.map(Math.abs));
   b.cost+=fee;b.pos=p.w.map(x=>net*x);b.cash=net*p.cash;
   if(Math.abs(base-sum(b.pos)-b.cash-fee)>.00001)throw Error('Cash reconciliation failed');
  }
  b.bench*=b.log.length===0&&j===i?1/1.0005:1+m.R[j][11];
  b.curve.push([m.dates[j],sum(b.pos)+b.cash,b.bench]);
 }
 const [date,nav,soxx]=b.curve.at(-1);
 b.log.push({pnl,signal:f.signal,fill:f.fill,date,rule,note,review,fee,nav,soxx,changes,w:p.w,cash:p.cash,monthly:nav/before-1});
 b.i=end;
}
