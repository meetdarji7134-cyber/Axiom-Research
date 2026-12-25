const fs=require('fs'),assert=require('assert').strict;
require('./optimizer.js');
const src=require('./snapshot.json');
const {data55,run55,minRisk}=new Function(fs.readFileSync('engine.js','utf8')+'\n'+fs.readFileSync('factors.js','utf8')+'\nreturn {data55,run55,minRisk}')();
const m=data55(src),c={from:'2021-01',to:'2025-12',seed:1e6,bp:5,n:3},a=run55(m,c);
if(process.argv.includes('--json')){process.stdout.write(JSON.stringify(a));return}
assert.equal(m.plan.size,83);
// With the first two positions capped, the remainder is inverse-variance weighted.
const variances=[1,4,9,16],ids=[0,1,2,3];
const diagonal=ids.map(i=>ids.map(j=>i===j?variances[i]:0));
const capped=minRisk(diagonal,ids);
[.35,.35,.192,.108].forEach((weight,i)=>assert(Math.abs(capped[i]-weight)<1e-8));
// Equal variances with one correlated pair make that pair's marginal risk higher.
const correlated=minRisk([[1,.9,0,0],[.9,1,0,0],[0,0,1,0],[0,0,0,1]],ids);
[1/5.8,1/5.8,1.9/5.8,1.9/5.8].forEach((weight,i)=>assert(Math.abs(correlated[i]-weight)<1e-8));
assert(src.history.every((row,i)=>row.length===13&&row.slice(1).every(v=>Number.isFinite(v)&&v>0)&&(!i||row[0]>src.history[i-1][0])));
const full=run55(m,{...c,from:'2020-01',to:'2026-11',n:10});
for(const s of full.steps){
 assert(s.rows.every(r=>r.f.filed<s.signal&&r.f.end<r.f.filed&&r.price>0&&Number.isFinite(r.score)));
 assert(s.market.ydate<s.signal&&s.signal<s.fill);
 for(const w of s.weights){assert(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-9);assert(Math.min(...w)>=0)}
 assert(Math.max(...s.weights[4])<=.35000001);
}
for(const j of [0,1,2,3])assert.deepEqual(full.books[j].nav,full.books[5].nav);
const changed=structuredClone(src);
for(const r of changed.history)if(r[0]>='2024')r[1]*=1.5;
for(const row of changed.filings.flat())if(row.filed>='2024')row.eps*=100;
for(const [d,item] of Object.entries(changed.months))if(d>='2024')item.close[0]*=1.5;
const alt=run55(data55(changed),c);
for(let j=0;j<8;j++)assert.deepEqual(a.books[j].nav.slice(0,a.dates.findIndex(d=>d>='2024')),alt.books[j].nav.slice(0,a.dates.findIndex(d=>d>='2024')));
assert.deepEqual(a.steps[36].weights,alt.steps[36].weights);
const ref=run55(m,{...c,bp:0});
for(const j of [6,7]){
 const idx=j===6?12:11;
 const price=d=>src.history.find(r=>r[0]===d)[idx];
 assert(Math.abs(ref.books[j].nav.at(-1)-c.seed*price(a.dates.at(-1))/price(a.dates[1]))<.001)
}
let results=[];
for(let omit=0;omit<10;omit++){
 const z=run55(m,{...c,omit});assert(z.steps.every(s=>s.weights.every(w=>w[omit]===0)));
 results.push([src.names[omit],Math.round(z.books[0].nav.at(-1)-z.books[6].nav.at(-1))])
}
console.log('Composite minus SOXX by excluded ticker',results);
console.log('Timing, coverage, caps, all-stock parity, future shocks, ETFs and exclusions passed.');
console.log(a.books.map(b=>[b.name,Math.round(b.nav.at(-1)),b.stats.dd,b.stats.sharpe]));
console.log('first month',a.steps[0].weights[0],a.steps[0].rows[2]);
