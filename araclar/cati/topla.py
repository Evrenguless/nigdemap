"""Tüm pencerelerde çatı çıkar. topla.py PARCA TOPLAM ; sonuç oz/cati_PARCA.pkl: (pencere, [(kontur[genel piksel], puan, renk, gölge_px, kenara_değiyor)], (dx,dy), kaplama ızgarası)"""
import os;os.environ.setdefault('IP','2')
from cikar import *
GY=None
def golge(im,k01,yon):
    """çatının gölge tarafındaki kenarından yon boyunca kesintisiz karanlık uzunluğu (piksel): ortanca ve kullanılan ışın sayısı"""
    f=im.astype(np.int16);V=f.max(2);kar=(V<62)&(f[:,:,2]>=f[:,:,1]-4);c,_=cv2.findContours(k01,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);c=max(c,key=len)[:,0].astype(float)
    T=np.arange(1,110);ic=lambda P:k01[np.clip(P[...,1],0,1023).astype(int),np.clip(P[...,0],0,1023).astype(int)]
    c=c[ic(c+np.array(yon)*4)==0]
    if len(c)<6:return 0.,0
    c=c[::max(1,len(c)//60)];R=c[:,None]+T[None,:,None]*np.array(yon);X,Y=R[...,0].astype(int),R[...,1].astype(int);d=(X>=0)&(Y>=0)&(X<1024)&(Y<1024);tam=d.all(1)
    k=np.where(d,kar[np.clip(Y,0,1023),np.clip(X,0,1023)],0);k=np.apply_along_axis(lambda a:np.convolve(a,[1,1,1,1,1],'same')>=3,1,k)
    B_=np.array([next((i for i in range(len(a)) if a[i:i+3].any()),99) for a in k]);U=np.array([(b+(np.argmin(a[b:]) if not a[b:].all() else len(a)-b)) if b<9 else 0 for a,b in zip(k,B_)])
    return float(np.median(U)),len(c)
def pencere(k,yon):
    sec,im,x0,y0,p=cati(k);C=[]
    for s,l,q in sec:
        b=(cv2.resize(l,(1024,1024),interpolation=cv2.INTER_LINEAR)>0).astype(np.uint8);b=cv2.morphologyEx(b,cv2.MORPH_OPEN,np.ones((7,7),np.uint8));c,_=cv2.findContours(b,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
        if not c:continue
        c=max(c,key=cv2.contourArea)
        if cv2.contourArea(c)<220:continue
        b[:]=0;cv2.fillPoly(b,[c],1);e=cv2.erode(b,np.ones((9,9)));e=e if e.sum()>40 else b;renk=np.median(im[e>0],0);x,y,w,h=cv2.boundingRect(c)
        C.append((c[:,0]+[x0,y0],s,renk.astype(int).tolist(),[golge(im,b,q) for q in yon],x<3 or y<3 or x+w>1021 or y+h>1021))
    _,dx,dy=eski_kutu(p,x0,y0);return k,C,(dx,dy),(p*255).astype(np.uint8)[::2,::2]
YON=[(math.cos(math.radians(a)),math.sin(math.radians(a))) for a in(212,222,232)]
if __name__=='__main__':
    i,n=int(sys.argv[1]),int(sys.argv[2]);f=f'{OZ}cati_{i}.pkl';H=pickle.load(open(f,'rb')) if os.path.exists(f) else [];var={tuple(h[0]) for h in H}
    P=json.load(open(PEN));mx,my=(v*S/AD for v in xy(34.6760,37.9690,Z));P.sort(key=lambda k:(k[0]-mx)**2+(k[1]-my)**2);t=time.time()
    for j,k in enumerate(P[i::n]):
        k=tuple(k)
        if k in var:continue
        try:H.append(pencere(k,YON))
        except Exception as e:print('HATA',k,repr(e)[:200],flush=True)
        if j%20==0:print(j,sum(len(h[1]) for h in H),round(time.time()-t),flush=True);pickle.dump(H,open(f+'.y','wb'));os.rename(f+'.y',f)
    pickle.dump(H,open(f,'wb'));print('bitti',len(H),flush=True)
