"""Çıkarımda atlanmış kiremit/açık çatılar: olasılık haritasında bina görünen ama hiçbir çatının kaplamadığı lekeler"""
from birles import *
from tara import resim
from multiprocessing import Pool
def bul(a):
    k,p,L=a;im,x0,y0=resim(k);P=cv2.resize(p,(1024,1024),interpolation=cv2.INTER_LINEAR);m=((P>140)).astype(np.uint8);d=np.zeros((1024,1024),np.uint8)
    for q in L:cv2.fillPoly(d,[np.round(np.array(q)-[x0,y0]).astype(int)],1)
    d=cv2.dilate(d,np.ones((7,7)));f=cv2.GaussianBlur(im,(5,5),0).astype(int);kir=(f[:,:,0]>f[:,:,2]*1.3)&(f[:,:,0]>95)&(f[:,:,0]>f[:,:,1]*1.12);m=(m&(d==0)&kir).astype(np.uint8);m=cv2.morphologyEx(cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9))),cv2.MORPH_OPEN,np.ones((19,19)));m[d>0]=0
    c,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);out=[]
    for e in c:
        A=cv2.contourArea(e);g=e[:,0].mean(0)
        if A<900 or A>20000 or not(64<=g[0]<960 and 64<=g[1]<960):continue
        t=np.zeros_like(m);cv2.fillPoly(t,[e],1);T=cv2.contourArea(cv2.convexHull(e))
        if A/T<.72 or P[t>0].mean()<170:continue
        out.append((e[:,0]+[x0,y0],np.median(im[t>0],0).astype(int).tolist()))
    return out
if __name__=='__main__':
    V=json.load(open(sys.argv[1]));_,iz=pickle.load(open(OZ+'catilar.pkl','rb'));K=collections.defaultdict(list)
    for s in V['features']:
        q=np.array([xy(*t,Z) for t in s['geometry']['coordinates'][0]])*S;x,y=q[:,0],q[:,1]
        for a in {int((x.min()-64)//AD),int((x.max()+64)//AD)}:
            for b in {int((y.min()-64)//AD),int((y.max()+64)//AD)}:K[(a,b)].append(q.tolist())
    with Pool(4) as h:R=[o for r in h.imap_unordered(bul,[(k,p,K.get(k,[])) for k,p in iz.items()],chunksize=16) for o in r]
    n=0
    for c,r in R:
        d=dikle(yerel(c.astype(float)))
        if d is None or d.is_empty or d.area<45:continue
        n+=1;V['features'].append({'type':'Feature','properties':{'h':0,'k':0,'yeni':1,'kalan':1,'r':'%02x%02x%02x'%tuple(r),'a':round(d.area)},'geometry':{'type':'Polygon','coordinates':[[[round(v,7) for v in derece(p)] for p in d.exterior.coords]]}})
    json.dump(V,open(sys.argv[2],'w'));print('eklenen',n)
