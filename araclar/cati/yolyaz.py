"""yolgen.pkl -> araclar/yollar.json.gz: [tür, ölçüldü mü, [x, y, asfalt yarı eni, kaldırım dış yarı eni]... (dm)]"""
from yolgen import *
import gzip,sys
from scipy.ndimage import median_filter
O_=pickle.load(open('yolgen.pkl','rb'));KAL={"primary":2.6,"secondary":2.4,"tertiary":2.0,"residential":1.4,"living_street":1.2,"unclassified":1.2}
def yay(d,k,v,ge=35):
    """geçerli duraklardan ağırlıklı ortanca benzeri yumuşatma; yakında ölçü yoksa nan"""
    o=np.full(len(d),np.nan)
    if k.sum()<3:return o
    for i in range(len(d)):
        q=k&(np.abs(d-d[i])<ge)
        if q.sum()>=3:o[i]=np.median(v[q])
    m=~np.isnan(o)
    return np.interp(d,d[m],o[m]) if m.any() else o
sonuc=[];uc=collections.defaultdict(list)
for i,(t,p,v,d,L,S) in enumerate(O_):
    g=G[i][1];k=~np.isnan(L[:,0]);W=L[:,1]-L[:,0];c=(L[:,1]+L[:,0])/2;k&=(W>2.5)
    u=np.diff(p,axis=0);a=np.unwrap(np.arctan2(u[:,1],u[:,0]));kiv=np.abs(np.diff(a)).sum() if len(a)>1 else 0
    s=yay(d,k,c);w=yay(d,k,W);ol=not np.isnan(s).any() and k.sum()*3>=min(18,g.length*.3)
    if not ol or t in('motorway','trunk') and False:s=np.zeros(len(d))
    if kiv>2.2 and g.length<160:s=np.zeros(len(d))
    s=np.clip(s*.85,-4,4);lo,hi=SN[t]
    if ol:
        asf=np.clip(w*(.80 if t in('service','unknown','living_street') else .60),lo,hi)
        # yanındaki paralel yola taşmasın
        kal=np.clip((w-asf)/2,.0 if t in('service','unknown','motorway','trunk') else 1.0,3.4 if t in('primary','secondary','tertiary') else 2.2)
        if t in('service','unknown','motorway','trunk'):kal*=0
    else:asf=np.full(len(d),float(EN[t]));kal=np.full(len(d),KAL.get(t,0.))
    asf=np.minimum(asf,np.maximum(gaussian_filter1d(np.minimum(S[:,0]+0,18)+np.minimum(S[:,1],18),1.5),lo));D=v*s[:,None]
    sonuc.append([t,ol,p,D,asf/2,kal,d]);uc[tuple(np.round(p[0],1))].append((i,0));uc[tuple(np.round(p[-1],1))].append((i,-1))
# Kavşakta uçlar aynı noktada buluşsun
D0=[r[3].copy() for r in sonuc]
for q,A in uc.items():
    m=np.mean([D0[i][e] for i,e in A],0)
    for i,e in A:
        d=sonuc[i][6];z=np.abs(d-d[e]);a=np.clip(1-z/min(14,d[-1]/2+.01),0,1)[:,None];sonuc[i][3]=sonuc[i][3]*(1-a)+m*a
cik=[]
for t,ol,p,D,a,k,d in sonuc:
    x=np.c_[p+D,a*3,(a+k)*3]  # en farkı 3 kat önemli
    tut={0,len(x)-1};y=[(0,len(x)-1)]
    while y:
        i,j=y.pop()
        if j-i<2:continue
        f=(d[i+1:j]-d[i])/(d[j]-d[i]+1e-9);e=np.linalg.norm(x[i+1:j]-(x[i]+(x[j]-x[i])*f[:,None]),axis=1);m=int(e.argmax())
        if e[m]>.35:m+=i+1;tut.add(m);y+=[(i,m),(m,j)]
    x=x[sorted(tut)]/[1,1,3,3];cik.append([t,int(ol),np.round(x*10).astype(int).ravel().tolist()])
o=json.dumps(cik,separators=(',',':')).encode();yer='/home/user/nigdemap/araclar/yollar.json.gz'
with gzip.GzipFile(yer,'wb',mtime=0) as f:f.write(o)
print(len(cik),len(o)/1e6,'MB; ölçülen',np.mean([c[1] for c in cik]).round(2))
for t in EN:
    q=[np.median(np.array(c[2]).reshape(-1,4)[:,2:],0)/5 for c in cik if c[0]==t and c[1]]
    if q:print(t,len(q),'asfalt',np.percentile([a[0] for a in q],[10,50,90]).round(1),'toplam',np.percentile([a[1] for a in q],[10,50,90]).round(1))
