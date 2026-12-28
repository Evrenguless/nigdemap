"""Gölge ölçüsü + uydu ölçüsü + komşular -> kat. binalar.geojson'a yazar. birlestir.py [yaz]"""
import sys,json,gzip,pickle,collections,numpy as np
from scipy.spatial import cKDTree
import golgefit as g, egiklik
B,G,IC=pickle.load(open('../oz/m3.pkl','rb'));B=np.where(G>=.25,B+pickle.load(open('../oz/icpay.pkl','rb')),B);O=np.array(pickle.load(open('../oz/onsel.pkl','rb')),float);F=g.F;N=len(F);KAT=3.2
A=np.array([f['properties']['a'] for f in F],float);n=np.clip((B-3.9)/7.8,.7,17);sabit=np.array([f['properties'].get('k')==1 or 'm' in f['properties'] or f['properties'].get('e')==1 for f in F])
sg=np.where(G>=.25,.13+.12/np.maximum(G,.25)-.12,9.)          # gölgenin log sapması: güven 1 -> .13, .25 -> .49
r=n/O[:,0];kucuk=(A<130)&(r>1.7)&(n>3.5);sg=np.where(kucuk,sg*2.6,sg);sg=np.where((A<90)&(r>1.5),np.maximum(sg,.5),sg)
sg=np.where((A<220)&(r>2.5)&(n>8),sg*2.2,sg)  # ağaç dibindeki küçük yapılar
# gölgesi yok, uydu yükseklik verisinde de yok, içinde gölge şeridi de yok: saha, branda, beton zemin, araç yığını
HAYALET=~sabit&(A>30)&(G>.6)&(B<=5)&(O[:,1]>.5)&(IC[:,0]<.03)&~np.array(['ad' in f['properties'] for f in F])
def birles(sg,komsu=True):
    w1,w2=1/sg**2,1/O[:,1]**2;L=(np.log(n)*w1+np.log(O[:,0])*w2);W=w1+w2
    y=np.exp(L/W)
    if komsu:
        iyi=np.where((sg<.35)|sabit)[0];y0=np.where(sabit,g.H/KAT,y);T=cKDTree(g.C[iyi])
        for i in np.where((sg>=.35)&~sabit)[0]:
            j=iyi[[q for q in T.query_ball_point(g.C[i],55/g.PX)]];j=j[(A[j]>.45*A[i])&(A[j]<2.2*A[i])]
            if len(j)>=2:
                l=np.log(y0[j]);s=max(.28,l.std())*1.15;y[i]=np.exp((L[i]+np.median(l)/s**2)/(W[i]+1/s**2))
    return y
y=birles(sg);est=y.copy()
ust=np.where(A<35,1,np.where(A<70,2,np.where(A<100,4,np.where(A<130,7,17))));y=np.minimum(y,ust)
if __name__=='__main__':
    # sağlama: ölçüldüğü bilinen binaları yalnız uydu+komşudan kestir
    t=(G>.7)&~sabit&(A>110)&(A<900)&(r<3)&(r>.33);rng=np.random.default_rng(0);t&=rng.random(N)<.3;s2=np.where(t,9.,sg);z=birles(s2)
    e=np.abs(np.log(z[t]/n[t]));print('ölçüsüz tahmin sınaması',t.sum(),'±1 kat içinde',round((np.abs(z[t]-n[t])<1.5).mean(),2),'ortanca kat farkı',round(np.median(np.abs(z[t]-n[t])),2),'| eski kat ±1',round((np.abs(g.H[t]/KAT-n[t])<1.5).mean(),2))
    say=collections.Counter();fark=collections.Counter()
    for i,f in enumerate(F):
        p=f['properties']
        if sabit[i]:say['sabit']+=1;continue
        h=max(1,round(y[i]))*KAT if A[i]<800 else max(4,y[i]*KAT);olc=sg[i]<.5 or O[i,1]<.5;p['h']=round(float(h),1);p['k']=0;p.pop('u',None)
        if olc:p['u']=1
        say['gölge' if sg[i]<.35 else 'uydu' if olc else 'tahmin']+=1;fark[int(np.clip(round(h/KAT)-round(g.H[i]/KAT),-6,6))]+=1
    print('hayalet',HAYALET.sum(),'merkezde',(HAYALET&(np.hypot(*(g.C-np.array(g.xy(34.6775,37.9675,17))*1024).T)<2000/g.PX)).sum());print(dict(say));print(sorted(fark.items()))
    if len(sys.argv)>1:
        V={'type':'FeatureCollection','features':[f for f,z in zip(F,HAYALET) if not z]};egiklik.yerine(V)
        s=json.dumps(V,ensure_ascii=False,separators=(',',':'));open(g.KOK+'docs/veri/binalar.geojson','w').write(s)
        # kaynak liste: aynı merkezli kayda yeni yükseklik
        K=json.load(gzip.open(g.KOK+'araclar/binalar.geojson.gz'));Kc=np.array([np.array(g.halka(f))[:-1].mean(0) for f in K['features']]);d,j=cKDTree(Kc).query(g.C);m=0
        for i in np.where((d<4)&~sabit)[0]:
            q=K['features'][j[i]]['properties'];q['h']=F[i]['properties']['h'];q.pop('u',None);m+=1
            if F[i]['properties'].get('u'):q['u']=1
        sil=set(j[(d<4)&HAYALET].tolist());K['features']=[f for q,f in enumerate(K['features']) if q not in sil]
        with gzip.GzipFile(g.KOK+'araclar/binalar.geojson.gz','wb',mtime=0) as z:z.write(json.dumps(K,ensure_ascii=False,separators=(',',':')).encode())
        print('kaynakta',m,'/',len(K['features']))
