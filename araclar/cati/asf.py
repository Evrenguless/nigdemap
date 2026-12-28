"""Fotoğraftan yol yüzeyi: SAM öznitelikleri + küçük sınıflandırıcı; etiket OSM orta çizgisi (artı) ile bina / yoldan uzak alan (eksi)."""
import sys,json,glob,random,pickle,os,time
from ornek import *
from cetvel import O,KX,KY,pk
from shapely.geometry import shape,LineString,box
from ogren import Ag,egit
AS={'primary','secondary','tertiary','residential','unclassified','trunk','motorway'}
def hazir():
    Y=[(t,np.array([pk(*c[:2]) for l in getattr(g,'geoms',[g]) for c in l.coords])) for t,_,g in pickle.load(open('yolda.pkl','rb'))[3]]
    B=[np.array([pk((c[0]-O[0])*KX,(c[1]-O[1])*KY) for c in shape(f['geometry']).exterior.coords]) for f in json.load(open(KOK+'docs/veri/binalar.geojson'))['features'] if f['geometry']['type']=='Polygon']
    return Y,STRtree([LineString(a) for _,a in Y]),B,STRtree([Polygon(a) for a in B])
def etiket(k,H):
    Y,T,B,TB=H;im,x0,y0=resim(k);p=box(x0-60,y0-60,x0+1084,y0+1084);poz=np.zeros((256,256),np.uint8);hep=poz.copy();bina=poz.copy()
    for i in T.query(p):
        t,a=Y[i];q=[np.round((a-[x0,y0])/4).astype(int)]
        cv2.polylines(hep,q,False,1,29)
        if t in AS:cv2.polylines(poz,q,False,1,3)
    for i in TB.query(p):cv2.fillPoly(bina,[np.round((B[i]-[x0,y0])/4).astype(int)],1)
    y=np.full((256,256),-1,np.int8);y[hep==0]=0;y[bina>0]=0;y[(poz>0)&(cv2.dilate(bina,np.ones((5,5)))==0)]=1;y[im[::4,::4].sum(2)==0]=-1
    return im,y
if __name__=='__main__':
    random.seed(3);Hh=[f[:-3] for f in os.listdir(OZ) if f.endswith('.pt') and '_' in f];random.shuffle(Hh);H=hazir();X,Yy,g=[],[],[];t=time.time()
    for n,h in enumerate(Hh[:170]):
        k=tuple(map(int,h.split('_')));v=yukle(k);im,y=etiket(k,H);F=piksel(v,im)
        for c in 0,1:
            q=np.argwhere(y==c);q=q[np.random.permutation(len(q))[:700]]
            if len(q):X.append(F[:,q[:,0],q[:,1]].T.numpy());Yy.append(np.full(len(q),c));g.append(np.full(len(q),n))
        if time.time()-t>60:break
    X,Yy,g=map(np.concatenate,(X,Yy,g));s=g%6==0;print(n,X.shape,Yy.mean(),round(time.time()-t));a=egit(X[~s],Yy[~s],6)
    import inspect
    a.eval()
    with torch.no_grad():p=torch.sigmoid(a(torch.from_numpy(X[s]))).numpy()
    for e in .3,.5,.7:print(e,'yol bulma',(p[Yy[s]==1]>e).mean().round(3),'yanlış',(p[Yy[s]==0]>e).mean().round(3))
    torch.save(a.state_dict(),'asf.pt')
