"""Şehrin yapılaşmış pencerelerini belirle, karoları indir, SAM2 özniteliklerini sakla. Kullanım: tara.py plan | indir | oz PARCA TOPLAM"""
import sys,os,json,math,pickle,time,numpy as np
from mt import D,xy,ll,al
KOK='/home/user/nigdemap/';OZ='/tmp/claude-0/s/216389831217/scratchpad/oz/';PEN=OZ+'pencere.json';Z=17;S=1024;B=1024;AD=896
def plan():
    os.makedirs(OZ,exist_ok=True);say={}
    for s in json.load(open(KOK+'docs/veri/binalar.geojson'))['features']:
        c=s['geometry']['coordinates'];c=c[0] if s['geometry']['type']=='Polygon' else c[0][0]
        m=np.mean(c[:-1],0);x,y=xy(*m,Z);k=(int(x*S//AD),int(y*S//AD));say[k]=say.get(k,0)+1
    P=[k for k,n in say.items() if n>=1];print({e:sum(n>=e for n in say.values()) for e in(1,2,3,5,10)},{e:sum(n for n in say.values() if n>=e) for e in(1,2,3,5,10)})
    return say
def kareler(k):
    x0,y0=k[0]*AD-(B-AD)//2,k[1]*AD-(B-AD)//2
    return x0,y0,[(x,y) for x in range(x0//S,(x0+B-1)//S+1) for y in range(y0//S,(y0+B-1)//S+1)]
def resim(k):
    import cv2
    x0,y0,L=kareler(k);o=np.zeros((B+S*2,B+S*2,3),np.uint8);a,b=x0//S,y0//S
    for x,y in L:
        v=cv2.imread(f'{D}{Z}_{x}_{y}.jpg')
        if v is not None:v=cv2.resize(v,(S,S),interpolation=cv2.INTER_CUBIC);o[(y-b)*S:(y-b+1)*S,(x-a)*S:(x-a+1)*S]=v
    p,q=x0-a*S,y0-b*S;return o[q:q+B,p:p+B,::-1].copy(),x0,y0
if __name__=='__main__':
    if sys.argv[1]=='plan':
        s=plan();e=int(sys.argv[2]);P=sorted(k for k,n in s.items() if n>=e);T={t for k in P for t in kareler(k)[2]};print('pencere',len(P),'karo',len(T))
        json.dump(P,open(PEN,'w'))
    if sys.argv[1]=='indir':
        from concurrent.futures import ThreadPoolExecutor
        T=sorted({t for k in json.load(open(PEN)) for t in kareler(k)[2]});T=[t for t in T if not os.path.exists(f'{D}{Z}_{t[0]}_{t[1]}.jpg')];print('inecek',len(T),flush=True);h=[]
        def f(t):
            if len(h)>30:return
            v=al(f'https://api.maptiler.com/tiles/satellite-v2/{Z}/{t[0]}/{t[1]}.jpg')
            if isinstance(v,str):h.append(v)
            else:open(f'{D}{Z}_{t[0]}_{t[1]}.jpg','wb').write(v)
        with ThreadPoolExecutor(10) as p:list(p.map(f,T))
        print('hata',len(h),h[:2])
    if sys.argv[1]=='oz':
        from sam import m,torch
        i,n=int(sys.argv[2]),int(sys.argv[3]);torch.set_num_threads(4//n)
        P=json.load(open(PEN));mx,my=(v*S/AD for v in xy(34.6760,37.9690,Z));P.sort(key=lambda k:(k[0]-mx)**2+(k[1]-my)**2);t=time.time()
        for j,k in enumerate(P[i::n]):
            f=f'{OZ}{k[0]}_{k[1]}.pt'
            if os.path.exists(f):continue
            im,_,_=resim(k)
            with torch.inference_mode(),torch.autocast('cpu',torch.bfloat16):m.set_image(im)
            torch.save([v.half().clone() for v in(m._features['image_embed'],*m._features['high_res_feats'])],f+'.y');os.rename(f+'.y',f)
            if j%25==0:print(j,round(time.time()-t),flush=True)
        print('bitti',flush=True)
