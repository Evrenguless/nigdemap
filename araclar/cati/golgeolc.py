"""Bütün binaların gölge boyunu birkaç turda ölçer. olc.py cikti.pkl [tur] [merkez]"""
import golgefit as g,numpy as np,sys,time,json,pickle
from multiprocessing import Pool
F=g.F;H=g.H;N=len(F)
ONCE=pickle.load(open('../oz/onsel.pkl','rb')) # kat tahmini, güven
ACI=json.load(open('../oz/aci.json'))
def aci(i):return ACI['bor' if g.BOR[i] else 'merkez']
def ic(i):
    """çatının içi: koyu pay, komşu gölgesinde kalan pay"""
    p=g.P[i];lo=np.floor(p.min(0)-2).astype(int);hi=np.ceil(p.max(0)+2).astype(int);w,h=hi-lo
    if w>900 or h>900:return 0,0
    m=np.zeros((h,w),np.uint8);g.cv2.fillPoly(m,[np.round(p-lo).astype(int)],1);L=g.koyuluk(g.kes(*lo,w,h),g.esik(*((lo+hi)/2)));u=np.array(g.yonu(i,aci(i)));M=np.zeros_like(m)
    for j in g.A.query_ball_point(p[:-1].mean(0),190):
        if j==i:continue
        q=g.P[j]-lo;e=u*PXSON[j]
        for r,s in zip(q[:-1],q[1:]):g.cv2.fillConvexPoly(M,np.round([r,s,s+e,r+e]).astype(np.int32),1)
    t=m>0;return float((L[t]>.4).mean()),float(M[t].mean())
def f(is_):
    PXS,L=is_;return [(i,*g.en_iyi(i,g.tekbina(i,PXS,g.yonu(i,aci(i))),ONCE[i][0]*7.8+3.9,ONCE[i][1],aci(i))) for i in L]
if __name__=='__main__':
    tur=int(sys.argv[2]) if len(sys.argv)>2 else 3;c0=np.array(g.xy(34.6775,37.9675,17))*1024
    s=np.where(np.hypot(*(g.C-c0).T)<1300/.2351)[0] if len(sys.argv)>3 else np.arange(N)
    s=s[np.argsort(g.C[s,0]//600*1e5+g.C[s,1]//600)];PX=np.array([o[0]*7.8+3.9 for o in ONCE]);G=np.zeros(N);B=PX.copy()
    with Pool(4) as p:
        for t in range(tur):
            z=time.time();R=[x for o in p.imap_unordered(f,[(PX.astype(np.float32),s[j:j+60]) for j in range(0,len(s),60)]) for x in o]
            for i,b,c in R:B[i],G[i]=b,c
            y=np.where(G>.25,B,PX);d=np.abs(y-PX)[s].mean();PX=y if t==0 else (y+PX)/2 if t<tur-1 else y;print(t,'değişim',round(d,1),'güvenli',round((G[s]>.4).mean(),2),round(time.time()-z),flush=True)
    PXSON=np.where(G>.25,B,np.array([o[0]*7.8+3.9 for o in ONCE]))
    with Pool(4) as p:I=np.array(p.map(ic,s,chunksize=100))
    IC=np.zeros((N,2));IC[s]=I;pickle.dump((B,G,IC),open(sys.argv[1],'wb'))
