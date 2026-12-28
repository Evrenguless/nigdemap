"""Etiketle + küçük sınıflandırıcı öğret: (1) piksel: bina mı, (2) parça: bina çatısı mı."""
import glob
from ornek import *
from shapely import affinity
def maske_eski(I,x0,y0,dx=0,dy=0):
    G,_=binalar();o=np.zeros((256,256),np.uint8)
    for i in I:
        for g in getattr(G[i],'geoms',[G[i]]):
            if g.is_empty:continue
            cv2.fillPoly(o,[np.round((np.array(g.exterior.coords)-[x0-dx,y0-dy])/4).astype(int)],1)
    return o
def esle(M,I,x0,y0):
    """her parça için, en iyi kaymada eski binayla örtüşme (IoU) ve kayma"""
    G,_=binalar();Y=[]
    for a in M:
        n=a.sum();ys,xs=np.nonzero(a);b=(0,0,0)
        if 12<n<9000:
            for i in I:
                g=G[i];A=g.area/16
                if not .4<A/n<2.5:continue
                c=g.centroid;dx,dy=(xs.mean()+.5)*4+x0-c.x,(ys.mean()+.5)*4+y0-c.y
                if abs(dx)>60 or abs(dy)>60:continue
                e=maske_eski([i],x0,y0,dx,dy);k=(e&a).sum();u=k/(e.sum()+n-k)
                if u>b[0]:b=(u,dx,dy)
        Y.append(b)
    return np.array(Y).reshape(-1,3)
def topla():
    PX,PY,SX,SY,KAY=[],[],[],[],[]
    for f in glob.glob(OZ+'ornek*.pkl'):
        for k,M,s in pickle.load(open(f,'rb')):
            v=yukle(k);im,x0,y0=resim(k);X=piksel(v,im);M=M.astype(np.uint8);I=eski(x0,y0,30);E=esle(M,I,x0,y0);iyi=E[:,0]>.6
            if iyi.sum()<4:continue
            dx,dy=np.median(E[iyi,1:],0);uz=np.hypot(E[:,1]-dx,E[:,2]-dy);KAY.append((k,dx,dy,int(iyi.sum()),float(np.median(uz[iyi]))))
            O=maske_eski(I,x0,y0,dx,dy);G=cv2.dilate(O,np.ones((3,3)));poz=(E[:,0]>.62)&(uz<25);ort=np.array([(G&a).sum()/max(a.sum(),1) for a in M]);neg=ort<.08
            y=np.full((256,256),-1,np.int8)
            for a in M[neg]:y[a>0]=0
            y[(cv2.dilate(O,np.ones((9,9)))==0)&(y<0)]=0
            if np.median(uz[iyi])<9:y[cv2.erode(O,np.ones((5,5)))>0]=1
            for a in M[poz]:y[a>0]=1
            for c in 0,1:
                q=np.argwhere(y==c);q=q[np.random.permutation(len(q))[:1500]];PX.append(X[:,q[:,0],q[:,1]].T.numpy());PY.append(np.full(len(q),c))
            for a,p,n in zip(M,poz,neg):
                if p or n:SX.append(parca(X,a));SY.append(int(p))
    return map(np.concatenate,(PX,PY)),(np.array(SX),np.array(SY)),KAY
def parca(X,a):
    """parçanın içi, kenarı ve çevresi: ortalama öznitelik + şekil"""
    ys,xs=np.nonzero(a);t0,t1,s0,s1=max(ys.min()-4,0),ys.max()+5,max(xs.min()-4,0),xs.max()+5;X=X[:,t0:t1,s0:s1];a=np.ascontiguousarray(a[t0:t1,s0:s1])
    ic=torch.from_numpy(a.astype('float32'));dis=torch.from_numpy((cv2.dilate(a,np.ones((7,7)))-a).astype('float32'))
    o=(X*ic).sum((1,2))/ic.sum();d=(X*dis).sum((1,2))/(dis.sum()+1);c,_=cv2.findContours(a,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);c=max(c,key=len);n=float(a.sum());(_, (w,h),_)=cv2.minAreaRect(c);T=cv2.convexHull(c)
    return np.concatenate([o.numpy(),d.numpy(),[np.log(n),n/((w+1)*(h+1)),n/(cv2.contourArea(T)+cv2.arcLength(T,True)/2+1),min(w,h),max(w,h)]]).astype('float32')
class Ag(torch.nn.Module):
    def __init__(s,X):
        super().__init__();s.o=torch.nn.Parameter(X.mean(0),False);s.s=torch.nn.Parameter(X.std(0)+1e-3,False);n=X.shape[1];s.k=torch.nn.Sequential(torch.nn.Dropout(.2),torch.nn.Linear(n,96),torch.nn.GELU(),torch.nn.Dropout(.3),torch.nn.Linear(96,1))
    def forward(s,x):return s.k((x-s.o)/s.s)[...,0]
def egit(X,y,tur,b=2048):
    X,y=torch.from_numpy(X),torch.from_numpy(y).float();a=Ag(X);w=torch.ones(len(y));o=torch.optim.AdamW(a.parameters(),2e-3,weight_decay=.02)
    for e in range(tur):
        a.train()
        for q in torch.randperm(len(X)).split(b):
            l=(torch.nn.functional.binary_cross_entropy_with_logits(a(X[q]),y[q],reduction='none')*w[q]).mean();o.zero_grad();l.backward();o.step()
        if e==tur//2:# eksik çizilmiş binalar 'değil' sanılmasın: modelin kesin bina dediklerini eğitimden çıkar
            a.eval()
            with torch.no_grad():w=1-((torch.sigmoid(a(X))>.8)&(y==0)).float();print('şüpheli etiket',int((w==0).sum()),'/',len(y))
    a.eval();return a
if __name__=='__main__':
    t=time.time();(PX,PY),(SX,SY),KAY=topla();print('piksel',len(PY),'parça',np.bincount(SY),round(time.time()-t));[print(k) for k in KAY[:40]]
    r=np.random.RandomState(0).permutation(len(SY));n=len(r)//5;a=egit(SX[r[n:]],SY[r[n:]],60,256)
    with torch.no_grad():p=torch.sigmoid(a(torch.from_numpy(SX[r[:n]]))).numpy()
    y=SY[r[:n]];print('sınama: bulunan bina',((p>.5)&(y==1)).sum(),'/',(y==1).sum(),'; yanlış bina',((p>.5)&(y==0)).sum(),'/',(y==0).sum())
    torch.save((egit(SX,SY,60,256),egit(PX,PY,12)),OZ+'ag.pt');json.dump(KAY,open(OZ+'kay.json','w'));print(round(time.time()-t))
