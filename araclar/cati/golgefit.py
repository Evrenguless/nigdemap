"""Yükseklik: her binanın gölge izdüşümünü fotoğrafla eşleştirir. Hangi boyda izdüşüm koyu piksellerle en iyi örtüşüyor?
Yerdeki bir nokta, güneşe giden ışın herhangi bir binaya çarpıyorsa gölgededir; başka binanın gölgesiyle açıklanan pikseller sayılmaz.
Kullanım: golgefit.py indir | olc CIKTI [merkez]"""
import sys,os,json,math,pickle,time,copy,numpy as np,cv2
from multiprocessing import Pool
sys.path.insert(0,'/home/user/nigdemap/araclar')
import egiklik
from mt import D,xy,al
Z,S=17,1024;PX=0.2351 # m/piksel
KOK='/home/user/nigdemap/';K=135 # en uzun gölge, piksel
cv2.setNumThreads(1)
V=json.load(open(KOK+'docs/veri/binalar.geojson'));egiklik.geri(V);F=V['features'];del V
def halka(f):
    c=f['geometry']['coordinates'];c=c[0] if f['geometry']['type']=='Polygon' else max((p[0] for p in c),key=len);return np.array([xy(*p,Z) for p in c])*S
P=[halka(f) for f in F];C=np.array([p[:-1].mean(0) for p in P]);H=np.array([f['properties']['h'] for f in F],float);BOR=np.array([f['geometry']['coordinates'][0][0][0] if f['geometry']['type']=='Polygon' else f['geometry']['coordinates'][0][0][0][0] for f in F])<34.6775-8800/87760
BOY=np.array([np.ptp(p,axis=0).max() for p in P])
def karolar():
    T=set()
    for c in C:
        for a in(-250,250):
            for b in(-250,250):T.add((int((c[0]+a)//S),int((c[1]+b)//S)))
    return sorted(T)
_k={}
def karo(t):
    if t not in _k:
        if len(_k)>60:_k.clear()
        v=cv2.imread(f'{D}{Z}_{t[0]}_{t[1]}.jpg')
        _k[t]=np.zeros((S,S,3),np.uint8) if v is None else cv2.resize(v,(S,S),interpolation=cv2.INTER_CUBIC)
    return _k[t]
def kes(x0,y0,w,h):
    o=np.zeros((h,w,3),np.uint8)
    for a in range(x0//S,(x0+w-1)//S+1):
        for b in range(y0//S,(y0+h-1)//S+1):
            t=karo((a,b));u0,v0=max(x0,a*S),max(y0,b*S);u1,v1=min(x0+w,a*S+S),min(y0+h,b*S+S);o[v0-y0:v1-y0,u0-x0:u1-x0]=t[v0-b*S:v1-b*S,u0-a*S:u1-a*S]
    return o
_e={}
def esik(x,y):
    """çevredeki gölge ve aydınlık yer parlaklığına göre eşik (fotoğraf birkaç ayrı çekimden dikilmiş)"""
    k=(int(x//400),int(y//400))
    if k not in _e:
        v=kes(k[0]*400-200,k[1]*400-200,800,800).max(2);v=v[v>0]
        if v.size<1000:_e[k]=(54,16)
        else:
            d,o=np.percentile(v,[2.5,50]);e=d+.30*(max(o,90)-d)+4;_e[k]=(float(np.clip(e,42,105)),float(np.clip(.28*(e-d)+7,10,20)))
    return _e[k]
def koyuluk(im,e=(54,16)):
    f=cv2.GaussianBlur(im,(3,3),0).astype(np.float32);v=f.max(2);L=np.clip((e[0]-v)/e[1],-1,1)
    yes=f[:,:,1]-np.maximum(f[:,:,0],f[:,:,2]);m=v<110;L[m&(yes>=6)&(L<.6)]=0;L=np.where(m&(L>0),L*np.clip((7-yes)/4,0,1),L) # koyu yeşil: ağaç, sayılmaz
    return L
from scipy.spatial import cKDTree
A=cKDTree(C)
def supur(p,x0,y0,w,h,yon,n):
    """her piksel için: gölge kaç piksel uzunsa burayı örter (0 bina içi, 999 hiç)"""
    m=np.zeros((h,w),np.uint8);cv2.fillPoly(m,[np.round((p-[x0,y0])*8).astype(np.int32)],1,shift=3);o=np.full((h,w),999,np.int16);o[m>0]=0
    for k in range(int(n),0,-1):
        dx,dy=int(round(yon[0]*k)),int(round(yon[1]*k));s=o[max(0,dy):h+min(0,dy),max(0,dx):w+min(0,dx)];a=m[max(0,-dy):h+min(0,-dy),max(0,-dx):w+min(0,-dx)];s[(a>0)&(s>0)]=k
    return o
def tekbina(i,px,yon,ayrinti=False):
    """px: bütün binaların şimdiki gölge boyu (piksel)"""
    p=P[i];lo,hi=p.min(0),p.max(0);u=np.array(yon)*K;x0,y0=np.floor(np.minimum(lo,lo+u)-6).astype(int);x1,y1=np.ceil(np.maximum(hi,hi+u)+6).astype(int);w,h=x1-x0,y1-y0
    if w>1500 or h>1500:return None
    L=koyuluk(kes(x0,y0,w,h),esik(*((lo+hi)/2)));t=supur(p,x0,y0,w,h,yon,K);bas=np.zeros((h,w),np.uint8)
    for j in A.query_ball_point((lo+hi)/2-u*0+u*.5,max(w,h)*.72+260):
        if j==i:continue
        q=P[j]-[x0,y0];n=px[j];a,b=q.min(0),q.max(0);e=np.array(yon)*n
        if min(a[0],a[0]+e[0])>w or max(b[0],b[0]+e[0])<0 or min(a[1],a[1]+e[1])>h or max(b[1],b[1]+e[1])<0:continue
        qi=np.round(q*8).astype(np.int32);cv2.fillPoly(bas,[qi],1,shift=3);cv2.polylines(bas,[qi],True,1,3,shift=3)
        # komşunun gölgesi: kenarların süpürdüğü dörtgenler
        g=np.round(e*8).astype(np.int32);M=np.zeros_like(bas)
        for r,s in zip(qi[:-1],qi[1:]):cv2.fillConvexPoly(M,np.array([r,s,s+g,r+g]),1,shift=3)
        bas[M>0]=1
    g=(t>2)&(t<999)&(bas==0);tt=t[g];l=L[g]
    top=np.bincount(tt,l,K+1)[:K+1];say=np.bincount(tt,minlength=K+1)[:K+1]
    if ayrinti:return top,say,L,t,bas,(x0,y0)
    return top.astype(np.float32),say.astype(np.int32)
def yonu(i,a):
    return (math.cos(math.radians(a)),math.sin(math.radians(a)))
def en_iyi(i,r,k0,s0,aci):
    """(gölge boyu piksel, güven 0-1). k0: öteki ölçülerden beklenen boy, s0: onun güvenilirliği (log)"""
    p=P[i];u=yonu(i,aci);n=(-u[1],u[0]);W=max(np.ptp(p@n),8.)
    if r is None:return k0,0.
    top,say=(r[0]/W).copy(),(r[1]/W).copy();top[:9]=np.maximum(top[:9],0) if top[6:20].sum()>.4*say[6:20].sum() else top[:9] # çatı saçağı çizginin dışına taşabilir
    # kesintisiz gölge: açık renkli bir kuşak geldiyse ötesi başka binanındır
    t8=np.convolve(top,np.ones(7),'valid');n8=np.convolve(say,np.ones(7),'valid');kes_=np.where((n8>.12*7)&(t8<-.35*n8))[0];kes_=kes_[kes_>=0]
    son=int(kes_[0])+3 if len(kes_) else K
    k=np.arange(K+1);E=np.cumsum(top);E[son+1:]=-1e9
    q=E/1.3-.5*(np.log((k+4)/(k0+4))/s0)**2;b=int(np.argmax(q))
    # güven: ucun hemen ötesi aydınlık mı, içi koyu mu, görünen payı ne
    ic=say[1:b+1].sum();a=top[max(1,b-9):b+1].sum()/max(say[max(1,b-9):b+1].sum(),1e-6);d=top[b+1:b+10].sum()/max(say[b+1:b+10].sum(),1e-6);g=min(1,say[max(1,b-6):b+7].sum()/13/.5)
    return b,float(np.clip((a-d)/1.2,0,1)*g)
if __name__=='__main__':
    if sys.argv[1]=='indir':
        from concurrent.futures import ThreadPoolExecutor
        T=[t for t in karolar() if not os.path.exists(f'{D}{Z}_{t[0]}_{t[1]}.jpg')];print('karo',len(T),flush=True);h=[]
        def f(t):
            if len(h)>20:return
            v=al(f'https://api.maptiler.com/tiles/satellite-v2/{Z}/{t[0]}/{t[1]}.jpg')
            if isinstance(v,str):h.append(v)
            else:open(f'{D}{Z}_{t[0]}_{t[1]}.jpg','wb').write(v)
        with ThreadPoolExecutor(16) as p:list(p.map(f,T))
        print('hata',len(h),h[:2])
