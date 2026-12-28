"""Her binanın gölge boyu: çatının kuzeybatı kenarlarından gölge yönünde ışınlar. Kullanım: golge2.py giriş çıkış [açı]"""
import os,sys,json,collections,pickle,numpy as np,cv2,math,time
from multiprocessing import Pool
from birles import *
from tara import resim
cv2.setNumThreads(1)
N=170
def olc(is_):
    k,L,acilar=is_;im,x0,y0=resim(k);f=cv2.GaussianBlur(im,(3,3),0).astype(np.int16);V=f.max(2);ES=int(os.environ.get('ES','50'));yf=f[:,:,1]-np.maximum(f[:,:,0],f[:,:,2]);kar=(V<ES)&((yf<13)|(V<30));yes=(yf>=8)&(V<100)
    num=np.zeros((1024,1024),np.int32)
    P=[np.array(c)-[x0,y0] for _,c in L]
    for j,p in enumerate(P):cv2.fillPoly(num,[np.round(p).astype(int)],j+1)
    out=[]
    for j,((i,_),p) in enumerate(zip(L,P)):
        m=p[:-1].mean(0)
        if not(64<=m[0]<960 and 64<=m[1]<960):continue
        pf=p.astype(np.float32).reshape(-1,1,2);R=[]
        for a in acilar:
            d=np.array([math.cos(math.radians(a)),math.sin(math.radians(a))]);U=[]
            for q,r in zip(p[:-1],p[1:]):
                e=r-q;b=np.hypot(*e)
                if b<8:continue
                n=np.array([e[1],-e[0]])/b;w=(q+r)/2+n*2;n=-n if cv2.pointPolygonTest(pf,(float(w[0]),float(w[1])),False)>0 else n
                if n@d<.35:continue
                for t in np.arange(4,b-3,max(4,b/12)):
                    o=q+e*t/b;T=o+d*np.arange(1,N)[:,None];xi,yi=T[:,0].astype(int),T[:,1].astype(int)
                    if xi.min()<0 or yi.min()<0 or xi.max()>1023 or yi.max()>1023:continue
                    z=kar[yi,xi];ot=num[yi,xi];h=(ot>0)&(ot!=j+1);v=np.convolve(z,np.ones(5),'same')>=3
                    bas=int(np.argmax(v[:12])) if v[:12].any() else -1
                    if bas<0:U.append((0,1));continue
                    son=bas+(int(np.argmin(v[bas:])) if not v[bas:].all() else N-bas)
                    c=int(np.argmax(h)) if h.any() else N
                    U.append((son,0) if c<son+3 else (son,2 if yes[yi[min(son+2,N-2)],xi[min(son+2,N-2)]] else 1))   # 0: komşuya çarptı (en az), 2: ağaca karıştı
            R.append([[int(x),t] for x,t in U])
        t=np.zeros((1024,1024),np.uint8);cv2.fillPoly(t,[np.round(p).astype(int)],1);t=cv2.erode(t,np.ones((7,7)));ren=np.median(im[t>0],0).astype(int).tolist() if t.sum()>20 else None
        out.append((i,(R,ren)))
    return out
def main(gir,cik,acilar):
    t=time.time();F=json.load(open(gir))['features'];K=collections.defaultdict(list);var={tuple(k) for k in json.load(open('../oz/pencere.json'))}
    for i,s in enumerate(F):
        c=s['geometry']['coordinates'][0];q=[(a*S,b*S) for a,b in (xy(*p,Z) for p in c)];m=np.mean(q[:-1],0);k0=(int(m[0]//AD),int(m[1]//AD))
        for a in -1,0,1:
            for b in -1,0,1:
                k=(k0[0]+a,k0[1]+b);X=k[0]*AD-64;Y=k[1]*AD-64
                if X-60<m[0]<X+1084 and Y-60<m[1]<Y+1084 and k in var:K[k].append((i,q))
    with Pool(4) as h:R=dict(x for o in h.imap_unordered(olc,[(k,L,acilar) for k,L in K.items()],chunksize=8) for x in o)
    pickle.dump({i:r[0] for i,r in R.items()},open(cik,'wb'));json.dump({i:r[1] for i,r in R.items() if r[1]},open(cik+'.renk','w'));print(len(R),'/',len(F),round(time.time()-t))
if __name__=='__main__':main(sys.argv[1],sys.argv[2],[float(a) for a in sys.argv[3:]] or [230.])
