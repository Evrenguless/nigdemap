import sys,json,pickle,glob,math,collections,numpy as np,cv2,time
sys.path.insert(0,'/home/user/nigdemap/araclar')
from anit_modelle import metre,derece
from shapely.geometry import Polygon,Point,shape,box
from shapely import STRtree,affinity,unary_union,make_valid
from mt import ll,xy
OZ='/tmp/claude-0/s/216389831217/scratchpad/oz/';KOK='/home/user/nigdemap/';Z,S,B,AD=17,1024,1024,896
def yerel(P):return np.array([metre(ll(x/S,y/S,Z)) for x,y in P])
def tek(g):
    g=g if g.is_valid else make_valid(g)
    if g.geom_type!='Polygon':
        L=[a for a in getattr(g,'geoms',[]) if a.geom_type=='Polygon'];g=max(L,key=lambda a:a.area) if L else Polygon()
    return Polygon(g.exterior) if not g.is_empty else g
def dikle(P):
    """çatı konturu -> köşeleri dik çokgen (yerel metre)"""
    g=tek(Polygon(P).buffer(0));A=g.area
    if A<12:return None
    q=np.array(g.simplify(.9).exterior.coords);e=np.diff(q,axis=0);u=np.hypot(*e.T);t=np.arctan2(e[:,1],e[:,0])*4
    # kenar yönlerinin 90°'ye göre ortak açısı + en küçük dikdörtgenin açısı: hangisi daha iyi dolduruyorsa
    a1=math.atan2((np.sin(t)*u**2).sum(),(np.cos(t)*u**2).sum())/4;r=np.array(g.minimum_rotated_rectangle.exterior.coords);d=r[1]-r[0];a2=math.atan2(d[1],d[0])
    def kutu(a):
        k=affinity.rotate(g,-a,origin=(0,0),use_radians=True);x0,y0,x1,y1=k.bounds;return A/((x1-x0)*(y1-y0)),k
    (o,k,a)=max(((*kutu(a),a) for a in(a1,a2)),key=lambda v:v[0]);x0,y0,x1,y1=k.bounds
    if o>.82 or A<60:
        c=k.centroid;c=((x0+x1)/2*.5+c.x*.5,(y0+y1)/2*.5+c.y*.5);s=math.sqrt(A/((x1-x0)*(y1-y0)));w,h=(x1-x0)*s/2,(y1-y0)*s/2;y=box(c[0]-w,c[1]-h,c[0]+w,c[1]+h)
    else:
        h=.5;W,H=int((x1-x0)/h)+3,int((y1-y0)/h)+3;m=np.zeros((H,W),np.uint8);cv2.fillPoly(m,[np.round((np.array(k.exterior.coords)-[x0-h,y0-h])/h).astype(int)],1)
        def cizgi(v):# satır/sütun doluluğunun değiştiği yerler
            f=np.abs(np.diff(m.astype(int),axis=v)).sum(1-v).astype(float);f=np.convolve(f,[1,1,1],'same');L=[]
            for i in np.argsort(-f):
                if f[i]*h<2.2 or len(L)>6:break
                if all(abs(i-j)*h>=2.6 for j in L):L.append(int(i))
            return sorted(L)
        X,Y=cizgi(1),cizgi(0);X=sorted({0,*[i+1 for i in X if 4<i<W-6],W-1});Y=sorted({0,*[i+1 for i in Y if 4<i<H-6],H-1});L=[]
        for i in range(len(X)-1):
            for j in range(len(Y)-1):
                if m[Y[j]:Y[j+1],X[i]:X[i+1]].mean()>.5:L.append(box(X[i]*h,Y[j]*h,X[i+1]*h,Y[j+1]*h))
        if not L:return None
        y=tek(unary_union(L));y=affinity.translate(y,x0-h,y0-h)
        if y.is_empty or y.intersection(k).area/y.union(k).area<.72:y=k.simplify(1.0)
    y=affinity.rotate(y,a,origin=(0,0),use_radians=True);return tek(y.simplify(.05))
def topla():
    C=[];izgara={}
    for f in glob.glob(OZ+'cati_*.pkl'):
        for k,L,_,p in pickle.load(open(f,'rb')):
            izgara[k]=p
            for c,s,renk,g,kenar in L:
                m=c.mean(0)-[k[0]*AD,k[1]*AD]
                C.append((c,s,renk,g,kenar,k,bool(0<=m[0]<AD and 0<=m[1]<AD)))
    return C,izgara
def catilar():
    """pencereler üst üste biner: her çatı bir kez, kenarda kesilenler birleşik"""
    C,iz=topla();G=[tek(Polygon(c[0]).buffer(0)) for c in C];sira=sorted(range(len(C)),key=lambda i:(C[i][4],not C[i][6],-C[i][1]));T=STRtree(G);al={};at=set()
    kom=collections.defaultdict(set)
    a,b=T.query(G,predicate='intersects')
    for i,j in zip(a,b):
        if i!=j and C[i][5]!=C[j][5]:kom[int(i)].add(int(j))
    for i in sira:
        if i in at:continue
        g=G[i]
        for j in kom[i]:
            if j in at:continue
            k=g.intersection(G[j]).area
            if k>.4*min(g.area,G[j].area):
                if C[i][4] and C[j][4]:g=tek(g.union(G[j]))   # ikisi de kesik: birleştir
                at.add(j)
        at.add(i);al[i]=g
    out=[]
    for i,g in al.items():
        d=dikle(yerel(np.array(g.exterior.coords)))
        if d is not None and not d.is_empty and d.area>=12:out.append({'g':d,'s':C[i][1],'r':C[i][2],'golge':C[i][3]})
    return out,iz
if __name__=='__main__':
    t=time.time();out,iz=catilar();print(len(out),'çatı',len(iz),'pencere',round(time.time()-t));pickle.dump((out,iz),open(OZ+'catilar.pkl','wb'))
