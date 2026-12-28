from ogren import *
from elle import E
f=OZ+'taban.pkl'
if not os.path.exists(f):(PX,PY),(SX,SY),_=topla();pickle.dump((PX,PY,SX,SY),open(f,'wb'))
PX,PY,SX,SY=pickle.load(open(f,'rb'));EX,EY=[],[]
for t,L in E.items():
    P,H=pickle.load(open(f'{OZ}et{t}.pkl','rb'))
    for k,(d,a) in zip(P,L):
        F,q=H[tuple(k)];i=[n for n in range(len(q)) if n not in a];EX.append(F[i]);EY.append(np.array([int(n not in d) for n in i]))
EX,EY=np.concatenate(EX),np.concatenate(EY);print('elle',np.bincount(EY));kat=np.arange(len(EY))%4;don=[]
for q in range(4):
    a=egit(np.concatenate([SX]+[EX[kat!=q]]*4),np.concatenate([SY]+[EY[kat!=q]]*4),50,256)
    with torch.no_grad():p=torch.sigmoid(a(torch.from_numpy(EX[kat==q]))).numpy()
    don+=list(zip(p,EY[kat==q]))
p,y=map(np.array,zip(*don));[print(e,'bulunan',((p>e)&(y==1)).sum(),'/',(y==1).sum(),'yanlış',((p>e)&(y==0)).sum(),'/',(y==0).sum()) for e in(.3,.5)]
_,AX=torch.load(OZ+'ag.pt',weights_only=False);torch.save((egit(np.concatenate([SX]+[EX]*4),np.concatenate([SY]+[EY]*4),60,256),AX),OZ+'ag.pt')
