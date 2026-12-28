"""1 m tür ızgarası -> sade çokgenler: araclar/yuzey.json.gz {"i_j": [[tür, ton, [halka dm...]...]...]}"""
import numpy as np,cv2,json,gzip,sys
from multiprocessing import Pool
from scipy import ndimage as nd
from rasterio.features import shapes
from rasterio.transform import from_origin
from shapely import coverage_simplify,box
from shapely.geometry import shape
from yuzhepsi import X0,Y0,GX,GY
Y=np.load('../asf/yol.npy',mmap_mode='r');T=np.load('../asf/tur.npy',mmap_mode='r');P=np.load('../asf/par.npy',mmap_mode='r');M=40
ARA={1:(120,205),2:(45,110),3:(105,215),4:(95,150),5:(75,150)}
def doldur(c,bos,en=None):
    u,(a,b)=nd.distance_transform_edt(bos,return_indices=True);y=c[a,b]
    return np.where(bos&((u<=en) if en else True),y,c)
def sert(c,p,y):
    m=((c==3)|(c==5)).astype(np.float32);b=lambda a,s:cv2.GaussianBlur(a.astype(np.float32),(0,0),s);w=b(m,5)+1e-3
    pp=b(p*m,5)/w;yy=b(y*m,5)/w/255
    puan=(152-pp)/28+(yy-.42)*2.6
    return np.where(m>0,np.where((puan>0)&(yy>.22),5,3),c).astype(np.uint8)
def temizle(c):
    veri=c>0
    if not veri.any():return None
    c=np.where(c==9,0,c);var=c>0
    if not var.any():return None
    c=doldur(c,~var,14)
    for r in(5,5):
        o=np.stack([cv2.boxFilter((c==k).astype(np.float32),-1,(r,r)) for k in range(1,6)]);c=np.where(c>0,o.argmax(0)+1,0).astype(np.uint8)
    for tur in range(2):
        L=np.zeros(c.shape,np.int32);n=0
        for k in range(1,6):
            l,m=nd.label(c==k);L[l>0]=l[l>0]+n;n+=m
        a=np.bincount(L.ravel(),minlength=n+1);kucuk=(a[L]<(16 if tur==0 else 22))&(c>0)
        if not kucuk.any():break
        c=np.where(kucuk,0,c);c=doldur(c,kucuk&(c==0)|((c==0)&kucuk))
    return c
def kare(a):
    i,j=a;x,y=i*1000-X0,j*1000-Y0;s=np.s_[max(y-M,0):min(y+1000+M,GY),max(x-M,0):min(x+1000+M,GX)];oy,ox=max(y-M,0),max(x-M,0)
    p=np.array(P[s]).astype(np.float32);c=temizle(sert(np.array(T[s]),p,np.array(Y[s])))
    if c is None:return None
    h=np.array(T[s]);gec=(h==c)|((c==3)&(h==5))|((c==5)&(h==3))
    c=c[y-oy:y-oy+1000,x-ox:x-ox+1000];p=p[y-oy:y-oy+1000,x-ox:x-ox+1000];gec=gec[y-oy:y-oy+1000,x-ox:x-ox+1000]
    L=np.zeros(c.shape,np.int32);n=0;K=[0]
    for k in range(1,6):
        l,m=nd.label(c==k);L[l>0]=l[l>0]+n;n+=m;K+=[k]*m
    if not n:return None
    ort=nd.sum(p*gec,L,range(n+1))/np.maximum(nd.sum(gec,L,range(n+1)),1)
    tr=from_origin(i*1000,j*1000,1,-1) # satır 0 = güney
    from rasterio.transform import Affine
    G=[(int(v),shape(g)) for g,v in shapes(L,mask=L>0,transform=Affine(1,0,i*1000,0,1,j*1000),connectivity=4)]
    S=coverage_simplify([g for _,g in G],2.0);o=[]
    for (v,_),g in zip(G,S):
        a,b=ARA[K[v]];ton=int(np.clip((ort[v]-a)/(b-a),0,1)*195)+60
        for q in getattr(g,'geoms',[g]):
            if q.is_empty or q.area<8:continue
            o.append([K[v],ton]+[[int(round(z*10)) for u in h.coords[:-1] for z in u] for h in [q.exterior,*q.interiors]])
    return f'{i}_{j}',o
if __name__=='__main__':
    I=[(i,j) for i in range(X0//1000,(X0+GX)//1000) for j in range(Y0//1000,(Y0+GY)//1000)]
    if len(sys.argv)>1:I=[tuple(map(int,a.split('_'))) for a in sys.argv[1:]]
    with Pool(4) as h:R=dict(r for r in h.imap_unordered(kare,I) if r)
    o=json.dumps(dict(sorted(R.items())),separators=(',',':')).encode();yer='../asf/deneme.json.gz' if len(sys.argv)>1 else '/home/user/nigdemap/araclar/yuzey.json.gz'
    with gzip.GzipFile(yer,'wb',mtime=0) as f:f.write(o)
    import os,collections
    s=collections.Counter()
    print(len(R),'kare',sum(map(len,R.values())),'alan',len(o)/1e6,'MB ham',os.path.getsize(yer)/1e6,'MB')
