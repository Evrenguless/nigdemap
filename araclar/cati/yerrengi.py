"""Sert zeminin rengini fotoğraftan ölçer: gri olan beton kalır, bej/tozlu olan sıkışmış toprak-çakıl (STABILIZE=10) olur.
Sınırlar komşular arasında ortak kenarla sadeleştirilir. Kullanım: yerrengi.py dene i_j | hepsi"""
import sys,json,gzip,time,numpy as np,cv2
from multiprocessing import Pool
from scipy import ndimage as nd
from rasterio.features import shapes,rasterize
from rasterio.transform import from_origin
from shapely import coverage_simplify
from shapely.geometry import shape,Polygon,box
import golgefit as g
from anit_modelle import derece
YOL=g.KOK+'araclar/yuzey.json.gz';Y=json.loads(gzip.open('../yedek/yuzey_once.json.gz').read());STAB=10;M=12
from shapely import STRtree
from anit_modelle import O,KX,KY
CATI=[(Polygon([((p[0]-O[0])*KX,(p[1]-O[1])*KY) for p in (f['geometry']['coordinates'] if f['geometry']['type']=='Polygon' else f['geometry']['coordinates'][0])[0]]).buffer(0),f['properties']['h']) for f in g.F]
CA=STRtree([c for c,_ in CATI])
def foto(i,j):
    """karenin 1 m'lik fotoğrafı (alan ortalaması), M m payla"""
    a=np.array(g.xy(*derece((i*1000-M,j*1000+1000+M)),g.Z))*g.S;b=np.array(g.xy(*derece((i*1000+1000+M,j*1000-M)),g.Z))*g.S
    x0,y0=np.floor(a).astype(int);x1,y1=np.ceil(b).astype(int);im=g.kes(x0,y0,x1-x0,y1-y0);n=1000+2*M
    A=cv2.getAffineTransform(np.float32([[a[0]-x0,a[1]-y0],[b[0]-x0,a[1]-y0],[a[0]-x0,b[1]-y0]]),np.float32([[0,0],[n,0],[0,n]]))
    return cv2.warpAffine(cv2.blur(im,(4,4)),A,(n,n),flags=cv2.INTER_LINEAR).astype(np.float32)
def yer(i,j):
    n=1000+2*M;T=from_origin(i*1000-M,j*1000+1000+M,1,1);H=lambda h:np.array(h).reshape(-1,2)/10
    L=[(Polygon(H(h[0]),[H(q) for q in h[1:]]),k,t) for a in(-1,0,1) for b in(-1,0,1) for k,t,*h in Y.get(f'{i+a}_{j+b}',())];L=[x for x in L if x[0].intersects(box(i*1000-M,j*1000-M,i*1000+1000+M,j*1000+1000+M))]
    if not L:return None
    c=lambda e:rasterize([(x[0],x[e]) for x in L],out_shape=(n,n),transform=T,dtype='uint8')
    tur,ton=c(1),c(2);im=foto(i,j);b,gr,r=im[:,:,0],im[:,:,1],im[:,:,2];v=im.max(2);iyi=((v>85)&(gr<=np.maximum(r,b)+2)&(tur>0)).astype(np.float32)
    ci=CA.query(box(i*1000-M-9,j*1000-M-9,i*1000+1000+M+9,j*1000+1000+M+9));R=lambda q:rasterize([(x,1) for x in q if not x.is_empty],out_shape=(n,n),transform=T,dtype='uint8')>0 if len(q) else np.zeros((n,n),bool)
    iyi[R([CATI[q][0].buffer(2.2) for q in ci])]=0;global YAKIN;YAKIN=R([CATI[q][0].buffer(9) for q in ci if CATI[q][1]>8.5])  # çatı rengi bulaşmasın
    sert=np.isin(tur,(3,4,5)).astype(np.float32)
    def ort(x,w,s):return cv2.GaussianBlur(x*w,(0,0),s)/(cv2.GaussianBlur(w,(0,0),s)+1e-4),cv2.GaussianBlur(w,(0,0),s)
    s=(r-b)/np.maximum(v,1);S1,W=ort(s,iyi*sert,3.0);V1,_=ort(v,iyi*sert,3.0)
    H1,_=ort((r-gr)/np.maximum(r-b,8),iyi*sert,3.0) # 0,4 civarı bej-turuncu toprak, 0,65 üstü pembe-kırmızı döşeme
    return tur,ton,S1,V1,W,H1
