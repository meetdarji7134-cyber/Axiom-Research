const fs=require('fs'),assert=require('assert').strict;
const {study8,signals8,data55}=new Function(['engine.js','factors.js','book.js','research.js'].map(x=>fs.readFileSync(x,'utf8')).join('\n')+'\nreturn {study8,signals8,data55}')();
const src=require('./snapshot.json'),rev=require('./revenue.json'),m=data55(src);
const run=(a,b)=>study8(m,src,rev,a,b);
const s=run('2021-01','2026-11');
console.log(s.bridge,s.books.map(x=>x.stats.value),s.books[0].pnl);
const expected = src.data_fixture === 'synthetic-market-v1'
 ? [213271,289492,220720,131522]
 : [247903,343154,256023,194682];
assert.equal(Math.round(s.books[0].stats.value),expected[0]);
assert.equal(Math.round(s.benchmark.value),expected[1]);
assert.equal(Math.round(s.books[1].stats.value),expected[2]);
const full=run('2021-01','2026-11');
assert.equal(full.frames.length,71);
const short=run('2025-01','2026-11');
assert.equal(Math.round(short.books[0].stats.value),expected[3]);
const i=s.ids[0],copy=structuredClone(src),newRev=structuredClone(rev);
for(const g of copy.filings)for(const r of g)if(r.filed>=m.plan.get(i).signal)newRev[r.acc][0]*=100;
for(const row of copy.history.slice(i))row[1]*=50;
assert.deepEqual(signals8(copy,newRev,i,m.plan.get(i)),s.frames[0]);
for(const b of full.books)assert(Math.abs(b.pnl.reduce((a,c)=>a+c)-b.cost+100000-b.stats.value)<1e-6);
assert([...m.plan.values()].every(f=>!f.cov.memo), 'Attribution must not run the minimum-variance solver.');
console.log('All monthly contributions, original results and future shock passed');
