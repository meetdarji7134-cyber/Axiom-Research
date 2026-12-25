"""Independent Python/Numpy replay of Axiom 11.1's stored simulations.
Development dependency: numpy, scipy, Node.js. No network or account required.
No import of the original JavaScript strategy functions in the reference math.
"""
from pathlib import Path
import json, subprocess, csv
from collections import defaultdict
import numpy as np
from scipy.optimize import minimize
root=Path(__file__).resolve().parent
def get(name):return json.loads((root/name).read_text())
src=get('snapshot.json');hist=get('history.json');rev=get('revenue.json')
names=src['names'];dates=[r[0] for r in src['history']]
P=np.array([r[1:] for r in src['history']]);R=np.vstack([np.zeros(P.shape[1]),P[1:]/P[:-1]-1])
five_dates=[r[0] for r in hist];five_P=np.array([r[1:] for r in hist]);five_R=np.vstack([np.zeros(6),five_P[1:]/five_P[:-1]-1])
def bounds(ds,start,end):
 first=next(i for i,d in enumerate(ds) if d>=start)
 last=max(i for i,d in enumerate(ds) if d<=end)
 return first,last
def month_starts(ds):
 return [i for i in range(1,len(ds)) if ds[i][:7]!=ds[i-1][:7]]
def flat(ids,n):
 w=np.zeros(n);w[ids]=1/len(ids);return w
def rank(vals):
 return np.array([(np.count_nonzero(vals<v)+(np.count_nonzero(vals==v)-1)/2)/(len(vals)-1) for v in vals])
def top(vals,n):return sorted(range(len(vals)),key=lambda i:(-vals[i],i))[:n]
def replay(returns,first,last,plans,seed,bp):
 """Solve fees independently via bisection, retain cash explicitly."""
 cost=0.;pos=np.zeros(returns.shape[1]);cash=float(seed);nav=[cash];turnover=0.;contrib=np.zeros(len(pos))
 for i in range(first,last+1):
  profit=pos*returns[i];contrib+=profit;pos+=profit
  if i in plans:
   w=plans[i];assert np.min(w)>=-1e-12 and np.sum(w)<=1+1e-12
   pre=pos.sum()+cash;lo=0.;hi=pre
   for _ in range(55):
    mid=(lo+hi)/2
    if mid+np.abs(mid*w-pos).sum()*bp/10000<pre:lo=mid
    else:hi=mid
   net=(lo+hi)/2;trade=np.abs(net*w-pos).sum();fee=trade*bp/10000
   cost+=fee;turnover+=trade;pos=net*w;cash=net*(1-w.sum())
   assert cash>=-1e-7 and abs(pre-(pos.sum()+cash+fee))<1e-6
  nav.append(pos.sum()+cash)
 assert abs(nav[-1]-seed-contrib.sum()+cost)<2e-6
 return np.array(nav),cost,turnover
def metrics(nav):
 ret=nav[1:]/nav[:-1]-1;dd=nav/np.maximum.accumulate(nav)-1
 return dict(ending=nav[-1],total=nav[-1]/nav[0]-1,drawdown=dd.min(),annual_vol=ret.std(ddof=1)*252**.5,
  cagr=(nav[-1]/nav[0])**(252/len(ret))-1,sharpe=ret.mean()/ret.std(ddof=1)*252**.5)
def ridge_plans():
 frames=[]
 for i in month_starts(five_dates):
  if i<127:continue
  t=i-1;raw=np.column_stack([five_P[t,:5]/five_P[t-21,:5]-1,five_P[t,:5]/five_P[t-126,:5]-1,five_R[t-62:t+1,:5].std(axis=0,ddof=1)*252**.5])
  x=(raw-raw.mean(axis=0))/raw.std(axis=0,ddof=1)
  frames.append((i,raw,x))
 out={}
 for n in range(25,len(frames)):
  i,raw,x=frames[n];X=[];Y=[]
  for j in range(n-25,n-1):
   a,_,z=frames[j];b=frames[j+1][0];assert b<i
   ret=five_P[b,:5]/five_P[a,:5]-1
   X.extend(z);Y.extend(ret-ret.mean())
  X=np.array(X);Y=np.array(Y);coef=np.linalg.solve(X.T@X+10*np.eye(3),X.T@Y)
  out[i]=[flat(top(x@coef,2),6),flat(top(raw[:,1],2),6),flat(list(range(5)),6)]
 return out
def reference_minimum_variance(cov):
 # Solve separately in SciPy, then refine on its active set to remove stopping-error drift.
 a=cov*10000; n=len(a); cap=.35
 sol=minimize(lambda w:w@a@w,np.full(n,1/n),jac=lambda w:2*a@w,
   bounds=[(0,cap)]*n,constraints=[{'type':'eq','fun':lambda w:w.sum()-1,'jac':lambda w:np.ones(n)}],
   method='SLSQP',options={'ftol':1e-13,'maxiter':500})
 assert sol.success,sol.message
 low=sol.x<1e-8; high=sol.x>cap-1e-8; free=~(low|high); k=free.sum()
 w=np.where(high,cap,0.)
 system=np.block([[a[np.ix_(free,free)],-np.ones((k,1))],[np.ones((1,k)),np.zeros((1,1))]])
 refined=np.linalg.solve(system,np.r_[-(a@w)[free],1-w.sum()]); w[free]=refined[:-1]
 threshold=refined[-1]; g=a@w
 assert abs(w.sum()-1)<1e-12 and w.min()>=-1e-12 and w.max()<=cap+1e-12
 assert np.all(g[low]>=threshold-1e-10) and np.all(g[high]<=threshold+1e-10)
 assert np.allclose(g[free],threshold,rtol=0,atol=1e-10)
 return w

