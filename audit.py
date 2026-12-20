"""Exact-cent seeded invoice/waiver reconciliation fixtures."""
import argparse, json, csv
from pathlib import Path
import numpy as np
ROOT=Path(__file__).parent
N=6_000_000
SCOPES=['Wire','Custody','Service','Processing']
THRESHOLDS=[0,1000,2500,5000]
def fixtures(ids):
    mix=lambda salt: ((ids*104729+salt*95713)^(ids>>((salt%5)+1)))%1000003
    svc=mix(5)%4
    client=mix(7)%72000
    date=mix(27)%365
    listed=4500+1250*svc+mix(11)%18000
    approved=np.where(mix(17)%100<21,(listed*(5+mix(23)%46))//100,0)
    q=mix(29)%1000
    posted=listed-approved+np.where(q<19,approved,np.where(q<35,200+mix(31)%8500,np.where(q<53,-(100+mix(37)%2200),0)))
    return dict(line_id=ids,service=svc,account=client,day=date,list_cents=listed,waiver_cents=approved,posted_cents=posted)
def entry(data,i):
    return {k:(SCOPES[int(v[i])] if k=='service' else int(v[i])) for k,v in data.items()}
def run(total=N):
    sums={s:{str(t):dict(review=0,over=0,under=0,absolute_cents=0,net_cents=0) for t in THRESHOLDS} for s in ['All']+SCOPES}
    counts={s:0 for s in sums}; reference={s:np.zeros(22001,dtype=np.int64) for s in SCOPES}; examples=[]
    for offset in range(0,total,250000):
        d=fixtures(np.arange(offset+1,min(total,offset+250000)+1,dtype=np.int64)); delta=d['posted_cents']-d['list_cents']+d['waiver_cents']
        assert np.all(d['posted_cents']>=0)
        if not offset: examples=[entry(d,int(i)) for i in np.flatnonzero(delta)[:32]]
        for j,s in enumerate(SCOPES):
            arr=delta[d['service']==j]; counts[s]+=len(arr); reference[s]+=np.bincount(arr+3000,minlength=22001)
            for t in THRESHOLDS:
                hits=arr[np.abs(arr)>t]; v=sums[s][str(t)]
                for k,n in zip(v,(len(hits),(hits>0).sum(),(hits<0).sum(),np.abs(hits).sum(),hits.sum())): v[k]+=int(n)
    for s,h in reference.items():
        for t in THRESHOLDS:
            delta=np.arange(len(h))-3000; m=np.abs(delta)>t
            assert sums[s][str(t)]==dict(review=int(h[m].sum()),over=int(h[delta>t].sum()),under=int(h[delta<-t].sum()),absolute_cents=int((np.abs(delta[m])*h[m]).sum()),net_cents=int((delta[m]*h[m]).sum()))
    counts['All']=sum(counts.values())
    for t in THRESHOLDS:
        for k in sums['All'][str(t)]: sums['All'][str(t)][k]=sum(sums[s][str(t)][k] for s in SCOPES)
    assert counts['All']==total
    for s in counts:
        assert all(sums[s][str(a)]['review']>=sums[s][str(b)]['review'] for a,b in zip(THRESHOLDS,THRESHOLDS[1:]))
    return dict(total=total,currency='USD',thresholds_cents=THRESHOLDS,counts=counts,scenarios=sums,examples=examples)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--export-sample',action='store_true');args=p.parse_args()
    out=run();(ROOT/'decisions.json').write_text(json.dumps(out,indent=2)+'\n')
    if args.export_sample:
        d=fixtures(np.arange(1,129,dtype=np.int64))
        with (ROOT/'invoice_sample.csv').open('w',newline='') as f:
            w=csv.DictWriter(f,d.keys());w.writeheader();w.writerows(entry(d,i) for i in range(128))
    print(out['total'],out['scenarios']['All'])