def kare(a):
    i,j=map(int,a.split('_'));y=yer(i,j)
    if y is None:return a,Y.get(a,[]),0,0
    tur,ton,s,v,W,H=y;yeni=tur.copy();g_=W>.12;bej=s>np.where(v>232,.115,.145);dos=(tur==4)&(H>.60)&(s>.08)
    yeni[g_&bej&~dos&np.isin(tur,(3,4,5))]=STAB;yeni[g_&(s>.235)&(H<.58)&~dos&~YAKIN&np.isin(tur,(3,4,5))]=1
    yeni[YAKIN&(yeni==1)&(tur!=1)]=3;yeni[~g_&(tur==4)]=3
    yeni[g_&(tur==5)&~bej&(v>172)]=3
    # sınırları yumuşat, küçük lekeleri komşuya kat
    K=[1,2,3,4,5,STAB];var=tur>0
    if not var.any():return a,Y.get(a,[]),0,0
    for sg in(1.6,2.2):
        o=np.stack([cv2.GaussianBlur((yeni==k).astype(np.float32),(0,0),sg) for k in K]);yeni=np.where(var,np.array(K,np.uint8)[o.argmax(0)],0).astype(np.uint8)
    for _ in range(2):
        kucuk=np.zeros(var.shape,bool)
        for k in K:
            l,m=nd.label(yeni==k);z=np.bincount(l.ravel(),minlength=m+1)<45;z[0]=False;kucuk|=z[l]
        dolu=var&~kucuk
        if not kucuk.any() or not dolu.any():break
        d,(p,q)=nd.distance_transform_edt(~dolu,return_indices=True);yeni=np.where(kucuk&(d<8),yeni[p,q],yeni)
    c=np.s_[M:-M,M:-M];P=[(shape(q),int(k)) for q,k in shapes(yeni[c],mask=yeni[c]>0,transform=from_origin(i*1000,j*1000+1000,1,1))]
    if not P:return a,[],0,0
    G=coverage_simplify([p for p,_ in P],1.15);out=[];v1=np.where(W>.05,v,0)
    for (p0,k),p in zip(P,G):
        if p.is_empty or p.area<4:continue
        for p in (p.geoms if p.geom_type=='MultiPolygon' else [p]):
            x0,y0,x1,y1=p.bounds;s_=np.s_[max(0,int(j*1000+1000-y1)):int(j*1000+1000-y0)+1,max(0,int(x0-i*1000)):int(x1-i*1000)+1];m=yeni[c][s_]==k
            t=int(np.median(ton[c][s_][m])) if m.any() else 128
            if k in(3,5,STAB) and m.any() and (v1[c][s_][m]>0).any():
                w=np.median(v1[c][s_][m][v1[c][s_][m]>0]);lo,hi=(80,160) if k==5 else (130,245);t=int(np.clip((w-lo)/(hi-lo)*195+60,60,255))
            out.append([k,t]+[[int(round(q*10)) for u in h.coords[:-1] for q in u] for h in(p.exterior,*p.interiors)])
    return a,out,int((yeni[c]==3).sum()),int((yeni[c]==STAB).sum())
if __name__=='__main__':
    if sys.argv[1]=='dene':
        for a in sys.argv[2:]:
            y=yer(*map(int,a.split('_')));t,_,s,v,W,_=y;m=(t==3)&(W>.12);print(a,'beton m2',m.sum(),'s yüzdelik',np.percentile(s[m],[5,15,30,50,70,85,95]).round(3),'v',np.percentile(v[m],[5,50,95]).astype(int));r=kare(a);print(len(Y[a]),'->',len(r[1]),r[2:])
    else:
        t=time.time()
        from concurrent.futures import ThreadPoolExecutor
        import os
        T=set()
        for a in Y:
            i,j=map(int,a.split('_'));a0=np.array(g.xy(*derece((i*1000-M,j*1000+1000+M)),17)).astype(int);b0=np.array(g.xy(*derece((i*1000+1000+M,j*1000-M)),17)).astype(int);T|={(x,y) for x in range(a0[0],b0[0]+1) for y in range(a0[1],b0[1]+1)}
        T=[t_ for t_ in T if not os.path.exists(f'{g.D}17_{t_[0]}_{t_[1]}.jpg')];h=[]
        def in_(t_):
            v=g.al(f'https://api.maptiler.com/tiles/satellite-v2/17/{t_[0]}/{t_[1]}.jpg') if len(h)<20 else ''
            if isinstance(v,str):h.append(v)
            else:open(f'{g.D}17_{t_[0]}_{t_[1]}.jpg','wb').write(v)
        with ThreadPoolExecutor(16) as p:list(p.map(in_,T))
        print('indirilen',len(T),'hata',len(h),round(time.time()-t),flush=True)
        if len(sys.argv)<3:sys.exit()
        with Pool(4) as p:R=list(p.imap_unordered(kare,sorted(Y),chunksize=2))
        D={a:o for a,o,_,_ in R};b=json.dumps(D,separators=(',',':')).encode()
        with gzip.GzipFile(sys.argv[2],'wb',mtime=0) as z:z.write(b)
        import collections;print({k:round(sum(Polygon(np.array(q[2]).reshape(-1,2)/10).area for o in D.values() for q in o if q[0]==k and len(q[2])>5)/1e4) for k in(1,2,3,4,5,10)});print('beton',sum(r[2] for r in R)//10000,'ha; stabilize',sum(r[3] for r in R)//10000,'ha',round(time.time()-t))