def factor_plans():
 out={}
 for i in month_starts(dates):
  signal=dates[i-1]
  if signal not in src['months'] or dates[i]<'2021-01-01':continue
  prices=np.array(src['months'][signal]['close']);rows=[]
  for k,g in enumerate(src['filings']):
   known=[f for f in g if f['filed']<signal];f=known[-1];prev=known[-2]
   assert f['end']<f['filed']<signal<dates[i] and prev['fy']+1==f['fy']
   rows.append([f['eps']/f['factor']/prices[k],(f['cf']-f['net'])/f['assets'],f['op']/f['assets'],rev[f['acc']][0]/rev[prev['acc']][0]-1])
  v,q,p,g=np.array(rows).T
  value,quality,prof,growth=map(rank,[v,q,p,g])
  score=(value+quality+prof)/3
  mom=rank(P[i-1-21,:10]/P[i-1-252,:10]-1)
  cov=np.cov(R[i-126:i,:10],rowvar=False)
  cov=.8*cov+.2*np.diag(np.diag(cov))
  vol=np.sqrt(252*np.diag(cov))
  m=np.r_[reference_minimum_variance(cov),[0,0]]
  factor=[flat(top(x,3),12) for x in (score,value,quality,prof)]+[m,flat(list(range(10)),12)]
  def capped(s):
   idx=top(s,5);strength=(.1+s[idx])/np.maximum(.01,vol[idx])
   lo=0.;hi=100.
   for _ in range(65):
    mid=(lo+hi)/2
    if np.minimum(.25,mid*strength).sum()<.95:lo=mid
    else:hi=mid
   w=np.zeros(12);w[idx]=np.minimum(.25,hi*strength);return w
  attr=[capped(score),.95*flat(top(score,5),12),capped(mom),capped(growth),capped((3*score+mom+growth)/5),flat(list(range(10)),12)]
  out[i]=(factor,attr)
 return out
# JS is used only to export values under test, not to compute the reference.
export_js=r"""
const fs=require('fs');require('./optimizer.js');const {prepare,simulate,data55,run55,study8}=new Function(['engine.js','factors.js','book.js','research.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n')+'\nreturn {prepare,simulate,data55,run55,study8}')();
const src=require('./snapshot.json'),rev=require('./revenue.json');
const b=simulate(prepare(require('./history.json')),{start:2021,end:2025,seed:1e6,fee:2,slip:3,top:2});
const f=run55(data55(src),{from:'2021-01',to:'2025-12',seed:1e6,bp:5,n:3});
const a=study8(data55(src),src,rev,'2021-01','2026-11');
const x={back:b.books.map(o=>({nav:o.nav,cost:o.cost})),factor:f.books.map(o=>({nav:o.nav,cost:o.cost})),attr:a.books.map(o=>({nav:o.curve.map(r=>r[1]),cost:o.cost})).concat([{nav:a.books[0].curve.map(r=>r[2]),cost:100000-100000/1.0005}])};
console.log(JSON.stringify(x));
"""
js=json.loads(subprocess.check_output(['node','-e',export_js],cwd=root))
ridge=ridge_plans();factors=factor_plans();checks=[];results=[]
def check(group,labels,ds,returns,plans,first,last,seed):
 for j,label in enumerate(labels):
  plan={i:w[j] for i,w in plans.items() if first<=i<=last and j<len(w)}
  if not plan:plan={first:flat([returns.shape[1]-1 if label=='SOXX' and group!='Backtest' else returns.shape[1]-2 if group=='Factor' and label=='SPY' else returns.shape[1]-1],returns.shape[1])}
  ref,cost,turnover=replay(returns,first,last,plan,seed,5)
  # The browser solver and SciPy SLSQP may differ slightly, report explicitly.
  target=js[{'Backtest':'back','Factor':'factor','Attribution':'attr'}[group]][j]
  err=float(np.max(np.abs(ref-np.array(target['nav']))));ce=abs(cost-target['cost'])
  tol=.001 if label=='Min variance' else .0001
  assert err<tol and ce<tol,(group,label,err,ce)
  checks.append((group,label,len(ref),err,ce))
  for bp in (0,5,25,50):
   nav,c,t=replay(returns,first,last,plan,seed,bp)
   results.append(dict(lab=group,strategy=label,start=ds[first],end=ds[last],cost_per_side_bp=bp,seed=seed,**metrics(nav),cost=c,turnover=t))
first,last=bounds(five_dates,'2021-01-01','2025-12-31')
check('Backtest',['Rolling ML','Momentum','Equal weight','SPY'],five_dates,five_R,ridge,first,last,1e6)
first,last=bounds(dates,'2021-01-01','2025-12-31')
# Both benchmarks only purchase once, so handle explicitly via initial plans in check.
check('Factor',['Composite','Value','Cash quality','Profitability','Min variance','Equal weight','SOXX','SPY'],dates,R,{i:x[0] for i,x in factors.items()},first,last,1e6)
first,last=bounds(dates,'2021-01-01','2026-11-30')
check('Attribution',['Axiom 7','Equal sizing','Momentum','Sales growth','Five factors','All ten','SOXX'],dates,R,{i:x[1] for i,x in factors.items()},first,last,100000)
for g,l,n,e,c in checks:print(f'{g:11} {l:14} {n:4} daily marks, max difference USD {e:.8f}, fees diff {c:.8f}')
print('Total matched daily marks:',sum(x[2] for x in checks))
for k,t in enumerate(names):
 nav=P[first:last+1,k]/P[first,k]*100000
 print(t,round(nav[-1],2),'drawdown',round(metrics(nav)['drawdown']*100,2))
out=root/'audit111_results.csv'
with out.open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(results[0]));w.writeheader();w.writerows(results)
print('Wrote',out)
