"""Recreate normalized index series from a user-supplied personal adjusted-close CSV."""
import csv,json,math,sys
from pathlib import Path
symbols=['AMD','NVDA','INTC','MU','ON','SPY']
def convert(file):
    import datetime as dt
    with open(file,encoding='utf-8-sig') as stream:
        rows=[(dt.date.fromisoformat(r['date']),[float(r[k]) for k in symbols]) for r in csv.DictReader(stream)]
    rows=sorted((d,x) for d,x in rows if 2017<=d.year<=2025)
    if not all(all(math.isfinite(p) and p>0 for p in x) for d,x in rows):raise ValueError('Invalid prices')
    if len({d for d,x in rows})!=len(rows):raise ValueError('Duplicate dates')
    current=json.loads(Path('history.json').read_text())
    if [d.isoformat() for d,x in rows]!=[r[0] for r in current]:raise ValueError('Session calendar must match the original dataset')
    output=[[d.isoformat()]+[round(100*v/start,9) for v,start in zip(x,rows[0][1])] for d,x in rows]
    Path('candidate.json').write_text(json.dumps(output))
if __name__=='__main__':convert(sys.argv[1])
