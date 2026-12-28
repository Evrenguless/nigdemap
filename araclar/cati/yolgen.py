"""Yolların fotoğraftaki genişliği ve yan kayması. Çıktı: yollar.json [[tür, asfalt eni, kaldırım eni, ölçüldü mü, [[x,y]..]]..]"""
import pickle,json,math,collections,numpy as np
from scipy.ndimage import map_coordinates,gaussian_filter1d
from shapely.geometry import LineString,Point
from shapely import STRtree
from yuzhepsi import X0,Y0
Yl=pickle.load(open('yolda.pkl','rb'))[3];Pm=np.load('../asf/yol.npy',mmap_mode='r');T=np.load('../asf/tur.npy',mmap_mode='r')
EN={"motorway":13,"trunk":11,"primary":10,"secondary":9,"tertiary":7.5,"residential":6,"unclassified":6,"living_street":5.5,"service":4.5,"pedestrian":6,"unknown":4.5}
SN={"motorway":(9,16),"trunk":(8,16),"primary":(7,18),"secondary":(6.5,17),"tertiary":(5.5,14),"residential":(4.2,11),"unclassified":(4.2,11),"living_street":(3.5,9),"service":(3,8),"pedestrian":(4,12),"unknown":(3,8)}
G=[(t,l) for t,_,g in Yl if t in EN for l in getattr(g,'geoms',[g]) if l.length>2];Ag=STRtree([g for _,g in G]);OF=np.arange(-18,18.1,.5)
def al(M,x,y):
    a,b=x-X0-.5,y-Y0-.5;i0,j0=max(int(a.min())-1,0),max(int(b.min())-1,0);k=np.asarray(M[j0:int(b.max())+3,i0:int(a.max())+3],np.float32)
    return map_coordinates(k,[b-j0,a-i0],order=1,mode='constant') if k.size else np.zeros_like(a)
def olc(i):
    t,g=G[i];n=max(int(g.length//3),2);d=np.linspace(0,g.length,n);p=np.array([g.interpolate(q).coords[0] for q in d]);u=np.array([np.subtract(g.interpolate(min(q+2,g.length)).coords[0],g.interpolate(max(q-2,0)).coords[0]) for q in d]);u/=np.hypot(*u.T)[:,None]+1e-9;v=np.stack([-u[:,1],u[:,0]],1)
    x=p[:,:1]+v[:,:1]*OF;y=p[:,1:]+v[:,1:]*OF;R=al(Pm,x,y)/255;R=gaussian_filter1d(R,2.2,axis=0,mode='nearest')
    L=np.full((n,2),np.nan);sinir=np.full((n,2),18.)
    yak=[k for k in Ag.query(g.buffer(24)) if k!=i];m=len(OF)//2
    for s in range(n):
        q=Point(p[s]);kav=False
        for k in yak:
            h=G[k][1];e=h.distance(q)
            if e>30:continue
            z=h.project(q);a,b=h.interpolate(max(z-2,0)),h.interpolate(min(z+2,h.length));w=np.array([b.x-a.x,b.y-a.y]);w/=np.hypot(*w)+1e-9;par=abs(w@u[s])
            if par<.85:
                if e<9:kav=True
            elif e>2.5:
                c=h.interpolate(z);y_=np.dot([c.x-p[s,0],c.y-p[s,1]],v[s]);sinir[s,int(y_>0)]=min(sinir[s,int(y_>0)],e/2)
        if kav:continue
        r=R[s];c=np.where(np.abs(OF)<=5)[0];o=c[np.argmax(r[c]-.02*np.abs(OF[c]))]
        if r[o]<.5:continue
        a=b=o
        while a>0 and r[a-1]>=.5:a-=1
        while b<len(OF)-1 and r[b+1]>=.5:b+=1
        L[s]=max(OF[a],-sinir[s,0]),min(OF[b],sinir[s,1])
    return t,p,v,d,L,sinir
def _(i):
    try:return olc(i)
    except Exception as e:return repr(e)
if __name__=='__main__':
    from multiprocessing import Pool
    with Pool(4) as h:O_=h.map(_,range(len(G)),chunksize=60)
    print('hata',[o for o in O_ if isinstance(o,str)][:3]);pickle.dump(O_,open('yolgen.pkl','wb'))
    s=collections.defaultdict(list)
    for t,p,v,d,L,_s in O_:
        k=~np.isnan(L[:,0]);s[t]+=[(k.mean(),*(np.median(L[k],0) if k.any() else (np.nan,)*2),d[-1])]
    for t,a in s.items():
        a=np.array(a);w=a[:,2]-a[:,1];print(t,len(a),'ölçülen',round(np.nanmean(~np.isnan(w)),2),'koridor eni',np.nanpercentile(w,[10,25,50,75,90]).round(1),'kayma',np.nanpercentile((a[:,1]+a[:,2])/2,[10,50,90]).round(1))
