const fs=require('fs'),assert=require('assert').strict;
require('./optimizer.js');
const {data55,run55,proposal7,step7,account7}=new Function(['engine.js','factors.js','book.js'].map(x=>fs.readFileSync(x,'utf8')).join('\n')+'\nreturn {data55,run55,proposal7,step7,account7}')();
const m=data55(require('./snapshot.json')),first=[...m.plan.keys()][0];
let n=0;
for(const f of m.plan.values())for(const count of [3,5,7,10])for(const cap of [15,25,35,50])for(const cash of [0,5,10,20,50,100])for(const mode of ['risk','equal']){
 const p=proposal7(f,{count,cap,cash,mode});
 assert(p.w.every(v=>v>=0&&v<=cap/100+1e-9));
 assert(Math.abs(p.cash-Math.max(cash/100,1-count*cap/100))<1e-9);
 assert(p.rows.every(r=>r.f.filed<f.signal&&f.signal<f.fill));
 assert(Number.isFinite(p.vol));n++;
}
assert([...m.plan.values()].every(f=>!f.cov.memo), 'Portfolio proposals must not run the minimum-variance solver.');
const lab=run55(m,{from:'2020-01',to:'2026-11',n:5,seed:100000,bp:5});
for(const cash of [0,100]){
 const b=account7(m,first);
 while(m.plan.has(b.i))step7(m,b,{count:5,cap:25,cash,mode:'equal'},'','');
 assert.equal(b.curve.length,lab.dates.length);
 b.curve.forEach(([d,v,s],i)=>{
 assert.equal(d,lab.dates[i]);assert(Math.abs(v-(cash?100000:lab.books[0].nav[i]))<1e-6);
 assert(Math.abs(s-lab.books[6].nav[i])<1e-6)
 });
}
console.log(n,'weight checks, daily benchmark, equal sizing and cash parity passed');
